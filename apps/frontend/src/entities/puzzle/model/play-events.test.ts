import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createJoinReporter,
  reportPlayProgress,
  reportRoomCreated,
  reportSetupStep,
} from "#/entities/puzzle/model/play-events.ts";
import { setTracker } from "#/shared/lib/monitoring.ts";

import type { Puzzle } from "websocket-contract";

const createStorage = () => {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
};

const metrics = {
  devices: 3,
  roomKey: "abc",
  roomSession: "00000000-0000-4000-8000-000000000001",
};
const puzzle: Puzzle = {
  image: { id: "lake", kind: "sample" },
  mediaAspect: 1,
  placements: [],
  startedAt: 1000,
};
const lobby = { metrics, phase: "lobby", puzzle: null, solvedAt: null } as const;
const playing = { metrics, phase: "playing", puzzle, solvedAt: null } as const;
const solved = { metrics, phase: "solved", puzzle, solvedAt: 43_000 } as const;

describe("play events", () => {
  const track = vi.fn<(name: string, attributes: object) => void>();
  const names = () => track.mock.calls.map(([name]) => name);

  beforeEach(() => {
    track.mockReset();
    setTracker(track);
    vi.stubGlobal("document", { referrer: "" });
    vi.stubGlobal("window", {
      localStorage: createStorage(),
      location: { href: "https://example.com/" },
      sessionStorage: createStorage(),
    });
  });

  it("reports one start and one finish however often the state arrives", () => {
    for (const state of [lobby, playing, playing, solved, solved]) {
      reportPlayProgress(state);
    }
    expect(names()).toEqual(["game_started", "game_finished"]);
    expect(track.mock.lastCall?.[1]).toEqual({
      daysSinceFirst: 0,
      deviceCount: 3,
      playSec: 42,
      roomKey: "abc",
      roomSession: metrics.roomSession,
      source: "unknown",
    });
  });

  it("does not report a start again when players join or shuffle midway", () => {
    reportPlayProgress(playing);
    reportPlayProgress({ ...playing, puzzle: { ...playing.puzzle, startedAt: 9000 } });
    expect(names()).toEqual(["game_started"]);
  });

  it("reports a replay as a new round", () => {
    for (const state of [playing, solved, playing, solved]) {
      reportPlayProgress(state);
    }
    expect(names()).toEqual(["game_started", "game_finished", "game_started", "game_finished"]);
  });

  it("starts over when the same room code is opened again", () => {
    reportPlayProgress(playing);
    reportPlayProgress({
      ...playing,
      metrics: { ...metrics, roomSession: "00000000-0000-4000-8000-000000000002" },
    });
    expect(names()).toEqual(["game_started", "game_started"]);
  });

  it("reports a join once, across reconnects and reloads", () => {
    const saved: string[] = [];
    const open = () =>
      createJoinReporter({
        deviceId: "me",
        lastSession: saved.at(-1) ?? null,
        remember: (roomSession) => {
          saved.push(roomSession);
        },
      });
    const joined = { metrics, tiles: [{ connected: true, id: "me" }] };
    const report = open();
    report({ metrics, tiles: [{ connected: true, id: "someone" }] });
    expect(names()).toEqual([]);
    report(joined);
    report(joined);
    open()(joined);
    expect(names()).toEqual(["device_joined"]);
  });

  it("reports each setup step once per tab and room, even when the player goes back", () => {
    const steps = ["fullscreen", "guide", "fullscreen", "guide", "ready", "fullscreen"] as const;
    for (const step of steps) {
      reportSetupStep(metrics, step);
    }
    const sent = track.mock.calls.map(([, attributes]) => attributes);
    expect(sent).toMatchObject([{ step: "fullscreen" }, { step: "guide" }, { step: "ready" }]);
    expect(new Set(sent.map((event) => JSON.stringify(Reflect.get(event, "clientId")))).size).toBe(
      1,
    );
    reportSetupStep(
      { ...metrics, roomSession: "00000000-0000-4000-8000-000000000002" },
      "fullscreen",
    );
    expect(names()).toHaveLength(4);
  });

  it("does not repeat itself when storage is blocked", () => {
    vi.stubGlobal("window", { location: { href: "https://example.com/" } });
    const blocked = {
      ...playing,
      metrics: { ...metrics, roomKey: "blocked" },
    };
    reportPlayProgress(blocked);
    reportPlayProgress(blocked);
    expect(names()).toEqual(["game_started"]);
  });

  it("never throws into the game when the tracker fails", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    setTracker(() => {
      throw new Error("blocked");
    });
    expect(() => {
      reportRoomCreated(metrics);
    }).not.toThrow();
  });
});
