import { bodyRect, isConnectedLayout, rectsOverlap, unionBounds, viewRect } from "tiling-puzzle";
import { describe, expect, it } from "vitest";

import { ARRANGEMENTS, extendLayout, generateLayout, shrinkLayout } from "#/layout.ts";
import { placedOf, topsMeet } from "#/placing.ts";
import { phone, seeded, tilesFor } from "#/testing/tiles.ts";

describe("generateLayout", () => {
  it.each(
    ARRANGEMENTS.flatMap((arrangement) =>
      [2, 3, 6, 10, 32].map((count) => ({ arrangement, count })),
    ),
  )(
    "places $count $arrangement tiles as one connected group without overlaps",
    ({ arrangement, count }) => {
      for (let seed = 1; seed <= 5; seed++) {
        const tiles = tilesFor(count);
        const specs = new Map(tiles.map((t) => [t.id, t.spec]));
        const placements = generateLayout(tiles, {
          arrangement,
          mediaAspect: 1,
          random: seeded(seed),
        });
        expect(placements).toHaveLength(count);
        const rects = placements.map((p) => bodyRect(p, specs.get(p.id) ?? phone));
        for (const [i, a] of rects.entries()) {
          for (const b of rects.slice(i + 1)) {
            expect(rectsOverlap(a, b)).toBe(false);
          }
          expect(a.x).toBeGreaterThanOrEqual(-0.5);
          expect(a.y).toBeGreaterThanOrEqual(-0.5);
        }
        expect(isConnectedLayout(placements, specs)).toBe(true);
        expect(
          placements.every((p) => Number.isInteger(p.x * 2) && Number.isInteger(p.y * 2)),
        ).toBe(true);
      }
    },
  );

  it.each(ARRANGEMENTS)("never lets two tops meet in a %s layout", (arrangement) => {
    for (let seed = 1; seed <= 5; seed++) {
      const tiles = tilesFor(8);
      const specs = new Map(tiles.map((t) => [t.id, t.spec]));
      const placed = generateLayout(tiles, {
        arrangement,
        mediaAspect: 1,
        random: seeded(seed),
      }).map((p) => placedOf(p, specs.get(p.id) ?? phone));
      for (const [i, a] of placed.entries()) {
        for (const b of placed.slice(i + 1)) {
          expect(topsMeet(a, b)).toBe(false);
        }
      }
    }
  });

  it.each(
    ARRANGEMENTS.flatMap(
      (arrangement) =>
        [
          { arrangement, long: "width", mediaAspect: 16 / 9, short: "height" },
          { arrangement, long: "height", mediaAspect: 9 / 16, short: "width" },
        ] as const,
    ),
  )(
    "turns the whole $arrangement group so its $long follows the media's longer side",
    ({ arrangement, long, mediaAspect, short }) => {
      for (let seed = 1; seed <= 5; seed++) {
        const tiles = tilesFor(4);
        const specs = new Map(tiles.map((t) => [t.id, t.spec]));
        const bounds = unionBounds(
          generateLayout(tiles, { arrangement, mediaAspect, random: seeded(seed) }).map((p) =>
            viewRect(p, specs.get(p.id) ?? phone),
          ),
        );
        expect(bounds[long]).toBeGreaterThanOrEqual(bounds[short]);
      }
    },
  );
});

describe("extendLayout and shrinkLayout", () => {
  it("adds a tile next to the existing ones without moving them apart", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const tiles = tilesFor(4);
      const specs = new Map(tiles.map((t) => [t.id, t.spec]));
      const before = generateLayout(tiles.slice(0, 3), {
        arrangement: "packed",
        mediaAspect: 1,
        random: seeded(seed),
      });
      const after = extendLayout({ placements: before, specs }, tiles[3], seeded(seed + 100));
      expect(after).toHaveLength(4);
      expect(isConnectedLayout(after, specs)).toBe(true);
      const [a, b] = before;
      const movedA = after.find((p) => p.id === a.id);
      const movedB = after.find((p) => p.id === b.id);
      expect((movedA?.x ?? 0) - (movedB?.x ?? 0)).toBe(a.x - b.x);
      expect((movedA?.y ?? 0) - (movedB?.y ?? 0)).toBe(a.y - b.y);
      expect(movedA?.rotation).toBe(a.rotation);
    }
  });

  it("removes a tile and reports whether the rest is still one group", () => {
    const aligned = [0, 1, 2].map((i) => ({
      id: tilesFor(4)[i + 1].id,
      rotation: 0 as const,
      x: 72 * i,
      y: 0,
    }));
    const specs = new Map(aligned.map((p) => [p.id, { ...phone, bodyWidthMm: 72 }]));
    expect(isConnectedLayout(aligned, specs)).toBe(true);
    expect(isConnectedLayout(shrinkLayout(aligned, specs, aligned[2].id), specs)).toBe(true);
    const withoutMiddle = shrinkLayout(aligned, specs, aligned[1].id);
    expect(withoutMiddle).toHaveLength(2);
    expect(isConnectedLayout(withoutMiddle, specs)).toBe(false);
  });
});

describe("generateLayout with the smallest tiles a room accepts", () => {
  it.each(ARRANGEMENTS)("places two 10 mm tiles as %s", (arrangement) => {
    const spec = { bodyHeightMm: 10, bodyWidthMm: 10, viewHeightMm: 10, viewWidthMm: 10 };
    const tiles = tilesFor(2).map(({ id }) => ({ id, spec }));
    for (let seed = 1; seed <= 20; seed++) {
      expect(
        generateLayout(tiles, { arrangement, mediaAspect: 1.6, random: seeded(seed) }),
      ).toHaveLength(2);
    }
  });
});
