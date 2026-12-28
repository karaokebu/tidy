import { defineMiddleware } from "hono/handler";
import { HTTPException } from "hono/http-exception";

import type { AppBindings } from "#/lib/bindings.ts";

export const CLIENT_IP_HEADER = "CF-Connecting-IP";

export const roomAccessLimit = (
  limiter:
    | "FEEDBACK_LIMIT"
    | "ROOM_CONNECT_LIMIT"
    | "ROOM_CREATE_LIMIT"
    | "ROOM_LOOKUP_LIMIT"
    | "SPEED_TEST_LIMIT",
) =>
  defineMiddleware<{ Bindings: AppBindings }>(async (c, next) => {
    const ip = c.req.header(CLIENT_IP_HEADER);
    if (ip !== undefined) {
      const { success } = await c.env[limiter].limit({ key: ip });
      if (!success) {
        throw new HTTPException(429, { message: "Too many requests" });
      }
    }
    await next();
  });
