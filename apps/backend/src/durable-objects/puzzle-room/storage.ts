import { EMPTY_STREAM_PLAN, type StreamPlan } from "tiling-puzzle";
import { streamPlanSchema } from "websocket-contract";
import { z } from "zod";

import {
  gameSchema,
  interruptionsSchema,
  LOBBY,
  pinchesSchema,
  rosterSchema,
  seatsSchema,
  type Game,
  type Interruption,
  type Pinch,
  type Roster,
  type Seats,
} from "#/server/puzzle/lib/game.ts";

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

export const readSeats = (kv: SyncKvStorage): Seats =>
  seatsSchema.safeParse(kv.get("seats")).data ?? [];

export const writeSeats = (kv: SyncKvStorage, seats: Seats) => {
  kv.put("seats", seats);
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

export const readInterruptions = (kv: SyncKvStorage): Interruption[] =>
  interruptionsSchema.safeParse(kv.get("interruptions")).data ?? [];

export const writeInterruptions = (kv: SyncKvStorage, interruptions: Interruption[]) => {
  if (interruptions.length === 0) {
    kv.delete("interruptions");
  } else {
    kv.put("interruptions", interruptions);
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

export const readLettersUntil = (kv: SyncKvStorage) =>
  z.number().safeParse(kv.get("lettersUntil")).data ?? 0;

export const writeLettersUntil = (kv: SyncKvStorage, at: number) => {
  kv.put("lettersUntil", at);
};

export const readActiveAt = (kv: SyncKvStorage) => z.number().safeParse(kv.get("activeAt")).data;

export const writeActiveAt = (kv: SyncKvStorage, activeAt: number) => {
  kv.put("activeAt", activeAt);
};

export const readAdminSecret = (kv: SyncKvStorage) => kv.get<string>("adminSecret");

export const writeAdminSecret = (kv: SyncKvStorage, secret: string) => {
  kv.put("adminSecret", secret);
};
