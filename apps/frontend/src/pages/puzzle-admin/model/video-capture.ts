import { loadImage } from "#/entities/puzzle/index.ts";

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- DOM の型に足すには interface の宣言マージが要る
  interface MediaStreamTrack {
    restrictTo?: (target: object | null) => Promise<void>;
  }

  // oxlint-disable-next-line typescript/consistent-type-definitions -- DOM の型に足すには interface の宣言マージが要る
  interface DisplayMediaStreamOptions {
    preferCurrentTab?: boolean;
  }

  const RestrictionTarget: { fromElement: (element: Element) => Promise<object> };
}

export type SourceSize = { width: number; height: number };

export type VideoCapture = {
  size: () => SourceSize;
  image: CanvasImageSource;
  audible: HTMLMediaElement | null;
  stop: () => void;
  playback: { toggle: () => Promise<void>; paused: () => boolean; rewind: () => void };
};

export const openDevice = async (
  kind: "camera" | "screen" | "youtube",
  { frameRate, player }: { frameRate: number; player: Element | null },
  onEnded: () => void,
): Promise<VideoCapture> => {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  const turnOff = () => {
    if (video.srcObject instanceof MediaStream) {
      for (const track of video.srcObject.getTracks()) {
        track.stop();
      }
    }
    video.srcObject = null;
  };
  const turnOn = async () => {
    const stream = await (kind === "screen" || kind === "youtube"
      ? navigator.mediaDevices.getDisplayMedia({
          audio: false,
          preferCurrentTab: kind === "youtube",
          video: { frameRate },
        })
      : navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: "environment",
            frameRate,
            height: { ideal: 1080 },
            width: { ideal: 1920 },
          },
        }));
    if (kind === "youtube") {
      try {
        const [track] = stream.getVideoTracks();
        if (!player || !track.restrictTo) {
          throw new DOMException("This browser can't show only the player", "NotSupportedError");
        }
        await track.restrictTo(await RestrictionTarget.fromElement(player));
      } catch (error) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        throw error;
      }
    }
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
  };
  await turnOn();
  let size: SourceSize = { height: video.videoHeight, width: video.videoWidth };
  return {
    audible: null,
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

export const openStill = async (url: string): Promise<VideoCapture> => {
  const image = await loadImage(url);
  const size = { height: image.naturalHeight, width: image.naturalWidth };
  return {
    audible: null,
    image,
    playback: {
      paused: () => false,
      rewind: () => {},
      toggle: async () => {
        await Promise.resolve();
      },
    },
    size: () => size,
    stop: () => {},
  };
};

export const loadSampleVideo = async (
  signal: AbortSignal,
  onProgress: (ratio: number | null) => void,
) => {
  const response = await fetch("https://assets.tidy.stream/big-buck-bunny.mp4", { signal });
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
  return new File([blob], "big-buck-bunny.mp4", { type: "video/mp4" });
};
