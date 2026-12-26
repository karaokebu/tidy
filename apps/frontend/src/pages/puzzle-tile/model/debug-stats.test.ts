import { describe, expect, it } from "vitest";

import { debugRows, eventRows, type DebugSample } from "#/pages/puzzle-tile/model/debug-stats.ts";

const media = {
  bytes: 0,
  codec: "avc1.42e02a 720×1280",
  decoded: 2,
  dropped: 0,
  lagMaxMs: 140,
  lagMs: 85,
  pending: 12,
  queued: 0,
  received: 0,
  shown: 0,
  shownDelayMs: 2003,
};

const sample = (overrides: Partial<DebugSample>): DebugSample => ({
  at: 0,
  clock: { offsetMs: -3.4, rttMs: 42 },
  frames: 0,
  media: null,
  network: null,
  picture: null,
  serverNow: Date.UTC(2026, 0, 1, 12, 34, 56, 789),
  tile: {
    angle: 90,
    device: "iPhone 15 (catalog)",
    dpr: 3,
    id: "0123456789abcdef",
    mediaStatus: "ready",
    phase: "playing",
    resolution: "1179×2556",
    status: "open",
  },
  view: {
    layout: { height: 682, width: 1180 },
    orientation: "portrait-primary",
    screen: { height: 1180, width: 820 },
    visual: { height: 1042, scale: 1, width: 820 },
  },
  ...overrides,
});

const valueOf = (rows: ReturnType<typeof debugRows>, label: string) =>
  rows.find((row) => row.label === label)?.value;

describe("debugRows", () => {
  it("turns counters into rates between two samples", () => {
    const rows = debugRows(
      sample({ at: 500, frames: 30, media: { ...media, bytes: 62_500, shown: 15 } }),
      sample({ at: 0, frames: 0, media }),
    );
    expect(valueOf(rows, "fps")).toBe("draw 60 · video 30");
    expect(valueOf(rows, "video")).toBe("avc1.42e02a 720×1280 · 1000kbps");
    expect(valueOf(rows, "moq")).toBe("recv 85ms (max 140ms) · shown 2003ms");
    expect(valueOf(rows, "ws")).toBe("open · rtt 42ms · offset -3ms");
  });

  it("does not report a negative rate after the decoder restarts", () => {
    const rows = debugRows(
      sample({ at: 500, media: { ...media, bytes: 10, shown: 1 } }),
      sample({ media: { ...media, bytes: 9000, shown: 40 } }),
    );
    expect(valueOf(rows, "fps")).toBe("draw 0 · video 0");
  });

  it("shows what the browser reports about the network", () => {
    const rows = debugRows(
      sample({ network: { downlink: 10, effectiveType: "4g", rtt: 50, type: "wifi" } }),
      null,
    );
    expect(valueOf(rows, "net")).toBe("wifi · 4g · ↓10Mbps · rtt 50ms");
    const unsupported = debugRows(sample({}), null);
    expect(valueOf(unsupported, "net")).toBe("unsupported");
  });

  it("shows the layout viewport next to the visual viewport and the screen", () => {
    const rows = debugRows(sample({}), null);
    expect(valueOf(rows, "view")).toBe("layout 1180×682 · visual 820×1042 @1.00");
    expect(valueOf(rows, "scr")).toBe("820×1180 · portrait-primary");
    const { view } = sample({});
    const unsupported = debugRows(sample({ view: { ...view, visual: null } }), null);
    expect(valueOf(unsupported, "view")).toBe("layout 1180×682 · visual –");
  });
});

const qualityOf = (width: number, height: number) => {
  const picture = {
    frame: { height, width },
    screenPxPerMm: 18,
    videoPxPerMm: 9,
    view: { height: 140, width: 65 },
  };
  const rows = debugRows(sample({ picture }), null);
  return valueOf(rows, "quality");
};

describe("the quality row", () => {
  it("names the quality that arrived and how much of the screen it fills", () => {
    expect(qualityOf(2560, 1440)).toBe("2K · own part 585×1260 (50% of screen)");
    const waiting = debugRows(sample({}), null);
    expect(valueOf(waiting, "quality")).toBe("–");
  });

  it("names a cropped wall by its area", () => {
    expect(qualityOf(962, 956)).toMatch(/^HD/);
    expect(qualityOf(1802, 1792)).toMatch(/^2K/);
    expect(qualityOf(1280, 720)).toMatch(/^HD/);
    expect(qualityOf(3840, 2160)).toMatch(/^4K/);
  });
});

describe("eventRows", () => {
  it("lists the latest events with the time they happened", () => {
    const at = new Date(2026, 0, 1, 12, 34, 56, 789).getTime();
    const events = Array.from({ length: 10 }, (_, i) => ({ at: at + i, name: `event ${i}` }));
    const rows = eventRows(events);
    expect(rows).toHaveLength(8);
    expect(rows.at(0)).toEqual({ label: "e1", value: "12:34:56.791 event 2" });
    expect(rows.at(-1)).toEqual({ label: "e8", value: "12:34:56.798 event 9" });
  });
});
