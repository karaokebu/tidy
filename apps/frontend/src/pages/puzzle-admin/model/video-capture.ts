import { loadImage } from "#/entities/puzzle/index.ts";

export type VideoCapture = {
  size: { width: number; height: number };
  image: CanvasImageSource;
  audible: HTMLMediaElement | null;
  stop: () => void;
  playback: { toggle: () => Promise<void>; paused: () => boolean; rewind: () => void };
};

export const openCamera = async (frameRate: number): Promise<VideoCapture> => {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  const turnOn = async () => {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "environment",
        frameRate,
        height: { ideal: 1080 },
        width: { ideal: 1920 },
      },
    });
    await video.play();
  };
  const turnOff = () => {
    if (video.srcObject instanceof MediaStream) {
      for (const track of video.srcObject.getTracks()) {
        track.stop();
      }
    }
    video.srcObject = null;
  };
  await turnOn();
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
    size: { height: video.videoHeight, width: video.videoWidth },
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
  } catch (error) {
    URL.revokeObjectURL(video.src);
    throw error;
  }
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
    size: { height: video.videoHeight, width: video.videoWidth },
    stop: () => {
      video.pause();
      URL.revokeObjectURL(video.src);
    },
  };
};

export const openStill = async (url: string): Promise<VideoCapture> => {
  const image = await loadImage(url);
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
    size: { height: image.naturalHeight, width: image.naturalWidth },
    stop: () => {},
  };
};
