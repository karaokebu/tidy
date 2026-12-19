import { describe, expect, it } from "vitest";

import { splitForDiscord } from "#/lib/discord.ts";

describe("splitForDiscord", () => {
  it("keeps each chunk within the message limit and breaks at a line when it can", () => {
    const line = "あ".repeat(99);
    const chunks = splitForDiscord(Array.from({ length: 45 }, () => line).join("\n"));
    expect(chunks.length).toBe(3);
    expect(chunks.every((chunk) => chunk.length <= 2000 && !chunk.startsWith("\n"))).toBe(true);
    expect(chunks.join("\n")).toBe(Array.from({ length: 45 }, () => line).join("\n"));
  });

  it("returns nothing for blank text", () => {
    expect(splitForDiscord("  \n ")).toEqual([]);
  });
});
