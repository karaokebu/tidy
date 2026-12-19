import Anthropic from "@anthropic-ai/sdk";
import { DurableObject } from "cloudflare:workers";
import { z } from "zod";

import { discordClient } from "#/discord.ts";
import { systemPrompt } from "#/system-prompt.ts";

type Message = Anthropic.Beta.BetaMessageParam;

const MODEL = "claude-opus-5-5";
const BUDGET_USD = 3;
const PRICE_PER_MTOK = { cacheRead: 0.2, cacheWrite: 5, input: 4, output: 20 };
const RUN_WINDOW_MS = 10 * 60 * 1000;
const COMMAND_TIMEOUT_MS = 2 * 60 * 1000;
const OUTPUT_LIMIT = 20_000;
const INACTIVITY_MS = 10 * 60 * 1000;
const CA_CERT = "/etc/cloudflare/certs/cloudflare-containers-ca.crt";
const EGRESS_HOSTS = ["api.newrelic.com", "api.cloudflare.com", "github.com"];

const NOTICE = {
  budget: `この調査は費用の上限 (${BUDGET_USD} ドル) に達したので止まりました。`,
  failed: "調査の途中でエラーが起きて中断しました。もう一度 `/ask` で聞いてください。",
  refusal: "モデルがこの依頼への回答を控えたため、調査を続けられませんでした。",
  truncated: "回答が長すぎて途中で切れました。範囲を絞って `/ask` で聞き直してください。",
};

const bashInput = z.object({ command: z.string().min(1).max(20_000) });
const stored = {
  messageCount: z.number().int().nonnegative(),
  pending: z.array(z.string()),
  spentUsd: z.number().nonnegative(),
  threadId: z.string(),
};

export const truncateOutput = (text: string) =>
  text.length > OUTPUT_LIMIT
    ? `${text.slice(0, OUTPUT_LIMIT / 2)}\n... (${text.length - OUTPUT_LIMIT} 文字を省略) ...\n${text.slice(-OUTPUT_LIMIT / 2)}`
    : text;

const costUsd = (usage: Anthropic.Beta.BetaUsage) =>
  (usage.input_tokens * PRICE_PER_MTOK.input +
    usage.output_tokens * PRICE_PER_MTOK.output +
    (usage.cache_read_input_tokens ?? 0) * PRICE_PER_MTOK.cacheRead +
    (usage.cache_creation_input_tokens ?? 0) * PRICE_PER_MTOK.cacheWrite) /
  1_000_000;

export class Investigation extends DurableObject<Env> {
  public async enqueue(threadId: string, text: string) {
    const { kv } = this.ctx.storage;
    const pending = this.pending();
    if (pending.length >= 5) {
      return false;
    }
    kv.put("threadId", threadId);
    kv.put("pending", [...pending, text]);
    await this.ctx.storage.setAlarm(Date.now());
    return true;
  }

  public exists() {
    return this.messageCount() > 0 || this.pending().length > 0;
  }

  public override async alarm() {
    const deadline = Date.now() + RUN_WINDOW_MS;
    try {
      while (Date.now() < deadline) {
        // oxlint-disable-next-line no-await-in-loop -- 調査は 1 歩ずつ順に進める
        const more = await this.step();
        if (!more) {
          return;
        }
      }
      await this.ctx.storage.setAlarm(Date.now());
    } catch (error) {
      console.error("Investigation failed", error);
      await this.post(NOTICE.failed);
    }
  }

  private async step() {
    const messages = this.messages();
    if (messages.at(-1)?.role !== "user") {
      const pending = this.pending();
      if (pending.length === 0) {
        return false;
      }
      this.ctx.storage.kv.put("pending", pending.slice(1));
      this.append({ content: pending.slice(0, 1).join(""), role: "user" });
      return true;
    }
    if (this.spentUsd() >= BUDGET_USD) {
      this.ctx.storage.kv.put("pending", []);
      this.append({ content: NOTICE.budget, role: "assistant" });
      await this.post(NOTICE.budget);
      return false;
    }
    const client = new Anthropic({
      apiKey: "attached-by-binding",
      fetch: async (input, init) => {
        const res = await this.env.CLAUDE.fetch(input, init);
        return res;
      },
    });
    const response = await client.beta.messages.create({
      betas: ["server-side-fallback-2026-07-01"],
      cache_control: { type: "ephemeral" },
      fallbacks: "default",
      max_tokens: 16_000,
      messages,
      model: MODEL,
      system: systemPrompt({
        cloudflareAccountId: this.env.CLOUDFLARE_ACCOUNT_ID,
        newRelicAccountId: this.env.NEW_RELIC_ACCOUNT_ID,
      }),
      tools: [{ name: "bash", type: "bash_20250124" }],
    });
    this.ctx.storage.kv.put("spentUsd", this.spentUsd() + costUsd(response.usage));
    this.append({ content: response.content, role: "assistant" });

    if (response.stop_reason === "tool_use" || response.stop_reason === "pause_turn") {
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type === "tool_use") {
          // oxlint-disable-next-line no-await-in-loop -- 同じコンテナでコマンドを順に実行する
          const result = await this.runTool(block.input);
          results.push({ ...result, tool_use_id: block.id, type: "tool_result" });
        }
      }
      this.append({ content: results.length > 0 ? results : "続けてください。", role: "user" });
      return true;
    }
    const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : []));
    const notices = { max_tokens: NOTICE.truncated, refusal: NOTICE.refusal };
    const notice =
      response.stop_reason === "max_tokens" || response.stop_reason === "refusal"
        ? notices[response.stop_reason]
        : "";
    await this.post([...text, ...(notice ? [notice] : [])].join("\n\n"));
    return true;
  }

  private async runTool(input: unknown) {
    const parsed = bashInput.safeParse(input);
    if (!parsed.success) {
      return { content: "command を文字列で指定してください。", is_error: true };
    }
    try {
      const container = await this.container();
      const process = await container.exec(["bash", "-lc", parsed.data.command], {
        cwd: "/workspace",
        env: {
          CF_SEND_TELEMETRY: "false",
          CLOUDFLARE_ACCOUNT_ID: this.env.CLOUDFLARE_ACCOUNT_ID,
          CLOUDFLARE_API_TOKEN: "attached-by-egress",
          HOME: "/root",
          NEW_RELIC_API_KEY: "attached-by-egress",
          NODE_EXTRA_CA_CERTS: CA_CERT,
        },
        signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
        stderr: "combined",
      });
      const { exitCode, stdout } = await process.output();
      const output = truncateOutput(new TextDecoder().decode(stdout));
      return { content: `${output}\n(exit ${exitCode})`, is_error: exitCode !== 0 };
    } catch (error) {
      console.warn("A sandbox command failed", error);
      return {
        content: "コマンドを実行できませんでした (時間切れか、コンテナの起動の失敗)。",
        is_error: true,
      };
    }
  }

  private async container() {
    const { container } = this.ctx;
    if (!container) {
      throw new Error("This Durable Object has no container");
    }
    if (!container.running) {
      for (const host of EGRESS_HOSTS) {
        // oxlint-disable-next-line no-await-in-loop -- 起動の前に通信先を順に登録する
        await container.interceptOutboundHttps(host, this.ctx.exports.Egress);
      }
      container.start({
        enableInternet: false,
        entrypoint: ["sleep", "infinity"],
        image: container.images.base,
        instance: "basic",
      });
      await container.setInactivityTimeout(INACTIVITY_MS);
      const trust = await container.exec([
        "sh",
        "-c",
        `cp ${CA_CERT} /usr/local/share/ca-certificates/cloudflare-containers-ca.crt && update-ca-certificates`,
      ]);
      await trust.output();
    }
    return container;
  }

  private async post(text: string) {
    const threadId = stored.threadId.safeParse(this.ctx.storage.kv.get("threadId")).data;
    if (threadId && text.trim()) {
      await discordClient(this.env.DISCORD_BOT_TOKEN).postText(threadId, text);
    }
  }

  private append(message: Message) {
    const count = this.messageCount();
    this.ctx.storage.kv.put(`message:${String(count).padStart(6, "0")}`, message);
    this.ctx.storage.kv.put("messageCount", count + 1);
  }

  private messages() {
    return [...this.ctx.storage.kv.list<Message>({ prefix: "message:" })].map(([, value]) => value);
  }

  private messageCount() {
    return stored.messageCount.safeParse(this.ctx.storage.kv.get("messageCount")).data ?? 0;
  }

  private pending() {
    return stored.pending.safeParse(this.ctx.storage.kv.get("pending")).data ?? [];
  }

  private spentUsd() {
    return stored.spentUsd.safeParse(this.ctx.storage.kv.get("spentUsd")).data ?? 0;
  }
}

export type InvestigationClient = {
  enqueue: (threadId: string, text: string) => Promise<boolean>;
  exists: () => Promise<boolean>;
};
