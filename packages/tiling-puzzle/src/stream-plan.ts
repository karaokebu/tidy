import type { CropTile, Size } from "#/crop.ts";
import type { Placement, TileSpec } from "#/geometry.ts";

export const WALL_TRACK = "wall";

export const STREAM_TIMING = {
  groupMs: 2000,
  playoutDelayMs: 250,
  switchLeadMs: 500,
  switchStepMs: 1000,
} as const;

export type StreamPlan = { layoutVersion: number; switchAt: number; tiles: CropTile[] };

export const EMPTY_STREAM_PLAN: StreamPlan = { layoutVersion: 0, switchAt: 0, tiles: [] };

export const nextStreamPlan = (
  previous: StreamPlan,
  {
    placements,
    devices,
    now,
  }: {
    placements: readonly Placement[];
    devices: ReadonlyMap<string, { spec: TileSpec; resolution: Size; hevc?: boolean }>;
    now: number;
  },
): StreamPlan => ({
  layoutVersion: previous.layoutVersion + 1,
  switchAt:
    Math.ceil((now + STREAM_TIMING.switchLeadMs) / STREAM_TIMING.switchStepMs) *
    STREAM_TIMING.switchStepMs,
  tiles: placements.flatMap((placement) => {
    const device = devices.get(placement.id);
    return device
      ? [
          {
            hevc: device.hevc,
            placement,
            resolution: device.resolution,
            spec: device.spec,
          },
        ]
      : [];
  }),
});
