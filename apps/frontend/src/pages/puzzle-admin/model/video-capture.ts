import { openLiveAudioCapture } from "#/pages/puzzle-admin/model/audio-capture.ts";
import { tabId } from "#/shared/lib/tab-id.ts";

import type { AudioChunk } from "#/shared/lib/moq/index.ts";

export type SourceSize = { width: number; height: number };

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

export const openFile = async (file: File): Promise<VideoCapture> => {
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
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
    stop: () => {
      video.pause();
      URL.revokeObjectURL(video.src);
    },
  };
};

export const SAMPLE_VIDEO_URL = "https://assets.tidy.stream/big-buck-bunny.mp4";

type VideoLoading = { signal: AbortSignal; onProgress: (ratio: number | null) => void };

let storeLock: Promise<void> | null = null;

const openVideoStore = async (size: number) => {
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error("The size of the video is unknown");
  }
  const { quota = 0, usage = 0 } = await navigator.storage.estimate();
  if (quota - usage < size) {
    throw new DOMException("Not enough storage for the video", "QuotaExceededError");
  }
  const root = await navigator.storage.getDirectory();
  const videos = await root.getDirectoryHandle("videos", { create: true });
  const name = tabId();
  storeLock ??= new Promise<void>((resolve, reject) => {
    navigator.locks
      .request(`video-${name}`, async () => {
        resolve();
        await new Promise(() => {});
      })
      .catch(reject);
  });
  await storeLock;
  const { held = [] } = await navigator.locks.query();
  for await (const entry of videos.keys()) {
    if (entry !== name && !held.some((lock) => lock.name === `video-${entry}`)) {
      await videos.removeEntry(entry).catch(() => {});
    }
  }
  return videos.getFileHandle(name, { create: true });
};

const storeVideo = async (
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  { name, size, type }: { name: string; size: number; type: string },
  { signal, onProgress }: VideoLoading,
) => {
  const handle = await openVideoStore(size);
  let stored = 0;
  await body
    .pipeThrough(
      new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform: (chunk, controller) => {
          stored += chunk.byteLength;
          if (!signal.aborted) {
            onProgress(stored < size ? stored / size : null);
          }
          controller.enqueue(chunk);
        },
      }),
    )
    .pipeTo(await handle.createWritable(), { signal });
  return new File([await handle.getFile()], name, { type });
};

export const loadVideo = async (upload: File | null, loading: VideoLoading) => {
  if (upload) {
    const stored = await storeVideo(upload.stream(), upload, loading);
    return stored;
  }
  const response = await fetch(SAMPLE_VIDEO_URL, { signal: loading.signal });
  if (!response.ok || !response.body) {
    throw new Error(`The sample video responded with ${response.status}`);
  }
  const stored = await storeVideo(
    response.body,
    {
      name: "big-buck-bunny.mp4",
      size: Number(response.headers.get("content-length")),
      type: "video/mp4",
    },
    loading,
  );
  return stored;
};
