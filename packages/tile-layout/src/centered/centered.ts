import { fitImage, unionBounds, type Placement, type Rect, type TileSpec } from "tiling-puzzle";

import {
  placedFrom,
  placeTiles,
  turnToMedia,
  type ArrangeOptions,
  type LayoutTile,
  type Placed,
} from "#/placing.ts";

const CENTERED = {
  choices: 8,
  faceWeight: 3,
  faceZone: { bottom: 0.55, left: 0.33, right: 0.67, top: 0.15 },
  retries: 30,
  spreadWeight: 0.25,
} as const;

const sharedArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

const offCenter = (wall: Rect, { placement, view }: Placed) =>
  Math.max(
    Math.abs(wall.x + wall.width / 2 - placement.x) / (view.width / 2),
    Math.abs(wall.y + wall.height / 2 - placement.y) / (view.height / 2),
  );

const hiddenFaceShare = (views: readonly Rect[], wall: Rect, mediaAspect: number) => {
  const media = fitImage(wall, { height: 1, width: mediaAspect }, "cover");
  const { bottom, left, right, top } = CENTERED.faceZone;
  const face = {
    height: (bottom - top) * media.height,
    width: (right - left) * media.width,
    x: media.x + left * media.width,
    y: media.y + top * media.height,
  };
  const shown = views.reduce((sum, view) => sum + sharedArea(view, face), 0);
  return 1 - shown / (face.width * face.height);
};

const isCentered = (
  layout: Placement[],
  specs: ReadonlyMap<string, TileSpec>,
  mediaAspect: number,
) => {
  const placed = placedFrom(layout, specs);
  const wall = unionBounds(placed.map((p) => p.view));
  return offCenter(wall, placed[0]) < 1 && turnToMedia(layout, specs, mediaAspect) === layout;
};

export const arrangeCentered = (
  tiles: readonly LayoutTile[],
  { mediaAspect, random }: ArrangeOptions,
): Placement[] => {
  const specs = new Map(tiles.map((t) => [t.id, t.spec]));
  const largestFirst = tiles.toSorted(
    (a, b) => b.spec.viewWidthMm * b.spec.viewHeightMm - a.spec.viewWidthMm * a.spec.viewHeightMm,
  );
  const arrange = () =>
    placeTiles([], largestFirst, {
      choices: CENTERED.choices,
      cost: (candidate, placed) => {
        const center = placed.at(0);
        if (!center) {
          return 0;
        }
        const views = [...placed, candidate].map((p) => p.view);
        const wall = unionBounds(views);
        return (
          offCenter(wall, center) +
          (CENTERED.spreadWeight *
            Math.hypot(
              candidate.placement.x - center.placement.x,
              candidate.placement.y - center.placement.y,
            )) /
            ((center.view.width + center.view.height) / 2) +
          CENTERED.faceWeight * hiddenFaceShare(views, wall, mediaAspect)
        );
      },
      random,
    });
  let layout = arrange();
  for (
    let retry = 0;
    retry < CENTERED.retries && !isCentered(layout, specs, mediaAspect);
    retry++
  ) {
    layout = arrange();
  }
  return layout;
};
