import { describe, expect, it } from "vitest";

import { BLANK_LIMIT, watchBlank, type BlankWatch } from "#/pages/puzzle-tile/model/blank-watch.ts";

const run = (ticks: { now: number; shown: boolean; received: number }[]) => {
  let watch: BlankWatch | null = null;
  return ticks.map((tick) => {
    const watched = watchBlank(watch, tick);
    ({ watch } = watched);
    return watched.action;
  });
};

const blankFor = (ms: number, { from = 0, receivedPerTick = 1 } = {}) =>
  Array.from({ length: ms / 100 + 1 }, (_, i) => ({
    now: from + i * 100,
    received: i * receivedPerTick,
    shown: false,
  }));

describe("映像が進まない状態の監視", () => {
  it("新しいコマが映っている間は何もしない", () => {
    expect(run([{ now: 0, received: 0, shown: true }])).toEqual([null]);
  });

  it("届いているのに新しいコマが映らない状態が続いたら、まず受信をやり直す", () => {
    const actions = run(blankFor(BLANK_LIMIT.waitMs));
    expect(actions.at(-1)).toBe("restart");
    expect(actions.slice(0, -1).every((action) => action === null)).toBe(true);
  });

  it("受信をやり直しても映らなければ、再読み込みする", () => {
    const actions = run(blankFor(BLANK_LIMIT.waitMs * 2));
    expect(actions.filter(Boolean)).toEqual(["restart", "reload"]);
  });

  it("一度映ったら、次はまた受信のやり直しから始める", () => {
    const actions = run([
      ...blankFor(BLANK_LIMIT.waitMs),
      { now: BLANK_LIMIT.waitMs + 100, received: 100, shown: true },
      ...blankFor(BLANK_LIMIT.waitMs, { from: BLANK_LIMIT.waitMs + 200 }),
    ]);
    expect(actions.filter(Boolean)).toEqual(["restart", "restart"]);
  });

  it("映像が届いていない間は何もしない", () => {
    const actions = run(blankFor(BLANK_LIMIT.waitMs * 3, { receivedPerTick: 0 }));
    expect(actions.every((action) => action === null)).toBe(true);
  });

  it("描画が止まっていた時間は数えない", () => {
    const actions = run([
      { now: 0, received: 0, shown: false },
      { now: BLANK_LIMIT.waitMs * 2, received: 1000, shown: false },
    ]);
    expect(actions).toEqual([null, null]);
  });
});
