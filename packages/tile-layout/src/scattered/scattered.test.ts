import { bodyRect, unionBounds } from "tiling-puzzle";
import { expect, it } from "vitest";

import { generateLayout } from "#/layout.ts";
import { phone, seeded, tilesFor } from "#/testing/tiles.ts";

it("scatters the tiles wider than the packed square", () => {
  const sides = [1, 2, 3, 4, 5].map((seed) => {
    const bounds = unionBounds(
      generateLayout(tilesFor(5).slice(1), {
        arrangement: "scattered",
        mediaAspect: 1,
        random: seeded(seed),
      }).map((p) => bodyRect(p, phone)),
    );
    return Math.max(bounds.width, bounds.height);
  });
  expect(Math.max(...sides)).toBeGreaterThan(220);
});
