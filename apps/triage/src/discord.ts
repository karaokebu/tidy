import { z } from "zod";

const API = "https://discord.com/api/v10";
const MESSAGE_LIMIT = 2000;

const hexToBytes = (hex: string) =>
  Uint8Array.from(hex.match(/.{2}/gu) ?? [], (byte) => Number.parseInt(byte, 16));

export const verifyInteraction = async ({
  body,
  publicKey,
  signature,
  timestamp,
}: {
  body: string;
  publicKey: string;
  signature: string;
  timestamp: string;
}) => {
  if (!/^[\da-f]{128}$/iu.test(signature) || !/^[\da-f]{64}$/iu.test(publicKey)) {
    return false;
  }
  const key = await crypto.subtle.importKey(
    "raw",
    hexToBytes(publicKey),
    { name: "Ed25519" },
    false,
    ["verify"],
  );
  const verified = await crypto.subtle.verify(
    "Ed25519",
    key,
    hexToBytes(signature),
    new TextEncoder().encode(timestamp + body),
  );
  return verified;
};

export const splitForDiscord = (text: string) => {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > MESSAGE_LIMIT) {
    const newline = rest.lastIndexOf("\n", MESSAGE_LIMIT);
    const cut = newline > MESSAGE_LIMIT / 2 ? newline : MESSAGE_LIMIT;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  return rest ? [...chunks, rest] : chunks;
};

const created = z.object({ id: z.string() });

export const discordClient = (botToken: string) => {
  const call = async (method: string, path: string, body: unknown) => {
    const res = await fetch(`${API}${path}`, {
      body: JSON.stringify(body),
      headers: { Authorization: `Bot ${botToken}`, "Content-Type": "application/json" },
      method,
    });
    if (!res.ok) {
      throw new Error(
        `Discord ${method} ${path.split("/").slice(0, 3).join("/")} failed: ${res.status}`,
      );
    }
    return res;
  };
  return {
    editInteractionReply: async (
      applicationId: string,
      interactionToken: string,
      content: string,
    ) => {
      await call("PATCH", `/webhooks/${applicationId}/${interactionToken}/messages/@original`, {
        allowed_mentions: { parse: [] },
        content,
      });
    },
    postMessage: async (channelId: string, message: object) => {
      const res = await call("POST", `/channels/${channelId}/messages`, message);
      return created.parse(await res.json()).id;
    },
    postText: async (channelId: string, text: string) => {
      for (const content of splitForDiscord(text)) {
        // oxlint-disable-next-line no-await-in-loop -- 分割した順に投稿する
        await call("POST", `/channels/${channelId}/messages`, {
          allowed_mentions: { parse: [] },
          content,
        });
      }
    },
    startThread: async (channelId: string, messageId: string, name: string) => {
      const res = await call("POST", `/channels/${channelId}/messages/${messageId}/threads`, {
        auto_archive_duration: 1440,
        name: name.slice(0, 100),
      });
      return created.parse(await res.json()).id;
    },
  };
};

const commandOption = z.object({ name: z.string(), value: z.unknown() });
const commandData = z.object({
  name: z.string(),
  options: z.array(commandOption).max(25).optional(),
});
const interactionUser = z.object({ global_name: z.string().nullish(), username: z.string() });

export const interactionSchema = z.object({
  channel_id: z.string().optional(),
  data: commandData.optional(),
  guild_id: z.string().optional(),
  member: z.object({ user: interactionUser }).optional(),
  token: z.string(),
  type: z.number(),
});
