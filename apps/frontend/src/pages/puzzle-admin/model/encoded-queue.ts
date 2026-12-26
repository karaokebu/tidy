import { STREAM_TIMING } from "tiling-puzzle";

import type { EncodedFrame } from "#/pages/puzzle-admin/model/video-encoder.ts";

export type QueuedFrame = Omit<EncodedFrame, "capturedAt"> & { mediaAt: number };

const READ = { backMs: 500, joinMs: 40, lostMs: 500 } as const;

const FILL = { waitMs: 20 } as const;

type Place = { inHead: boolean; index: number; at: number };

export const headEndFor = (budgetBytes: number, bitsPerSecond: number) =>
  Math.max(
    STREAM_TIMING.groupMs,
    Math.floor(budgetBytes / 2 / (bitsPerSecond / 8 / 1000) / STREAM_TIMING.groupMs) *
      STREAM_TIMING.groupMs,
  );

export const createEncodedQueue = ({
  headEndMs,
  lookaheadBytes,
  startAtMs = 0,
}: {
  headEndMs: number;
  lookaheadBytes: number;
  startAtMs?: number;
}) => {
  const head: QueuedFrame[] = [];
  let headDone = false;
  let lookahead: QueuedFrame[] = [];
  let bytes = 0;
  let generation = 0;
  let place: Place | null = null;
  let joined = false;
  let lastMediaAt = startAtMs;
  let overrun = false;

  const isLapStart = (frame: QueuedFrame | undefined) =>
    frame !== undefined &&
    frame.key &&
    frame.mediaAt >= headEndMs &&
    frame.mediaAt < headEndMs + STREAM_TIMING.groupMs;

  const dropBefore = (count: number) => {
    for (const frame of lookahead.slice(0, count)) {
      bytes -= frame.data.byteLength;
    }
    lookahead = lookahead.slice(count);
    if (place && !place.inHead) {
      place.index -= count;
    }
  };

  const restart = () => {
    place = null;
    overrun = false;
    lookahead = [];
    bytes = 0;
    generation += 1;
  };

  const join = (mediaAt: number): Place | null => {
    const first = lookahead.at(0);
    if (!joined && first?.key && first.mediaAt <= mediaAt) {
      return { at: first.mediaAt, inHead: false, index: 0 };
    }
    if (mediaAt < headEndMs) {
      const index = head.findIndex(
        (frame) => frame.key && frame.mediaAt > mediaAt - READ.joinMs && frame.mediaAt <= mediaAt,
      );
      return index === -1 ? null : { at: head[index].mediaAt, inHead: true, index };
    }
    let stale = 0;
    while (stale < lookahead.length && lookahead[stale].mediaAt <= mediaAt - READ.joinMs) {
      stale += 1;
    }
    dropBefore(stale);
    const next = lookahead.at(0);
    return next?.key && next.mediaAt <= mediaAt
      ? { at: next.mediaAt, inHead: false, index: 0 }
      : null;
  };

  return {
    endHead: () => {
      headDone = true;
    },
    generation: () => generation,
    hasRoom: () => bytes < lookaheadBytes,
    headDone: () => headDone,
    headFirst: () => {
      if (headDone || lastMediaAt >= headEndMs || (place && !place.inHead)) {
        return false;
      }
      const first = lookahead.at(0);
      return first === undefined || first.mediaAt > lastMediaAt;
    },
    push: (frame: QueuedFrame, from: number) => {
      if (from !== generation) {
        return;
      }
      lookahead.push(frame);
      bytes += frame.data.byteLength;
    },
    pushHead: (frame: QueuedFrame) => {
      if (!headDone && frame.mediaAt < headEndMs) {
        head.push(frame);
      }
    },
    read: (mediaAt: number): QueuedFrame[] => {
      if (mediaAt + READ.backMs < lastMediaAt) {
        const lap = lookahead.findIndex((frame) => isLapStart(frame));
        if (lap === -1) {
          restart();
        } else {
          dropBefore(lap);
          place = null;
          overrun = false;
        }
      }
      lastMediaAt = mediaAt;
      if (overrun) {
        return [];
      }
      place ??= join(mediaAt);
      if (!place) {
        return [];
      }
      joined = true;
      const taken: QueuedFrame[] = [];
      for (;;) {
        if (place.inHead && place.index === head.length) {
          if (!headDone || !isLapStart(lookahead.at(0))) {
            break;
          }
          place = { at: place.at, inHead: false, index: 0 };
        }
        const frame = (place.inHead ? head : lookahead).at(place.index);
        if (!frame || frame.mediaAt > mediaAt || frame.mediaAt < place.at) {
          break;
        }
        taken.push(frame);
        place.at = frame.mediaAt;
        place.index += 1;
        if (!place.inHead && frame.key) {
          dropBefore(place.index - 1);
        }
      }
      if (mediaAt - place.at > READ.lostMs) {
        overrun = true;
        place = null;
      }
      return taken;
    },
  };
};

export type EncodedQueue = ReturnType<typeof createEncodedQueue>;

export type Visit<Sample> = (sample: Sample, mediaAt: number) => Promise<boolean>;

export type Lane<Sample> = {
  encode: (sample: Sample, mediaAt: number) => void;
  busy: () => boolean;
  flush: () => Promise<void>;
  close: () => void;
};

export const fillQueue = async <Sample>({
  queue,
  headEndMs,
  durationMs,
  fromMs,
  leadInMs,
  hold,
  running,
  read,
  openLane,
  onHeadDone,
}: {
  queue: EncodedQueue;
  headEndMs: number;
  durationMs: number;
  fromMs: number;
  leadInMs: number;
  hold: { atMs: number; released: () => boolean; onHeld: () => void } | null;
  running: () => boolean;
  read: (fromMs: number, visit: Visit<Sample>) => Promise<void>;
  openLane: (push: (frame: QueuedFrame) => void) => Lane<Sample>;
  onHeadDone: () => void;
}) => {
  const released = () => hold === null || hold.released();
  const lookahead = { done: false, held: false };
  const wait = async (ready: () => boolean) => {
    while (running() && !ready()) {
      // oxlint-disable-next-line no-await-in-loop -- 溜められるようになるまで待つ
      await new Promise((resolve) => {
        setTimeout(resolve, FILL.waitMs);
      });
    }
  };
  const holdHere = async (lane: Lane<Sample> | null) => {
    if (!hold || released()) {
      return;
    }
    await lane?.flush();
    if (!lookahead.held) {
      hold.onHeld();
    }
    lookahead.held = true;
    await wait(released);
  };

  const runLane = async ({
    readFromMs,
    untilMs,
    push,
    allowed,
    interrupted,
  }: {
    readFromMs: number;
    untilMs: number;
    push: (frame: QueuedFrame) => void;
    allowed: () => boolean;
    interrupted: () => boolean;
  }) => {
    const lane = openLane(push);
    const outcome = { finished: true };
    try {
      await read(readFromMs, async (sample, mediaAt) => {
        if (mediaAt >= untilMs) {
          return false;
        }
        if (mediaAt >= (hold?.atMs ?? Infinity)) {
          await holdHere(lane);
        }
        await wait(() => interrupted() || (allowed() && !lane.busy()));
        outcome.finished = running() && !interrupted();
        if (outcome.finished) {
          lane.encode(sample, mediaAt);
        }
        return outcome.finished;
      });
      if (outcome.finished) {
        await lane.flush();
      }
    } finally {
      lane.close();
    }
    return outcome.finished;
  };

  const headAllowed = () => released() && (queue.headFirst() || !queue.hasRoom() || lookahead.done);
  const lookaheadAllowed = () => queue.hasRoom() && !(released() && queue.headFirst());

  const fillHead = async () => {
    await wait(headAllowed);
    const finished =
      running() &&
      (await runLane({
        allowed: headAllowed,
        interrupted: () => false,
        push: queue.pushHead,
        readFromMs: 0,
        untilMs: headEndMs,
      }));
    if (finished) {
      queue.endHead();
      onHeadDone();
    }
  };

  const fillLookahead = async () => {
    for (let from = fromMs, lap = 0; running() && from < durationMs; from = headEndMs, lap++) {
      // oxlint-disable-next-line no-await-in-loop -- 2 周目からは、放されるまで待つ
      await (lap > 0 ? holdHere(null) : Promise.resolve());
      // oxlint-disable-next-line no-await-in-loop -- 先読みキューに空きができるまで待つ
      await wait(lookaheadAllowed);
      const generation = queue.generation();
      const lapFrom = from;
      const finished =
        running() &&
        // oxlint-disable-next-line no-await-in-loop -- 1 周ずつ読む
        (await runLane({
          allowed: lookaheadAllowed,
          interrupted: () => queue.generation() !== generation,
          push: (frame) => {
            if (frame.mediaAt >= lapFrom) {
              queue.push(frame, generation);
            }
          },
          readFromMs: Math.max(0, from - leadInMs),
          untilMs: Infinity,
        }));
      if (finished && headEndMs >= durationMs) {
        break;
      }
    }
    await holdHere(null);
    lookahead.done = true;
  };

  await Promise.all([fillHead(), fillLookahead()]);
};
