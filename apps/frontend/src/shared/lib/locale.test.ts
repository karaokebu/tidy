import { describe, expect, it } from "vitest";

import { localeOfRequest } from "#/shared/lib/locale.ts";

const localeOf = (acceptLanguage?: string) =>
  localeOfRequest(
    new Request("https://tidy.stream/", {
      headers: acceptLanguage === undefined ? {} : { "Accept-Language": acceptLanguage },
    }),
  );

describe("localeOfRequest", () => {
  it("日本語が最優先なら日本語にする", () => {
    expect(localeOf("ja,en-US;q=0.9,en;q=0.8")).toBe("ja");
    expect(localeOf("ja-JP")).toBe("ja");
  });

  it("英語が日本語より優先なら英語にする", () => {
    expect(localeOf("en-US,en;q=0.9,ja;q=0.8")).toBe("en");
    expect(localeOf("ja;q=0.5, en;q=0.7")).toBe("en");
  });

  it("対応していない言語は飛ばして、次に優先される対応言語にする", () => {
    expect(localeOf("fr-FR,fr;q=0.9,ja;q=0.8,en;q=0.7")).toBe("ja");
  });

  it("対応する言語がないとき、ヘッダーがないときは英語にする", () => {
    expect(localeOf("fr,de;q=0.9")).toBe("en");
    expect(localeOf("ja;q=0")).toBe("en");
    expect(localeOf()).toBe("en");
  });
});
