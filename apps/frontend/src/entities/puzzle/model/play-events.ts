import { z } from "zod";

import { daysSinceFirst } from "#/entities/puzzle/model/first-play.ts";
import { captureSource } from "#/entities/puzzle/model/source.ts";
import { track } from "#/shared/lib/monitoring.ts";
import { createSafeStorage } from "#/shared/lib/safe-storage.ts";
import { tabId } from "#/shared/lib/tab-id.ts";

import type { PuzzleState, RoomMetrics } from "websocket-contract";

const progressSchema = z.object({
  phase: z.enum(["lobby", "playing", "solved"]),
  roomSession: z.uuid(),
});

const SETUP_STEPS = ["fullscreen", "prepare", "calibrate", "guide", "ready"] as const;

type SetupStep = (typeof SETUP_STEPS)[number];

const setupSchema = z.object({
  roomSession: z.uuid(),
  steps: z.array(z.enum(SETUP_STEPS)).max(SETUP_STEPS.length),
});

const storage = createSafeStorage("localStorage");
const tabStorage = createSafeStorage("sessionStorage");

const report = (
  name: "room_created" | "device_joined" | "setup_step" | "game_started" | "game_finished",
  { devices, roomKey, roomSession }: RoomMetrics,
  extra: { clientId?: string; playSec?: number; step?: SetupStep } = {},
) => {
  track(name, {
    ...captureSource(),
    daysSinceFirst: daysSinceFirst(),
    deviceCount: devices,
    roomKey,
    roomSession,
    ...extra,
  });
};

const readPhase = (key: string, roomSession: string) => {
  try {
    const saved = progressSchema.safeParse(JSON.parse(storage.get(key) ?? "null")).data;
    return saved?.roomSession === roomSession ? saved.phase : "lobby";
  } catch {
    return "lobby";
  }
};

export const playSeconds = ({ puzzle, solvedAt }: Pick<PuzzleState, "puzzle" | "solvedAt">) =>
  puzzle && solvedAt !== null
    ? Math.max(Math.round((solvedAt - puzzle.startedAt) / 1000), 0)
    : null;

export const reportRoomCreated = (room: Omit<RoomMetrics, "devices">) => {
  report("room_created", { ...room, devices: 1 });
};

export const createJoinReporter = ({
  deviceId,
  lastSession,
  remember,
}: {
  deviceId: string;
  lastSession: string | null;
  remember: (roomSession: string) => void;
}) => {
  let reported = lastSession;
  return ({
    metrics,
    tiles,
  }: {
    metrics: RoomMetrics | null;
    tiles: readonly { connected: boolean; id: string }[];
  }) => {
    if (
      !metrics ||
      metrics.roomSession === reported ||
      !tiles.some((tile) => tile.id === deviceId && tile.connected)
    ) {
      return;
    }
    reported = metrics.roomSession;
    remember(reported);
    report("device_joined", metrics);
  };
};

const readSetupSteps = (roomSession: string) => {
  try {
    const saved = setupSchema.safeParse(
      JSON.parse(tabStorage.get("karaokebu:setup") ?? "null"),
    ).data;
    return saved?.roomSession === roomSession ? saved.steps : [];
  } catch {
    return [];
  }
};

export const reportSetupStep = (metrics: RoomMetrics, step: SetupStep) => {
  const { roomSession } = metrics;
  const steps = readSetupSteps(roomSession);
  if (steps.includes(step)) {
    return;
  }
  tabStorage.set("karaokebu:setup", JSON.stringify({ roomSession, steps: [...steps, step] }));
  report("setup_step", metrics, { clientId: tabId(), step });
};

export const reportPlayProgress = (
  state: Pick<PuzzleState, "metrics" | "phase" | "puzzle" | "solvedAt">,
) => {
  const { metrics, phase } = state;
  if (!metrics) {
    return;
  }
  const key = `karaokebu:play:${metrics.roomKey}`;
  const previous = readPhase(key, metrics.roomSession);
  if (phase === previous) {
    return;
  }
  storage.set(key, JSON.stringify({ phase, roomSession: metrics.roomSession }));
  if (phase === "playing" || (phase === "solved" && previous === "lobby")) {
    report("game_started", metrics);
  }
  const playSec = playSeconds(state);
  if (phase === "solved" && playSec !== null) {
    report("game_finished", metrics, { playSec });
  }
};
