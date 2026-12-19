import { describe, expect, it } from "vitest";

import { placedOf, topsMeet } from "#/placing.ts";
import { phone } from "#/testing/tiles.ts";

describe("topsMeet", () => {
  const id = "00000000-0000-4000-8000-000000000000";

  it("rejects two phones whose top edges face each other", () => {
    const upper = placedOf({ id, rotation: 180, x: 0, y: 0 }, phone);
    const lower = placedOf({ id, rotation: 0, x: 30, y: phone.bodyHeightMm }, phone);
    expect(topsMeet(upper, lower)).toBe(true);
  });

  it("accepts phones side by side and top to bottom", () => {
    const base = placedOf({ id, rotation: 0, x: 0, y: 0 }, phone);
    const beside = placedOf({ id, rotation: 0, x: phone.bodyWidthMm, y: 0 }, phone);
    const below = placedOf({ id, rotation: 0, x: 0, y: phone.bodyHeightMm }, phone);
    expect(topsMeet(base, beside)).toBe(false);
    expect(topsMeet(base, below)).toBe(false);
  });
});
