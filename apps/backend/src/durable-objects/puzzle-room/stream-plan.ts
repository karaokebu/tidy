import { WALL_TRACK, wallRegion, type StreamPlan } from "tiling-puzzle";

import { readGame } from "#/durable-objects/puzzle-room/storage.ts";

import type { Attachment } from "#/durable-objects/puzzle-room/sockets.ts";
import type { IssueRelayAccessUsecase } from "#/server/puzzle/usecase/issue-relay-access.ts";

import type { PuzzleServerMessage } from "websocket-contract";

export const planMessage = async (
  attachment: Attachment,
  plan: StreamPlan,
  { relayAccess, kv }: { relayAccess: IssueRelayAccessUsecase; kv: SyncKvStorage },
): Promise<PuzzleServerMessage | null> => {
  if (attachment.role === "publisher") {
    const access = await relayAccess.execute("publisher");
    return { ...plan, ...access, startAt: readGame(kv).puzzle?.startedAt ?? 0, type: "plan" };
  }
  if (attachment.role === "tile") {
    const access = await relayAccess.execute("subscriber");
    const region = wallRegion(plan.tiles, attachment.id);
    return {
      ...access,
      layoutVersion: plan.layoutVersion,
      switchAt: plan.switchAt,
      track: region ? { name: WALL_TRACK, region } : null,
      type: "track",
    };
  }
  return null;
};
