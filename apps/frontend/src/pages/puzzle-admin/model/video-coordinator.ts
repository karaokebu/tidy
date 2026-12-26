import { wallEncodings, type Size, type WallEncoding } from "tiling-puzzle";

import { switchPointFor, type Playback } from "#/pages/puzzle-admin/model/switch-point.ts";
import {
  pipelineResponse,
  type OpenRequest,
  type PipelineRequest,
} from "#/pages/puzzle-admin/model/video-pipeline.ts";
import { reportError } from "#/shared/lib/monitoring.ts";

import type { QueuedFrame } from "#/pages/puzzle-admin/model/encoded-queue.ts";

const COORDINATOR = {
  budgetBytes: 256 * 1024 * 1024,
  leadMs: 2000,
  maxLeadMs: 32_000,
} as const;

const LAP_BACK_MS = 500;

const openPipeline = (open: Omit<OpenRequest, "type">, onError: (error: unknown) => void) => {
  const worker = new Worker(new URL("video-pipeline.worker.ts", import.meta.url), {
    name: "video-pipeline",
    type: "module",
  });
  const state: {
    closed: boolean;
    outbox: QueuedFrame[];
    reading: boolean;
    ready: boolean;
    released: boolean;
    retiring: boolean;
    size: Size | null;
    slow: boolean;
  } = {
    closed: false,
    outbox: [],
    reading: false,
    ready: false,
    released: false,
    retiring: false,
    size: null,
    slow: false,
  };
  const post = (request: PipelineRequest) => {
    worker.postMessage(request, { transfer: [] });
  };
  const close = () => {
    state.closed = true;
    worker.terminate();
  };
  const fail = (error: Error) => {
    if (state.retiring || state.closed) {
      return;
    }
    if (state.released || !open.hold) {
      onError(error);
      return;
    }
    reportError("Could not prepare the video at another quality", error);
    close();
  };

  worker.addEventListener("message", (event: MessageEvent) => {
    const response = pipelineResponse.safeParse(event.data);
    if (!response.success) {
      fail(new Error("The pipeline sent a message that is not understood"));
      return;
    }
    const { data } = response;
    state.size = data.type === "opened" ? data.size : state.size;
    state.ready ||= data.type === "ready";
    state.slow ||= data.type === "slow";
    if (data.type === "frames") {
      state.reading = false;
      state.outbox.push(...data.frames);
    }
    if (data.type === "error") {
      fail(new Error(data.message));
    }
    if (state.retiring && !state.reading) {
      close();
    }
  });
  worker.addEventListener("error", (event) => {
    fail(new Error(event.message));
  });
  post({ ...open, type: "open" });

  return {
    close,
    closed: () => state.closed,
    ready: () => state.ready,
    release: () => {
      state.released = true;
      post({ type: "release" });
    },
    request: (mediaAt: number) => {
      if (state.reading || state.retiring || state.closed) {
        return;
      }
      state.reading = true;
      post({ mediaAt, type: "read" });
    },
    retire: () => {
      state.retiring = true;
      if (!state.reading) {
        close();
      }
    },
    size: () => state.size,
    takeFrames: () => state.outbox.splice(0),
    takeSlow: () => {
      const { slow } = state;
      state.slow = false;
      return slow;
    },
  };
};

type Pipeline = ReturnType<typeof openPipeline>;

const area = ({ width, height }: Size) => width * height;

export const openVideoCoordinator = ({
  file,
  size,
  durationMs,
  frameRate,
  bitsPerPixel,
  maxSide,
  onError,
}: {
  file: File;
  size: Size;
  durationMs: number;
  frameRate: number;
  bitsPerPixel: number;
  maxSide: number;
  onError: (error: unknown) => void;
}) => {
  const tiersFor = (side: number) => wallEncodings(size, { frameRate, maxSide: side }, false);
  const start = (candidates: WallEncoding[], startAtMs: number, hold: boolean) =>
    openPipeline(
      {
        bitsPerPixel,
        budgetBytes: COORDINATOR.budgetBytes,
        durationMs,
        file,
        hold,
        startAtMs,
        tiers: candidates,
      },
      onError,
    );

  let active = start(tiersFor(maxSide), 0, false);
  let activeSide = maxSide;
  let wantedSide = maxSide;
  let pending: { pipeline: Pipeline; startAtMs: number; nextLap: boolean } | null = null;
  let wanted: WallEncoding[] | null = null;
  let retiring: Pipeline[] = [];
  let group: QueuedFrame[] = [];
  let lastMediaAt = 0;
  let leadMs: number = COORDINATOR.leadMs;

  const changeTo = (candidates: WallEncoding[] | null) => {
    pending?.pipeline.close();
    pending = null;
    wanted = candidates;
    ({ leadMs } = COORDINATOR);
  };

  const restart = (candidates: WallEncoding[]) => {
    changeTo(null);
    active.close();
    active = start(candidates, 0, false);
    activeSide = wantedSide;
    group = [];
  };

  const schedule = (playback: Playback) => {
    if (!wanted || pending) {
      return;
    }
    const point = switchPointFor(playback, { durationMs, leadMs });
    pending = { ...point, pipeline: start(wanted, point.startAtMs, true) };
  };

  const promote = (next: Pipeline) => {
    active.retire();
    retiring.push(active);
    active = next;
    active.release();
    activeSide = wantedSide;
    pending = null;
    wanted = null;
    ({ leadMs } = COORDINATOR);
  };

  const follow = (playback: Playback) => {
    const lapped = playback.mediaAt + LAP_BACK_MS < lastMediaAt;
    lastMediaAt = playback.mediaAt;
    if (pending?.pipeline.closed()) {
      pending = null;
      wanted = null;
      wantedSide = activeSide;
    }
    if (!pending || playback.mediaAt < pending.startAtMs || (pending.nextLap && !lapped)) {
      return;
    }
    if (pending.pipeline.ready()) {
      promote(pending.pipeline);
      return;
    }
    const waitsForNextLap =
      pending.nextLap && switchPointFor(playback, { durationMs, leadMs }).nextLap;
    if (playback.paused || waitsForNextLap) {
      return;
    }
    pending.pipeline.close();
    pending = null;
    leadMs = Math.min(leadMs * 2, COORDINATOR.maxLeadMs);
  };

  const dropIfSlow = () => {
    if (wanted) {
      return;
    }
    const current = active.size();
    const smaller = current
      ? tiersFor(activeSide).filter((tier) => area(tier.size) < area(current))
      : [];
    if (active.takeSlow() && smaller.length > 0) {
      changeTo(smaller);
    }
  };

  return {
    changeQuality: (side: number, live: boolean) => {
      const unchanged = side === wantedSide;
      wantedSide = side;
      if (!live && side !== activeSide) {
        restart(tiersFor(side));
      } else if (!unchanged) {
        changeTo(side === activeSide ? null : tiersFor(side));
      }
    },
    close: () => {
      for (const pipeline of [active, pending?.pipeline, ...retiring]) {
        pipeline?.close();
      }
      pending = null;
      retiring = [];
    },
    read: (playback: Playback): QueuedFrame[] => {
      dropIfSlow();
      follow(playback);
      schedule(playback);
      active.request(playback.mediaAt);
      const frames = [
        ...retiring.flatMap((pipeline) => pipeline.takeFrames()),
        ...active.takeFrames(),
      ];
      retiring = retiring.filter((pipeline) => !pipeline.closed());
      for (const frame of frames) {
        group = frame.key ? [] : group;
        group.push(frame);
      }
      return frames;
    },
    replay: (): QueuedFrame[] => (group.at(0)?.key ? [...group] : []),
  };
};

export type VideoCoordinator = ReturnType<typeof openVideoCoordinator>;
