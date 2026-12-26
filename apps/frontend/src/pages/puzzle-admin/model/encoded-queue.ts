import { STREAM_TIMING } from "tiling-puzzle";

import type { EncodedFrame } from "#/pages/puzzle-admin/model/video-encoder.ts";

export type QueuedFrame = Omit<EncodedFrame, "capturedAt"> & { mediaAt: number };

const READ = { backMs: 500, joinMs: 40, lostMs: 500 } as const;

type Place = { inHead: boolean; index: number; at: number };

export const createEncodedQueue = ({
  headEndMs: firstHeadEndMs,
  lookaheadBytes,
}: {
  headEndMs: number;
  lookaheadBytes: number;
}) => {
  let headEndMs = firstHeadEndMs;
  let head: QueuedFrame[] = [];
  let headDone = false;
  let lookahead: QueuedFrame[] = [];
  let bytes = 0;
  let generation = 0;
  let place: Place | null = null;
  let lastMediaAt = -Infinity;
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
    if (headDone) {
      lookahead = [];
      bytes = 0;
      generation += 1;
    }
  };

  const join = (mediaAt: number): Place | null => {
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
    const first = lookahead.at(0);
    return first?.key && first.mediaAt <= mediaAt
      ? { at: first.mediaAt, inHead: false, index: 0 }
      : null;
  };

  return {
    clear: (nextHeadEndMs: number) => {
      headEndMs = nextHeadEndMs;
      head = [];
      headDone = false;
      lookahead = [];
      bytes = 0;
      generation += 1;
      place = null;
      overrun = false;
    },
    enqueue: (frame: QueuedFrame, from: number) => {
      if (from !== generation) {
        return;
      }
      if (frame.mediaAt < headEndMs) {
        if (!headDone) {
          head.push(frame);
        }
        return;
      }
      headDone = true;
      lookahead.push(frame);
      bytes += frame.data.byteLength;
    },
    enqueueable: () => !headDone || bytes < lookaheadBytes,
    generation: () => generation,
    lapStart: () => (headDone ? headEndMs : 0),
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
    replay: (): QueuedFrame[] => {
      if (!place) {
        return [];
      }
      const frames = place.inHead ? head : lookahead;
      let start = place.index - 1;
      while (start > 0 && !frames[start].key) {
        start -= 1;
      }
      return frames.at(start)?.key ? frames.slice(start, place.index) : [];
    },
  };
};

export type EncodedQueue = ReturnType<typeof createEncodedQueue>;
