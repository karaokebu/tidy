import { openLiveAudioCapture } from "#/pages/puzzle-admin/model/audio-capture.ts";

import type { AudioChunk } from "#/shared/lib/moq/index.ts";

export type SourceSize = { width: number; height: number };

export type VideoCapture = {
  size: () => SourceSize;
  image: CanvasImageSource;
  frameNumber: () => number | null;
  audible: HTMLMediaElement | null;
  hasLiveSound: () => boolean;
  stop: () => void;
  playback: { toggle: () => Promise<void>; paused: () => boolean; rewind: () => void };
};

const FRAME_COUNT_TRUSTED_MS = 250;

export const countFrames = (
  video: Pick<HTMLVideoElement, "requestVideoFrameCallback" | "cancelVideoFrameCallback">,
  now: () => number = () => performance.now(),
) => {
  let count = 0;
  let countedAt = -Infinity;
  let handle = 0;
  const waitForFrame = () => {
    handle = video.requestVideoFrameCallback(() => {
      count++;
      countedAt = now();
      waitForFrame();
    });
  };
  waitForFrame();
  return {
    frameNumber: () => (now() - countedAt <= FRAME_COUNT_TRUSTED_MS ? count : null),
    stop: () => {
      video.cancelVideoFrameCallback(handle);
    },
  };
};

export const openDevice = async (
  kind: "camera" | "screen",
  frameRate: number,
  {
    now,
    onSound,
    onEnded,
  }: { now: () => number; onSound: (block: AudioChunk) => void; onEnded: () => void },
): Promise<VideoCapture> => {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  let liveSound: ReturnType<typeof openLiveAudioCapture> | null = null;
  const turnOff = () => {
    liveSound?.close();
    liveSound = null;
    if (video.srcObject instanceof MediaStream) {
      for (const track of video.srcObject.getTracks()) {
        track.stop();
      }
    }
    video.srcObject = null;
  };
  const turnOn = async () => {
    const stream = await (kind === "screen"
      ? navigator.mediaDevices.getDisplayMedia({ audio: true, video: { frameRate } })
      : navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: "environment",
            frameRate,
            height: { ideal: 1080 },
            width: { ideal: 1920 },
          },
        }));
    for (const track of stream.getVideoTracks()) {
      track.addEventListener("ended", () => {
        if (video.srcObject === stream) {
          turnOff();
          onEnded();
        }
      });
    }
    video.srcObject = stream;
    await video.play();
    if (stream.getAudioTracks().length > 0) {
      liveSound = openLiveAudioCapture(stream, now, onSound);
    }
  };
  await turnOn();
  const counter = countFrames(video);
  let size: SourceSize = { height: video.videoHeight, width: video.videoWidth };
  return {
    audible: null,
    frameNumber: counter.frameNumber,
    hasLiveSound: () => liveSound !== null,
    image: video,
    playback: {
      paused: () => video.srcObject === null,
      rewind: () => {},
      toggle: async () => {
        if (video.srcObject) {
          turnOff();
        } else {
          await turnOn();
        }
      },
    },
    size: () => {
      const { videoHeight: height, videoWidth: width } = video;
      if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) {
        size = { height, width };
      }
      return size;
    },
    stop: () => {
      counter.stop();
      turnOff();
    },
  };
};

export const createFileVideo = () => {
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  return video;
};

export const openFile = async (file: File, video: HTMLVideoElement): Promise<VideoCapture> => {
  video.src = URL.createObjectURL(file);
  try {
    await video.play();
    if (video.videoWidth === 0) {
      throw new DOMException("The video has no playable picture", "NotSupportedError");
    }
  } catch (error) {
    video.pause();
    URL.revokeObjectURL(video.src);
    throw error;
  }
  const size = { height: video.videoHeight, width: video.videoWidth };
  const counter = countFrames(video);
  return {
    audible: video,
    frameNumber: counter.frameNumber,
    hasLiveSound: () => false,
    image: video,
    playback: {
      paused: () => video.paused,
      rewind: () => {
        video.currentTime = 0;
      },
      toggle: async () => {
        if (video.paused) {
          await video.play();
        } else {
          video.pause();
        }
      },
    },
    size: () => size,
    stop: () => {
      counter.stop();
      video.pause();
      URL.revokeObjectURL(video.src);
    },
  };
};

export const SAMPLE_VIDEO_URL = "https://assets.tidy.stream/big-buck-bunny-1440p30.mp4";

export const loadSampleVideo = async (
  signal: AbortSignal,
  onProgress: (ratio: number | null) => void,
) => {
  const response = await fetch(SAMPLE_VIDEO_URL, { signal });
  if (!response.ok || !response.body) {
    throw new Error(`The sample video responded with ${response.status}`);
  }
  const total = Number(response.headers.get("content-length"));
  let loaded = 0;
  const counted = response.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform: (chunk, controller) => {
        loaded += chunk.byteLength;
        if (!signal.aborted) {
          onProgress(loaded < total ? loaded / total : null);
        }
        controller.enqueue(chunk);
      },
    }),
  );
  const blob = await new Response(counted).blob();
  return new File([blob], "big-buck-bunny-1440p30.mp4", { type: "video/mp4" });
};
