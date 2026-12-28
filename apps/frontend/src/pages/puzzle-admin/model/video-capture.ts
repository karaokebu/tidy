import { openLiveAudioCapture } from "#/pages/puzzle-admin/model/audio-capture.ts";
import { reportError } from "#/shared/lib/monitoring.ts";

import type { AudioChunk } from "#/shared/lib/moq/index.ts";

export type SourceSize = { width: number; height: number };

export type VideoFile = {
  src: string;
  size: number;
  read: (start: number, end: number) => Promise<Uint8Array<ArrayBuffer>>;
  release: () => void;
};

export type VideoCapture = {
  size: () => SourceSize;
  image: CanvasImageSource;
  audible: HTMLMediaElement | null;
  hasLiveSound: () => boolean;
  stop: () => void;
  playback: { toggle: () => Promise<void>; paused: () => boolean; rewind: () => void };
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
  let size: SourceSize = { height: video.videoHeight, width: video.videoWidth };
  return {
    audible: null,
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
    stop: turnOff,
  };
};

export const openFile = async (file: VideoFile): Promise<VideoCapture> => {
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  video.src = file.src;
  const close = () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
    file.release();
  };
  try {
    await video.play();
    if (video.videoWidth === 0) {
      throw new DOMException("The video has no playable picture", "NotSupportedError");
    }
  } catch (error) {
    close();
    throw error;
  }
  const size = { height: video.videoHeight, width: video.videoWidth };
  return {
    audible: video,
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
    stop: close,
  };
};

export const localVideo = (blob: Blob): VideoFile => {
  const src = URL.createObjectURL(blob);
  return {
    read: async (start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer()),
    release: () => {
      URL.revokeObjectURL(src);
    },
    size: blob.size,
    src,
  };
};

export const SAMPLE_VIDEO_URL = "https://assets.tidy.stream/big-buck-bunny.mp4";

export const loadSampleVideo = async (signal: AbortSignal): Promise<VideoFile> => {
  const cache = "caches" in globalThis ? await caches.open("sample-video").catch(() => null) : null;
  const stored = await cache?.match(SAMPLE_VIDEO_URL).catch(() => null);
  const kept = await stored?.blob().catch(() => null);
  if (kept) {
    return localVideo(kept);
  }
  const response = await fetch(SAMPLE_VIDEO_URL, { signal });
  const size = Number(response.headers.get("content-length"));
  if (!response.ok || !response.body || !(size > 0)) {
    throw new Error(`The sample video responded with ${response.status}`);
  }
  const bytes = new Uint8Array(size);
  const arrival = { ended: false, loaded: 0, waiting: [] as (() => void)[] };
  const wake = () => {
    for (const resolve of arrival.waiting.splice(0)) {
      resolve();
    }
  };
  response.body
    .pipeTo(
      new WritableStream<Uint8Array>({
        write: (chunk) => {
          bytes.set(chunk.subarray(0, size - arrival.loaded), arrival.loaded);
          arrival.loaded += chunk.byteLength;
          wake();
        },
      }),
    )
    .then(async () => {
      if (!cache || arrival.loaded !== size) {
        return;
      }
      await caches.delete("sample-video");
      const emptied = await caches.open("sample-video");
      await emptied.put(SAMPLE_VIDEO_URL, new Response(new Blob([bytes], { type: "video/mp4" })));
    })
    .catch((error: unknown) => {
      if (!signal.aborted) {
        reportError("Could not finish loading the sample video", error);
      }
    })
    .finally(() => {
      arrival.ended = true;
      wake();
    });
  return {
    read: async (start, end) => {
      while (arrival.loaded < end) {
        if (arrival.ended) {
          throw new Error("The sample video stopped arriving");
        }
        // oxlint-disable-next-line no-await-in-loop -- 続きが届くたびに確かめ直す
        await new Promise<void>((resolve) => {
          arrival.waiting.push(resolve);
        });
      }
      return bytes.slice(start, end);
    },
    release: () => {},
    size,
    src: SAMPLE_VIDEO_URL,
  };
};
