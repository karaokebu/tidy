import { describe, expect, it } from "vitest";

import { streamHealth } from "#/pages/puzzle-tile/model/stream-health.ts";

import type { FrameDecoderStats } from "#/shared/lib/moq/index.ts";

const stats = (overrides: Partial<FrameDecoderStats> = {}): FrameDecoderStats => ({
  bytes: 0,
  codec: "avc1.42e033 3840×2160",
  decoded: 2,
  dropped: 0,
  lagMaxMs: 180,
  lagMs: 120,
  pending: 3,
  queued: 1,
  received: 0,
  shown: 0,
  shownDelayMs: 260,
  ...overrides,
});

describe("streamHealth", () => {
  it("turns the counters since the previous sample into Mbps, fps and dropped frames", () => {
    const health = streamHealth({
      current: stats({ bytes: 17_500_000, dropped: 7, shown: 450 }),
      elapsedMs: 10_000,
      network: { downlink: 10, effectiveType: "4g", rtt: 50, type: "wifi" },
      previous: stats({ bytes: 2_500_000, dropped: 4, shown: 150 }),
      wsRttMs: 24,
    });
    expect(health).toMatchObject({
      codec: "avc1.42e033 3840×2160",
      downlinkMbps: 10,
      droppedFrames: 3,
      effectiveType: "4g",
      networkRttMs: 50,
      networkType: "wifi",
      receivedMbps: 12,
      videoFps: 30,
      wsRttMs: 24,
    });
  });

  it("counts from zero for the first sample of a decoder", () => {
    const health = streamHealth({
      current: stats({ bytes: 1_250_000, shown: 60 }),
      elapsedMs: 2000,
      network: null,
      previous: null,
      wsRttMs: null,
    });
    expect(health).toMatchObject({ downlinkMbps: null, receivedMbps: 5, videoFps: 30 });
  });

  it("reports no rates while there is no decoder", () => {
    const health = streamHealth({
      current: null,
      elapsedMs: 10_000,
      network: null,
      previous: null,
      wsRttMs: 30,
    });
    expect(health).toMatchObject({ codec: null, receivedMbps: null, videoFps: null, wsRttMs: 30 });
  });
});
