import { describe, expect, it } from "vitest";

import { planWall, wallEncodings, wallRegion } from "#/crop.ts";

const spec = { bodyHeightMm: 150, bodyWidthMm: 70, viewHeightMm: 140, viewWidthMm: 60 };
const phone = { height: 2532, width: 1170 };

const sideBySide = [
  { placement: { id: "a", rotation: 0, x: 35, y: 75 }, resolution: phone, spec },
  { placement: { id: "b", rotation: 0, x: 105, y: 75 }, resolution: phone, spec },
] as const;

const limits = { frameRate: 60, maxSide: 3840 };

describe("wallEncodings", () => {
  it("keeps a wall that fits 1080p at its own size and the full frame rate, High profile first", () => {
    const size = { height: 540, width: 640 };
    expect(wallEncodings({ height: 541, width: 641 }, limits, false)).toEqual([
      { bitrateScale: 0.85, codec: "avc1.64002a", frameRate: 60, size },
      { bitrateScale: 1, codec: "avc1.42e02a", frameRate: 60, size },
    ]);
    expect(wallEncodings({ height: 1920, width: 1080 }, limits, false)).toHaveLength(2);
  });

  it("offers a larger wall at up to 4K and 30 fps first, then at 1080p and 60 fps", () => {
    expect(
      wallEncodings({ height: 2160, width: 3840 }, limits, false).map((e) => [
        e.codec,
        e.frameRate,
        e.size,
      ]),
    ).toEqual([
      ["avc1.640033", 30, { height: 2160, width: 3840 }],
      ["avc1.42e033", 30, { height: 2160, width: 3840 }],
      ["avc1.64002a", 60, { height: 1080, width: 1920 }],
      ["avc1.42e02a", 60, { height: 1080, width: 1920 }],
    ]);
  });

  it("limits a long wall by its longer side and by its pixel count", () => {
    const [large, , small] = wallEncodings({ height: 1000, width: 8000 }, limits, false);
    expect(large.size).toEqual({ height: 480, width: 3840 });
    expect(small.size).toEqual({ height: 240, width: 1920 });
    const [square] = wallEncodings({ height: 4000, width: 4000 }, limits, false);
    expect(square.size.width * square.size.height).toBeLessThanOrEqual(3840 * 2160);
    expect(square.size.width).toBe(square.size.height);
  });

  it("shrinks only the walls that are larger than the given side", () => {
    const small = { frameRate: 60, maxSide: 2560 };
    expect(
      wallEncodings({ height: 2160, width: 3840 }, small, false).map((e) => [e.frameRate, e.size]),
    ).toEqual([
      [30, { height: 1440, width: 2560 }],
      [30, { height: 1440, width: 2560 }],
      [60, { height: 1080, width: 1920 }],
      [60, { height: 1080, width: 1920 }],
    ]);
    const [tall] = wallEncodings({ height: 2160, width: 2004 }, small, false);
    expect(tall.size.width * tall.size.height).toBeLessThanOrEqual(2560 * 1440);
    expect(tall.size.height).toBeGreaterThan(1440);
    const hd = { height: 1080, width: 1920 };
    expect(wallEncodings(hd, small, false)).toEqual(wallEncodings(hd, limits, false));
  });

  it("offers HEVC before H.264 at each size only when asked to", () => {
    expect(wallEncodings({ height: 2160, width: 3840 }, limits, true).map((e) => e.codec)).toEqual([
      "hvc1.1.6.L153.B0",
      "avc1.640033",
      "avc1.42e033",
      "hvc1.1.6.L123.B0",
      "avc1.64002a",
      "avc1.42e02a",
    ]);
  });

  it("never raises the frame rate of the source", () => {
    expect(
      wallEncodings({ height: 2160, width: 3840 }, { ...limits, frameRate: 5 }, false).map(
        (e) => e.frameRate,
      ),
    ).toEqual([5, 5, 5, 5]);
  });
});

describe("planWall", () => {
  it("cuts the wall out of the source and maps each screen to the pixels under it", () => {
    const wall = planWall({ height: 1400, width: 1300 }, sideBySide, limits);
    expect(wall?.source).toEqual({ height: 1400, width: 1300, x: 0, y: 0 });
    expect(wall?.tiles).toEqual([
      { id: "a", rotation: 0, source: { height: 1400, width: 600, x: 0, y: 0 } },
      { id: "b", rotation: 0, source: { height: 1400, width: 600, x: 700, y: 0 } },
    ]);
    expect(wall?.encodings.map((e) => [e.codec, e.size])).toEqual([
      ["avc1.64002a", { height: 1400, width: 1300 }],
      ["avc1.42e02a", { height: 1400, width: 1300 }],
    ]);
  });

  it("uses HEVC only when every screen on the wall can decode it", () => {
    const [a, b] = sideBySide;
    const source = { height: 1400, width: 1300 };
    const first = (tiles: Parameters<typeof planWall>[1]) =>
      planWall(source, tiles, limits)?.encodings[0].codec;
    expect(
      first([
        { ...a, hevc: true },
        { ...b, hevc: true },
      ]),
    ).toBe("hvc1.1.6.L123.B0");
    expect(first([{ ...a, hevc: true }, b])).toBe("avc1.64002a");
  });

  it("covers the wall and cuts the overflow evenly on both sides", () => {
    const wall = planWall({ height: 1080, width: 1920 }, sideBySide, limits);
    expect(wall?.source.height).toBeCloseTo(1080);
    expect(wall?.source.width).toBeCloseTo((1080 * 130) / 140);
    expect((wall?.source.x ?? 0) * 2 + (wall?.source.width ?? 0)).toBeCloseTo(1920);
    expect(wall?.tiles[0].source.x).toBeCloseTo(wall?.source.x ?? 0);
  });

  it("does not send more pixels than the sharpest screen can show", () => {
    const wall = planWall(
      { height: 600, width: 1400 },
      [
        {
          placement: { id: "r", rotation: 90, x: 75, y: 35 },
          resolution: { height: 600, width: 300 },
          spec,
        },
      ],
      limits,
    );
    expect(wall?.tiles).toEqual([
      { id: "r", rotation: 90, source: { height: 600, width: 1400, x: 0, y: 0 } },
    ]);
    expect(wall?.encodings.map((e) => e.size)).toEqual([
      { height: 256, width: 600 },
      { height: 256, width: 600 },
    ]);
  });

  it("plans up to 4K for a 4K source on screens that can show it", () => {
    const wall = planWall({ height: 2160, width: 3840 }, sideBySide, limits);
    expect(wall?.encodings.map((e) => e.frameRate)).toEqual([30, 30, 60, 60]);
    expect(wall?.encodings[0].size).toEqual({ height: 2160, width: 2004 });
  });

  it("plans nothing without tiles", () => {
    expect(planWall({ height: 1080, width: 1920 }, [], limits)).toBeNull();
  });
});

describe("wallRegion", () => {
  it("gives each screen its share of the wall, whatever the source is", () => {
    const a = wallRegion(sideBySide, "a");
    const b = wallRegion(sideBySide, "b");
    expect(a).toEqual({ height: 1, width: 60 / 130, x: 0, y: 0 });
    expect(b?.x).toBeCloseTo(70 / 130);
    expect((b?.x ?? 0) + (b?.width ?? 0)).toBeCloseTo(1);
  });

  it("matches the part of the encoded wall that the publisher cut for the screen", () => {
    const wall = planWall({ height: 1080, width: 1920 }, sideBySide, limits);
    const region = wallRegion(sideBySide, "b");
    const crop = wall?.tiles[1].source;
    expect(((crop?.x ?? 0) - (wall?.source.x ?? 0)) / (wall?.source.width ?? 1)).toBeCloseTo(
      region?.x ?? -1,
    );
    expect((crop?.width ?? 0) / (wall?.source.width ?? 1)).toBeCloseTo(region?.width ?? -1);
  });

  it("uses the bounding box of a rotated screen", () => {
    const tiles = [
      sideBySide[0],
      { placement: { id: "r", rotation: 90, x: 140, y: 35 }, resolution: phone, spec },
    ] as const;
    const region = wallRegion(tiles, "r");
    expect(region?.width).toBeCloseTo(140 / 205);
    expect(region?.height).toBeCloseTo(60 / 140);
  });

  it("keeps a screen as tall as the wall within the frame despite rounding", () => {
    const tall = { bodyHeightMm: 500, bodyWidthMm: 300, viewHeightMm: 400.3, viewWidthMm: 290 };
    const tiles = [
      { placement: { id: "a", rotation: 0, x: 150, y: 250 }, resolution: phone, spec: tall },
      { placement: { id: "b", rotation: 0, x: 450, y: 250 }, resolution: phone, spec: tall },
    ] as const;
    for (const id of ["a", "b"]) {
      const region = wallRegion(tiles, id);
      expect(Math.max(region?.height ?? 2, region?.width ?? 2)).toBeLessThanOrEqual(1);
    }
  });

  it("has no region for a screen that is not on the wall", () => {
    expect(wallRegion(sideBySide, "z")).toBeNull();
  });
});
