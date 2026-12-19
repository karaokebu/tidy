import { z } from "zod";

import type { PuzzleServerMessage } from "websocket-contract";

const attachmentSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("none") }),
  z.object({ role: z.literal("admin") }),
  z.object({ role: z.literal("publisher") }),
  z.object({ id: z.uuid(), role: z.literal("tile") }),
]);

export type Attachment = z.infer<typeof attachmentSchema>;

export const readAttachment = (ws: WebSocket): Attachment =>
  attachmentSchema.safeParse(ws.deserializeAttachment()).data ?? { role: "none" };

export const send = (ws: WebSocket, message: PuzzleServerMessage) => {
  try {
    ws.send(JSON.stringify(message));
  } catch (error) {
    console.warn("Failed to send to a puzzle socket", error);
  }
};

export const openSockets = (ctx: DurableObjectState, exclude?: WebSocket) =>
  ctx.getWebSockets().filter((ws) => ws !== exclude && ws.readyState === WebSocket.OPEN);

export const connectedTileIds = (ctx: DurableObjectState, exclude?: WebSocket) =>
  new Set(
    openSockets(ctx, exclude).flatMap((ws) => {
      const attachment = readAttachment(ws);
      return attachment.role === "tile" ? [attachment.id] : [];
    }),
  );

export const closeTileSockets = (
  ctx: DurableObjectState,
  id: string,
  { code, reason, exclude }: { code: number; reason: string; exclude?: WebSocket },
) => {
  for (const ws of openSockets(ctx, exclude)) {
    const attachment = readAttachment(ws);
    if (attachment.role === "tile" && attachment.id === id) {
      ws.serializeAttachment({ role: "none" } satisfies Attachment);
      ws.close(code, reason);
    }
  }
};
