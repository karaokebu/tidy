import { afterEach, describe, expect, it, vi } from "vitest";

import { captureSource, sourceOf } from "#/entities/puzzle/model/source.ts";

const of = (path: string, referrer = "") =>
  sourceOf(new URL(path, "https://example.com"), referrer);

describe("where a tab came from", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("prefers an invite, then utm_source, then the referrer host", () => {
    expect(of("/puzzles/1234?utm_source=x", "https://t.co/a").source).toBe("invite");
    expect(of("/en/puzzles/1234", "https://t.co/a").source).toBe("invite");
    expect(of("/?utm_source=X&utm_medium=social&utm_campaign=launch", "https://t.co/a")).toEqual({
      referrerHost: "t.co",
      source: "x",
      utmCampaign: "launch",
      utmMedium: "social",
    });
    expect(of("/", "https://t.co/secret?q=1").source).toBe("t.co");
    expect(of("/").source).toBe("unknown");
  });

  it("ignores its own pages and values that are not plain labels", () => {
    expect(of("/puzzles/new", "https://example.com/puzzles/1234").source).toBe("unknown");
    expect(of("/puzzles/1234/admin").source).toBe("unknown");
    expect(of("/?utm_source=me@example.com").source).toBe("unknown");
  });

  it("keeps the first answer for the life of the tab", () => {
    const items = new Map<string, string>();
    const location = { href: "https://example.com/?utm_source=x" };
    vi.stubGlobal("document", { referrer: "" });
    vi.stubGlobal("window", {
      location,
      sessionStorage: {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
          items.set(key, value);
        },
      },
    });
    expect(captureSource().source).toBe("x");
    location.href = "https://example.com/puzzles/1234";
    expect(captureSource().source).toBe("x");
  });
});
