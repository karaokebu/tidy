import { planWall, type StreamPlan, type TileCrop, type WallCrop } from "tiling-puzzle";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
import type { DecoderSetup } from "#/shared/lib/moq/index.ts";

export type EncodedFrame = {
  capturedAt: number;
  data: Uint8Array;
  key: boolean;
  setup: DecoderSetup | null;
};

type EncodeRequest = {
  image: CanvasImageSource;
  source: SourceSize;
  capturedAt: number;
  keyFrame: boolean;
};

type FrameEncoder = {
  label: string;
  queued: () => number;
  encode: (request: Omit<EncodeRequest, "source">) => "encoded" | "thinned" | "backlogged";
  close: () => void;
};

type Layout = {
  source: SourceSize;
  switchAt: number;
  tiles: TileCrop[];
  encoder: FrameEncoder | null;
  ready: boolean;
};

type WallEncoderOptions = {
  frameRate: number;
  bitsPerPixel: number;
  onFrame: (frame: EncodedFrame) => void;
  onSwitch: (tiles: readonly TileCrop[]) => void;
  onError: (error: unknown) => void;
};

const openFrameEncoder = async ({
  wall: { source, encodings },
  layoutVersion,
  bitsPerPixel,
  onFrame,
  onError,
}: {
  wall: WallCrop;
  layoutVersion: number;
  bitsPerPixel: number;
  onFrame: (frame: EncodedFrame) => void;
  onError: (error: unknown) => void;
}): Promise<FrameEncoder> => {
  const configs = encodings.map(({ codec, frameRate, size }): VideoEncoderConfig => ({
    avc: { format: "annexb" },
    bitrate: Math.round(size.width * size.height * frameRate * bitsPerPixel),
    codec,
    framerate: frameRate,
    hardwareAcceleration: "prefer-hardware",
    height: size.height,
    latencyMode: "realtime",
    width: size.width,
  }));
  const supports = await Promise.all(
    configs.map(async (candidate) => {
      const support = await VideoEncoder.isConfigSupported(candidate);
      return support.supported === true;
    }),
  );
  const config = configs.find((_, index) => supports[index]);
  if (!config) {
    throw new Error("Cannot create an H.264 encoder at this size");
  }
  const ctx = new OffscreenCanvas(config.width, config.height).getContext("2d");
  if (!ctx) {
    throw new Error("Could not set up the canvas");
  }
  let setup: DecoderSetup | null = null;
  const encoder = new VideoEncoder({
    error: onError,
    output: (chunk, metadata) => {
      const decoderConfig = metadata?.decoderConfig;
      if (decoderConfig) {
        setup = {
          codec: decoderConfig.codec,
          codedHeight: decoderConfig.codedHeight ?? config.height,
          codedWidth: decoderConfig.codedWidth ?? config.width,
          layoutVersion,
        };
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const key = chunk.type === "key";
      onFrame({ capturedAt: chunk.timestamp / 1000, data, key, setup: key ? setup : null });
    },
  });
  encoder.configure(config);
  const minIntervalMs = (1000 / (config.framerate ?? 60)) * 0.75;
  let encodedAt = -Infinity;

  return {
    close: () => {
      if (encoder.state !== "closed") {
        encoder.close();
      }
    },
    encode: ({ image, capturedAt, keyFrame }) => {
      if (!keyFrame && capturedAt - encodedAt < minIntervalMs) {
        return "thinned";
      }
      if (!keyFrame && encoder.encodeQueueSize > 2) {
        return "backlogged";
      }
      encodedAt = capturedAt;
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
      const frame = new VideoFrame(ctx.canvas, { timestamp: Math.round(capturedAt * 1000) });
      encoder.encode(frame, { keyFrame });
      frame.close();
      return "encoded";
    },
    label: `${config.codec} ${config.width}×${config.height}@${config.framerate ?? 0}`,
    queued: () => (encoder.state === "closed" ? 0 : encoder.encodeQueueSize),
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
  const counted = { backlogged: 0, bytes: 0, frames: 0 };

  return {
    close: () => {
      active?.encoder?.close();
      pending?.encoder?.close();
      active = null;
      pending = null;
    },
    encode: ({ image, source, capturedAt, keyFrame }: EncodeRequest) => {
      const switching = pending?.ready && capturedAt >= pending.switchAt ? pending : null;
      if (switching) {
        active?.encoder?.close();
        active = switching;
        pending = null;
        onSwitch(switching.tiles);
      }
      if (
        active?.source === source &&
        active.encoder?.encode({ capturedAt, image, keyFrame: keyFrame || switching !== null }) ===
          "backlogged"
      ) {
        counted.backlogged++;
      }
    },
    prepare: async ({ layoutVersion, switchAt, tiles }: StreamPlan, source: SourceSize) => {
      const wall = planWall(source, tiles, frameRate);
      const layout: Layout = {
        encoder: null,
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
            layoutVersion,
            onError,
            onFrame: (frame) => {
              if (active === layout) {
                counted.frames++;
                counted.bytes += frame.data.byteLength;
                onFrame(frame);
              }
            },
            wall,
          })
        : null;
      if (pending !== layout) {
        encoder?.close();
        return;
      }
      layout.encoder = encoder;
      layout.ready = true;
    },
    stats: () => ({
      ...counted,
      codec: active?.encoder?.label ?? null,
      queued: active?.encoder?.queued() ?? 0,
    }),
  };
};

export type WallEncoder = ReturnType<typeof createWallEncoder>;

export type WallEncoderStats = ReturnType<WallEncoder["stats"]>;
