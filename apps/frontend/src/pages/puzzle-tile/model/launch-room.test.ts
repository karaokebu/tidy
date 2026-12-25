import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FORGET_LAUNCH_ROOM,
  holdLaunchRoom,
  launchRoomOf,
} from "#/pages/puzzle-tile/model/launch-room.ts";

const stubPage = (standalone: boolean | undefined) => {
  const page = { cookie: "" };
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { standalone });
  vi.stubGlobal("window", { location: { protocol: "https:" } });
  return page;
};

describe("ホーム画面のアプリを最初に開いたときの部屋", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("iOS の Safari で開いている間だけ残す", () => {
    const page = stubPage(false);
    const forget = holdLaunchRoom("0479");
    expect(launchRoomOf(`other=1; ${page.cookie}`)).toBe("0479");
    forget();
    expect(page.cookie).toBe(FORGET_LAUNCH_ROOM);
    expect(launchRoomOf(page.cookie)).toBeNull();
  });

  it.each([true, undefined])("ホーム画面のアプリと iOS 以外では残さない (%s)", (standalone) => {
    const page = stubPage(standalone);
    holdLaunchRoom("0479")();
    expect(page.cookie).toBe("");
  });

  it.each(["", "karaokebu-launch-room=../admin"])(
    "値がない、壊れているときは null (%s)",
    (cookies) => {
      expect(launchRoomOf(cookies)).toBeNull();
    },
  );
});
