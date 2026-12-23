import { planCrops, type Rect, type Size, type StreamPlan, type TileCrop } from "tiling-puzzle";

import type { DecoderSetup } from "#/shared/lib/moq/index.ts";

export type EncodedFrame = {
  capturedAt: number;
  data: Uint8Array;
  key: boolean;
  setup: DecoderSetup | null;
};

type EncodeRequest = { image: CanvasImageSource; capturedAt: number; keyFrame: boolean };

type FrameEncoder = {
  encode: (request: EncodeRequest & { whole: VideoFrame | null }) => void;
  close: () => void;
};

type Layout = {
  switchAt: number;
  crops: TileCrop[];
  encoders: FrameEncoder[] | null;
};

type TileEncodersOptions = {
  source: Size;
  frameRate: number;
  bitsPerPixel: number;
  onFrame: (track: string, frame: EncodedFrame) => void;
  onSwitch: (crops: readonly TileCrop[]) => void;
  onError: (track: string, error: unknown) => void;
};

const ENCODER_BASE = {
  avc: { format: "annexb" },
  codec: "avc1.42e02a",
  hardwareAcceleration: "prefer-hardware",
  latencyMode: "realtime",
} as const;

const alignSpan = (start: number, length: number, limit: number) => {
  const end = Math.floor(limit / 2) * 2;
  const from = Math.max(0, Math.min(end - 2, Math.round(start / 2) * 2));
  return [from, Math.max(2, Math.min(end, Math.round((start + length) / 2) * 2) - from)] as const;
};

export const alignCrop = ({ x, y, width, height }: Rect, source: Size): Rect => {
  const [left, alignedWidth] = alignSpan(x, width, source.width);
  const [top, alignedHeight] = alignSpan(y, height, source.height);
  return { height: alignedHeight, width: alignedWidth, x: left, y: top };
};

const PROBE = { height: 360, sourceWidth: 2560, width: 640 } as const;

const probeEncoderCrop = async (): Promise<boolean> => {
  const paint = new OffscreenCanvas(PROBE.sourceWidth, PROBE.height * 2).getContext("2d");
  const read = new OffscreenCanvas(PROBE.width, PROBE.height).getContext("2d");
  if (!paint || !read) {
    return false;
  }
  paint.fillStyle = "#000";
  paint.fillRect(0, 0, PROBE.sourceWidth, PROBE.height * 2);
  paint.fillStyle = "#fff";
  paint.fillRect(PROBE.sourceWidth * 0.75, 0, PROBE.sourceWidth * 0.25, PROBE.height * 2);
  const whole = new VideoFrame(paint.canvas, { timestamp: 0 });
  const cut = new VideoFrame(whole, {
    displayHeight: PROBE.height,
    displayWidth: PROBE.width,
    timestamp: 0,
    visibleRect: {
      height: PROBE.height * 2,
      width: PROBE.sourceWidth / 2,
      x: PROBE.sourceWidth / 2,
      y: 0,
    },
  });
  whole.close();
  const codecs: { encoder?: VideoEncoder; decoder?: VideoDecoder } = {};
  const decoded = await new Promise<VideoFrame>((resolve, reject) => {
    const decoder = new VideoDecoder({ error: reject, output: resolve });
    const encoder = new VideoEncoder({
      error: reject,
      output: (chunk, metadata) => {
        decoder.configure({
          codec: metadata?.decoderConfig?.codec ?? ENCODER_BASE.codec,
          codedHeight: PROBE.height,
          codedWidth: PROBE.width,
        });
        decoder.decode(chunk);
        decoder.flush().catch(reject);
      },
    });
    Object.assign(codecs, { decoder, encoder });
    encoder.configure({
      ...ENCODER_BASE,
      bitrate: 1_000_000,
      framerate: 30,
      height: PROBE.height,
      width: PROBE.width,
    });
    encoder.encode(cut, { keyFrame: true });
    encoder.flush().catch(reject);
    setTimeout(() => {
      reject(new Error("The encoder did not answer the crop probe"));
    }, 3000);
  }).finally(() => {
    cut.close();
    for (const codec of [codecs.encoder, codecs.decoder]) {
      if (codec && codec.state !== "closed") {
        codec.close();
      }
    }
  });
  const sized = decoded.displayWidth === PROBE.width && decoded.displayHeight === PROBE.height;
  read.drawImage(decoded, 0, 0);
  decoded.close();
  const brightness = (x: number) => read.getImageData(x, PROBE.height / 2, 1, 1).data[0];
  return sized && brightness(PROBE.width * 0.25) < 64 && brightness(PROBE.width * 0.625) > 192;
};

let encoderCrop: Promise<boolean> | null = null;

const openFrameEncoder = async ({
  crop: { source, output },
  sourceSize,
  frameRate,
  bitsPerPixel,
  onFrame,
  onError,
}: {
  crop: TileCrop;
  sourceSize: Size;
  frameRate: number;
  bitsPerPixel: number;
  onFrame: (frame: EncodedFrame) => void;
  onError: (error: unknown) => void;
}): Promise<FrameEncoder> => {
  const config: VideoEncoderConfig = {
    ...ENCODER_BASE,
    bitrate: Math.round(output.width * output.height * frameRate * bitsPerPixel),
    framerate: frameRate,
    height: output.height,
    width: output.width,
  };
  const support = await VideoEncoder.isConfigSupported(config);
  if (support.supported !== true) {
    throw new Error("Cannot create an H.264 encoder at this size");
  }
  const aligned = alignCrop(source, sourceSize);
  let ctx: OffscreenCanvasRenderingContext2D | null = null;
  const drawTile = (image: CanvasImageSource, timestamp: number) => {
    ctx ??= new OffscreenCanvas(output.width, output.height).getContext("2d");
    if (!ctx) {
      throw new Error("Could not set up the canvas");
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
    return new VideoFrame(ctx.canvas, { timestamp });
  };
  let setup: DecoderSetup | null = null;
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
    encode: ({ whole, image, capturedAt, keyFrame }) => {
      if (!keyFrame && encoder.encodeQueueSize > 2) {
        return;
      }
      const timestamp = Math.round(capturedAt * 1000);
      const frame = whole
        ? new VideoFrame(whole, {
            displayHeight: output.height,
            displayWidth: output.width,
            timestamp,
            visibleRect: aligned,
          })
        : drawTile(image, timestamp);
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
  let cropInEncoder = false;

  const captureWhole = (image: CanvasImageSource, capturedAt: number) => {
    try {
      const frame = new VideoFrame(image, { timestamp: Math.round(capturedAt * 1000) });
      const visible = frame.visibleRect;
      if (
        visible?.x === 0 &&
        visible.y === 0 &&
        visible.width === source.width &&
        visible.height === source.height &&
        frame.displayWidth === source.width &&
        frame.displayHeight === source.height
      ) {
        return frame;
      }
      frame.close();
      return null;
    } catch {
      return null;
    }
  };

  return {
    close: () => {
      closeEncoders(active);
      closeEncoders(pending);
      active = null;
      pending = null;
    },
    encode: ({ image, capturedAt, keyFrame }: EncodeRequest) => {
      const switching = pending?.encoders && capturedAt >= pending.switchAt ? pending : null;
      if (switching) {
        closeEncoders(active);
        active = switching;
        pending = null;
        onSwitch(switching.crops);
      }
      const encoders = active?.encoders ?? [];
      const whole = cropInEncoder && encoders.length > 0 ? captureWhole(image, capturedAt) : null;
      try {
        for (const encoder of encoders) {
          encoder.encode({ capturedAt, image, keyFrame: keyFrame || switching !== null, whole });
        }
      } finally {
        whole?.close();
      }
    },
    prepare: async ({ switchAt, tiles }: StreamPlan) => {
      const layout: Layout = { crops: planCrops(source, tiles), encoders: null, switchAt };
      closeEncoders(pending);
      pending = layout;
      encoderCrop ??= probeEncoderCrop().catch((error: unknown) => {
        console.warn("Cropping in the encoder is not available, drawing each tile instead", error);
        return false;
      });
      cropInEncoder = await encoderCrop;
      if (pending !== layout) {
        return;
      }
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
            sourceSize: source,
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
