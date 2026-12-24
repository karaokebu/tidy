import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createRealtimeSocket, estimateClockOffset } from "#/shared/lib/realtime.ts";

describe("estimateClockOffset", () => {
  it("往復の中間時刻とサーバー時刻の差をずれとする", () => {
    expect(estimateClockOffset([{ receivedAt: 1100, sentAt: 1000, serverTime: 6050 }])).toBe(5000);
  });

  it("往復時間が最も短い計測を採用する", () => {
    const offset = estimateClockOffset([
      { receivedAt: 1400, sentAt: 1000, serverTime: 4300 },
      { receivedAt: 2020, sentAt: 2000, serverTime: 5010 },
      { receivedAt: 3200, sentAt: 3000, serverTime: 6000 },
    ]);
    expect(offset).toBe(3000);
  });

  it("計測がなければ null", () => {
    expect(estimateClockOffset([])).toBeNull();
  });
});

describe("createRealtimeSocket", () => {
  const closeCodes = { closed: 4004, full: 4001, rejected: 4003, removed: 4002, replaced: 4000 };
  let sockets: EventTarget[] = [];
  let page = Object.assign(new EventTarget(), { visibilityState: "visible" });

  const show = (visibilityState: "visible" | "hidden") => {
    page.visibilityState = visibilityState;
    page.dispatchEvent(new Event("visibilitychange"));
  };

  const closeLatest = (code: number) => {
    sockets.at(-1)?.dispatchEvent(Object.assign(new Event("close"), { code }));
  };

  const open = (onlyActiveTab: boolean) =>
    createRealtimeSocket({
      closeCodes,
      onMessage: () => {},
      onOpen: () => {},
      onStatus: () => {},
      onlyActiveTab,
      parse: () => {},
      url: () => new URL("https://example.com/ws"),
    });

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    page = Object.assign(new EventTarget(), { visibilityState: "visible" });
    vi.stubGlobal("document", page);
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal(
      "WebSocket",
      class extends EventTarget {
        public constructor() {
          super();
          sockets.push(this);
        }
        public close() {
          this.dispatchEvent(new Event("close"));
        }
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("裏で開いたタブは、表示されるまで接続しない", () => {
    page.visibilityState = "hidden";
    open(true);
    expect(sockets).toHaveLength(0);
    show("visible");
    expect(sockets).toHaveLength(1);
  });

  it("別のタブに接続を譲ったあとは、表示に戻ったときにつなぎ直す", () => {
    open(true);
    show("hidden");
    closeLatest(closeCodes.replaced);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
    show("visible");
    window.dispatchEvent(new Event("focus"));
    expect(sockets).toHaveLength(2);
  });

  it("裏にいる間に切れた接続は、表示に戻るまでつなぎ直さない", () => {
    open(true);
    show("hidden");
    closeLatest(1006);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
    show("visible");
    expect(sockets).toHaveLength(2);
  });

  it("管理者に外されたタブは、表示に戻ってもつなぎ直さない", () => {
    open(true);
    closeLatest(closeCodes.removed);
    show("hidden");
    show("visible");
    expect(sockets).toHaveLength(1);
  });

  it("破棄したあとは、表示に戻ってもつながない", () => {
    page.visibilityState = "hidden";
    open(true).dispose();
    show("visible");
    expect(sockets).toHaveLength(0);
  });

  it("onlyActiveTab を付けない接続は、裏にいてもつなぎ直す", () => {
    open(false);
    show("hidden");
    closeLatest(1006);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(2);
  });
});
