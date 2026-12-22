import { defineMiddleware } from "hono/handler";
import { HTTPException } from "hono/http-exception";

import type { AppBindings } from "#/lib/bindings.ts";

export const CLIENT_IP_HEADER = "CF-Connecting-IP";

export const roomAccessLimit = defineMiddleware<{ Bindings: AppBindings }>(async (c, next) => {
  const ip = c.req.header(CLIENT_IP_HEADER);
  if (ip !== undefined) {
    const { success } = await c.env.ROOM_ACCESS_LIMIT.limit({ key: ip });
    if (!success) {
      throw new HTTPException(429, { message: "Too many requests" });
    }
  }
  await next();
});
