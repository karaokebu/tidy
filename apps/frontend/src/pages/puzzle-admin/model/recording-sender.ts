import { createWallLayout } from "#/pages/puzzle-admin/model/wall-layout.ts";

import type { RecordingPlayer } from "#/pages/puzzle-admin/model/recording-player.ts";
import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
import type { StreamFrame } from "#/shared/lib/moq/index.ts";

import type { TileCrop } from "tiling-puzzle";

type RecordingSenderOptions = {
  frameRate: number;
  onFrame: (frame: StreamFrame) => void;
  onSwitch: (tiles: readonly TileCrop[]) => void;
};

export const createRecordingSender = ({ frameRate, onFrame, onSwitch }: RecordingSenderOptions) => {
  const layouts = createWallLayout<never>({ frameRate, onSwitch });
  let lastAt = 0;

  return {
    close: layouts.close,
    prepare: layouts.prepare,
    send: ({
      player,
      mediaAt,
      source,
      capturedAt,
    }: {
      player: RecordingPlayer;
      mediaAt: number;
      source: SourceSize;
      capturedAt: number;
    }) => {
      const { layout } = layouts.follow(capturedAt, source);
      if (!layout) {
        return;
      }
      const frames = player.take({ after: lastAt, capturedAt, mediaAt }) ?? [];
      for (const frame of frames) {
        lastAt = frame.capturedAt;
        const { data, setup } = frame;
        onFrame({ capturedAt: lastAt, data, layoutVersion: layout.layoutVersion, setup });
      }
    },
  };
};

export type RecordingSender = ReturnType<typeof createRecordingSender>;
