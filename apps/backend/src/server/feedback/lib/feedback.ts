import { z } from "zod";

export const feedbackSchema = z.object({
  client: z.object({
    display: z.enum(["browser", "fullscreen", "standalone"]),
    language: z.string().max(40),
    locale: z.enum(["en", "ja"]),
    page: z.string().max(200),
    platform: z.enum(["iPhone", "iPad", "Android", "PC"]),
    tabId: z.uuid(),
    timeZone: z.string().max(60),
    viewport: z.string().max(40),
    webCodecs: z.boolean(),
    webTransport: z.boolean(),
  }),
  kind: z.enum(["bug", "idea"]),
  message: z.string().trim().min(1).max(1000),
  source: z.string().max(100),
});

export type Feedback = z.infer<typeof feedbackSchema>;

const network = z.object({
  asn: z.number().optional(),
  colo: z.string().max(10).optional(),
  country: z.string().max(10).optional(),
  httpProtocol: z.string().max(20).optional(),
  tlsVersion: z.string().max(20).optional(),
});

export type Access = z.infer<typeof network> & { host: string; userAgent: string };

export const accessOf = (request: Request): Access => ({
  ...network.safeParse(Reflect.get(request, "cf")).data,
  host: new URL(request.url).host,
  userAgent: (request.headers.get("User-Agent") ?? "").slice(0, 500),
});

export type FeedbackChannel = {
  post: (feedback: Feedback, access: Access) => Promise<void>;
};
