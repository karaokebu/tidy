import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";

import { roomAccessLimit } from "#/lib/room-access-limit.ts";
import { type GetRoomResponse, roomRequest } from "#/routes/puzzles/schema.ts";

import type { AppBindings } from "#/lib/bindings.ts";

export const puzzlesRoute = new Hono<{ Bindings: AppBindings }>()
  .get(
    "/:roomId",
    roomAccessLimit("ROOM_LOOKUP_LIMIT"),
    zValidator("param", roomRequest),
    async (c) => {
      const { roomId } = c.req.valid("param");
      const res = await c.env.PUZZLE_ROOM.getByName(roomId).fetch(c.req.raw);
      if (!res.ok) {
        throw new HTTPException(404, { message: "Room not found" });
      }
      return c.json({ roomId } satisfies GetRoomResponse);
    },
  )

  .get(
    "/:roomId/ws",
    roomAccessLimit("ROOM_CONNECT_LIMIT"),
    zValidator("param", roomRequest),
    async (c) => {
      if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") {
        throw new HTTPException(426, { message: "Expected WebSocket upgrade" });
      }
      const res = await c.env.PUZZLE_ROOM.getByName(c.req.valid("param").roomId).fetch(c.req.raw);
      return res;
    },
  );
