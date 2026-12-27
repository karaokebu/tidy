import { describe, expect, it } from "vitest";

import { debugRows, playbackRows } from "#/pages/puzzle-admin/model/debug-stats.ts";
import { VIDEO_QUALITIES } from "#/pages/puzzle-admin/model/video-quality.ts";

type Sample = Parameters<typeof debugRows>[0];

const valuesOf = (speed: Partial<Sample["speed"]>, phones = 2) =>
  Object.fromEntries(
    debugRows({
      phones,
      quality: { quality: VIDEO_QUALITIES[1], qualityFrom: "default" },
      speed: { down: null, message: "", step: "idle", up: null, ...speed },
    }).map(({ label, value }) => [label, value]),
  );

const up = { mbps: 12, timedOut: false };

describe("debugRows", () => {
  it("follows the test from the upload to the result", () => {
    const down = { mbps: 21.34, timedOut: false };
    expect(valuesOf({}).speed).toBe("not tested");
    expect(valuesOf({ step: "up" }).speed).toBe("testing ↑…");
    expect(valuesOf({ step: "up", up }).speed).toBe("↑12.0Mbps · testing");
    expect(valuesOf({ step: "down", up }).speed).toBe("↑12.0 ↓–Mbps · testing");
    expect(valuesOf({ down, step: "down", up }).speed).toBe("↑12.0 ↓21.3Mbps · testing");
    expect(valuesOf({ down, step: "done", up }).speed).toBe("↑12.0 ↓21.3Mbps");
  });

  it("judges the result by how many phones have joined", () => {
    const done = { down: { mbps: 26, timedOut: false }, step: "done", up } as const;
    expect(valuesOf(done, 3)["2K"]).toBe("ok · needs ↑10.0 ↓25.4");
    expect(valuesOf(done, 4)["2K"]).toBe("too slow · needs ↑10.0 ↓33.8");
  });

  it("says when the upload ran out of time and when the test failed", () => {
    expect(valuesOf({ step: "down", up: { mbps: 5.33, timedOut: true } }).speed).toBe(
      "↑<5.3 ↓–Mbps · testing",
    );
    expect(valuesOf({ message: "offline", step: "failed" }).speed).toBe("failed · offline");
  });

  it("shows the quality and what decided it", () => {
    expect(valuesOf({}).quality).toBe("2K · by default");
  });
});

describe("playbackRows", () => {
  const sample: Parameters<typeof playbackRows>[0] = {
    at: 0,
    drawn: 0,
    recording: { failure: null, ratio: 0.426, status: "recording" },
    video: { dropped: 0, frames: 0 },
  };
  const rowsOf = (current: typeof sample, previous: typeof sample | null) =>
    Object.fromEntries(playbackRows(current, previous).map(({ label, value }) => [label, value]));

  it("shows the rates per second since the previous sample", () => {
    const later = { ...sample, at: 2000, drawn: 120, video: { dropped: 10, frames: 48 } };
    expect(rowsOf(later, sample)).toEqual({
      draw: "60fps",
      record: "42% · recording",
      video: "24fps · 5 dropped/s",
    });
  });

  it("waits for a second sample before showing rates", () => {
    expect(rowsOf(sample, null)).toEqual({ draw: "–", record: "42% · recording", video: "–" });
  });

  it("says how far the recording got and what it is doing", () => {
    const stopped = {
      ...sample,
      recording: { failure: "EncodingError: closed", ratio: 0.8, status: "stopped" } as const,
    };
    expect(rowsOf(stopped, null).record).toBe("80% · stopped · EncodingError: closed");
  });

  it("shows nothing while no video is playing", () => {
    expect(rowsOf({ ...sample, recording: null, video: null }, null).record).toBe("–");
  });
});
