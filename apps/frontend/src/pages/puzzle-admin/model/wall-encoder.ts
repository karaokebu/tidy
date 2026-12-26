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
import type { MediaRecording } from "#/pages/puzzle-admin/model/media-recording.ts";
import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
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
  recording: MediaRecording["video"] | null;
  clock: MediaClock;
  onFrame: (frame: StreamFrame) => void;
  onSwitch: (tiles: readonly TileCrop[]) => void;
  onError: (error: unknown) => void;
};

const RESYNC_MS = 40;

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
      const recorded = recording && playback ? recording.read(playback.mediaAt) : [];
      const due = pending?.ready && capturedAt >= pending.switchAt ? pending : null;
      const joinAt = recorded.findLastIndex((frame) => frame.key);
      const waitsForKey =
        due?.encoder === null &&
        due.tiles.length > 0 &&
        active?.encoder !== null &&
        active?.source === source &&
        playback?.paused === false &&
        joinAt === -1;
      const switching = waitsForKey ? null : due;
      const fromLive = switching !== null && (active?.encoder ?? null) !== null;
      if (switching) {
        active?.encoder?.close();
        active = switching;
        pending = null;
        onSwitch(switching.tiles);
      }
      if (!active || active.tiles.length === 0 || active.source !== source) {
        return;
      }
      if (recording && playback && !active.encoder) {
        const { mediaAt, paused } = playback;
        sendRecorded(recorded.slice(fromLive ? Math.max(joinAt, 0) : 0), active, (frame) =>
          clock.capturedAt(
            { capturedAt, mediaAt },
            frame.mediaAt,
            frame.key ? RESYNC_MS : Infinity,
          ),
        );
        if (paused && (switching || capturedAt - replayedAt >= STREAM_TIMING.groupMs)) {
          replayedAt = capturedAt;
          sendRecorded(recording.replay(), active, () => 0);
        }
        return;
      }
      if (!active.encoder) {
        return;
      }
      lastAt = Math.max(capturedAt, lastAt + 1);
      active.encoder.encode({
        capturedAt: lastAt,
        image,
        keyFrame: keyFrame || switching !== null,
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
      const encoder =
        wall && recording?.maxSide() !== maxSide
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
        return;
      }
      layout.encoder = encoder;
      layout.ready = true;
    },
  };
};

export type WallEncoder = ReturnType<typeof createWallEncoder>;
