import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PUZZLE_LIMITS } from "websocket-contract";

import { openRoom } from "#/test/open-room.ts";

describe("PuzzleRoom connection limit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("tells a socket beyond the limit that the room is full once it says hello", () => {
    const room = openRoom();
    const admins = Array.from({ length: PUZZLE_LIMITS.sockets }, () => room.admin());
    const late = room.admin();
    expect(late.ws.closedWith).toBe("room is full");
    expect(late.ws.received).toHaveLength(0);
    expect(admins.every(({ ws }) => ws.closedWith === null)).toBe(true);
  });

  it("drops sockets that never said hello to make room for a new one", () => {
    const room = openRoom();
    const silent = Array.from({ length: PUZZLE_LIMITS.sockets }, () => room.knock());
    vi.setSystemTime(15_000);
    expect(room.admin().ws.closedWith).toBe("room is full");
    expect(silent.every((ws) => ws.closedWith === null)).toBe(true);

    vi.setSystemTime(20_000);
    const admin = room.admin();
    expect(admin.ws.closedWith).toBeNull();
    expect(admin.ws.last("state")?.adminConnected).toBe(true);
    expect(silent.every((ws) => ws.closedWith === "no hello")).toBe(true);
  });
});
