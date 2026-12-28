import { describe, expect, it } from "vitest";

import { countFrames } from "#/pages/puzzle-admin/model/video-capture.ts";

const fakeVideo = () => {
  let waiting: VideoFrameRequestCallback | null = null;
  return {
    present: () => {
      waiting?.(0, {
        expectedDisplayTime: 0,
        height: 1,
        mediaTime: 0,
        presentationTime: 0,
        presentedFrames: 0,
        width: 1,
      });
    },
    video: {
      cancelVideoFrameCallback: () => {
        waiting = null;
      },
      requestVideoFrameCallback: (callback: VideoFrameRequestCallback) => {
        waiting = callback;
        return 1;
      },
    },
  };
};

describe("countFrames", () => {
  it("changes the number only when the video shows a new frame", () => {
    const { present, video } = fakeVideo();
    let now = 0;
    const counter = countFrames(video, () => now);
    present();
    const first = counter.frameNumber();
    now = 33;
    expect(counter.frameNumber()).toBe(first);
    present();
    expect(counter.frameNumber()).not.toBe(first);
  });

  it("has no number while the browser does not report frames", () => {
    const { present, video } = fakeVideo();
    let now = 0;
    const counter = countFrames(video, () => now);
    expect(counter.frameNumber()).toBeNull();
    present();
    expect(counter.frameNumber()).not.toBeNull();
    now = 1000;
    expect(counter.frameNumber()).toBeNull();
  });
});
