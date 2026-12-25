import { bodyRect, unionBounds } from "tiling-puzzle";
import { expect, it } from "vitest";

import { generateLayout } from "#/layout.ts";
import { phone, seeded, tilesFor } from "#/testing/tiles.ts";

it("turns every tile the same way", () => {
  for (const count of [2, 6, 10]) {
    for (let seed = 1; seed <= 5; seed++) {
      const placements = generateLayout(tilesFor(count), {
        arrangement: "packed",
        mediaAspect: 1,
        random: seeded(seed),
      });
      expect(new Set(placements.map((p) => p.rotation)).size).toBe(1);
    }
  }
});

it("picks the column count that keeps the group closest to a square", () => {
  for (let seed = 1; seed <= 5; seed++) {
    const bounds = unionBounds(
      generateLayout(tilesFor(5).slice(1), {
        arrangement: "packed",
        mediaAspect: 1,
        random: seeded(seed),
      }).map((p) => bodyRect(p, phone)),
    );
    expect(Math.max(bounds.width, bounds.height)).toBeLessThanOrEqual(290);
  }
});
