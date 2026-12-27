import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";

import { roomAccessLimit } from "#/lib/room-access-limit.ts";
import {
  type CreateRoomResponse,
  type GetRoomResponse,
  roomRequest,
} from "#/routes/puzzles/schema.ts";

import type { AppBindings } from "#/lib/bindings.ts";

export const puzzlesRoute = new Hono<{ Bindings: AppBindings }>()
  .post("/", roomAccessLimit("ROOM_CREATE_LIMIT"), async (c) => {
    const secret = crypto.randomUUID();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const roomId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n % 10).join("");
      // oxlint-disable-next-line no-await-in-loop -- 空いている番号が見つかるまで 1 つずつ試す
      const opened = await c.env.PUZZLE_ROOM.getByName(roomId).open(secret);
      if (opened) {
        return c.json({ ...opened, roomId, secret } satisfies CreateRoomResponse, 201);
      }
    }
    throw new HTTPException(503, { message: "No room is free" });
  })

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
