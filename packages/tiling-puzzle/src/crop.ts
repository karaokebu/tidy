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

const ENCODE_CAP = { long: 1920, pixelsPerSecond: 1920 * 1080 * 2 * 30, short: 1080 } as const;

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

export const planCrops = (
  source: Size,
  tiles: readonly CropTile[],
  frameRate: number,
): TileCrop[] => {
  if (tiles.length === 0) {
    return [];
  }
  const views = tiles.map((tile) => viewRect(tile.placement, tile.spec));
  const wall = unionBounds(views);
  const cover = fitImage(wall, source, "cover");
  const pxPerMm = source.width / cover.width;
  const crops = views.map((view) => {
    const left = Math.max(0, (view.x - cover.x) * pxPerMm);
    const top = Math.max(0, (view.y - cover.y) * pxPerMm);
    const right = Math.min(source.width, (view.x + view.width - cover.x) * pxPerMm);
    const bottom = Math.min(source.height, (view.y + view.height - cover.y) * pxPerMm);
    return { height: bottom - top, width: right - left, x: left, y: top };
  });
  const outputs = tiles.map(({ placement, resolution }, index) =>
    fitOutput(
      crops[index],
      placement.rotation % 180 === 0
        ? resolution
        : { height: resolution.width, width: resolution.height },
    ),
  );
  const pixels = outputs.reduce((sum, { width, height }) => sum + width * height, 0);
  const shrink = Math.min(1, Math.sqrt(ENCODE_CAP.pixelsPerSecond / frameRate / pixels));
  return tiles.map(({ placement, track }, index) => {
    const { width, height } = outputs[index];
    return {
      output:
        shrink < 1
          ? { height: even(height * shrink), width: even(width * shrink) }
          : outputs[index],
      rotation: placement.rotation,
      source: crops[index],
      track,
    };
  });
};
