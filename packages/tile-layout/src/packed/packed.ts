import { ROTATIONS, type Placement } from "tiling-puzzle";

import { packRects } from "#/packed/packing.ts";
import {
  normalize,
  placedOf,
  topsMeet,
  type ArrangeOptions,
  type LayoutTile,
  type Placed,
} from "#/placing.ts";
import { arrangeScattered } from "#/scattered/scattered.ts";

const FLIP_SEARCH_STEPS = 20_000;

const chooseFacings = (
  facings: readonly (readonly [Placed, Placed])[],
  random: () => number,
): Placed[] | null => {
  const rowByRow = facings
    .toSorted(([a], [b]) => a.rect.y - b.rect.y || a.rect.x - b.rect.x)
    .map(([up, down]) => (random() < 0.5 ? [up, down] : [down, up]));
  const tried: number[] = [];
  const chosen: Placed[] = [];
  for (let step = 0; chosen.length < rowByRow.length; step++) {
    const depth = chosen.length;
    const attempt = tried[depth] ?? 0;
    if (step >= FLIP_SEARCH_STEPS || (attempt === 2 && depth === 0)) {
      return null;
    }
    if (attempt === 2) {
      tried.length = depth;
      chosen.pop();
    } else {
      tried[depth] = attempt + 1;
      const candidate = rowByRow[depth][attempt];
      if (chosen.every((other) => !topsMeet(other, candidate))) {
        chosen.push(candidate);
      }
    }
  }
  return chosen;
};

export const arrangePacked = (
  tiles: readonly LayoutTile[],
  options: ArrangeOptions,
): Placement[] => {
  const cells = tiles.map(({ spec }) => ({
    height: Math.ceil(spec.bodyHeightMm),
    width: Math.ceil(spec.bodyWidthMm),
  }));
  const { rects } = packRects(cells);
  const chosen = chooseFacings(
    tiles.map(({ id, spec }, i) => {
      const { rotation, x, y } = rects[i];
      const { height, width } = cells[i];
      const facing = (flipped: 0 | 1) =>
        placedOf(
          {
            id,
            rotation: ROTATIONS[rotation / 90 + flipped * 2],
            x: x + (rotation === 90 ? height : width) / 2,
            y: y + (rotation === 90 ? width : height) / 2,
          },
          spec,
        );
      return [facing(0), facing(1)] as const;
    }),
    options.random,
  );
  return chosen ? normalize(chosen) : arrangeScattered(tiles, options);
};
