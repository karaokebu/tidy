import { describe, expect, it } from "vitest";

import {
  firstArrival,
  handoverAction,
  handoverBytes,
  RELAY_HANDOVER,
} from "#/pages/puzzle-tile/model/relay-handover.ts";

const MIB = 1024 * 1024;

const link = (latest: number, bytes = 0, lastArrival = 0) => ({ bytes, lastArrival, latest });

describe("handoverBytes", () => {
  const iPhoneSafari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Mobile/15E148 Safari/604.1";
  const iPhoneChrome =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1";
  const androidChrome =
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";

  it("hands over between 11 and 12 MiB on WebKit, spread by the random value", () => {
    expect(handoverBytes(iPhoneSafari, 0)).toBe(11 * MIB);
    expect(handoverBytes(iPhoneSafari, 1)).toBe(12 * MIB);
    expect(handoverBytes(iPhoneChrome, 0.5)).toBe(11.5 * MIB);
  });

  it("never hands over outside WebKit", () => {
    expect(handoverBytes(androidChrome, 0)).toBe(Infinity);
  });
});

describe("firstArrival", () => {
  it("passes a frame once and drops the copy from the other connection", () => {
    const seen = new Set<number>();
    expect(firstArrival(seen, 1)).toBe(true);
    expect(firstArrival(seen, 2)).toBe(true);
    expect(firstArrival(seen, 1)).toBe(false);
  });

  it("forgets the oldest frames so the memory stays bounded", () => {
    const seen = new Set<number>();
    for (let t = 0; t <= RELAY_HANDOVER.rememberedFrames; t++) {
      firstArrival(seen, t);
    }
    expect(seen.size).toBe(RELAY_HANDOVER.rememberedFrames);
    expect(firstArrival(seen, 0)).toBe(true);
  });
});

describe("handoverAction", () => {
  it("opens a new connection once the current one has received enough", () => {
    expect(
      handoverAction({ active: link(10, 12 * MIB), candidate: null, now: 0, threshold: 12 * MIB }),
    ).toBe("open");
    expect(
      handoverAction({ active: link(10, 11 * MIB), candidate: null, now: 0, threshold: 12 * MIB }),
    ).toBeNull();
  });

  it("keeps both connections until the new one has caught up with the old one", () => {
    const active = link(2000);
    expect(
      handoverAction({
        active,
        candidate: { ...link(1500), overlapped: true },
        now: 0,
        threshold: 12 * MIB,
      }),
    ).toBeNull();
    expect(
      handoverAction({
        active,
        candidate: { ...link(2000), overlapped: true },
        now: 0,
        threshold: 12 * MIB,
      }),
    ).toBe("switch");
  });

  it("waits for the old connection to deliver what the new one already has, when the new one started at a later group", () => {
    expect(
      handoverAction({
        active: link(1990, 0, 0),
        candidate: { ...link(2000), overlapped: false },
        now: 100,
        threshold: 12 * MIB,
      }),
    ).toBeNull();
  });

  it("switches without an overlap when the old connection has stopped delivering", () => {
    expect(
      handoverAction({
        active: link(1990, 0, 0),
        candidate: { ...link(2000), overlapped: false },
        now: RELAY_HANDOVER.idleMs,
        threshold: 12 * MIB,
      }),
    ).toBe("switch");
  });
});
