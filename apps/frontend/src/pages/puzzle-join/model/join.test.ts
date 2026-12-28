import { describe, expect, it } from "vitest";

import { roomIdFromJoinText } from "#/pages/puzzle-join/model/join.ts";

describe("roomIdFromJoinText", () => {
  it("reads the room from a join URL", () => {
    expect(roomIdFromJoinText("https://example.com/puzzles/0428")).toBe("0428");
    expect(roomIdFromJoinText("https://example.com/en/puzzles/0428")).toBe("0428");
  });

  it("accepts a typed code with spaces", () => {
    expect(roomIdFromJoinText(" 04 28 ")).toBe("0428");
  });

  it("rejects other URLs and malformed codes", () => {
    expect(roomIdFromJoinText("https://example.com/puzzles/0428/admin")).toBeNull();
    expect(roomIdFromJoinText("https://example.com/songs")).toBeNull();
    expect(roomIdFromJoinText("04")).toBeNull();
    expect(roomIdFromJoinText("04a8")).toBeNull();
    expect(roomIdFromJoinText("04289")).toBeNull();
    expect(roomIdFromJoinText("04/28")).toBeNull();
  });
});
