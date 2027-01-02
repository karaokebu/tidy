import { describe, expect, it } from "vitest";

import { createPlayMenu, isTap } from "#/pages/puzzle-tile/model/play-menu.ts";

const at = (x: number, y: number) => ({ clientX: x, clientY: y });

describe("タップの判定", () => {
  it("短い時間で、ほぼ同じ位置で離したらタップと見なす", () => {
    expect(isTap({ at: 0, x: 100, y: 100 }, { at: 120, x: 103, y: 98 })).toBe(true);
  });

  it.each([
    ["長く押した", { at: 400, x: 100, y: 100 }],
    ["指を動かした", { at: 120, x: 140, y: 100 }],
  ])("%s ときはタップと見なさない", (_, end) => {
    expect(isTap({ at: 0, x: 100, y: 100 }, end)).toBe(false);
  });
});

describe("プレイ中のメニュー", () => {
  it("1本の指でタップしたら開く", () => {
    const menu = createPlayMenu();
    menu.trackPointer("down", { pointerId: 1, ...at(100, 100) });
    menu.trackPointer("up", { pointerId: 1, ...at(101, 100) });
    expect(menu.getSnapshot().view).toBe("menu");
  });

  it("ピンチのように指を動かしたときは開かない", () => {
    const menu = createPlayMenu();
    menu.trackPointer("down", { pointerId: 1, ...at(100, 100) });
    menu.trackPointer("up", { pointerId: 1, ...at(300, 100) });
    expect(menu.getSnapshot().view).toBe("closed");
  });

  it("ほかの指が触れている間は開かない", () => {
    const menu = createPlayMenu();
    menu.trackPointer("down", { pointerId: 1, ...at(100, 100) });
    menu.trackPointer("down", { pointerId: 2, ...at(200, 200) });
    menu.trackPointer("up", { pointerId: 2, ...at(200, 200) });
    menu.trackPointer("up", { pointerId: 1, ...at(100, 100) });
    expect(menu.getSnapshot().view).toBe("closed");
  });

  it("開いている間に映像へ触れたら閉じ、そのタップでは開き直さない", () => {
    const menu = createPlayMenu();
    menu.show("menu");
    menu.trackPointer("down", { pointerId: 1, ...at(100, 100) });
    expect(menu.getSnapshot().view).toBe("closed");
    menu.trackPointer("up", { pointerId: 1, ...at(100, 100) });
    expect(menu.getSnapshot().view).toBe("closed");
  });

  it("プレイ中でなければタップしても開かない", () => {
    const menu = createPlayMenu();
    menu.trackPointer("down", { pointerId: 1, ...at(100, 100) }, false);
    menu.trackPointer("up", { pointerId: 1, ...at(100, 100) }, false);
    expect(menu.getSnapshot().view).toBe("closed");
  });

  it("中断されたタッチでは開かない", () => {
    const menu = createPlayMenu();
    menu.trackPointer("down", { pointerId: 1, ...at(100, 100) });
    menu.trackPointer("cancel", { pointerId: 1, ...at(100, 100) });
    expect(menu.getSnapshot().view).toBe("closed");
  });
});
