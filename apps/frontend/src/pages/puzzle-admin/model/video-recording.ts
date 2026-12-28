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

const RECORDING = {
  doneShownMs: 1400,
  encodeQueue: 4,
  maxBytes: 256 * 1024 * 1024,
  waitMs: 20,
} as const;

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
  onProgress: () => void,
) => {
  const cleanup = createCleanup("the video recording");
  const frames: EncodedFrame[] = [];
  let bytes = 0;
  let complete = false;
  let percent: number | null = null;
  const failure: { error: unknown } = { error: null };

  const report = (latest: number | null) => {
    if (cleanup.isPending() && latest !== percent) {
      percent = latest;
      onProgress();
    }
  };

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
          report(Math.min(99, Math.floor((frame.capturedAt / durationMs) * 100)));
        },
      },
    );
    cleanup.add(encoder.close);
    report(0);
    const sink = new CanvasSink(track, {
      fit: "fill",
      height: config.height,
      poolSize: 2,
      width: config.width,
    });
    let lastGroup = -1;
    for await (const { canvas, timestamp } of sink.canvases(0, durationMs / 1000)) {
      while (
        cleanup.isPending() &&
        failure.error === null &&
        encoder.queued() > RECORDING.encodeQueue
      ) {
        // oxlint-disable-next-line no-await-in-loop -- エンコード待ちが溜まっている間は待つ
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
    if (complete) {
      report(100);
      const hiding = setTimeout(() => {
        report(null);
      }, RECORDING.doneShownMs);
      cleanup.add(() => {
        clearTimeout(hiding);
      });
    } else {
      report(null);
    }
  };

  record().catch((error: unknown) => {
    if (cleanup.isPending()) {
      report(null);
      reportError("Could not encode the video ahead of time", error);
    }
  });

  return {
    close: cleanup.run,
    percent: () => percent,
    player: createRecordingPlayer({ complete: () => complete, durationMs, frames: () => frames }),
  };
};

export const createVideoRecorder = (
  video: VideoToRecord,
  onProgress: (percent: number | null) => void,
) => {
  let recording: { maxSide: number; run: ReturnType<typeof recordVideo> } | null = null;
  let selected = 0;
  const report = () => {
    onProgress(recording?.maxSide === selected ? recording.run.percent() : null);
  };
  return {
    close: () => {
      recording?.run.close();
    },
    player: () => (recording?.maxSide === selected ? recording.run.player : null),
    select: (maxSide: number, keepRecording: boolean) => {
      selected = maxSide;
      if (recording && (keepRecording || recording.maxSide === maxSide)) {
        report();
        return;
      }
      recording?.run.close();
      recording = { maxSide, run: recordVideo(video, maxSide, report) };
      report();
    },
  };
};

export type VideoRecorder = ReturnType<typeof createVideoRecorder>;
