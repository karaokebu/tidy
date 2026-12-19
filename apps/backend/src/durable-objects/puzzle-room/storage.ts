import { EMPTY_STREAM_PLAN, type StreamPlan } from "tiling-puzzle";
import { streamPlanSchema } from "websocket-contract";
import { z } from "zod";

import {
  gameSchema,
  LOBBY,
  pinchesSchema,
  rosterSchema,
  type Game,
  type Pinch,
  type Roster,
} from "#/server/puzzle/lib/game.ts";

import type { OwnerRole } from "#/server/puzzle/lib/room.ts";

export const readGame = (kv: SyncKvStorage): Game =>
  gameSchema.safeParse(kv.get("game")).data ?? LOBBY;

export const writeGame = (kv: SyncKvStorage, game: Game) => {
  kv.put("game", game);
};

export const readRoster = (kv: SyncKvStorage): Roster =>
  rosterSchema.safeParse(kv.get("roster")).data ?? [];

export const writeRoster = (kv: SyncKvStorage, roster: Roster) => {
  kv.put("roster", roster);
};

export const readPinches = (kv: SyncKvStorage): Pinch[] =>
  pinchesSchema.safeParse(kv.get("pinches")).data ?? [];

export const writePinches = (kv: SyncKvStorage, pinches: Pinch[]) => {
  if (pinches.length === 0) {
    kv.delete("pinches");
  } else {
    kv.put("pinches", pinches);
  }
};

export const readPlan = (kv: SyncKvStorage): StreamPlan =>
  streamPlanSchema.safeParse(kv.get("plan")).data ?? EMPTY_STREAM_PLAN;

export const writePlan = (kv: SyncKvStorage, plan: StreamPlan) => {
  kv.put("plan", plan);
};

export const readCloseAt = (kv: SyncKvStorage) => z.number().safeParse(kv.get("closeAt")).data;

export const writeCloseAt = (kv: SyncKvStorage, closeAt: number | null) => {
  if (closeAt === null) {
    kv.delete("closeAt");
  } else {
    kv.put("closeAt", closeAt);
  }
};

export const readActiveAt = (kv: SyncKvStorage) => z.number().safeParse(kv.get("activeAt")).data;

export const writeActiveAt = (kv: SyncKvStorage, activeAt: number) => {
  kv.put("activeAt", activeAt);
};

export const readOwnerSecret = (kv: SyncKvStorage, role: OwnerRole) =>
  kv.get<string>(`${role}Secret`);

export const writeOwnerSecret = (kv: SyncKvStorage, role: OwnerRole, secret: string) => {
  kv.put(`${role}Secret`, secret);
};
