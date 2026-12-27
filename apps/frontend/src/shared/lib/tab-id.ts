import { z } from "zod";

import { createSafeStorage } from "#/shared/lib/safe-storage.ts";

const storage = createSafeStorage("sessionStorage");

export const tabId = () => {
  const saved = z.uuid().safeParse(storage.get("karaokebu:tab")).data;
  if (saved !== undefined) {
    return saved;
  }
  const created = crypto.randomUUID();
  storage.set("karaokebu:tab", created);
  return created;
};
