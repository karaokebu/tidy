import { placeTiles, type ArrangeOptions, type LayoutTile } from "#/placing.ts";

import type { Placement } from "tiling-puzzle";

export const arrangeScattered = (
  tiles: readonly LayoutTile[],
  { random }: ArrangeOptions,
): Placement[] => placeTiles([], tiles, { random });
