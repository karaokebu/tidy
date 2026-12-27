import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import { STREAM_TIMING, wallEncodings } from "tiling-puzzle";

import { createRecordingPlayer } from "#/pages/puzzle-admin/model/recording-player.ts";
import {
  openVideoEncoder,
  pickEncoderConfig,
  type EncodedFrame,
} from "#/pages/puzzle-admin/model/video-encoder.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import { reportError } from "#/shared/lib/monitoring.ts";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

const RECORDING = { encodeQueue: 4, maxBytes: 256 * 1024 * 1024, waitMs: 20 } as const;

type VideoToRecord = {
  file: File;
  size: SourceSize;
  durationMs: number;
  frameRate: number;
  bitsPerPixel: number;
};

const recordVideo = (
  { file, size, durationMs, frameRate, bitsPerPixel }: VideoToRecord,
  maxSide: number,
  busy: () => boolean,
) => {
  const cleanup = createCleanup("the video recording");
  const frames: EncodedFrame[] = [];
  let bytes = 0;
  let complete = false;
  let recordedMs = 0;
  let waiting = false;
  let finished = false;
  const failure: { error: unknown } = { error: null };

  const record = async () => {
    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      return;
    }
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
    cleanup.add(() => {
      input.dispose();
    });
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new Error("Cannot read the frames of this video");
    }
    const { averagePacketRate } = await track.computePacketStats(120);
    const config = await pickEncoderConfig(
      wallEncodings(size, { frameRate, maxSide }, false),
      bitsPerPixel,
    );
    if (!cleanup.isPending()) {
      return;
    }
    const encoder = openVideoEncoder(
      { ...config, framerate: Math.min(config.framerate ?? frameRate, averagePacketRate) },
      {
        onError: (error) => {
          failure.error = error;
        },
        onFrame: (frame) => {
          frames.push(frame);
          bytes += frame.data.byteLength;
        },
      },
    );
    cleanup.add(encoder.close);
    const sink = new CanvasSink(track, {
      fit: "fill",
      height: config.height,
      poolSize: 2,
      width: config.width,
    });
    let lastGroup = -1;
    for await (const { canvas, timestamp } of sink.canvases(0, durationMs / 1000)) {
      waiting = busy();
      while (
        cleanup.isPending() &&
        failure.error === null &&
        (busy() || encoder.queued() > RECORDING.encodeQueue)
      ) {
        // oxlint-disable-next-line no-await-in-loop -- 生中継の間や、エンコード待ちが溜まっている間は待つ
        await new Promise((resolve) => {
          setTimeout(resolve, RECORDING.waitMs);
        });
      }
      if (!cleanup.isPending() || failure.error !== null || bytes > RECORDING.maxBytes) {
        break;
      }
      const capturedAt = Math.max(0, timestamp * 1000);
      if (encoder.due(capturedAt)) {
        const group = Math.floor(capturedAt / STREAM_TIMING.groupMs);
        encoder.encode(canvas, capturedAt, group !== lastGroup);
        lastGroup = group;
      }
      recordedMs = capturedAt;
    }
    if (!cleanup.isPending()) {
      return;
    }
    if (failure.error !== null) {
      throw new Error("Could not encode the video ahead of time", { cause: failure.error });
    }
    await encoder.flush();
    complete = bytes <= RECORDING.maxBytes;
    encoder.close();
    input.dispose();
  };

  record()
    .catch((error: unknown) => {
      if (cleanup.isPending()) {
        reportError("Could not encode the video ahead of time", error);
      }
    })
    .finally(() => {
      finished = true;
    });

  return {
    close: cleanup.run,
    player: createRecordingPlayer({ complete: () => complete, durationMs, frames: () => frames }),
    progress: () => ({
      ratio: complete ? 1 : Math.min(1, recordedMs / durationMs),
      status: complete ? "done" : finished ? "stopped" : waiting ? "waiting" : "recording",
    }),
  };
};

export const createVideoRecorder = (video: VideoToRecord, busy: () => boolean) => {
  let recording: { maxSide: number; run: ReturnType<typeof recordVideo> } | null = null;
  let selected = 0;
  return {
    close: () => {
      recording?.run.close();
    },
    player: () => (recording?.maxSide === selected ? recording.run.player : null),
    progress: () => recording?.run.progress() ?? null,
    select: (maxSide: number, keepRecording: boolean) => {
      selected = maxSide;
      if (recording && (keepRecording || recording.maxSide === maxSide)) {
        return;
      }
      recording?.run.close();
      recording = { maxSide, run: recordVideo(video, maxSide, busy) };
    },
  };
};

export type VideoRecorder = ReturnType<typeof createVideoRecorder>;
