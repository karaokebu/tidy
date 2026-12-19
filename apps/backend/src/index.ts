import { Hono } from "hono";

import { accessLog } from "#/lib/access-log.ts";
import { puzzlesRoute } from "#/routes/puzzles/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

const app = new Hono<{ Bindings: AppBindings }>()
  .basePath("/api")
  .use(accessLog)
  .route("/puzzles", puzzlesRoute);

export type AppType = typeof app;
export type { AppBindings } from "#/lib/bindings.ts";

export default app;
