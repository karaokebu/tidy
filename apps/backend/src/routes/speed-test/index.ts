import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import { roomAccessLimit } from "#/lib/room-access-limit.ts";

import type { AppBindings } from "#/lib/bindings.ts";

export const speedTestRoute = new Hono<{ Bindings: AppBindings }>().post(
  "/",
  roomAccessLimit("ROOM_LOOKUP_LIMIT"),
  bodyLimit({ maxSize: 1_000_000 }),
  async (c) => {
    await c.req.arrayBuffer();
    return c.body(null, 204);
  },
);
