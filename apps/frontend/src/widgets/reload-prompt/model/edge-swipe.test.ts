import { describe, expect, it } from "vitest";

import { swipedEdge } from "#/widgets/reload-prompt/model/edge-swipe.ts";

const viewport = { height: 800, width: 400 };

describe("画面の端から内側へのスワイプ", () => {
  it.each([
    ["top", { x: 200, y: 10 }, { x: 210, y: 80 }],
    ["bottom", { x: 200, y: 790 }, { x: 190, y: 720 }],
    ["left", { x: 10, y: 400 }, { x: 80, y: 410 }],
    ["right", { x: 390, y: 400 }, { x: 320, y: 390 }],
  ] as const)("%s の端から始まって内側へ進んだら、その端を返す", (edge, start, end) => {
    expect(swipedEdge(start, end, viewport)).toBe(edge);
  });

  it.each([
    ["端から離れた位置で始まった", { x: 200, y: 100 }, { x: 200, y: 300 }],
    ["進んだ距離が短い", { x: 200, y: 10 }, { x: 200, y: 50 }],
    ["端に沿って動いた", { x: 100, y: 10 }, { x: 300, y: 80 }],
    ["外側へ動いた", { x: 60, y: 400 }, { x: 0, y: 400 }],
  ] as const)("%s ときは null を返す", (_, start, end) => {
    expect(swipedEdge(start, end, viewport)).toBeNull();
  });
});
