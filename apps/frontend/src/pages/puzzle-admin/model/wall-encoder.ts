import { planWall, type StreamPlan, type TileCrop, type WallCrop } from "tiling-puzzle";

import {
  openVideoEncoder,
  pickEncoderConfig,
  type EncodedFrame,
} from "#/pages/puzzle-admin/model/video-encoder.ts";

import type { RecordingPlayer } from "#/pages/puzzle-admin/model/recording-player.ts";
import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
import type { StreamFrame } from "#/shared/lib/moq/index.ts";

type EncodeRequest = {
  image: CanvasImageSource;
  frameNumber: number | null;
  source: SourceSize;
  capturedAt: number;
  keyFrame: boolean;
  recorded: { player: RecordingPlayer; mediaAt: number } | null;
};

type FrameEncoder = {
  encode: (
    request: Pick<EncodeRequest, "image" | "frameNumber" | "capturedAt" | "keyFrame">,
  ) => void;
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

type WallEncoderOptions = {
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

export const createWallEncoder = ({
  frameRate,
  bitsPerPixel,
  onFrame,
  onSwitch,
  onError,
}: WallEncoderOptions) => {
  let active: Layout | null = null;
  let pending: Layout | null = null;
  let liveFrom = 0;
  let lastAt = 0;

  const send = ({ capturedAt, data, setup }: EncodedFrame, { layoutVersion }: Layout) => {
    onFrame({ capturedAt, data, setup: setup && { ...setup, layoutVersion } });
  };

  return {
    busy: () => Boolean(active?.encoder) && liveFrom !== Infinity,
    close: () => {
      active?.encoder?.close();
      pending?.encoder?.close();
      active = null;
      pending = null;
    },
    encode: ({ image, frameNumber, source, capturedAt, keyFrame, recorded }: EncodeRequest) => {
      const switching = pending?.ready && capturedAt >= pending.switchAt ? pending : null;
      if (switching) {
        active?.encoder?.close();
        active = switching;
        pending = null;
        onSwitch(switching.tiles);
      }
      if (!active?.encoder || active.source !== source) {
        return;
      }
      const wasRecorded = liveFrom === Infinity;
      const frames = recorded?.player.take({
        after: lastAt,
        capturedAt,
        continuing: wasRecorded && !switching,
        mediaAt: recorded.mediaAt,
      });
      if (frames) {
        liveFrom = Infinity;
        for (const frame of frames) {
          lastAt = frame.capturedAt;
          send(frame, active);
        }
        return;
      }
      if (wasRecorded) {
        liveFrom = capturedAt;
      }
      lastAt = capturedAt;
      active.encoder.encode({
        capturedAt,
        frameNumber,
        image,
        keyFrame: keyFrame || switching !== null || wasRecorded,
      });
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
      const encoder = wall
        ? await openFrameEncoder({
            bitsPerPixel,
            onError,
            onFrame: (frame) => {
              if (active === layout && frame.capturedAt > liveFrom - 1) {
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
  };
};

export type WallEncoder = ReturnType<typeof createWallEncoder>;
