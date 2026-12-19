import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";

import {
  type GetRoomResponse,
  type RoomNotFoundResponse,
  roomRequest,
  type UpgradeRequiredResponse,
} from "#/routes/puzzles/schema.ts";

import type { AppBindings } from "#/lib/bindings.ts";

export const puzzlesRoute = new Hono<{ Bindings: AppBindings }>()
  .get("/:roomId", zValidator("param", roomRequest), async (c) => {
    const { roomId } = c.req.valid("param");
    const res = await c.env.PUZZLE_ROOM.getByName(roomId).fetch(c.req.raw);
    if (!res.ok) {
      return c.json({ error: "Room not found" } satisfies RoomNotFoundResponse, 404);
    }
    return c.json({ roomId } satisfies GetRoomResponse);
  })

  .get("/:roomId/ws", zValidator("param", roomRequest), async (c) => {
    if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
      return c.json({ error: "Expected WebSocket upgrade" } satisfies UpgradeRequiredResponse, 426);
    }
    const res = await c.env.PUZZLE_ROOM.getByName(c.req.valid("param").roomId).fetch(c.req.raw);
    return res;
  });
