import { describe, expect, it } from "vitest";

import { truncateOutput } from "#/investigation.ts";

describe("truncateOutput", () => {
  it("keeps short output as is and keeps the head and tail of long output", () => {
    expect(truncateOutput("ok")).toBe("ok");
    const long = `${"a".repeat(15_000)}${"b".repeat(15_000)}`;
    const truncated = truncateOutput(long);
    expect(truncated.length).toBeLessThan(long.length);
    expect(truncated.startsWith("aaa")).toBe(true);
    expect(truncated.endsWith("bbb")).toBe(true);
    expect(truncated).toContain("10000 文字を省略");
  });
});
