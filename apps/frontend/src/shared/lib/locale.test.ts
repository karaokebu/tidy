import { describe, expect, it } from "vitest";

import { localeOfPathname, pathIn, preferredLocaleOf } from "#/shared/lib/locale.ts";

const preferred = (acceptLanguage?: string) =>
  preferredLocaleOf(
    new Request("https://tidy.stream/", {
      headers: acceptLanguage === undefined ? {} : { "Accept-Language": acceptLanguage },
    }),
  );

describe("preferredLocaleOf", () => {
  it("日本語が最優先なら日本語にする", () => {
    expect(preferred("ja,en-US;q=0.9,en;q=0.8")).toBe("ja");
    expect(preferred("ja-JP")).toBe("ja");
  });

  it("英語が日本語より優先なら英語にする", () => {
    expect(preferred("en-US,en;q=0.9,ja;q=0.8")).toBe("en");
    expect(preferred("ja;q=0.5, en;q=0.7")).toBe("en");
  });

  it("対応していない言語は飛ばして、次に優先される対応言語にする", () => {
    expect(preferred("fr-FR,fr;q=0.9,ja;q=0.8,en;q=0.7")).toBe("ja");
  });

  it("対応する言語がないときは英語にする", () => {
    expect(preferred("fr,de;q=0.9")).toBe("en");
  });

  it("言語の指定がないときは決めない", () => {
    expect(preferred()).toBeNull();
    expect(preferred("")).toBeNull();
    expect(preferred("*")).toBeNull();
    expect(preferred("ja;q=0")).toBeNull();
  });
});

describe("localeOfPathname", () => {
  it("/en で始まるパスを英語、それ以外を日本語にする", () => {
    expect(localeOfPathname("/en")).toBe("en");
    expect(localeOfPathname("/en/puzzles/1234")).toBe("en");
    expect(localeOfPathname("/")).toBe("ja");
    expect(localeOfPathname("/puzzles/1234")).toBe("ja");
    expect(localeOfPathname("/entry")).toBe("ja");
  });
});

describe("pathIn", () => {
  it("英語では /en を付け、日本語では外す", () => {
    expect(pathIn("en", "/")).toBe("/en");
    expect(pathIn("en", "/puzzles/1234")).toBe("/en/puzzles/1234");
    expect(pathIn("en", "/en/puzzles/1234")).toBe("/en/puzzles/1234");
    expect(pathIn("ja", "/en")).toBe("/");
    expect(pathIn("ja", "/en/puzzles/1234")).toBe("/puzzles/1234");
    expect(pathIn("ja", "/puzzles/1234")).toBe("/puzzles/1234");
  });
});
