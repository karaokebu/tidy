import { describe, expect, it } from "vitest";

import { parsePuzzleClientMessage, parsePuzzleServerMessage } from "#/puzzle.ts";

describe("parsePuzzleClientMessage", () => {
  it("accepts hello from every role", () => {
    const secret = "0123456789abcdef0123";
    expect(
      parsePuzzleClientMessage(JSON.stringify({ role: "admin", secret, type: "hello" })),
    ).toMatchObject({ role: "admin" });
    expect(
      parsePuzzleClientMessage(JSON.stringify({ role: "publisher", secret, type: "hello" })),
    ).toMatchObject({ role: "publisher" });
    const tile = {
      device: {
        label: "iPhone",
        resolution: { height: 2556, width: 1179 },
        sizeSource: "catalog",
        spec: { bodyHeightMm: 147, bodyWidthMm: 71, viewHeightMm: 120, viewWidthMm: 65 },
      },
      id: "00000000-0000-4000-8000-000000000001",
      role: "tile",
      secret,
      type: "hello",
    };
    expect(parsePuzzleClientMessage(JSON.stringify(tile))).toMatchObject({ role: "tile" });
  });

  it("rejects a tile hello without a device", () => {
    const hello = {
      id: "00000000-0000-4000-8000-000000000001",
      role: "tile",
      secret: "0123456789abcdef0123",
      type: "hello",
    };
    expect(parsePuzzleClientMessage(JSON.stringify(hello))).toBeUndefined();
  });

  it("accepts starting with a live stream", () => {
    const start = { image: { kind: "live" }, mediaAspect: 16 / 9, type: "start" };
    expect(parsePuzzleClientMessage(JSON.stringify(start))).toEqual(start);
  });
});

describe("parsePuzzleServerMessage", () => {
  const puzzle = {
    image: { kind: "live" },
    mediaAspect: 16 / 9,
    placements: [{ id: "00000000-0000-4000-8000-000000000001", rotation: 0, x: 0, y: 0 }],
    startedAt: 1000,
  };
  const state = {
    adminConnected: true,
    judgement: null,
    links: [],
    streamStopped: false,
    tiles: [],
    type: "state",
  };

  it("accepts a state whose puzzle matches its phase", () => {
    for (const phase of [
      { phase: "lobby", puzzle: null, solvedAt: null },
      { phase: "playing", puzzle, solvedAt: null },
      { phase: "solved", puzzle, solvedAt: 2000 },
    ]) {
      expect(parsePuzzleServerMessage(JSON.stringify({ ...state, ...phase }))).toMatchObject(phase);
    }
  });

  it("rejects a state whose puzzle contradicts its phase", () => {
    for (const phase of [
      { phase: "lobby", puzzle, solvedAt: null },
      { phase: "playing", puzzle: null, solvedAt: null },
      { phase: "playing", puzzle, solvedAt: 2000 },
      { phase: "solved", puzzle, solvedAt: null },
    ]) {
      expect(parsePuzzleServerMessage(JSON.stringify({ ...state, ...phase }))).toBeUndefined();
    }
  });

  it("accepts a tile's share of the wall track and rejects one outside the frame", () => {
    const track = {
      layoutVersion: 3,
      relayCat: null,
      relayUrl: null,
      switchAt: 11_000,
      type: "track",
    };
    const region = { height: 1, width: 0.25, x: 0.75, y: 0 };
    const own = { ...track, track: { aspect: 2, name: "wall", region } };
    expect(parsePuzzleServerMessage(JSON.stringify(own))).toEqual(own);
    expect(parsePuzzleServerMessage(JSON.stringify({ ...track, track: null }))).toMatchObject({
      track: null,
    });
    for (const bad of [
      { aspect: 2, name: "wall", region: { ...region, x: 1.2 } },
      { aspect: 2, name: "tile/a", region },
      { aspect: 0, name: "wall", region },
      { name: "wall" },
    ]) {
      expect(parsePuzzleServerMessage(JSON.stringify({ ...track, track: bad }))).toBeUndefined();
    }
  });
});
