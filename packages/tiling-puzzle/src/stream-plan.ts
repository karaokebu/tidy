import type { CropTile, Size } from "#/crop.ts";
import type { Placement, TileSpec } from "#/geometry.ts";

export const STREAM_TIMING = { groupMs: 1000, playoutDelayMs: 250, switchLeadMs: 500 } as const;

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
    devices: ReadonlyMap<string, { spec: TileSpec; resolution: Size }>;
    now: number;
  },
): StreamPlan => ({
  layoutVersion: previous.layoutVersion + 1,
  switchAt:
    Math.ceil((now + STREAM_TIMING.switchLeadMs) / STREAM_TIMING.groupMs) * STREAM_TIMING.groupMs,
  tiles: placements.flatMap((placement) => {
    const device = devices.get(placement.id);
    return device
      ? [
          {
            placement,
            resolution: device.resolution,
            spec: device.spec,
            track: `tile/${placement.id}`,
          },
        ]
      : [];
  }),
});
