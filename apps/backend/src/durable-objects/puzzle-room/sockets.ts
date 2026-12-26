import { CLOSE_CODE, PUZZLE_LIMITS, type PuzzleServerMessage } from "websocket-contract";
import { z } from "zod";

const attachmentSchema = z.discriminatedUnion("role", [
  z.object({
    full: z.boolean().optional(),
    role: z.literal("none"),
    since: z.number().optional(),
  }),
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

const HELLO_WAIT_MS = 10_000;

export const admitSocket = (ctx: DurableObjectState, ws: WebSocket, now: number) => {
  for (const other of openSockets(ctx)) {
    const attachment = readAttachment(other);
    if (attachment.role === "none" && now - (attachment.since ?? now) >= HELLO_WAIT_MS) {
      other.close(CLOSE_CODE.rejected, "no hello");
    }
  }
  const full = openSockets(ctx).length >= PUZZLE_LIMITS.sockets;
  ctx.acceptWebSocket(ws);
  ws.serializeAttachment({ full, role: "none", since: now } satisfies Attachment);
};

export const turnAwayIfFull = (ws: WebSocket) => {
  const attachment = readAttachment(ws);
  const full = attachment.role === "none" && attachment.full === true;
  if (full) {
    ws.close(CLOSE_CODE.full, "room is full");
  }
  return full;
};
