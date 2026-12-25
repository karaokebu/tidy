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

export type CropTile = { placement: Placement; spec: TileSpec; resolution: Size; hevc?: boolean };

export type TileCrop = { id: string; rotation: Rotation; source: Rect };

export type WallEncoding = { bitrateScale: number; codec: string; frameRate: number; size: Size };

export type WallCrop = { source: Rect; encodings: WallEncoding[]; tiles: TileCrop[] };

export type WallView = { aspect: number; region: Rect };

const WALL_TIERS = [
  {
    codecs: [
      { bitrateScale: 0.65, codec: "hvc1.1.6.L153.B0" },
      { bitrateScale: 0.85, codec: "avc1.640033" },
      { bitrateScale: 1, codec: "avc1.42e033" },
    ],
    frameRate: 30,
    pixels: 3840 * 2160,
    side: 3840,
  },
  {
    codecs: [
      { bitrateScale: 0.65, codec: "hvc1.1.6.L123.B0" },
      { bitrateScale: 0.85, codec: "avc1.64002a" },
      { bitrateScale: 1, codec: "avc1.42e02a" },
    ],
    frameRate: 60,
    pixels: 1920 * 1080,
    side: 1920,
  },
] as const;

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

export const wallEncodings = (size: Size, frameRate: number, hevc: boolean): WallEncoding[] => {
  const [large, small] = WALL_TIERS.map((tier) => {
    const scale = Math.min(
      1,
      tier.side / size.width,
      tier.side / size.height,
      Math.sqrt(tier.pixels / (size.width * size.height)),
    );
    return {
      encodings: tier.codecs
        .filter(({ codec }) => hevc || !codec.startsWith("hvc1"))
        .map(({ bitrateScale, codec }) => ({
          bitrateScale,
          codec,
          frameRate: Math.min(frameRate, tier.frameRate),
          size: { height: even(size.height * scale), width: even(size.width * scale) },
        })),
      scale,
    };
  });
  return small.scale === 1 ? small.encodings : [...large.encodings, ...small.encodings];
};

export const planWall = (
  source: Size,
  tiles: readonly CropTile[],
  frameRate: number,
): WallCrop | null => {
  if (tiles.length === 0) {
    return null;
  }
  const views = tiles.map((tile) => viewRect(tile.placement, tile.spec));
  const wall = unionBounds(views);
  const cover = fitImage(wall, source, "cover");
  const pxPerMm = source.width / cover.width;
  const toSource = (rect: Rect): Rect => {
    const left = Math.max(0, (rect.x - cover.x) * pxPerMm);
    const top = Math.max(0, (rect.y - cover.y) * pxPerMm);
    const right = Math.min(source.width, (rect.x + rect.width - cover.x) * pxPerMm);
    const bottom = Math.min(source.height, (rect.y + rect.height - cover.y) * pxPerMm);
    return { height: bottom - top, width: right - left, x: left, y: top };
  };
  const crops = views.map((view) => toSource(view));
  const sharpest = Math.max(
    ...tiles.map(({ placement, resolution }, index) => {
      const sideways = placement.rotation % 180 !== 0;
      return Math.min(
        (sideways ? resolution.height : resolution.width) / crops[index].width,
        (sideways ? resolution.width : resolution.height) / crops[index].height,
      );
    }),
  );
  const scale = Math.min(1, sharpest);
  const wallSource = toSource(wall);
  return {
    encodings: wallEncodings(
      { height: wallSource.height * scale, width: wallSource.width * scale },
      frameRate,
      tiles.every((tile) => tile.hevc === true),
    ),
    source: wallSource,
    tiles: tiles.map(({ placement }, index) => ({
      id: placement.id,
      rotation: placement.rotation,
      source: crops[index],
    })),
  };
};

export const wallView = (tiles: readonly CropTile[], id: string): WallView | null => {
  const own = tiles.find((tile) => tile.placement.id === id);
  if (!own) {
    return null;
  }
  const wall = unionBounds(tiles.map((tile) => viewRect(tile.placement, tile.spec)));
  const view = viewRect(own.placement, own.spec);
  return {
    aspect: wall.width / wall.height,
    region: {
      height: view.height / wall.height,
      width: view.width / wall.width,
      x: (view.x - wall.x) / wall.width,
      y: (view.y - wall.y) / wall.height,
    },
  };
};

export const viewInFrame = ({ aspect, region }: WallView, { width, height }: Size): Rect => {
  const wall = fitImage({ height, width, x: 0, y: 0 }, { height: 1, width: aspect }, "contain");
  return {
    height: region.height * wall.height,
    width: region.width * wall.width,
    x: wall.x + region.x * wall.width,
    y: wall.y + region.y * wall.height,
  };
};
