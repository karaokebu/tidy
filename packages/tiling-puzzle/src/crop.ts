import {
  fitImage,
  unionBounds,
  viewRect,
  type Placement,
  type Rect,
  type Rotation,
  type TileSpec,
} from "#/geometry.ts";

export type Size = { width: number; height: number };

export type CropTile = { track: string; placement: Placement; spec: TileSpec; resolution: Size };

export type TileCrop = { track: string; rotation: Rotation; source: Rect; output: Size };

const ENCODE_CAP = { long: 1920, short: 1080 } as const;

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

export const fitOutput = (size: Size, limit: Size = size): Size => {
  const landscape = size.width >= size.height;
  const scale = Math.min(
    1,
    limit.width / size.width,
    limit.height / size.height,
    (landscape ? ENCODE_CAP.long : ENCODE_CAP.short) / size.width,
    (landscape ? ENCODE_CAP.short : ENCODE_CAP.long) / size.height,
  );
  return { height: even(size.height * scale), width: even(size.width * scale) };
};

export const planCrops = (source: Size, tiles: readonly CropTile[]): TileCrop[] => {
  if (tiles.length === 0) {
    return [];
  }
  const views = tiles.map((tile) => viewRect(tile.placement, tile.spec));
  const wall = unionBounds(views);
  const cover = fitImage(wall, source, "cover");
  const pxPerMm = source.width / cover.width;
  return tiles.map(({ placement, resolution, track }, index) => {
    const view = views[index];
    const left = Math.max(0, (view.x - cover.x) * pxPerMm);
    const top = Math.max(0, (view.y - cover.y) * pxPerMm);
    const right = Math.min(source.width, (view.x + view.width - cover.x) * pxPerMm);
    const bottom = Math.min(source.height, (view.y + view.height - cover.y) * pxPerMm);
    const crop = { height: bottom - top, width: right - left, x: left, y: top };
    const screen =
      placement.rotation % 180 === 0
        ? resolution
        : { height: resolution.width, width: resolution.height };
    return {
      output: fitOutput(crop, screen),
      rotation: placement.rotation,
      source: crop,
      track,
    };
  });
};
