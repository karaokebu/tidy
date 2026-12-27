import { z } from "zod";

import { createSafeStorage } from "#/shared/lib/safe-storage.ts";

const storage = createSafeStorage("localStorage");

const dayOf = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

export const daysSinceFirst = (now = new Date()) => {
  const today = dayOf(now);
  const first = z.coerce
    .number()
    .int()
    .positive()
    .safeParse(storage.get("karaokebu:first-play")).data;
  if (first === undefined) {
    storage.set("karaokebu:first-play", String(today));
    return 0;
  }
  return Math.max(Math.round((today - first) / (24 * 60 * 60 * 1000)), 0);
};
