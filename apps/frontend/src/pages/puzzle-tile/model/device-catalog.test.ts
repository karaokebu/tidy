import { describe, expect, it } from "vitest";

import {
  bodySizeFor,
  cardWidthForKey,
  clampCardWidth,
  detectDevice,
  displayNameOf,
  sizeFromMmPerPx,
  type ScreenInfo,
} from "#/pages/puzzle-tile/model/device-catalog.ts";

const iPhoneUa = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)";
const androidUa = "Mozilla/5.0 (Linux; Android 10; K)";

const info = (patch: Partial<ScreenInfo>): ScreenInfo => ({
  dpr: 3,
  maxTouchPoints: 5,
  model: "",
  screenHeight: 852,
  screenWidth: 393,
  userAgent: iPhoneUa,
  ...patch,
});

const detectAndroid = (model: string, screenWidth: number, screenHeight: number) =>
  detectDevice(info({ dpr: 2, model, screenHeight, screenWidth, userAgent: androidUa }));

describe("detectDevice", () => {
  it("looks up an iPhone from its screen size and pixel ratio", () => {
    const { size } = detectDevice(info({}));
    expect(size.sizeSource).toBe("catalog");
    expect(size.bodyWidthMm).toBe(71.6);
    expect(size.mmPerPx * 393).toBeCloseTo(65.1, 1);
  });

  it("treats a landscape screen the same as portrait", () => {
    expect(detectDevice(info({ screenHeight: 393, screenWidth: 852 })).size.sizeSource).toBe(
      "catalog",
    );
  });

  it.each([
    { body: [84.1, 117.8], screen: [466, 678], screenMm: 77.2 },
    { body: [117.8, 164.6], screen: [951, 669], screenMm: 110.9 },
  ])("looks up iPhone Duo with a $screen screen", ({ body, screen: [width, height], screenMm }) => {
    const { size } = detectDevice(info({ screenHeight: height, screenWidth: width }));
    expect(size).toMatchObject({
      bodyHeightMm: body[1],
      bodyWidthMm: body[0],
      label: "iPhone Duo",
      sizeSource: "catalog",
    });
    expect(size.mmPerPx * Math.min(width, height)).toBeCloseTo(screenMm, 1);
  });

  it("falls back to an estimate when two models share the same screen", () => {
    const detection = detectDevice(info({ screenHeight: 812, screenWidth: 375 }));
    expect(detection.size.sizeSource).toBe("estimate");
    expect(detection.candidates).toHaveLength(2);
  });

  it("looks up an Android phone from its Client Hints model", () => {
    const detection = detectDevice(
      info({
        dpr: 2.625,
        model: "Pixel 8",
        screenHeight: 914,
        screenWidth: 411,
        userAgent: androidUa,
      }),
    );
    expect(detection.size).toMatchObject({
      bodyWidthMm: 70.8,
      label: "Pixel 8",
      sizeSource: "catalog",
    });
  });
});

describe("sizeFromMmPerPx", () => {
  it("picks the catalog body whose screen matches the card measurement", () => {
    const size = sizeFromMmPerPx(info({ screenHeight: 812, screenWidth: 375 }), {
      label: "iPhone",
      mmPerPx: 57.6 / 375,
      sizeSource: "card",
    });
    expect(size).toMatchObject({ bodyWidthMm: 64.2, label: "iPhone 12 mini / 13 mini" });
  });

  it("adds an estimated bezel when nothing in the catalog matches", () => {
    const size = sizeFromMmPerPx(
      info({ screenHeight: 800, screenWidth: 360, userAgent: androidUa }),
      {
        label: "Android",
        mmPerPx: 0.18,
        sizeSource: "card",
      },
    );
    expect(size.bodyWidthMm).toBeCloseTo(360 * 0.18 + 7);
  });

  it("keeps an Android phone's own name when an iPhone shares its screen size", () => {
    const size = sizeFromMmPerPx(
      info({ screenHeight: 896, screenWidth: 414, userAgent: androidUa }),
      {
        label: "Android",
        mmPerPx: 0.1657,
        sizeSource: "estimate",
      },
    );
    expect(size.label).toBe("Android");
    expect(size.bodyWidthMm).toBeCloseTo(414 * 0.1657 + 7);
  });
});

describe("displayNameOf", () => {
  it("shortens a group of models that share one screen to the product name", () => {
    expect(displayNameOf("iPhone 12 / 13 / 14 / 16e")).toBe("iPhone");
    expect(displayNameOf("iPad Pro 12.9 / iPad Air 13")).toBe("iPad");
    expect(displayNameOf("iPhone Air")).toBe("iPhone Air");
  });

  it("names an Android device by the model it reports", () => {
    const detection = detectDevice(
      info({
        dpr: 2.625,
        model: "Pixel 10",
        screenHeight: 923,
        screenWidth: 411,
        userAgent: androidUa,
      }),
    );
    expect(detection.size.label).toBe("Pixel 10");
  });
});

describe("clampCardWidth", () => {
  it("画面の幅を超えない", () => {
    expect(clampCardWidth(500, 390)).toBe(390);
  });

  it("小さすぎる幅にならない", () => {
    expect(clampCardWidth(10, 390)).toBe(120);
  });
});

describe("cardWidthForKey", () => {
  it("矢印キーで 1px、PageUp / PageDown で 10px 動く", () => {
    expect(cardWidthForKey("ArrowRight", 300, 390)).toBe(301);
    expect(cardWidthForKey("PageDown", 300, 390)).toBe(290);
  });

  it("関係のないキーでは null を返す", () => {
    expect(cardWidthForKey("Enter", 300, 390)).toBeNull();
  });
});

describe("detectDevice with Android model codes", () => {
  it.each([
    { body: 71.7, label: "Galaxy S26", model: "SC-51G", screen: [360, 780] },
    { body: 165.8, label: "Galaxy Tab S9", model: "SM-X716B", screen: [800, 1280] },
    { body: 165.8, label: "Galaxy Tab S9 FE", model: "SM-X510", screen: [1280, 800] },
    { body: 74, label: "Pixel 4a (5G)", model: "Pixel 4a (5G)", screen: [412, 892] },
    { body: 76.6, label: "Pixel 11 Pro XL", model: "Pixel 11 Pro XL", screen: [448, 997] },
    { body: 169, label: "Pixel Tablet", model: "Pixel Tablet", screen: [1280, 800] },
    { body: 173.4, label: "Xiaomi Pad 7", model: "2410CRP4CG", screen: [1067, 1600] },
    { body: 173.4, label: "Xiaomi Pad 8 Pro", model: "25091RP04G", screen: [1067, 1600] },
    { body: 137.4, label: "Fire HD 8 (12th Gen)", model: "KFRASWI", screen: [800, 1280] },
    { body: 78, label: "Galaxy A25 5G", model: "SC-53F", screen: [360, 800] },
    { body: 76.5, label: "Galaxy A25 5G", model: "SM-A256B", screen: [360, 780] },
  ])("recognizes $model", ({ body, label, model, screen: [width, height] }) => {
    expect(detectAndroid(model, width, height).size).toMatchObject({
      bodyWidthMm: body,
      label,
      sizeSource: "catalog",
    });
  });

  it("tells whether a foldable is open from the screen's aspect ratio", () => {
    expect(detectAndroid("SM-F966Q", 360, 840).size.bodyWidthMm).toBe(72.8);
    expect(detectAndroid("SM-F966Q", 656, 728).size.bodyWidthMm).toBe(143.2);
  });

  it("estimates when the screen does not match the listed one", () => {
    expect(detectAndroid("SM-F766B", 474, 524).size.sizeSource).toBe("estimate");
  });
});

describe("bodySizeFor", () => {
  it("swaps the sides of a device that is landscape by default", () => {
    const { size } = detectAndroid("Pixel Tablet", 1280, 800);
    expect(bodySizeFor(size, { height: 800, width: 1280 })).toEqual({ height: 169, width: 258 });
    expect(bodySizeFor(size, { height: 1280, width: 800 })).toEqual({ height: 258, width: 169 });
  });
});
