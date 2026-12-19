import { arrangeCentered } from "#/centered/centered.ts";
import { arrangePacked } from "#/packed/packed.ts";
import {
  normalize,
  placedFrom,
  placeTiles,
  turnToMedia,
  type ArrangeOptions,
  type LayoutTile,
} from "#/placing.ts";
import { arrangeScattered } from "#/scattered/scattered.ts";

import type { Placement, TileSpec } from "tiling-puzzle";

export const ARRANGEMENTS = ["packed", "scattered", "centered"] as const;

export type Arrangement = (typeof ARRANGEMENTS)[number];

export const generateLayout = (
  tiles: readonly LayoutTile[],
  { arrangement, mediaAspect, random }: ArrangeOptions & { arrangement: Arrangement },
): Placement[] => {
  const shuffled = tiles.toSorted(() => random() - 0.5);
  const upright = {
    centered: arrangeCentered,
    packed: arrangePacked,
    scattered: arrangeScattered,
  }[arrangement](shuffled, { mediaAspect, random });
  return turnToMedia(upright, new Map(tiles.map((t) => [t.id, t.spec])), mediaAspect);
};

export const extendLayout = (
  { placements, specs }: { placements: readonly Placement[]; specs: ReadonlyMap<string, TileSpec> },
  tile: LayoutTile,
  random: () => number,
): Placement[] => placeTiles(placedFrom(placements, specs), [tile], { random });

export const shrinkLayout = (
  placements: readonly Placement[],
  specs: ReadonlyMap<string, TileSpec>,
  removedId: string,
): Placement[] =>
  normalize(
    placedFrom(
      placements.filter((p) => p.id !== removedId),
      specs,
    ),
  );
