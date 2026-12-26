import {
  planWall,
  STREAM_TIMING,
  type StreamPlan,
  type TileCrop,
  type WallCrop,
} from "tiling-puzzle";

import {
  openVideoEncoder,
  pickEncoderConfig,
  type EncodedFrame,
} from "#/pages/puzzle-admin/model/video-encoder.ts";

import type { QueuedFrame } from "#/pages/puzzle-admin/model/encoded-queue.ts";
import type { MediaClock } from "#/pages/puzzle-admin/model/media-clock.ts";
import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
import type { VideoCoordinator } from "#/pages/puzzle-admin/model/video-coordinator.ts";
import type { StreamFrame } from "#/shared/lib/moq/index.ts";

type EncodeRequest = {
  image: CanvasImageSource;
  source: SourceSize;
  capturedAt: number;
  keyFrame: boolean;
  playback: { mediaAt: number; paused: boolean } | null;
};

type FrameEncoder = {
  encode: (request: Pick<EncodeRequest, "image" | "capturedAt" | "keyFrame">) => void;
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
  recording: VideoCoordinator | null;
  clock: MediaClock;
  onFrame: (frame: StreamFrame) => void;
  onSwitch: (tiles: readonly TileCrop[]) => void;
  onError: (error: unknown) => void;
};

const RECORDED = { resyncMs: 40, staleMs: 300 } as const;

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

  return {
    close: encoder.close,
    encode: ({ image, capturedAt, keyFrame }) => {
      if (!keyFrame && (encoder.queued() > 2 || !encoder.due(capturedAt))) {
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
  recording,
  clock,
  onFrame,
  onSwitch,
  onError,
}: WallEncoderOptions) => {
  let active: Layout | null = null;
  let pending: Layout | null = null;
  let lastAt = 0;
  let replayedAt = -Infinity;
  let recordedAt = -Infinity;
  let liveFrom = 0;

  const send = ({ capturedAt, data, setup }: EncodedFrame, { layoutVersion }: Layout) => {
    onFrame({ capturedAt, data, setup: setup && { ...setup, layoutVersion } });
  };

  const sendRecorded = (
    frames: readonly QueuedFrame[],
    layout: Layout,
    stamp: (frame: QueuedFrame) => number,
  ) => {
    for (const frame of frames) {
      lastAt = Math.max(stamp(frame), lastAt + 1);
      send({ ...frame, capturedAt: lastAt }, layout);
    }
  };

  return {
    close: () => {
      active?.encoder?.close();
      pending?.encoder?.close();
      active = null;
      pending = null;
    },
    encode: ({ image, source, capturedAt, keyFrame, playback }: EncodeRequest) => {
      const switching = pending?.ready && capturedAt >= pending.switchAt ? pending : null;
      if (switching) {
        active?.encoder?.close();
        active = switching;
        pending = null;
        onSwitch(switching.tiles);
      }
      if (!active || active.tiles.length === 0 || active.source !== source) {
        return;
      }
      if (recording && playback) {
        const { mediaAt, paused } = playback;
        const frames = recording.read(playback);
        const from = liveFrom === Infinity ? 0 : frames.findIndex((frame) => frame.key);
        if (from !== -1 && from < frames.length) {
          liveFrom = Infinity;
          recordedAt = capturedAt;
          sendRecorded(frames.slice(from), active, (frame) =>
            clock.capturedAt(
              { capturedAt, mediaAt },
              frame.mediaAt,
              frame.key ? RECORDED.resyncMs : Infinity,
            ),
          );
        }
        if (liveFrom === Infinity) {
          if (paused && (switching || capturedAt - replayedAt >= STREAM_TIMING.groupMs)) {
            replayedAt = capturedAt;
            sendRecorded(recording.replay(), active, () => 0);
          }
          if (paused || capturedAt - recordedAt < RECORDED.staleMs) {
            return;
          }
        }
      }
      if (!active.encoder) {
        return;
      }
      const goingLive = liveFrom === Infinity;
      if (goingLive) {
        liveFrom = Math.max(capturedAt, lastAt + 1);
      }
      active.encoder.encode({
        capturedAt: Math.max(capturedAt, liveFrom),
        image,
        keyFrame: keyFrame || switching !== null || goingLive,
      });
    },
    prepare: async ({ layoutVersion, switchAt, tiles }: StreamPlan, source: SourceSize) => {
      const wall = planWall(source, tiles, frameRate);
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
              if (active === layout && frame.capturedAt >= liveFrom) {
                lastAt = frame.capturedAt;
                send(frame, layout);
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
  };
};

export type WallEncoder = ReturnType<typeof createWallEncoder>;
