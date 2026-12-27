import { createRecordingPlayer } from "#/pages/puzzle-admin/model/recording-player.ts";
import { reportError } from "#/shared/lib/monitoring.ts";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";
import type { EncodedFrame } from "#/pages/puzzle-admin/model/video-encoder.ts";
import type {
  RecordingCommand,
  RecordingEvent,
} from "#/pages/puzzle-admin/model/video-recording.worker.ts";

type VideoToRecord = {
  file: File;
  size: SourceSize;
  durationMs: number;
  frameRate: number;
  bitsPerPixel: number;
};

const recordVideo = (video: VideoToRecord, maxSide: number, busy: () => boolean) => {
  const frames: EncodedFrame[] = [];
  let complete = false;
  let recordedMs = 0;
  let waiting = false;
  let finished = false;
  let failure: string | null = null;
  const worker = new Worker(new URL("video-recording.worker.ts", import.meta.url), {
    type: "module",
  });
  const command = (message: RecordingCommand) => {
    worker.postMessage(message, []);
  };
  let wasBusy = busy();
  const watching = setInterval(() => {
    if (busy() !== wasBusy) {
      wasBusy = !wasBusy;
      command({ busy: wasBusy, type: "busy" });
    }
  }, 20);
  const end = () => {
    finished = true;
    clearInterval(watching);
    worker.terminate();
  };
  worker.addEventListener("message", ({ data }: MessageEvent<RecordingEvent>) => {
    if (data.type === "frame") {
      frames.push(data.frame);
    } else if (data.type === "progress") {
      ({ recordedMs, waiting } = data);
    } else {
      ({ complete } = data);
      end();
      if (data.error !== null) {
        failure = data.error;
        reportError("Could not encode the video ahead of time", new Error(data.error));
      }
    }
  });
  worker.addEventListener("error", (event) => {
    end();
    failure = event.message || "The recording worker failed";
    reportError("Could not encode the video ahead of time", event.error ?? event.message);
  });
  command({ busy: wasBusy, type: "busy" });
  command({ request: { ...video, maxSide }, type: "start" });

  return {
    close: () => {
      clearInterval(watching);
      worker.terminate();
    },
    player: createRecordingPlayer({
      complete: () => complete,
      durationMs: video.durationMs,
      frames: () => frames,
    }),
    progress: () => ({
      failure,
      ratio: complete ? 1 : Math.min(1, recordedMs / video.durationMs),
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
