import { bodyRect, unionBounds } from "tiling-puzzle";
import { expect, it } from "vitest";

import { generateLayout } from "#/layout.ts";
import { phone, seeded, tilesFor } from "#/testing/tiles.ts";

it("packs the tiles into the smallest square it can find", () => {
  for (let seed = 1; seed <= 5; seed++) {
    const bounds = unionBounds(
      generateLayout(tilesFor(5).slice(1), {
        arrangement: "packed",
        mediaAspect: 1,
        random: seeded(seed),
      }).map((p) => bodyRect(p, phone)),
    );
    expect(Math.max(bounds.width, bounds.height)).toBeLessThanOrEqual(220);
  }
});
