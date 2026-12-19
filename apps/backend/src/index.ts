import { Hono } from "hono";

import { accessLog } from "#/lib/access-log.ts";
import { handleError, handleNotFound, type GlobalResponses } from "#/lib/errors.ts";
import { puzzlesRoute } from "#/routes/puzzles/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

import type { ApplyGlobalResponse } from "hono/client";

const app = new Hono<{ Bindings: AppBindings }>()
  .basePath("/api")
  .use(accessLog)
  .route("/puzzles", puzzlesRoute)
  .onError(handleError)
  .notFound(handleNotFound);

export type AppType = ApplyGlobalResponse<typeof app, GlobalResponses>;
export type { AppBindings } from "#/lib/bindings.ts";

export default app;
