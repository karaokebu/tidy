import { describe, expect, it } from "vitest";

import { carries2K, qualitiesFor } from "#/pages/puzzle-admin/model/video-quality.ts";

const labelsFor = (width: number, height: number) =>
  qualitiesFor({ height, width }).map(({ label }) => label);

describe("qualitiesFor", () => {
  it("offers every quality for a 4K video, whichever way it is held", () => {
    expect(labelsFor(3840, 2160)).toEqual(["HD", "2K", "4K"]);
    expect(labelsFor(2160, 3840)).toEqual(["HD", "2K", "4K"]);
  });

  it("leaves out the qualities that would not change the picture", () => {
    expect(labelsFor(2560, 1440)).toEqual(["HD", "2K"]);
    expect(labelsFor(1920, 1080)).toEqual(["HD", "2K"]);
    expect(labelsFor(1280, 720)).toEqual([]);
    expect(labelsFor(640, 360)).toEqual([]);
  });

  it("counts the pixels of a square video, not only its longer side", () => {
    expect(labelsFor(1920, 1920)).toEqual(["HD", "2K"]);
  });
});

describe("carries2K", () => {
  it("needs one stream up and one stream down for every phone, with room to spare", () => {
    expect(carries2K({ down: 26, up: 12 }, 3)).toBe(true);
    expect(carries2K({ down: 26, up: 12 }, 4)).toBe(false);
  });

  it("stays at HD when the line sends 10 Mbps or less", () => {
    expect(carries2K({ down: 100, up: 10 }, 2)).toBe(false);
    expect(carries2K({ down: 100, up: 10.1 }, 2)).toBe(true);
  });

  it("counts two phones even before they have joined", () => {
    expect(carries2K({ down: 17, up: 12 }, 0)).toBe(true);
    expect(carries2K({ down: 16, up: 12 }, 0)).toBe(false);
  });
});
