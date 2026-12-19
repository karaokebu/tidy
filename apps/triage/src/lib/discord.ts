import { z } from "zod";

const API = "https://discord.com/api/v10";
export const MESSAGE_LIMIT = 2000;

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
  const post = async (path: string, body: unknown) => {
    const res = await fetch(`${API}${path}`, {
      body: JSON.stringify(body),
      headers: { Authorization: `Bot ${botToken}`, "Content-Type": "application/json" },
      method: "POST",
    });
    if (!res.ok) {
      throw new Error(
        `Discord POST ${path.split("/").slice(0, 3).join("/")} failed: ${res.status}`,
      );
    }
    return res;
  };
  return {
    postMessage: async (channelId: string, message: object) => {
      const res = await post(`/channels/${channelId}/messages`, message);
      return created.parse(await res.json()).id;
    },
    postText: async (channelId: string, text: string) => {
      for (const content of splitForDiscord(text)) {
        // oxlint-disable-next-line no-await-in-loop -- 分割した順に投稿する
        await post(`/channels/${channelId}/messages`, {
          allowed_mentions: { parse: [] },
          content,
        });
      }
    },
    startThread: async (channelId: string, messageId: string, name: string) => {
      const res = await post(`/channels/${channelId}/messages/${messageId}/threads`, {
        auto_archive_duration: 1440,
        name: name.slice(0, 100),
      });
      return created.parse(await res.json()).id;
    },
  };
};
