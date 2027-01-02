import { openAudioPlayout } from "#/pages/puzzle-tile/model/audio-playout.ts";
import {
  firstArrival,
  handoverAction,
  handoverBytes,
  RELAY_HANDOVER,
} from "#/pages/puzzle-tile/model/relay-handover.ts";
import { backoffMs } from "#/shared/lib/backoff.ts";
import { reportError } from "#/shared/lib/monitoring.ts";
import {
  openFrameDecoder,
  openStreamSubscriber,
  type FrameDecoder,
  type FrameDecoderStats,
  type StreamSubscriber,
} from "#/shared/lib/moq/index.ts";

export type MediaFrame = {
  source: CanvasImageSource;
  width: number;
  height: number;
  layoutVersion: number | null;
};

export type PuzzleMedia = {
  frame: (elapsedMs: number) => MediaFrame | null;
  stats: () => FrameDecoderStats | null;
  restart: () => void;
  dispose: () => void;
};

type LiveSource = { relayUrl: string; relayCat: string | null; streamId: string; track: string };

type LiveMediaStatus = "loading" | "ready" | "error";

type RelayLink = {
  subscriber: StreamSubscriber | null;
  closed: boolean;
  bytes: number;
  latest: number;
  lastArrival: number;
  overlapped: boolean;
};

export const openLiveMedia = (
  { relayUrl, relayCat, streamId, track }: LiveSource,
  {
    now,
    position,
    onStatus,
  }: {
    now: () => number;
    position: () => number | null;
    onStatus: (status: LiveMediaStatus) => void;
  },
): PuzzleMedia => {
  let disposed = false;
  let decoder: FrameDecoder | null = null;
  let active: RelayLink | null = null;
  let candidate: RelayLink | null = null;
  let nextHandoverAt = 0;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  let generation = 0;
  const sound = openAudioPlayout(now);
  const threshold = handoverBytes(navigator.userAgent, Math.random());
  let reported: LiveMediaStatus = "loading";

  const report = (status: LiveMediaStatus) => {
    if (status !== reported) {
      reported = status;
      onStatus(status);
    }
  };

  const closeLink = (link: RelayLink | null) => {
    if (link) {
      link.closed = true;
      link.subscriber?.close();
    }
  };

  const teardown = () => {
    closeLink(active);
    closeLink(candidate);
    active = null;
    candidate = null;
    decoder?.close();
    decoder = null;
  };

  const connect = () => {
    const current = ++generation;
    let failed = false;
    const seenFrames = new Set<number>();
    const seenAudio = new Set<number>();
    const scheduleRetry = (stage: "decode" | "relay", error: unknown) => {
      if (disposed || failed || current !== generation) {
        return;
      }
      failed = true;
      failures++;
      const stats = decoder?.stats();
      reportError("The live video was interrupted", error, {
        codec: stats?.codec ?? null,
        dropped: stats?.dropped ?? null,
        failures,
        queued: stats?.queued ?? null,
        received: stats?.received ?? null,
        shown: stats?.shown ?? null,
        stage,
      });
      teardown();
      report(failures >= 5 ? "error" : "loading");
      retry = setTimeout(
        () => {
          retry = null;
          connect();
        },
        backoffMs(failures, 8000),
      );
    };

    const frames = openFrameDecoder(now, (error) => {
      scheduleRetry("decode", error);
    });
    decoder = frames;

    const dropLink = (link: RelayLink, error: unknown) => {
      if (link.closed) {
        return;
      }
      if (link === candidate) {
        closeLink(link);
        candidate = null;
        nextHandoverAt = performance.now() + RELAY_HANDOVER.retryMs;
        reportError("Could not hand the live video over to a new connection", error, {
          bytes: active?.bytes ?? null,
        });
      } else if (link === active && candidate) {
        closeLink(link);
        active = candidate;
        candidate = null;
      } else {
        scheduleRetry("relay", error);
      }
    };

    const openLink = (): RelayLink => {
      const link: RelayLink = {
        bytes: 0,
        closed: false,
        lastArrival: performance.now(),
        latest: -Infinity,
        overlapped: false,
        subscriber: null,
      };
      openStreamSubscriber({
        onAudio: (chunk) => {
          if (link.closed) {
            return;
          }
          link.bytes += chunk.data.byteLength;
          link.lastArrival = performance.now();
          const at = position();
          if (firstArrival(seenAudio, chunk.capturedAt) && at !== null) {
            sound.push(chunk, at);
          }
        },
        onClosed: (error) => {
          dropLink(link, error);
        },
        onFrame: (frame) => {
          if (link.closed) {
            return;
          }
          link.bytes += frame.data.byteLength;
          link.lastArrival = performance.now();
          link.latest = Math.max(link.latest, frame.capturedAt);
          if (firstArrival(seenFrames, frame.capturedAt)) {
            frames.decode(frame);
          } else if (candidate) {
            candidate.overlapped = true;
          }
          const action = active
            ? handoverAction({ active, candidate, now: performance.now(), threshold })
            : null;
          if (action === "open" && performance.now() >= nextHandoverAt) {
            candidate = openLink();
          } else if (action === "switch" && candidate) {
            closeLink(active);
            active = candidate;
            candidate = null;
          }
        },
        relayCat,
        streamId,
        track,
        url: new URL(relayUrl),
      }).then(
        (opened) => {
          if (disposed || link.closed) {
            opened.close();
            return;
          }
          link.subscriber = opened;
        },
        (error: unknown) => {
          dropLink(link, error);
        },
      );
      return link;
    };

    active = openLink();
  };

  connect();
  return {
    dispose: () => {
      disposed = true;
      sound.close();
      if (retry !== null) {
        clearTimeout(retry);
      }
      teardown();
    },
    frame: () => {
      const latest = decoder?.latest() ?? null;
      if (!latest) {
        return null;
      }
      failures = 0;
      report("ready");
      return {
        height: latest.frame.displayHeight,
        layoutVersion: latest.layoutVersion,
        source: latest.frame,
        width: latest.frame.displayWidth,
      };
    },
    restart: () => {
      if (disposed) {
        return;
      }
      if (retry !== null) {
        clearTimeout(retry);
        retry = null;
      }
      teardown();
      report("loading");
      connect();
    },
    stats: () => decoder?.stats() ?? null,
  };
};
