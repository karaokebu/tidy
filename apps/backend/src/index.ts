import { Hono } from "hono";

import { accessLog } from "#/lib/access-log.ts";
import { feedbackRoute } from "#/routes/feedback/index.ts";
import { puzzlesRoute } from "#/routes/puzzles/index.ts";
import { speedTestRoute } from "#/routes/speed-test/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

const app = new Hono<{ Bindings: AppBindings }>()
  .basePath("/api")
  .use(accessLog)
  .route("/feedback", feedbackRoute)
  .route("/puzzles", puzzlesRoute)
  .route("/speed-test", speedTestRoute);

export type AppType = typeof app;
export type { AppBindings } from "#/lib/bindings.ts";
export { CLIENT_IP_HEADER } from "#/lib/room-access-limit.ts";

export default app;
