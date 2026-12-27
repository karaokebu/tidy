import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { daysSinceFirst } from "#/entities/puzzle/model/first-play.ts";

describe("days since the first play", () => {
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
          items.set(key, value);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stays 0 on the first day and then counts calendar days", () => {
    expect(daysSinceFirst(new Date(2026, 11, 27, 10))).toBe(0);
    expect(daysSinceFirst(new Date(2026, 11, 27, 23))).toBe(0);
    expect(daysSinceFirst(new Date(2026, 11, 28, 9))).toBe(1);
    expect(daysSinceFirst(new Date(2027, 0, 3, 9))).toBe(7);
  });

  it("never goes negative when the clock moves back", () => {
    daysSinceFirst(new Date(2026, 11, 27));
    expect(daysSinceFirst(new Date(2026, 11, 20))).toBe(0);
  });
});
