import { describe, expect, it } from "vitest";

import { setupStepOf } from "#/pages/puzzle-tile/model/setup-step.ts";

const stepWith = (sizeSource: "catalog" | "card" | "estimate", cardReady: boolean) =>
  setupStepOf({
    cardReady,
    detection: {
      candidates: [],
      platform: "Android",
      size: { bodyHeightMm: 160, bodyWidthMm: 75, label: "Android", mmPerPx: 0.17, sizeSource },
    },
    fullscreen: "on",
    guided: false,
    status: "open",
  });

describe("setupStepOf", () => {
  it("asks for a card before calibrating when the size is only estimated", () => {
    expect(stepWith("estimate", false)).toBe("prepare");
    expect(stepWith("estimate", true)).toBe("calibrate");
  });

  it("skips the card when the size is known", () => {
    expect(stepWith("catalog", false)).toBe("guide");
    expect(stepWith("card", true)).toBe("guide");
  });
});
