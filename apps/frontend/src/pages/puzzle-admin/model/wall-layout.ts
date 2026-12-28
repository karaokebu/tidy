import { planWall, type StreamPlan, type TileCrop, type WallCrop } from "tiling-puzzle";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

type WallLayout<T> = {
  layoutVersion: number;
  source: SourceSize;
  switchAt: number;
  tiles: TileCrop[];
  attached: T | null;
  ready: boolean;
};

type Attach<T> = (
  wall: WallCrop,
  layout: { layoutVersion: number; isActive: () => boolean },
) => Promise<T>;

export const createWallLayout = <T extends { close: () => void }>({
  frameRate,
  onSwitch,
  attach,
}: {
  frameRate: number;
  onSwitch: (tiles: readonly TileCrop[]) => void;
  attach?: Attach<T>;
}) => {
  let active: WallLayout<T> | null = null;
  let pending: WallLayout<T> | null = null;

  return {
    close: () => {
      active?.attached?.close();
      pending?.attached?.close();
      active = null;
      pending = null;
    },
    follow: (capturedAt: number, source: SourceSize) => {
      const switching = pending?.ready && capturedAt >= pending.switchAt ? pending : null;
      if (switching) {
        active?.attached?.close();
        active = switching;
        pending = null;
        onSwitch(switching.tiles);
      }
      const shown = active?.source === source && active.tiles.length > 0 ? active : null;
      return { layout: shown, switched: switching !== null };
    },
    prepare: async (
      { layoutVersion, switchAt, tiles }: StreamPlan,
      source: SourceSize,
      maxSide: number,
    ) => {
      const wall = planWall(source, tiles, { frameRate, maxSide });
      const layout: WallLayout<T> = {
        attached: null,
        layoutVersion,
        ready: false,
        source,
        switchAt,
        tiles: wall?.tiles ?? [],
      };
      pending?.attached?.close();
      pending = layout;
      const attached =
        wall && attach
          ? await attach(wall, { isActive: () => active === layout, layoutVersion })
          : null;
      if (pending !== layout) {
        attached?.close();
        return false;
      }
      layout.attached = attached;
      layout.ready = true;
      return true;
    },
  };
};
