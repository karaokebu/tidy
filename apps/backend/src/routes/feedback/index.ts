import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import { roomAccessLimit } from "#/lib/room-access-limit.ts";
import { sendFeedbackRequest } from "#/routes/feedback/schema.ts";
import { feedbackChannel } from "#/server/feedback/lib/discord.ts";
import { accessOf } from "#/server/feedback/lib/feedback.ts";
import { SendFeedbackUsecase } from "#/server/feedback/usecase/send-feedback.ts";

import type { AppBindings } from "#/lib/bindings.ts";

export const feedbackRoute = new Hono<{ Bindings: AppBindings }>().post(
  "/",
  roomAccessLimit("FEEDBACK_LIMIT"),
  bodyLimit({ maxSize: 10_000 }),
  zValidator("json", sendFeedbackRequest),
  async (c) => {
    await new SendFeedbackUsecase(feedbackChannel(c.env.FEEDBACK_DISCORD_WEBHOOK_URL)).execute(
      c.req.valid("json"),
      accessOf(c.req.raw),
    );
    return c.body(null, 204);
  },
);
