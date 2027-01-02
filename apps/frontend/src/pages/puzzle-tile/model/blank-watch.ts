import { z } from "zod";

import { reportError } from "#/shared/lib/monitoring.ts";
import { createSafeStorage } from "#/shared/lib/safe-storage.ts";

import type { PuzzleMedia } from "#/pages/puzzle-tile/model/media.ts";

const session = createSafeStorage("sessionStorage");

export const BLANK_LIMIT = {
  arrivals: 30,
  pauseMs: 1000,
  reloadGapMs: 60_000,
  waitMs: 5000,
} as const;

export type BlankWatch = { since: number; received: number; tickedAt: number; restarted: boolean };

export const watchBlank = (
  watch: BlankWatch | null,
  { now, shown, received }: { now: number; shown: boolean; received: number },
): { watch: BlankWatch | null; action: "restart" | "reload" | null } => {
  if (shown) {
    return { action: null, watch: null };
  }
  if (!watch || now - watch.tickedAt > BLANK_LIMIT.pauseMs || received < watch.received) {
    return {
      action: null,
      watch: { received, restarted: watch?.restarted ?? false, since: now, tickedAt: now },
    };
  }
  if (now - watch.since < BLANK_LIMIT.waitMs || received - watch.received < BLANK_LIMIT.arrivals) {
    return { action: null, watch: { ...watch, tickedAt: now } };
  }
  return {
    action: watch.restarted ? "reload" : "restart",
    watch: { received, restarted: true, since: now, tickedAt: now },
  };
};

export const createBlankMonitor = () => {
  let watch: BlankWatch | null = null;
  let shownFrames = 0;
  return (media: PuzzleMedia | null, drawn: boolean) => {
    const stats = media?.stats();
    const watched = watchBlank(watch, {
      now: performance.now(),
      received: stats?.received ?? 0,
      shown: !stats || (drawn && stats.shown !== shownFrames),
    });
    ({ watch } = watched);
    shownFrames = stats?.shown ?? 0;
    const reloadedAt = z.coerce.number().safeParse(session.get("karaokebu:blank-reload")).data ?? 0;
    if (
      watched.action === null ||
      (watched.action === "reload" && Date.now() - reloadedAt < BLANK_LIMIT.reloadGapMs)
    ) {
      return;
    }
    reportError("The picture stopped while the video was arriving", new Error(watched.action), {
      action: watched.action,
      codec: stats?.codec ?? null,
      decoded: stats?.decoded ?? null,
      pending: stats?.pending ?? null,
      queued: stats?.queued ?? null,
      received: stats?.received ?? null,
      shown: stats?.shown ?? null,
    });
    if (watched.action === "restart") {
      media?.restart();
    } else {
      session.set("karaokebu:blank-reload", String(Date.now()));
      window.location.reload();
    }
  };
};
