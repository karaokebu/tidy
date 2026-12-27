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

type WallLimits = { frameRate: number; maxSide: number };

export type WallCrop = { source: Rect; encodings: WallEncoding[]; tiles: TileCrop[] };

const WALL_TIERS = [
  {
    codecs: [
      { bitrateScale: 0.65, codec: "hvc1.1.6.L153.B0" },
      { bitrateScale: 0.85, codec: "avc1.640033" },
      { bitrateScale: 1, codec: "avc1.42e033" },
    ],
    frameRate: 30,
    side: 3840,
  },
  {
    codecs: [
      { bitrateScale: 0.65, codec: "hvc1.1.6.L123.B0" },
      { bitrateScale: 0.85, codec: "avc1.64002a" },
      { bitrateScale: 1, codec: "avc1.42e02a" },
    ],
    frameRate: 60,
    side: 1920,
  },
] as const;

const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

export const wallEncodings = (
  size: Size,
  { frameRate, maxSide }: WallLimits,
  hevc: boolean,
): WallEncoding[] => {
  const [large, small] = WALL_TIERS.map((tier) => {
    const side = Math.min(tier.side, maxSide);
    const scale = Math.min(
      1,
      side / size.width,
      side / size.height,
      Math.sqrt((side * side * 9) / 16 / (size.width * size.height)),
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
  limits: WallLimits,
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
      limits,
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

const share = (part: number, whole: number) => Math.min(Math.max(part / whole, 0), 1);

export const wallRegion = (tiles: readonly CropTile[], id: string): Rect | null => {
  const own = tiles.find((tile) => tile.placement.id === id);
  if (!own) {
    return null;
  }
  const wall = unionBounds(tiles.map((tile) => viewRect(tile.placement, tile.spec)));
  const view = viewRect(own.placement, own.spec);
  return {
    height: share(view.height, wall.height),
    width: share(view.width, wall.width),
    x: share(view.x - wall.x, wall.width),
    y: share(view.y - wall.y, wall.height),
  };
};
