import type { TileSpec } from "tiling-puzzle";

export const phone: TileSpec = {
  bodyHeightMm: 147.6,
  bodyWidthMm: 71.6,
  viewHeightMm: 130,
  viewWidthMm: 64.9,
};

export const tablet: TileSpec = {
  bodyHeightMm: 248.6,
  bodyWidthMm: 179.5,
  viewHeightMm: 220,
  viewWidthMm: 158,
};

export const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
    return state / 2 ** 32;
  };
};

export const tilesFor = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    spec: i === 0 ? tablet : phone,
  }));
