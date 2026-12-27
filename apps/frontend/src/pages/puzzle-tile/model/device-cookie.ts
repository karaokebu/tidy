import type { z } from "zod";

const DAY_SECONDS = 24 * 60 * 60;

const COOKIES = {
  card: { days: 400, name: "karaokebu-puzzle-card" },
  guided: { days: 1, name: "karaokebu-puzzle-guided" },
  identity: { days: 400, name: "karaokebu-puzzle-device" },
  joined: { days: 1, name: "karaokebu-puzzle-joined" },
} as const;

export const readDeviceCookie = <T>(key: keyof typeof COOKIES, schema: z.ZodType<T>) => {
  const prefix = `${COOKIES[key].name}=`;
  const pair = document.cookie.split("; ").find((entry) => entry.startsWith(prefix));
  if (!pair) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(decodeURIComponent(pair.slice(prefix.length)));
    return schema.safeParse(value).data ?? null;
  } catch {
    return null;
  }
};

export const writeDeviceCookie = (key: keyof typeof COOKIES, value: unknown) => {
  const { days, name } = COOKIES[key];
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  for (const cookie of [
    `${name}=; Path=/puzzles; Max-Age=0`,
    `${name}=${encodeURIComponent(JSON.stringify(value))}; Path=/; Max-Age=${days * DAY_SECONDS}; SameSite=Lax${secure}`,
  ]) {
    // oxlint-disable-next-line unicorn/no-document-cookie -- Cookie Store API は iOS 18.4 以降でしか使えない
    document.cookie = cookie;
  }
};
