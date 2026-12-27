import { describe, expect, it } from "vitest";

import { createRecordingPlayer } from "#/pages/puzzle-admin/model/recording-player.ts";

import type { EncodedFrame } from "#/pages/puzzle-admin/model/video-encoder.ts";

const video = (until: number): EncodedFrame[] =>
  Array.from({ length: until / 100 }, (_, index) => ({
    capturedAt: index * 100,
    data: new Uint8Array([index]),
    key: index % 10 === 0,
    setup: null,
  }));

const startPlaying = (recorded: number, complete = true) => {
  const player = createRecordingPlayer({
    complete: () => complete,
    durationMs: 3000,
    frames: () => video(recorded),
  });
  let after = 0;
  let continuing = false;
  const take = (capturedAt: number, mediaAt: number, resume = continuing) => {
    const taken = player.take({ after, capturedAt, continuing: resume, mediaAt });
    continuing = taken !== null;
    after = taken?.at(-1)?.capturedAt ?? after;
    return taken?.map((frame) => [frame.capturedAt, frame.data[0]]) ?? null;
  };
  return take;
};

describe("createRecordingPlayer", () => {
  it("joins at a key frame and then sends every frame that has come due", () => {
    const at = startPlaying(3000);
    expect(at(10_500, 500)).toBeNull();
    expect(at(11_010, 1010)).toEqual([[11_000, 10]]);
    expect(at(11_050, 1050)).toEqual([]);
    expect(at(11_210, 1210)).toEqual([
      [11_100, 11],
      [11_200, 12],
    ]);
  });

  it("carries on from the first frame when the video loops", () => {
    const at = startPlaying(3000);
    at(12_000, 2000);
    at(12_400, 2400);
    at(12_800, 2800);
    expect(at(13_110, 110)).toEqual([
      [12_900, 29],
      [13_000, 0],
      [13_100, 1],
    ]);
  });

  it("hands over to live encoding where the recording has not got to yet", () => {
    const at = startPlaying(2000, false);
    at(11_000, 1000);
    at(11_400, 1400);
    at(11_800, 1800);
    expect(at(11_950, 1950)).toEqual([[11_900, 19]]);
    expect(at(12_000, 2000)).toBeNull();
    expect(at(13_000, 0)).toEqual([[13_000, 0]]);
  });

  it("follows a small stall of the video at the next key frame", () => {
    const at = startPlaying(3000);
    at(10_000, 0);
    at(10_400, 400);
    at(10_900, 800);
    expect(at(11_000, 900)).toEqual([]);
    expect(at(11_100, 1000)).toEqual([[11_100, 10]]);
  });

  it("lets go when the video jumps, and after live frames were sent in between", () => {
    const at = startPlaying(3000);
    at(10_000, 0);
    expect(at(10_100, 1500)).toBeNull();
    expect(at(10_600, 2000)).toEqual([[10_600, 20]]);
    expect(at(10_700, 2100, false)).toBeNull();
  });

  it("never sends a frame at or before the last one", () => {
    const player = createRecordingPlayer({
      complete: () => true,
      durationMs: 3000,
      frames: () => video(3000),
    });
    const taken = player.take({
      after: 11_020,
      capturedAt: 11_030,
      continuing: false,
      mediaAt: 1030,
    });
    expect(taken?.map((frame) => frame.capturedAt)).toEqual([11_021]);
  });
});
