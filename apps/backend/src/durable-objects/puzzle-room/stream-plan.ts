import { readGame } from "#/durable-objects/puzzle-room/storage.ts";

import type { Attachment } from "#/durable-objects/puzzle-room/sockets.ts";
import type { createRelayCats } from "#/server/puzzle/lib/relay.ts";

import type { StreamPlan } from "tiling-puzzle";
import type { PuzzleServerMessage } from "websocket-contract";

export const planMessage = async (
  attachment: Attachment,
  plan: StreamPlan,
  {
    cats,
    kv,
    publishUrl,
    subscribeUrl,
  }: {
    cats: ReturnType<typeof createRelayCats>;
    kv: SyncKvStorage;
    publishUrl: string | null;
    subscribeUrl: string | null;
  },
): Promise<PuzzleServerMessage | null> => {
  if (attachment.role === "publisher") {
    return {
      ...plan,
      relayCat: await cats.get("publisher"),
      relayUrl: publishUrl,
      startAt: readGame(kv).puzzle?.startedAt ?? 0,
      type: "plan",
    };
  }
  if (attachment.role === "tile") {
    const own = plan.tiles.find((tile) => tile.placement.id === attachment.id);
    return {
      layoutVersion: plan.layoutVersion,
      relayCat: await cats.get("subscriber"),
      relayUrl: subscribeUrl,
      switchAt: plan.switchAt,
      track: own ? { name: own.track, rotation: own.placement.rotation } : null,
      type: "track",
    };
  }
  return null;
};
