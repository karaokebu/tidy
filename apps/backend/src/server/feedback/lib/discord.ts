import type { Access, Feedback, FeedbackChannel } from "#/server/feedback/lib/feedback.ts";

const WEBHOOK_PREFIX = "https://discord.com/api/webhooks/";

const discordMessage = ({ client, kind, message, source }: Feedback, access: Access) => ({
  allowed_mentions: { parse: [] },
  embeds: [
    {
      color: { bug: 15_026_253, idea: 3_903_221 }[kind],
      description: message,
      fields: [
        { name: "Page", value: `${access.host}${client.page}` },
        { name: "Opened from", value: source },
        { name: "Device", value: client.platform },
        { name: "Display", value: `${client.display}, ${client.viewport}` },
        { name: "Language", value: `${client.locale} (${client.language}), ${client.timeZone}` },
        {
          name: "Video",
          value: `WebTransport ${client.webTransport ? "yes" : "no"}, WebCodecs ${client.webCodecs ? "yes" : "no"}`,
        },
        {
          name: "Network",
          value: [
            access.country,
            access.colo,
            access.asn === undefined ? undefined : `AS${access.asn}`,
            access.httpProtocol,
            access.tlsVersion,
          ]
            .filter((part) => part !== undefined)
            .join(", "),
        },
        { name: "Tab", value: client.tabId },
        { name: "User-Agent", value: access.userAgent },
      ]
        .filter(({ value }) => value !== "")
        .map(({ name, value }) => ({
          inline: name !== "User-Agent" && name !== "Page",
          name,
          value,
        })),
      title: { bug: "Bug", idea: "Idea" }[kind],
    },
  ],
});

const discordChannel = (webhookUrl: string): FeedbackChannel => ({
  post: async (feedback, access) => {
    const res = await fetch(webhookUrl, {
      body: JSON.stringify(discordMessage(feedback, access)),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    if (!res.ok) {
      throw new Error(`Discord refused the feedback: ${res.status}`);
    }
  },
});

const logChannel: FeedbackChannel = {
  post: async (feedback, access) => {
    await Promise.resolve();
    // oxlint-disable-next-line no-console -- 投稿先がない環境ではログに残す
    console.log(JSON.stringify({ access, event: "feedback", feedback }));
  },
};

export const feedbackChannel = (webhookUrl: string | undefined): FeedbackChannel =>
  webhookUrl?.startsWith(WEBHOOK_PREFIX) ? discordChannel(webhookUrl) : logChannel;
