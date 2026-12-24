import { describe, expect, it } from "vitest";

import { deviceAngle, iosViewSize, physicalInsets } from "#/pages/puzzle-tile/model/render.ts";

describe("physicalInsets", () => {
  const insets = { bottom: 2, left: 4, right: 3, top: 1 };

  it("keeps edges as they are in portrait", () => {
    expect(physicalInsets(insets, 0)).toEqual(insets);
  });

  it("maps the on-screen top to the physical right when turned 90 degrees", () => {
    expect(physicalInsets(insets, 90)).toEqual({ bottom: 3, left: 2, right: 1, top: 4 });
  });
});

describe("iosViewSize", () => {
  const display = { height: 912, width: 420 };
  const base = { dpr: 3, mmPerPx: 0.16 };

  it("reports the whole display in both orientations when the window fills its width", () => {
    const portrait = { ...base, angle: 0, cssHeight: 746, cssWidth: 420, visibleHeight: 746 };
    const landscape = { ...base, angle: 90, cssHeight: 310, cssWidth: 912, visibleHeight: 310 };
    expect(iosViewSize(portrait, display)).toEqual(display);
    expect(iosViewSize(landscape, display)).toEqual(display);
  });

  it("reports only the window when it shares the display with another app", () => {
    const split = { ...base, angle: 0, cssHeight: 1100, cssWidth: 407, visibleHeight: 1100 };
    expect(iosViewSize(split, { height: 1180, width: 820 })).toEqual({ height: 1100, width: 407 });
  });
});

describe("deviceAngle", () => {
  it.each([
    [0, { angle: 90, type: "portrait-primary" }],
    [90, { angle: 0, type: "landscape-primary" }],
    [180, { angle: 270, type: "portrait-secondary" }],
    [270, { angle: 180, type: "landscape-secondary" }],
  ] as const)("measures iPad angles from portrait: %i", (expected, orientation) => {
    expect(deviceAngle("iPad", orientation)).toBe(expected);
  });

  it("keeps the reported angle on other devices", () => {
    expect(deviceAngle("iPhone", { angle: 90, type: "landscape-primary" })).toBe(90);
    expect(deviceAngle("Android", { angle: 0, type: "landscape-primary" })).toBe(0);
  });
});
