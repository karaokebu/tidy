import { describe, expect, it } from "vitest";

import { switchPointFor } from "#/pages/puzzle-admin/model/switch-point.ts";

const video = { durationMs: 20_000, leadMs: 2000 };

describe("switchPointFor", () => {
  it("picks the first group that starts after the lead", () => {
    expect(switchPointFor({ mediaAt: 4100, paused: false }, video)).toEqual({
      nextLap: false,
      startAtMs: 8000,
    });
    expect(switchPointFor({ mediaAt: 4000, paused: false }, video).startAtMs).toBe(6000);
  });

  it("picks the start of the next lap when no whole group is left", () => {
    expect(switchPointFor({ mediaAt: 16_000, paused: false }, video)).toEqual({
      nextLap: false,
      startAtMs: 18_000,
    });
    expect(switchPointFor({ mediaAt: 16_100, paused: false }, video)).toEqual({
      nextLap: true,
      startAtMs: 0,
    });
    expect(
      switchPointFor({ mediaAt: 500, paused: false }, { ...video, durationMs: 1500 }).nextLap,
    ).toBe(true);
  });

  it("stays in the group on the screen while the video is paused", () => {
    expect(switchPointFor({ mediaAt: 5000, paused: true }, video)).toEqual({
      nextLap: false,
      startAtMs: 4000,
    });
  });
});
