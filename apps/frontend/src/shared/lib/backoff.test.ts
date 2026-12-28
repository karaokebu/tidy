import { describe, expect, it } from "vitest";

import { backoffMs } from "#/shared/lib/backoff.ts";

describe("backoffMs", () => {
  it("失敗が続くたびに待ち時間を 2 倍にする", () => {
    expect([1, 2, 3, 4].map((failures) => backoffMs(failures, 8000))).toEqual([
      1000, 2000, 4000, 8000,
    ]);
  });

  it("上限より長くは待たない", () => {
    expect(backoffMs(5, 8000)).toBe(8000);
    expect(backoffMs(40, 30_000)).toBe(30_000);
  });
});
