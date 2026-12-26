import { describe, expect, it } from "vitest";

import {
  createEncodedQueue,
  fillQueue,
  type EncodedQueue,
  type QueuedFrame,
} from "#/pages/puzzle-admin/model/encoded-queue.ts";

const frame = (mediaAt: number): QueuedFrame => ({
  data: new Uint8Array(10),
  key: mediaAt % 2000 === 0,
  mediaAt,
  setup: null,
});

const times = (frames: readonly QueuedFrame[]) => frames.map((queued) => queued.mediaAt);

const fillHead = (queue: EncodedQueue, until: number) => {
  for (let at = 0; at < until; at += 100) {
    queue.pushHead(frame(at));
  }
};

const fill = (
  queue: EncodedQueue,
  [from, until]: readonly [number, number],
  generation = queue.generation(),
) => {
  for (let at = from; at < until; at += 100) {
    queue.push(frame(at), generation);
  }
};

const withHead = (headEndMs: number, lookaheadBytes = 1000) => {
  const queue = createEncodedQueue({ headEndMs, lookaheadBytes });
  fillHead(queue, headEndMs);
  queue.endHead();
  return queue;
};

describe("createEncodedQueue", () => {
  it("sends the head and then the lookahead as one run of frames", () => {
    const queue = withHead(2000);
    fill(queue, [2000, 4000]);
    expect(times(queue.read(0))).toEqual([0]);
    expect(times(queue.read(1950))).toHaveLength(19);
    expect(times(queue.read(2150))).toEqual([2000, 2100]);
  });

  it("has room only while the lookahead is under its bytes, and frees it a group at a time", () => {
    const queue = withHead(2000, 200);
    expect(queue.hasRoom()).toBe(true);
    fill(queue, [2000, 4100]);
    expect(queue.hasRoom()).toBe(false);
    queue.read(0);
    queue.read(3900);
    expect(queue.hasRoom()).toBe(false);
    queue.read(4000);
    expect(queue.hasRoom()).toBe(true);
  });

  it("carries on into the next lap when the video loops back to the start", () => {
    const queue = withHead(2000);
    fill(queue, [2000, 4000]);
    fill(queue, [2000, 2500]);
    queue.read(0);
    queue.read(2000);
    expect(times(queue.read(3950)).at(-1)).toBe(3900);
    expect(times(queue.read(10))).toEqual([0]);
    queue.read(1950);
    expect(times(queue.read(2100))).toEqual([2000, 2100]);
    expect(queue.generation()).toBe(0);
  });

  it("starts the lookahead over when a round rewinds to the start", () => {
    const queue = withHead(2000);
    fill(queue, [2000, 6000]);
    queue.read(0);
    queue.read(4000);
    expect(times(queue.read(0))).toEqual([0]);
    expect(queue.generation()).toBe(1);
    fill(queue, [2000, 3000], 0);
    queue.read(1950);
    expect(queue.read(2100)).toEqual([]);
    fill(queue, [2000, 3000]);
    expect(times(queue.read(2200))).toEqual([2000, 2100, 2200]);
  });

  it("stops reading once the encoding falls behind, until the video comes back", () => {
    const queue = withHead(2000);
    fill(queue, [2000, 2200]);
    queue.read(0);
    queue.read(2100);
    expect(queue.read(2700)).toEqual([]);
    fill(queue, [2200, 4000]);
    expect(queue.read(2800)).toEqual([]);
    expect(times(queue.read(0))).toEqual([0]);
    expect(queue.generation()).toBe(0);
  });

  it("waits for a key frame before it starts sending", () => {
    const queue = withHead(4000);
    expect(queue.read(500)).toEqual([]);
    expect(times(queue.read(2010))).toEqual([2000]);
  });

  it("waits at the end of the head until the head is done", () => {
    const queue = createEncodedQueue({ headEndMs: 4000, lookaheadBytes: 1000 });
    fillHead(queue, 1000);
    queue.read(0);
    expect(times(queue.read(900)).at(-1)).toBe(900);
    expect(queue.read(950)).toEqual([]);
    queue.pushHead(frame(1000));
    expect(times(queue.read(1000))).toEqual([1000]);
  });

  it("drops frames that were encoded before the last restart", () => {
    const queue = withHead(2000);
    queue.push(frame(2000), queue.generation() + 1);
    queue.read(0);
    queue.read(1950);
    expect(queue.read(2050)).toEqual([]);
  });

  it("starts a pipeline that joins partway from the first key of its lookahead", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000, startAtMs: 6000 });
    fill(queue, [6000, 8000]);
    expect(queue.headFirst()).toBe(false);
    expect(times(queue.read(6120))).toEqual([6000, 6100]);
  });

  it("puts the head first once a switched pipeline rewinds before its head is done", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000, startAtMs: 6000 });
    fill(queue, [6000, 8000]);
    queue.read(6000);
    expect(queue.headFirst()).toBe(false);
    expect(queue.read(0)).toEqual([]);
    expect(queue.generation()).toBe(1);
    expect(queue.headFirst()).toBe(true);
  });
});

const fakeLanes = (encoded: number[][]) => ({
  openLane: (push: (queued: QueuedFrame) => void) => {
    const lane: number[] = [];
    encoded.push(lane);
    return {
      busy: () => false,
      close: () => {},
      encode: (_: null, mediaAt: number) => {
        lane.push(mediaAt);
        push(frame(mediaAt));
      },
      flush: async () => {},
    };
  },
  read: async (fromMs: number, visit: (sample: null, mediaAt: number) => Promise<boolean>) => {
    for (let at = Math.ceil(fromMs / 100) * 100; at < 10_000; at += 100) {
      // oxlint-disable-next-line no-await-in-loop -- テストでも 1 コマずつ渡す
      if (!(await visit(null, at))) {
        return;
      }
    }
  },
});

describe("fillQueue", () => {
  it("fills the head before the lookahead for a pipeline that starts at the beginning", async () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 200 });
    const encoded: number[][] = [];
    await fillQueue({
      ...fakeLanes(encoded),
      durationMs: 10_000,
      fromMs: 2000,
      headEndMs: 2000,
      hold: null,
      leadInMs: 0,
      onHeadDone: () => {},
      queue,
      running: () => !(queue.headDone() && !queue.hasRoom()),
    });
    expect(encoded[0]).toHaveLength(20);
    expect(encoded[0].at(-1)).toBe(1900);
    expect(encoded[1][0]).toBe(2000);
  });

  it("holds a switched pipeline after one group until it is released, then fills the head", async () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 300, startAtMs: 6000 });
    const encoded: number[][] = [];
    const state = { held: false, released: false };
    const filling = fillQueue({
      ...fakeLanes(encoded),
      durationMs: 10_000,
      fromMs: 6000,
      headEndMs: 2000,
      hold: {
        atMs: 8000,
        onHeld: () => {
          state.held = true;
        },
        released: () => state.released,
      },
      leadInMs: 0,
      onHeadDone: () => {},
      queue,
      running: () => !queue.headDone(),
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 60);
    });
    expect(state.held).toBe(true);
    expect(encoded).toHaveLength(1);
    expect(encoded[0].at(0)).toBe(6000);
    expect(encoded[0].at(-1)).toBe(7900);
    state.released = true;
    await filling;
    expect(encoded[1]).toHaveLength(20);
    expect(encoded[1].at(0)).toBe(0);
  });
});
