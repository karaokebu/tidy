import { Hono } from "hono";

import { discordClient } from "#/lib/discord.ts";
import { alertMessage, alertSchema, kickoffPrompt } from "#/routes/newrelic/alert.ts";

import type { Bindings } from "#/lib/bindings.ts";

const sameSecret = async (given: string, expected: string) => {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(given)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
};

export const newrelicRoute = new Hono<{ Bindings: Bindings }>().post("/", async (c) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer /u, "") ?? "";
  if (!(await sameSecret(token, c.env.ALERT_WEBHOOK_TOKEN))) {
    return c.body(null, 401);
  }
  const parsed = alertSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.body(null, 400);
  }
  const alert = parsed.data;
  const directory = c.env.DIRECTORY.getByName("main");
  const discord = discordClient(c.env.DISCORD_BOT_TOKEN);

  const existingThread = await directory.threadForIssue(alert.issueId);
  if (existingThread) {
    await discord.postMessage(existingThread, alertMessage(alert));
    return c.body(null, 204);
  }
  const messageId = await discord.postMessage(c.env.DISCORD_CHANNEL_ID, alertMessage(alert));
  if (alert.state === "CLOSED") {
    return c.body(null, 204);
  }
  const threadId = await discord.startThread(c.env.DISCORD_CHANNEL_ID, messageId, alert.title);
  await c.env.INVESTIGATION.getByName(threadId).enqueue(threadId, kickoffPrompt(alert));
  await directory.linkIssue(alert.issueId, threadId);
  await discord.postText(
    threadId,
    "一次調査を始めました。結果はこのスレッドに投稿します。続きは `/ask` で聞けます。",
  );
  return c.body(null, 204);
});
