import { z } from "zod";

export const alertSchema = z.object({
  conditionName: z.string().max(200).nullish(),
  durationText: z.string().max(100).nullish(),
  issueId: z.string().min(1).max(200),
  issueUrl: z.url({ protocol: /^https$/u }).max(2000),
  priority: z.string().max(50).nullish(),
  state: z.string().min(1).max(50),
  title: z.string().min(1).max(500),
  worker: z.string().min(1).max(100),
});

export type Alert = z.infer<typeof alertSchema>;

export const alertMessage = (alert: Alert) => ({
  allowed_mentions: { parse: [] },
  embeds: [
    {
      color: alert.state === "CLOSED" ? 3_066_993 : 15_158_332,
      description: alert.state === "CLOSED" ? "✅ 解消しました" : "🚨 発生しています",
      fields: [
        { name: "条件", value: alert.conditionName ?? "-" },
        { inline: true, name: "優先度", value: alert.priority ?? "-" },
        { inline: true, name: "継続時間", value: alert.durationText ?? "-" },
      ],
      footer: { text: `${alert.worker} ・ New Relic` },
      title: alert.title.slice(0, 256),
      url: alert.issueUrl,
    },
  ],
});

export const kickoffPrompt = (alert: Alert) =>
  [
    "New Relic のアラートが開きました。一次調査をして、結果を報告してください。",
    "",
    `- タイトル: ${alert.title}`,
    `- 条件: ${alert.conditionName ?? "不明"}`,
    `- 優先度: ${alert.priority ?? "不明"}`,
    `- 対象の Worker (service.name): ${alert.worker}`,
    `- 問題のページ: ${alert.issueUrl}`,
  ].join("\n");
