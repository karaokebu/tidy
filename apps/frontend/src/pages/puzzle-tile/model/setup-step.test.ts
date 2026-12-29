import { describe, expect, it } from "vitest";

import { setupStepOf } from "#/pages/puzzle-tile/model/setup-step.ts";

const stepWith = (
  sizeSource: "catalog" | "card" | "estimate",
  sizing: "intro" | "card" | "skipped",
) =>
  setupStepOf({
    detection: {
      candidates: [],
      platform: "Android",
      size: { bodyHeightMm: 160, bodyWidthMm: 75, label: "Android", mmPerPx: 0.17, sizeSource },
    },
    fullscreen: "on",
    guided: false,
    sizing,
    status: "open",
  });

describe("setupStepOf", () => {
  it("asks for a card before calibrating when the size is only estimated", () => {
    expect(stepWith("estimate", "intro")).toBe("prepare");
    expect(stepWith("estimate", "card")).toBe("calibrate");
  });

  it("moves on with the estimate when the player has no card", () => {
    expect(stepWith("estimate", "skipped")).toBe("guide");
  });

  it("skips the card when the size is known", () => {
    expect(stepWith("catalog", "intro")).toBe("guide");
    expect(stepWith("card", "card")).toBe("guide");
  });
});
