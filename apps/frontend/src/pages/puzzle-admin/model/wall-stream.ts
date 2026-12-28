import { planWall, type StreamPlan, type TileCrop, type WallCrop } from "tiling-puzzle";

import {
  openVideoEncoder,
  pickEncoderConfig,
  type EncodedFrame,
} from "#/pages/puzzle-admin/model/video-encoder.ts";

import type { RecordingPlayer } from "#/pages/puzzle-admin/model/recording-player.ts";
import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
import type { StreamFrame } from "#/shared/lib/moq/index.ts";

type LiveFrame = {
  image: CanvasImageSource;
  frameNumber: number | null;
  source: SourceSize;
  capturedAt: number;
  keyFrame: boolean;
};

type RecordedFrame = {
  player: RecordingPlayer;
  mediaAt: number;
  source: SourceSize;
  capturedAt: number;
};

type FrameEncoder = {
  encode: (request: Omit<LiveFrame, "source">) => void;
  close: () => void;
};

type Layout = {
  layoutVersion: number;
  source: SourceSize;
  switchAt: number;
  tiles: TileCrop[];
  encoder: FrameEncoder | null;
  ready: boolean;
};

type WallStreamOptions = {
  encodes: boolean;
  frameRate: number;
  bitsPerPixel: number;
  onFrame: (frame: StreamFrame) => void;
  onSwitch: (tiles: readonly TileCrop[]) => void;
  onError: (error: unknown) => void;
};

const openFrameEncoder = async ({
  wall: { source, encodings },
  bitsPerPixel,
  onFrame,
  onError,
}: {
  wall: WallCrop;
  bitsPerPixel: number;
  onFrame: (frame: EncodedFrame) => void;
  onError: (error: unknown) => void;
}): Promise<FrameEncoder> => {
  const config = await pickEncoderConfig(encodings, bitsPerPixel);
  const ctx = new OffscreenCanvas(config.width, config.height).getContext("2d");
  if (!ctx) {
    throw new Error("Could not set up the canvas");
  }
  const encoder = openVideoEncoder(config, { onError, onFrame });
  encoder.encode(ctx.canvas, 0, true);
  await encoder.flush();
  let encodedNumber: number | null = null;

  return {
    close: encoder.close,
    encode: ({ image, frameNumber, capturedAt, keyFrame }) => {
      const unchanged = frameNumber !== null && frameNumber === encodedNumber;
      if (!keyFrame && (unchanged || encoder.queued() > 2 || !encoder.due(capturedAt))) {
        return;
      }
      encodedNumber = frameNumber;
      ctx.drawImage(
        image,
        source.x,
        source.y,
        source.width,
        source.height,
        0,
        0,
        config.width,
        config.height,
      );
      encoder.encode(ctx.canvas, capturedAt, keyFrame);
    },
  };
};

export const createWallStream = ({
  encodes,
  frameRate,
  bitsPerPixel,
  onFrame,
  onSwitch,
  onError,
}: WallStreamOptions) => {
  let active: Layout | null = null;
  let pending: Layout | null = null;
  let lastAt = 0;

  const send = ({ capturedAt, data, setup }: EncodedFrame, { layoutVersion }: Layout) => {
    lastAt = capturedAt;
    onFrame({ capturedAt, data, layoutVersion, setup });
  };

  const follow = (capturedAt: number, source: SourceSize) => {
    const switching = pending?.ready && capturedAt >= pending.switchAt ? pending : null;
    if (switching) {
      active?.encoder?.close();
      active = switching;
      pending = null;
      onSwitch(switching.tiles);
    }
    const shown = active?.source === source && active.tiles.length > 0 ? active : null;
    return { layout: shown, switched: switching !== null };
  };

  return {
    close: () => {
      active?.encoder?.close();
      pending?.encoder?.close();
      active = null;
      pending = null;
    },
    encode: ({ source, keyFrame, ...frame }: LiveFrame) => {
      const { layout, switched } = follow(frame.capturedAt, source);
      layout?.encoder?.encode({ ...frame, keyFrame: keyFrame || switched });
    },
    prepare: async (
      { layoutVersion, switchAt, tiles }: StreamPlan,
      source: SourceSize,
      maxSide: number,
    ) => {
      const wall = planWall(source, tiles, { frameRate, maxSide });
      const layout: Layout = {
        encoder: null,
        layoutVersion,
        ready: false,
        source,
        switchAt,
        tiles: wall?.tiles ?? [],
      };
      pending?.encoder?.close();
      pending = layout;
      const encoder =
        wall && encodes
          ? await openFrameEncoder({
              bitsPerPixel,
              onError,
              onFrame: (frame) => {
                if (active === layout) {
                  send(frame, layout);
                }
              },
              wall,
            })
          : null;
      if (pending !== layout) {
        encoder?.close();
        return false;
      }
      layout.encoder = encoder;
      layout.ready = true;
      return true;
    },
    replay: ({ player, mediaAt, source, capturedAt }: RecordedFrame) => {
      const { layout } = follow(capturedAt, source);
      if (!layout) {
        return;
      }
      for (const frame of player.take({ after: lastAt, capturedAt, mediaAt }) ?? []) {
        send(frame, layout);
      }
    },
  };
};

export type WallStream = ReturnType<typeof createWallStream>;
