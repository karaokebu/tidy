import {
  openVideoEncoder,
  pickEncoderConfig,
  type EncodedFrame,
} from "#/pages/puzzle-admin/model/video-encoder.ts";
import { createWallLayout } from "#/pages/puzzle-admin/model/wall-layout.ts";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
import type { StreamFrame } from "#/shared/lib/moq/index.ts";

import type { TileCrop, WallCrop } from "tiling-puzzle";

type LiveFrame = {
  image: CanvasImageSource;
  frameNumber: number | null;
  source: SourceSize;
  capturedAt: number;
  keyFrame: boolean;
};

type FrameEncoder = {
  encode: (request: Omit<LiveFrame, "source">) => void;
  close: () => void;
};

type LiveEncoderOptions = {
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

export const createLiveEncoder = ({
  frameRate,
  bitsPerPixel,
  onFrame,
  onSwitch,
  onError,
}: LiveEncoderOptions) => {
  const layouts = createWallLayout<FrameEncoder>({
    attach: async (wall, { layoutVersion, isActive }) => {
      const encoder = await openFrameEncoder({
        bitsPerPixel,
        onError,
        onFrame: ({ capturedAt, data, setup }: EncodedFrame) => {
          if (isActive()) {
            onFrame({ capturedAt, data, layoutVersion, setup });
          }
        },
        wall,
      });
      return encoder;
    },
    frameRate,
    onSwitch,
  });

  return {
    close: layouts.close,
    encode: ({ source, keyFrame, ...frame }: LiveFrame) => {
      const { layout, switched } = layouts.follow(frame.capturedAt, source);
      layout?.attached?.encode({ ...frame, keyFrame: keyFrame || switched });
    },
    prepare: layouts.prepare,
  };
};

export type LiveEncoder = ReturnType<typeof createLiveEncoder>;
