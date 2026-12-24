import { describe, expect, it } from "vitest";

import { publishRows, type PublishSample } from "#/pages/puzzle-admin/model/publish-stats.ts";

const track = {
  bytes: 0,
  frames: 0,
  height: 1920,
  skipped: 0,
  track: "tile/abcdef123456",
  width: 1080,
};

const sample = (overrides: Partial<PublishSample>): PublishSample => ({
  at: 0,
  frameRate: 60,
  kind: "file",
  source: { height: 2160, width: 3840 },
  tick: { gapMaxMs: 0, ticks: 0, workMaxMs: 0, workMs: 0 },
  tracks: [track],
  transport: { bytesSent: 0, estimatedSendRate: null, rttMs: null },
  ...overrides,
});

const valueOf = (rows: ReturnType<typeof publishRows>, label: string) =>
  rows.find((row) => row.label === label)?.value;

describe("publishRows", () => {
  it("reports idle when nothing is being published", () => {
    expect(publishRows(null, null)).toEqual([{ label: "pub", value: "idle" }]);
  });

  it("turns counters into rates between two samples", () => {
    const rows = publishRows(
      sample({
        at: 500,
        tick: { gapMaxMs: 41, ticks: 25, workMaxMs: 12.34, workMs: 100 },
        tracks: [{ ...track, bytes: 62_500, frames: 20, skipped: 5 }],
        transport: { bytesSent: 31_250, estimatedSendRate: 8_000_000, rttMs: 38.4 },
      }),
      sample({}),
    );
    expect(valueOf(rows, "src")).toBe("file · 3840×2160 · target 60fps");
    expect(valueOf(rows, "tick")).toBe("50/s · avg 20ms (max 41ms)");
    expect(valueOf(rows, "work")).toBe("avg 4.0ms (max 12.3ms)");
    expect(valueOf(rows, "enc")).toBe("1 tracks · 1000kbps · skip 5 (10/s)");
    expect(valueOf(rows, "net")).toBe("sent 500kbps · est 8000kbps · rtt 38ms");
    expect(valueOf(rows, "abcdef")).toBe("1080×1920 · 40fps · 1000kbps · skip 5");
  });

  it("does not count a track that just appeared as a burst", () => {
    const rows = publishRows(
      sample({
        at: 500,
        tick: { gapMaxMs: 20, ticks: 30, workMaxMs: 1, workMs: 30 },
        tracks: [
          { ...track, bytes: 6250, frames: 30 },
          { ...track, bytes: 900_000, frames: 300, track: "tile/fresh0" },
        ],
      }),
      sample({}),
    );
    expect(valueOf(rows, "enc")).toBe("2 tracks · 100kbps · skip 0 (0/s)");
    expect(valueOf(rows, "fresh0")).toBe("1080×1920 · skip 0");
  });

  it("does not report a negative rate after the encoders restart", () => {
    const rows = publishRows(
      sample({ at: 500, tick: { gapMaxMs: 0, ticks: 3, workMaxMs: 0, workMs: 0 } }),
      sample({
        tick: { gapMaxMs: 0, ticks: 900, workMaxMs: 0, workMs: 500 },
        tracks: [{ ...track, bytes: 9000, frames: 40 }],
      }),
    );
    expect(valueOf(rows, "tick")).toBe("–");
    expect(valueOf(rows, "abcdef")).toBe("1080×1920 · 0fps · 0kbps · skip 0");
  });

  it("says when the relay is offline or the transport has no counters", () => {
    const offline = publishRows(sample({ transport: null }), null);
    const silent = publishRows(
      sample({ transport: { bytesSent: null, estimatedSendRate: null, rttMs: null } }),
      null,
    );
    expect(valueOf(offline, "net")).toBe("relay offline");
    expect(valueOf(silent, "net")).toBe("no stats");
  });
});
