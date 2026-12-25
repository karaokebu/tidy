import { isConnectedLayout, unionBounds, type Placement } from "tiling-puzzle";

import {
  normalize,
  placedOf,
  topsMeet,
  type ArrangeOptions,
  type LayoutTile,
  type Placed,
} from "#/placing.ts";
import { arrangeScattered } from "#/scattered/scattered.ts";

const cellOf = ({ spec }: LayoutTile) => ({
  height: Math.ceil(spec.bodyHeightMm),
  width: Math.ceil(spec.bodyWidthMm),
});

const stackColumns = (tiles: readonly LayoutTile[], count: number): Placed[] => {
  const stagger = Math.min(...tiles.map((tile) => cellOf(tile).height)) / 2;
  const columns = Array.from({ length: count }, (_, i) => ({
    bottom: i % 2 === 1 ? stagger : 0,
    stacked: [] as { tile: LayoutTile; top: number }[],
  }));
  for (const tile of tiles) {
    const [lowest] = columns.toSorted((a, b) => a.bottom - b.bottom);
    lowest.stacked.push({ tile, top: lowest.bottom });
    lowest.bottom += cellOf(tile).height;
  }
  let left = 0;
  return columns.flatMap(({ stacked }) => {
    const width = Math.max(...stacked.map(({ tile }) => cellOf(tile).width));
    const placed = stacked.map(({ tile, top }) =>
      placedOf(
        {
          id: tile.id,
          rotation: 0,
          x: left + cellOf(tile).width / 2,
          y: top + cellOf(tile).height / 2,
        },
        tile.spec,
      ),
    );
    left += width;
    return placed;
  });
};

const isValidBrick = (placed: readonly Placed[], tiles: readonly LayoutTile[]) =>
  placed.every((a, i) => placed.slice(i + 1).every((b) => !topsMeet(a, b))) &&
  isConnectedLayout(
    placed.map((p) => p.placement),
    new Map(tiles.map((t) => [t.id, t.spec])),
  );

const sizeOf = (placed: readonly Placed[]) => {
  const { height, width } = unionBounds(placed.map((p) => p.rect));
  return { area: width * height, side: Math.max(width, height) };
};

export const arrangePacked = (
  tiles: readonly LayoutTile[],
  options: ArrangeOptions,
): Placement[] => {
  const tallestFirst = tiles.toSorted((a, b) => b.spec.bodyHeightMm - a.spec.bodyHeightMm);
  const best = tiles
    .map((_, i) => stackColumns(tallestFirst, i + 1))
    .filter((placed) => isValidBrick(placed, tiles))
    .map((placed) => ({ placed, size: sizeOf(placed) }))
    .toSorted((a, b) => a.size.side - b.size.side || a.size.area - b.size.area)
    .at(0);
  return best ? normalize(best.placed) : arrangeScattered(tiles, options);
};
