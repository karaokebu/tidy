import { fitImage, planWall, viewRect, wallRegion, type CropTile } from "tiling-puzzle";
import { describe, expect, it } from "vitest";

import {
  deviceAngle,
  iosViewSize,
  physicalInsets,
  wallRect,
} from "#/pages/puzzle-tile/model/render.ts";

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

describe("wallRect", () => {
  const spec = { bodyHeightMm: 248, bodyWidthMm: 179, viewHeightMm: 228, viewWidthMm: 159 };
  const resolution = { height: 2360, width: 1640 };
  const tiles: CropTile[] = [
    { placement: { id: "a", rotation: 0, x: 90, y: 124 }, resolution, spec },
    { placement: { id: "b", rotation: 180, x: 269, y: 124 }, resolution, spec },
    { placement: { id: "c", rotation: 90, x: 124, y: 338 }, resolution, spec },
  ];

  it("places the whole wall at the same spot for every device", () => {
    for (const { placement } of tiles) {
      const region = wallRegion(tiles, placement.id);
      const wall = region && wallRect(viewRect(placement, spec), region);
      expect(wall?.x).toBeCloseTo(10);
      expect(wall?.y).toBeCloseTo(10);
      expect(wall?.width).toBeCloseTo(338.5);
      expect(wall?.height).toBeCloseTo(407.5);
    }
  });

  it("lines a full video frame up with the part the host cuts for each device", () => {
    const source = { height: 1080, width: 1920 };
    const crops = planWall(source, tiles, { frameRate: 60, maxSide: 3840 })?.tiles ?? [];
    expect(crops).toHaveLength(3);
    for (const [index, { placement }] of tiles.entries()) {
      const region = wallRegion(tiles, placement.id);
      const view = viewRect(placement, spec);
      const frame = region && fitImage(wallRect(view, region), source, "cover");
      const pxPerMm = source.width / (frame?.width ?? 1);
      expect((view.x - (frame?.x ?? 0)) * pxPerMm).toBeCloseTo(crops[index].source.x);
      expect((view.y - (frame?.y ?? 0)) * pxPerMm).toBeCloseTo(crops[index].source.y);
      expect(view.width * pxPerMm).toBeCloseTo(crops[index].source.width);
      expect(view.height * pxPerMm).toBeCloseTo(crops[index].source.height);
    }
  });
});
