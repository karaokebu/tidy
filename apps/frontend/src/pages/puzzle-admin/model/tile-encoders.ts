import { planCrops, type StreamPlan, type TileCrop } from "tiling-puzzle";

import type { DecoderSetup } from "#/shared/lib/moq/index.ts";

export type EncodedFrame = {
  capturedAt: number;
  data: Uint8Array;
  key: boolean;
  setup: DecoderSetup | null;
};

type EncodeRequest = { image: CanvasImageSource; capturedAt: number; keyFrame: boolean };

export type EncoderCounters = {
  track: string;
  width: number;
  height: number;
  frames: number;
  bytes: number;
  skipped: number;
};

type FrameEncoder = {
  encode: (request: EncodeRequest) => void;
  close: () => void;
  counters: () => EncoderCounters;
};

type Layout = {
  switchAt: number;
  crops: TileCrop[];
  encoders: FrameEncoder[] | null;
};

type TileEncodersOptions = {
  source: { width: number; height: number };
  frameRate: number;
  bitsPerPixel: number;
  onFrame: (track: string, frame: EncodedFrame) => void;
  onSwitch: (crops: readonly TileCrop[]) => void;
  onError: (track: string, error: unknown) => void;
};

const openFrameEncoder = async ({
  crop: { source, output, track },
  frameRate,
  bitsPerPixel,
  onFrame,
  onError,
}: {
  crop: TileCrop;
  frameRate: number;
  bitsPerPixel: number;
  onFrame: (frame: EncodedFrame) => void;
  onError: (error: unknown) => void;
}): Promise<FrameEncoder> => {
  const config: VideoEncoderConfig = {
    avc: { format: "annexb" },
    bitrate: Math.round(output.width * output.height * frameRate * bitsPerPixel),
    codec: "avc1.42e02a",
    framerate: frameRate,
    hardwareAcceleration: "prefer-hardware",
    height: output.height,
    latencyMode: "realtime",
    width: output.width,
  };
  const support = await VideoEncoder.isConfigSupported(config);
  if (support.supported !== true) {
    throw new Error("Cannot create an H.264 encoder at this size");
  }
  const ctx = new OffscreenCanvas(output.width, output.height).getContext("2d");
  if (!ctx) {
    throw new Error("Could not set up the canvas");
  }
  let setup: DecoderSetup | null = null;
  const counted = { bytes: 0, frames: 0, skipped: 0 };
  const encoder = new VideoEncoder({
    error: onError,
    output: (chunk, metadata) => {
      const decoderConfig = metadata?.decoderConfig;
      if (decoderConfig) {
        setup = {
          codec: decoderConfig.codec,
          codedHeight: decoderConfig.codedHeight ?? output.height,
          codedWidth: decoderConfig.codedWidth ?? output.width,
        };
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      counted.frames++;
      counted.bytes += chunk.byteLength;
      const key = chunk.type === "key";
      onFrame({ capturedAt: chunk.timestamp / 1000, data, key, setup: key ? setup : null });
    },
  });
  encoder.configure(config);

  return {
    close: () => {
      if (encoder.state !== "closed") {
        encoder.close();
      }
    },
    counters: () => ({ ...counted, height: output.height, track, width: output.width }),
    encode: ({ image, capturedAt, keyFrame }) => {
      if (!keyFrame && encoder.encodeQueueSize > 2) {
        counted.skipped++;
        return;
      }
      ctx.drawImage(
        image,
        source.x,
        source.y,
        source.width,
        source.height,
        0,
        0,
        output.width,
        output.height,
      );
      const frame = new VideoFrame(ctx.canvas, { timestamp: Math.round(capturedAt * 1000) });
      encoder.encode(frame, { keyFrame });
      frame.close();
    },
  };
};

const closeEncoders = (layout: Layout | null) => {
  for (const encoder of layout?.encoders ?? []) {
    encoder.close();
  }
};

export const createTileEncoders = ({
  source,
  frameRate,
  bitsPerPixel,
  onFrame,
  onSwitch,
  onError,
}: TileEncodersOptions) => {
  let active: Layout | null = null;
  let pending: Layout | null = null;

  return {
    close: () => {
      closeEncoders(active);
      closeEncoders(pending);
      active = null;
      pending = null;
    },
    counters: () => (active?.encoders ?? []).map((encoder) => encoder.counters()),
    encode: ({ image, capturedAt, keyFrame }: EncodeRequest) => {
      const switching = pending?.encoders && capturedAt >= pending.switchAt ? pending : null;
      if (switching) {
        closeEncoders(active);
        active = switching;
        pending = null;
        onSwitch(switching.crops);
      }
      for (const encoder of active?.encoders ?? []) {
        encoder.encode({ capturedAt, image, keyFrame: keyFrame || switching !== null });
      }
    },
    prepare: async ({ switchAt, tiles }: StreamPlan) => {
      const layout: Layout = { crops: planCrops(source, tiles), encoders: null, switchAt };
      closeEncoders(pending);
      pending = layout;
      const opened = await Promise.allSettled(
        layout.crops.map(async (crop) => {
          const encoder = await openFrameEncoder({
            bitsPerPixel,
            crop,
            frameRate,
            onError: (error) => {
              onError(crop.track, error);
            },
            onFrame: (frame) => {
              if (active === layout) {
                onFrame(crop.track, frame);
              }
            },
          });
          return encoder;
        }),
      );
      const encoders = opened.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      const failure = opened.find((result) => result.status === "rejected");
      if (failure || pending !== layout) {
        closeEncoders({ ...layout, encoders });
        if (failure) {
          throw failure.reason;
        }
        return;
      }
      layout.encoders = encoders;
    },
  };
};

export type TileEncoders = ReturnType<typeof createTileEncoders>;
