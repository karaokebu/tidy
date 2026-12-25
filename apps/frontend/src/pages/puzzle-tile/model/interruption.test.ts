import { describe, expect, it } from "vitest";

import { judgeDrawRate } from "#/pages/puzzle-tile/model/interruption.ts";

const usualRates = [27, 27, 28, 27, 27, 28, 28, 29, 29, 28, 28, 29];

describe("judgeDrawRate", () => {
  it("reports the rates recorded while the contact sharing animation covered the page", () => {
    for (const rate of [13, 20, 18, 12, 16, 8]) {
      expect(judgeDrawRate(usualRates, rate).dropped).toBe(true);
    }
  });

  it("does not report the rates recorded while only the video stalled", () => {
    for (const rate of [31, 29, 27, 28, 24]) {
      expect(judgeDrawRate(usualRates, rate).dropped).toBe(false);
    }
  });

  it("waits for enough windows before judging", () => {
    expect(judgeDrawRate([28, 28, 28], 5).dropped).toBe(false);
  });

  it("follows a rate that stays lower, such as after Low Power Mode turns on", () => {
    let recent = Array.from({ length: 20 }, () => 60);
    for (let i = 0; i < 20; i++) {
      ({ recent } = judgeDrawRate(recent, 30));
    }
    expect(judgeDrawRate(recent, 30).dropped).toBe(false);
  });
});
