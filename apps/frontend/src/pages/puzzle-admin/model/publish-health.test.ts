import { describe, expect, it } from "vitest";

import { publishHealth, type PublishCounters } from "#/pages/puzzle-admin/model/publish-health.ts";

const counters = ({
  encoder,
  ...overrides
}: Partial<Omit<PublishCounters, "encoder">> & {
  encoder?: Partial<PublishCounters["encoder"]>;
} = {}): PublishCounters => ({
  encoder: {
    backlogged: 0,
    bytes: 0,
    codec: "avc1.42e033 3840×2160@30",
    frames: 0,
    queued: 0,
    ...encoder,
  },
  ticks: 0,
  transport: { bytesSent: 0, estimatedSendRate: 20_000_000, rttMs: 18 },
  ...overrides,
});

describe("publishHealth", () => {
  it("turns the counters since the previous sample into rates", () => {
    const health = publishHealth({
      current: counters({
        encoder: { backlogged: 9, bytes: 17_500_000, frames: 450, queued: 2 },
        ticks: 900,
        transport: { bytesSent: 20_000_000, estimatedSendRate: 20_000_000, rttMs: 18 },
      }),
      elapsedMs: 10_000,
      previous: counters({
        encoder: { backlogged: 4, bytes: 2_500_000, frames: 150 },
        ticks: 300,
        transport: { bytesSent: 5_000_000, estimatedSendRate: 20_000_000, rttMs: 20 },
      }),
    });
    expect(health).toEqual({
      backloggedFrames: 5,
      codec: "avc1.42e033 3840×2160@30",
      encodedFps: 30,
      encodedMbps: 12,
      estimatedSendMbps: 20,
      queued: 2,
      relayConnected: true,
      relayRttMs: 18,
      sentMbps: 12,
      ticksPerSecond: 60,
    });
  });

  it("leaves out what the relay connection can't tell while it is down or just came back", () => {
    const offline = publishHealth({
      current: counters({ transport: null }),
      elapsedMs: 10_000,
      previous: counters(),
    });
    expect(offline).toMatchObject({
      estimatedSendMbps: null,
      relayConnected: false,
      relayRttMs: null,
      sentMbps: null,
    });
    const back = publishHealth({
      current: counters(),
      elapsedMs: 10_000,
      previous: counters({ transport: null }),
    });
    expect(back).toMatchObject({ relayConnected: true, sentMbps: null });
  });
});
