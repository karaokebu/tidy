import { ROTATIONS, type Placement } from "tiling-puzzle";

import { packRects } from "#/packed/packing.ts";
import { normalize, placedOf, topsMeet, type ArrangeOptions, type LayoutTile } from "#/placing.ts";
import { arrangeScattered } from "#/scattered/scattered.ts";

export const arrangePacked = (
  tiles: readonly LayoutTile[],
  options: ArrangeOptions,
): Placement[] => {
  const cells = tiles.map(({ spec }) => ({
    height: Math.ceil(spec.bodyHeightMm),
    width: Math.ceil(spec.bodyWidthMm),
  }));
  const { rects } = packRects(cells);
  const combinations = 2 ** tiles.length;
  const first = Math.floor(options.random() * combinations);
  for (let step = 0; step < combinations; step++) {
    const flips = (first + step) % combinations;
    const placed = tiles.map(({ id, spec }, i) => {
      const { rotation, x, y } = rects[i];
      const { height, width } = cells[i];
      return placedOf(
        {
          id,
          rotation: ROTATIONS[rotation / 90 + (Math.floor(flips / 2 ** i) % 2) * 2],
          x: x + (rotation === 90 ? height : width) / 2,
          y: y + (rotation === 90 ? width : height) / 2,
        },
        spec,
      );
    });
    if (placed.every((a, i) => placed.slice(i + 1).every((b) => !topsMeet(a, b)))) {
      return normalize(placed);
    }
  }
  return arrangeScattered(tiles, options);
};
