import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { readDeviceCookie, writeDeviceCookie } from "#/pages/puzzle-tile/model/device-cookie.ts";

const cardSchema = z.object({ mmPerPx: z.number().positive().max(2) });

describe("端末の Cookie", () => {
  const page = { cookie: "" };

  beforeEach(() => {
    page.cookie = "";
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", { location: { protocol: "https:" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("書いた値をほかの Cookie と並んでいても読み戻せる", () => {
    writeDeviceCookie("card", { mmPerPx: 0.15 });
    page.cookie = `other=1; ${page.cookie.split("; ")[0]}; last=2`;
    expect(readDeviceCookie("card", cardSchema)).toEqual({ mmPerPx: 0.15 });
  });

  it("トップ画面から移動してきても読めるパスに保存し、https では Secure を付ける", () => {
    writeDeviceCookie("card", { mmPerPx: 0.15 });
    expect(page.cookie).toContain("; Path=/;");
    expect(page.cookie).toContain("; Secure");
  });

  it("以前のパスに保存した値を消してから書く", () => {
    const written: string[] = [];
    vi.stubGlobal("document", {
      get cookie() {
        return written.join("; ");
      },
      set cookie(cookie: string) {
        written.push(cookie);
      },
    });
    writeDeviceCookie("card", { mmPerPx: 0.15 });
    expect(written).toEqual([
      "karaokebu-puzzle-card=; Path=/puzzles; Max-Age=0",
      expect.stringContaining("; Path=/;"),
    ]);
  });

  it.each(["", "karaokebu-puzzle-card=%", "karaokebu-puzzle-card=%7B%22mmPerPx%22%3A9%7D"])(
    "値がない、壊れている、範囲外のときは null (%s)",
    (cookie) => {
      page.cookie = cookie;
      expect(readDeviceCookie("card", cardSchema)).toBeNull();
    },
  );
});
