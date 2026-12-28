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

type RecordingProgress = { percent: number | null; ready: boolean };

type RecordingEvents = {
  onProgress: (progress: RecordingProgress) => void;
  onFailed: () => void;
};

const recordVideo = (
  video: VideoToRecord,
  maxSide: number,
  { onProgress, onFailed }: RecordingEvents,
) => {
  const { durationMs } = video;
  const cleanup = createCleanup("the video recording");
  const frames: EncodedFrame[] = [];
  let complete = false;
  let percent: number | null = null;

  const report = (latest: number | null) => {
    if (cleanup.isPending() && latest !== percent) {
      percent = latest;
      onProgress({ percent, ready: complete });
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
      onFailed();
    }
  };

  const finish = () => {
    worker.terminate();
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
    } else if (data.error !== null) {
      fail(new Error(data.error));
    } else if (data.complete) {
      complete = true;
      finish();
    } else {
      fail(new Error("The video is too large to encode ahead of time"));
    }
  });
  worker.addEventListener("error", (event) => {
    fail(event.error ?? new Error(event.message || "The recording worker failed"));
  });
  const request: RecordingRequest = { ...video, maxSide };
  worker.postMessage(request, []);

  return {
    close: cleanup.run,
    player: createRecordingPlayer({ complete: () => complete, durationMs, frames: () => frames }),
  };
};

export const createVideoRecorder = (video: VideoToRecord, events: RecordingEvents) => {
  let recording: { maxSide: number; run: ReturnType<typeof recordVideo> } | null = null;
  return {
    close: () => {
      recording?.run.close();
    },
    player: () => recording?.run.player ?? null,
    select: (maxSide: number) => {
      if (recording?.maxSide === maxSide) {
        return;
      }
      recording?.run.close();
      events.onProgress({ percent: null, ready: false });
      recording = { maxSide, run: recordVideo(video, maxSide, events) };
    },
  };
};

export type VideoRecorder = ReturnType<typeof createVideoRecorder>;
