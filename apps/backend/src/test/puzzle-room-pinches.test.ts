import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { openRoom, settle } from "#/test/open-room.ts";

const start = { image: { id: "aurora", kind: "sample" }, mediaAspect: 1.6, type: "start" };
const pinch = (startAt: number) => ({
  stroke: { edge: "left", endAt: startAt + 100, offsetMm: 0, startAt },
  type: "pinch",
});

describe("PuzzleRoom pinch judgement", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("judges within two seconds even while pinches keep coming", async () => {
    const room = openRoom();
    const admin = room.admin();
    const tile = room.tile(1);
    room.tile(2);
    admin.send(start);
    for (const at of [10_000, 10_500, 11_000, 11_500]) {
      vi.setSystemTime(at);
      tile.send(pinch(at));
      // oxlint-disable-next-line no-await-in-loop -- アラームの予約を 1 回ずつ反映する
      await settle();
    }
    expect(room.alarmAt()).toBe(12_000);
    vi.setSystemTime(12_000);
    await room.alarm();
    expect(admin.ws.last("state")?.judgement?.results).toHaveLength(4);
  });

  it("ignores a pinch from a phone that is not in the puzzle", async () => {
    const room = openRoom();
    const admin = room.admin();
    room.tile(1);
    room.tile(2);
    admin.send(start);
    const waiting = room.tile(3);
    waiting.send(pinch(10_000));
    await settle();
    expect(room.alarmAt()).toBeGreaterThan(60_000);
  });
});
