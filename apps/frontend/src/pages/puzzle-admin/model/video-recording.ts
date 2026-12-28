import { createRecordingPlayer } from "#/pages/puzzle-admin/model/recording-player.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import { reportError } from "#/shared/lib/monitoring.ts";

import type { EncodedFrame } from "#/pages/puzzle-admin/model/video-encoder.ts";
import type {
  RecordingEvent,
  RecordingRequest,
} from "#/pages/puzzle-admin/model/video-recording.worker.ts";

const DONE_SHOWN_MS = 1400;

type VideoToRecord = Omit<RecordingRequest, "maxSide">;

const recordVideo = (video: VideoToRecord, maxSide: number, onProgress: () => void) => {
  const { durationMs } = video;
  const cleanup = createCleanup("the video recording");
  const frames: EncodedFrame[] = [];
  let complete = false;
  let percent: number | null = null;

  const report = (latest: number | null) => {
    if (cleanup.isPending() && latest !== percent) {
      percent = latest;
      onProgress();
    }
  };

  const worker = new Worker(new URL("video-recording.worker.ts", import.meta.url), {
    type: "module",
  });
  cleanup.add(() => {
    worker.terminate();
  });

  const fail = (error: unknown) => {
    worker.terminate();
    if (cleanup.isPending()) {
      report(null);
      reportError("Could not encode the video ahead of time", error);
    }
  };

  const finish = () => {
    worker.terminate();
    if (!complete) {
      report(null);
      return;
    }
    report(100);
    const hiding = setTimeout(() => {
      report(null);
    }, DONE_SHOWN_MS);
    cleanup.add(() => {
      clearTimeout(hiding);
    });
  };

  worker.addEventListener("message", ({ data }: MessageEvent<RecordingEvent>) => {
    if (!cleanup.isPending()) {
      return;
    }
    if (data.type === "started") {
      report(0);
    } else if (data.type === "frame") {
      frames.push(data.frame);
      report(Math.min(99, Math.floor((data.frame.capturedAt / durationMs) * 100)));
    } else if (data.error === null) {
      ({ complete } = data);
      finish();
    } else {
      fail(new Error(data.error));
    }
  });
  worker.addEventListener("error", (event) => {
    fail(event.error ?? new Error(event.message || "The recording worker failed"));
  });
  const request: RecordingRequest = { ...video, maxSide };
  worker.postMessage(request, []);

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
