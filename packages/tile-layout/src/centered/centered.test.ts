import { fitImage, unionBounds, viewRect, type Placement, type Rect } from "tiling-puzzle";
import { describe, expect, it } from "vitest";

import { generateLayout, type Arrangement } from "#/layout.ts";
import { phone, seeded, tablet, tilesFor } from "#/testing/tiles.ts";

const MEDIA_ASPECT = 16 / 9;

const viewsOf = (placements: readonly Placement[], tabletId?: string) =>
  placements.map((p) => viewRect(p, p.id === tabletId ? tablet : phone));

const faceShare = (views: readonly Rect[]) => {
  const media = fitImage(unionBounds(views), { height: 1, width: MEDIA_ASPECT }, "cover");
  const face = {
    bottom: media.y + 0.55 * media.height,
    left: media.x + 0.33 * media.width,
    right: media.x + 0.67 * media.width,
    top: media.y + 0.15 * media.height,
  };
  const shown = views.reduce(
    (sum, view) =>
      sum +
      Math.max(0, Math.min(view.x + view.width, face.right) - Math.max(view.x, face.left)) *
        Math.max(0, Math.min(view.y + view.height, face.bottom) - Math.max(view.y, face.top)),
    0,
  );
  return shown / ((face.right - face.left) * (face.bottom - face.top));
};

describe("centered layout", () => {
  it.each([3, 4, 6, 8, 10])(
    "keeps the media's center on the largest screen with %i tiles",
    (count) => {
      for (let seed = 1; seed <= 30; seed++) {
        const tiles = tilesFor(count);
        const views = viewsOf(
          generateLayout(tiles, {
            arrangement: "centered",
            mediaAspect: MEDIA_ASPECT,
            random: seeded(seed),
          }),
          tiles[0].id,
        );
        const wall = unionBounds(views);
        const [center] = views;
        expect(Math.abs(wall.x + wall.width / 2 - (center.x + center.width / 2))).toBeLessThan(
          center.width / 2,
        );
        expect(Math.abs(wall.y + wall.height / 2 - (center.y + center.height / 2))).toBeLessThan(
          center.height / 2,
        );
      }
    },
  );

  it.each([3, 4, 6, 8, 10])(
    "keeps the media's center on one screen with %i phones of the same size",
    (count) => {
      for (let seed = 1; seed <= 30; seed++) {
        const views = viewsOf(
          generateLayout(tilesFor(count + 1).slice(1), {
            arrangement: "centered",
            mediaAspect: MEDIA_ASPECT,
            random: seeded(seed),
          }),
        );
        const wall = unionBounds(views);
        const middle = { x: wall.x + wall.width / 2, y: wall.y + wall.height / 2 };
        expect(
          views.some(
            (view) =>
              middle.x > view.x &&
              middle.x < view.x + view.width &&
              middle.y > view.y &&
              middle.y < view.y + view.height,
          ),
        ).toBe(true);
      }
    },
  );

  it("shows more of the area where faces appear than a scattered layout", () => {
    const tiles = tilesFor(7).slice(1);
    const meanFaceShare = (arrangement: Arrangement) => {
      const shares = Array.from({ length: 40 }, (_, seed) => {
        const layout = generateLayout(tiles, {
          arrangement,
          mediaAspect: MEDIA_ASPECT,
          random: seeded(seed + 1),
        });
        return faceShare(viewsOf(layout));
      });
      return shares.reduce((sum, share) => sum + share, 0) / shares.length;
    };
    expect(meanFaceShare("centered")).toBeGreaterThan(meanFaceShare("scattered") + 0.15);
  });

  it("places the same tiles differently from one draw to the next", () => {
    const tiles = tilesFor(7).slice(1);
    const layouts = new Set(
      Array.from({ length: 20 }, (_, seed) =>
        JSON.stringify(
          generateLayout(tiles, {
            arrangement: "centered",
            mediaAspect: MEDIA_ASPECT,
            random: seeded(seed + 1),
          }).toSorted((a, b) => a.id.localeCompare(b.id)),
        ),
      ),
    );
    expect(layouts.size).toBe(20);
  });
});
