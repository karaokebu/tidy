import type { DecoderSetup } from "#/shared/lib/moq/index.ts";

import type { WallEncoding } from "tiling-puzzle";

export type EncodedFrame = {
  capturedAt: number;
  data: Uint8Array<ArrayBuffer>;
  key: boolean;
  setup: Omit<DecoderSetup, "layoutVersion"> | null;
};

export const pickEncoderConfig = async (
  encodings: readonly WallEncoding[],
  bitsPerPixel: number,
): Promise<VideoEncoderConfig> => {
  const configs = encodings.map(({ bitrateScale, codec, frameRate, size }): VideoEncoderConfig => ({
    ...(codec.startsWith("hvc1") ? { hevc: { format: "annexb" } } : { avc: { format: "annexb" } }),
    bitrate: Math.round(size.width * size.height * frameRate * bitsPerPixel * bitrateScale),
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
    throw new Error("Cannot create a video encoder at this size");
  }
  return config;
};

export const openVideoEncoder = (
  config: VideoEncoderConfig,
  {
    onFrame,
    onError,
  }: { onFrame: (frame: EncodedFrame) => void; onError: (error: unknown) => void },
) => {
  let setup: EncodedFrame["setup"] = null;
  const encoder = new VideoEncoder({
    error: onError,
    output: (chunk, metadata) => {
      const decoderConfig = metadata?.decoderConfig;
      if (decoderConfig) {
        setup = {
          codec: decoderConfig.codec,
          codedHeight: decoderConfig.codedHeight ?? config.height,
          codedWidth: decoderConfig.codedWidth ?? config.width,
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
    due: (capturedAt: number) => capturedAt - encodedAt >= minIntervalMs,
    encode: (image: OffscreenCanvas | HTMLCanvasElement, capturedAt: number, keyFrame: boolean) => {
      encodedAt = capturedAt;
      const frame = new VideoFrame(image, { timestamp: Math.round(capturedAt * 1000) });
      encoder.encode(frame, { keyFrame });
      frame.close();
    },
    flush: async () => {
      await encoder.flush();
    },
    queued: () => encoder.encodeQueueSize,
  };
};
