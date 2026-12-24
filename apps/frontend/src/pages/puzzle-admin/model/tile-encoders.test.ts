import { describe, expect, it } from "vitest";

import { alignCrop } from "#/pages/puzzle-admin/model/tile-encoders.ts";

const source = { height: 2160, width: 3840 };

describe("alignCrop", () => {
  it("snaps every edge to the nearest even pixel", () => {
    expect(alignCrop({ height: 1079.4, width: 607.2, x: 100.7, y: 3.2 }, source)).toEqual({
      height: 1078,
      width: 608,
      x: 100,
      y: 4,
    });
  });

  it("keeps a shared edge of two neighbouring crops on the same pixel", () => {
    const left = alignCrop({ height: 900, width: 811.3, x: 400.4, y: 0 }, source);
    const right = alignCrop({ height: 900, width: 700.9, x: 1211.7, y: 0 }, source);
    expect(left.x + left.width).toBe(right.x);
  });

  it("stays inside a source with odd dimensions", () => {
    expect(
      alignCrop({ height: 719, width: 1279, x: 0, y: 0 }, { height: 719, width: 1279 }),
    ).toEqual({ height: 718, width: 1278, x: 0, y: 0 });
  });

  it("never returns an empty crop", () => {
    expect(alignCrop({ height: 0.4, width: 0.4, x: 3839.8, y: 2159.9 }, source)).toEqual({
      height: 2,
      width: 2,
      x: 3838,
      y: 2158,
    });
  });
});
