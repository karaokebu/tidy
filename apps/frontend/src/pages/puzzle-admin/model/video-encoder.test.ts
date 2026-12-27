import { describe, expect, it } from "vitest";

import { restoreCapturedAt } from "#/pages/puzzle-admin/model/video-encoder.ts";

const now = Date.UTC(2026, 11, 27, 18, 21, 19, 142);

describe("restoreCapturedAt", () => {
  it.each([0, 33.25, 720, 1268])(
    "restores a time cut to 32 bits from a frame encoded %d ms ago",
    (lag) => {
      const capturedAt = now - lag;
      expect(restoreCapturedAt((capturedAt * 1000) % 2 ** 32, now)).toBe(capturedAt);
    },
  );

  it("restores a frame from before the 32-bit time started over", () => {
    const startedOver = (Math.ceil((now * 1000) / 2 ** 32) * 2 ** 32) / 1000;
    const capturedAt = Math.floor(startedOver) - 100;
    const latest = Math.ceil(startedOver) + 100;
    expect(restoreCapturedAt((capturedAt * 1000) % 2 ** 32, latest)).toBe(capturedAt);
  });

  it("keeps the times of encoders that return them whole", () => {
    expect(restoreCapturedAt((now - 720) * 1000, now)).toBe(now - 720);
    expect(restoreCapturedAt(0, 0)).toBe(0);
    expect(restoreCapturedAt(66_667, 133.333)).toBe(66.667);
  });
});
