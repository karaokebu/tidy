import { z } from "zod";

import { createSafeStorage } from "#/shared/lib/safe-storage.ts";

const label = z.string().regex(/^[\p{L}\p{N}._~+ -]{1,64}$/u);

const sourceSchema = z.object({
  referrerHost: z.string().max(253).optional(),
  source: z.string().min(1).max(253),
  utmCampaign: label.optional(),
  utmMedium: label.optional(),
});

type Source = z.infer<typeof sourceSchema>;

const storage = createSafeStorage("sessionStorage");

const hostOf = (referrer: string) => (URL.canParse(referrer) ? new URL(referrer).hostname : "");

export const sourceOf = (url: URL, referrer: string): Source => {
  const utm = (name: string) => label.safeParse(url.searchParams.get(name)?.toLowerCase()).data;
  const host = hostOf(referrer);
  const referrerHost = host === "" || host === url.hostname ? undefined : host;
  return {
    referrerHost,
    source: /^(?:\/en)?\/puzzles\/\d{4}\/?$/.test(url.pathname)
      ? "invite"
      : (utm("utm_source") ?? referrerHost ?? "unknown"),
    utmCampaign: utm("utm_campaign"),
    utmMedium: utm("utm_medium"),
  };
};

export const captureSource = (): Source => {
  try {
    const saved = sourceSchema.safeParse(JSON.parse(storage.get("karaokebu:source") ?? "null"));
    if (saved.success) {
      return saved.data;
    }
  } catch (error) {
    console.warn("Failed to read the saved source", error);
  }
  const source = sourceOf(new URL(window.location.href), document.referrer);
  storage.set("karaokebu:source", JSON.stringify(source));
  return source;
};
