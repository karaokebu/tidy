import { describe, expect, it } from "vitest";

import { createEncodedQueue, type QueuedFrame } from "#/pages/puzzle-admin/model/encoded-queue.ts";

const frame = (mediaAt: number): QueuedFrame => ({
  data: new Uint8Array(10),
  key: mediaAt % 2000 === 0,
  mediaAt,
  setup: null,
});

const times = (frames: readonly QueuedFrame[]) => frames.map((queued) => queued.mediaAt);

const fill = (
  queue: ReturnType<typeof createEncodedQueue>,
  [from, until]: readonly [number, number],
  generation = queue.generation(),
) => {
  for (let at = from; at < until; at += 100) {
    queue.enqueue(frame(at), generation);
  }
};

describe("createEncodedQueue", () => {
  it("sends the head and then the lookahead as one run of frames", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 4000]);
    expect(times(queue.read(0))).toEqual([0]);
    expect(times(queue.read(1950))).toHaveLength(19);
    expect(times(queue.read(2150))).toEqual([2000, 2100]);
  });

  it("takes frames only while the lookahead has room, and frees it a group at a time", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 200 });
    expect(queue.enqueueable()).toBe(true);
    fill(queue, [0, 2000]);
    expect(queue.enqueueable()).toBe(true);
    fill(queue, [2000, 4100]);
    expect(queue.enqueueable()).toBe(false);
    queue.read(0);
    queue.read(3900);
    expect(queue.enqueueable()).toBe(false);
    queue.read(4000);
    expect(queue.enqueueable()).toBe(true);
  });

  it("carries on into the next lap when the video loops back to the start", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 4000]);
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
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 6000]);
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
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 2200]);
    queue.read(0);
    queue.read(2100);
    expect(queue.read(2700)).toEqual([]);
    fill(queue, [2200, 4000]);
    expect(queue.read(2800)).toEqual([]);
    expect(times(queue.read(0))).toEqual([0]);
    expect(queue.generation()).toBe(0);
  });

  it("starts the lookahead over when it fell behind partway through the video", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 4200]);
    queue.read(0);
    queue.read(4100);
    expect(queue.read(4700)).toEqual([]);
    expect(times(queue.read(0))).toEqual([0]);
    expect(queue.generation()).toBe(1);
  });

  it("waits for a key frame before it starts sending", () => {
    const queue = createEncodedQueue({ headEndMs: 4000, lookaheadBytes: 1000 });
    fill(queue, [0, 4000]);
    expect(queue.read(500)).toEqual([]);
    expect(times(queue.read(2010))).toEqual([2000]);
  });

  it("replays the current group from its key frame while the video is held", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 4000]);
    expect(queue.replay()).toEqual([]);
    queue.read(0);
    queue.read(2000);
    queue.read(2300);
    expect(times(queue.replay())).toEqual([2000, 2100, 2200, 2300]);
  });

  it("keeps filling the head when a rewind comes before the head is done", () => {
    const queue = createEncodedQueue({ headEndMs: 4000, lookaheadBytes: 1000 });
    fill(queue, [0, 1000]);
    queue.read(0);
    queue.read(900);
    queue.read(0);
    expect(queue.generation()).toBe(0);
    fill(queue, [1000, 2100]);
    queue.read(0);
    expect(times(queue.read(2000)).at(-1)).toBe(2000);
  });

  it("drops frames that were encoded before the last restart", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 2000]);
    queue.enqueue(frame(2000), queue.generation() + 1);
    queue.read(0);
    queue.read(1950);
    expect(queue.read(2050)).toEqual([]);
  });

  it("clears the head too, and takes frames from the start again under a new head length", () => {
    const queue = createEncodedQueue({ headEndMs: 2000, lookaheadBytes: 1000 });
    fill(queue, [0, 4000]);
    queue.read(0);
    queue.read(2500);
    queue.clear(4000);
    expect(queue.generation()).toBe(1);
    expect(queue.lapStart()).toBe(0);
    expect(queue.read(2600)).toEqual([]);
    fill(queue, [0, 1000], 0);
    expect(queue.read(0)).toEqual([]);
    fill(queue, [0, 4200]);
    expect(queue.enqueueable()).toBe(true);
    expect(times(queue.read(10))).toEqual([0]);
    expect(times(queue.read(3950)).at(-1)).toBe(3900);
    expect(times(queue.read(4100))).toEqual([4000, 4100]);
    expect(queue.lapStart()).toBe(4000);
  });
});
