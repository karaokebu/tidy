import { Hono } from "hono";

import { discordRoute } from "#/routes/discord/index.ts";
import { newrelicRoute } from "#/routes/newrelic/index.ts";

import type { Bindings } from "#/lib/bindings.ts";

export const app = new Hono<{ Bindings: Bindings }>()
  .route("/newrelic", newrelicRoute)
  .route("/discord", discordRoute);
