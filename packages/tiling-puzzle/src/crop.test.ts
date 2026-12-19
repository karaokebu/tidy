import { describe, expect, it } from "vitest";

import { fitOutput, planCrops } from "#/crop.ts";

const spec = { bodyHeightMm: 150, bodyWidthMm: 70, viewHeightMm: 140, viewWidthMm: 60 };
const phone = { height: 2532, width: 1170 };

const sideBySide = [
  { placement: { id: "a", rotation: 0, x: 35, y: 75 }, resolution: phone, spec, track: "tile/a" },
  { placement: { id: "b", rotation: 0, x: 105, y: 75 }, resolution: phone, spec, track: "tile/b" },
] as const;

describe("fitOutput", () => {
  it("keeps small sources at their own size, rounded down to even pixels", () => {
    expect(fitOutput({ height: 541, width: 641 })).toEqual({ height: 540, width: 640 });
  });

  it("caps landscape sources at 1920 × 1080", () => {
    expect(fitOutput({ height: 2160, width: 3840 })).toEqual({ height: 1080, width: 1920 });
  });

  it("caps portrait sources at 1080 × 1920 and keeps the aspect ratio", () => {
    expect(fitOutput({ height: 2400, width: 1200 })).toEqual({ height: 1920, width: 960 });
  });

  it("does not go above the limit it is given", () => {
    expect(fitOutput({ height: 600, width: 1400 }, { height: 300, width: 600 })).toEqual({
      height: 256,
      width: 600,
    });
  });
});

describe("planCrops", () => {
  it("maps each screen to the source pixels under it, leaving the bezel out", () => {
    const [a, b] = planCrops({ height: 1400, width: 1300 }, sideBySide);
    expect(a.source).toEqual({ height: 1400, width: 600, x: 0, y: 0 });
    expect(b.source).toEqual({ height: 1400, width: 600, x: 700, y: 0 });
    expect(a.output).toEqual({ height: 1400, width: 600 });
  });

  it("covers the wall and cuts the overflow evenly on both sides", () => {
    const [a, b] = planCrops({ height: 1080, width: 1920 }, sideBySide);
    expect(a.source.height).toBeCloseTo(1080);
    expect(a.source.width).toBeCloseTo(b.source.width);
    expect(a.source.x + b.source.x + b.source.width).toBeCloseTo(1920);
  });

  it("crops a rotated screen by its bounding box and limits it to the screen pixels", () => {
    const [tile] = planCrops({ height: 600, width: 1400 }, [
      {
        placement: { id: "r", rotation: 90, x: 75, y: 35 },
        resolution: { height: 600, width: 300 },
        spec,
        track: "tile/r",
      },
    ]);
    expect(tile.rotation).toBe(90);
    expect(tile.track).toBe("tile/r");
    expect(tile.source).toEqual({ height: 600, width: 1400, x: 0, y: 0 });
    expect(tile.output).toEqual({ height: 256, width: 600 });
  });

  it("returns no crops without tiles", () => {
    expect(planCrops({ height: 1080, width: 1920 }, [])).toEqual([]);
  });
});
