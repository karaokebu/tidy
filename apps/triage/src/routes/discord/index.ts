import { Hono } from "hono";

import { MESSAGE_LIMIT } from "#/lib/discord.ts";
import { parseJson } from "#/lib/json.ts";
import { interactionSchema, verifyInteraction } from "#/routes/discord/interaction.ts";

import type { Bindings } from "#/lib/bindings.ts";

const INTERACTION = { command: 2, ping: 1 } as const;
const RESPONSE = { message: 4, pong: 1 } as const;
const EPHEMERAL = 64;

export const discordRoute = new Hono<{ Bindings: Bindings }>().post("/interactions", async (c) => {
  const body = await c.req.text();
  const verified = await verifyInteraction({
    body,
    publicKey: c.env.DISCORD_PUBLIC_KEY,
    signature: c.req.header("X-Signature-Ed25519") ?? "",
    timestamp: c.req.header("X-Signature-Timestamp") ?? "",
  });
  if (!verified) {
    return c.body(null, 401);
  }
  const parsed = interactionSchema.safeParse(parseJson(body));
  if (!parsed.success) {
    return c.body(null, 400);
  }
  const interaction = parsed.data;
  if (interaction.type === INTERACTION.ping) {
    return c.json({ type: RESPONSE.pong });
  }
  const reply = (content: string) =>
    c.json({ data: { content, flags: EPHEMERAL }, type: RESPONSE.message });
  if (interaction.type !== INTERACTION.command || interaction.data?.name !== "ask") {
    return reply("対応していない操作です。");
  }
  if (interaction.guild_id !== c.env.DISCORD_GUILD_ID) {
    return reply("このサーバーでは使えません。");
  }
  const question = interaction.data.options?.find(({ name }) => name === "question")?.value;
  if (typeof question !== "string" || !question.trim() || question.length > 2000) {
    return reply("質問を 2000 文字以内で入力してください。");
  }
  const threadId = interaction.channel_id ?? "";
  const investigation = threadId ? c.env.INVESTIGATION.getByName(threadId) : null;
  if (!investigation || !(await investigation.exists())) {
    return reply("このスレッドには調査がありません。アラートのスレッドの中で使ってください。");
  }
  const asker = (
    interaction.member?.user.global_name ??
    interaction.member?.user.username ??
    "誰か"
  ).slice(0, 100);
  if (!(await investigation.enqueue(threadId, `${asker} さんからの質問:\n${question}`))) {
    return reply("前の質問を調べています。答えが出てから聞いてください。");
  }
  const notice = "\n調べています。結果はこのスレッドに投稿します。";
  return c.json({
    data: {
      allowed_mentions: { parse: [] },
      content:
        `> ${question.replaceAll("\n", "\n> ")}`
          .slice(0, MESSAGE_LIMIT - notice.length)
          .replace(/[\uD800-\uDBFF]$/u, "") + notice,
    },
    type: RESPONSE.message,
  });
});
