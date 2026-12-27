import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ADMIN_SECRET, openRoom, tileId } from "#/test/open-room.ts";

const entrySchema = z.looseObject({ event: z.literal("room_connections") });

describe("PuzzleRoom metrics", () => {
  const log = vi.spyOn(console, "log");
  const lastEntry = () => entrySchema.parse(JSON.parse(z.string().parse(log.mock.lastCall?.[0])));

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    log.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts the two sockets of one host tab as one device", () => {
    const room = openRoom();
    room.publisher(ADMIN_SECRET, tileId(90));
    const host = room.admin(ADMIN_SECRET, tileId(90));
    expect(host.ws.last("state")?.metrics).toEqual({
      devices: 1,
      roomKey: "room-id",
      roomSession: room.roomSession(),
    });
  });

  it("counts each tab once, and a reconnecting tab still once", () => {
    const room = openRoom();
    const host = room.admin(ADMIN_SECRET, tileId(90));
    room.tile(1, true, tileId(91));
    expect(host.ws.last("state")?.metrics?.devices).toBe(2);
    const old = room.tile(2, true, tileId(92));
    room.tile(2, true, tileId(92));
    expect(old.ws.closedWith).toBe("replaced by a new connection");
    expect(host.ws.last("state")?.metrics?.devices).toBe(3);
  });

  it("counts a socket without a client id as its own device", () => {
    const room = openRoom();
    room.tile(1);
    expect(room.admin().ws.last("state")?.metrics?.devices).toBe(2);
  });

  it("logs who left, how long they stayed and what remains", () => {
    const room = openRoom();
    room.publisher(ADMIN_SECRET, tileId(90));
    room.admin(ADMIN_SECRET, tileId(90));
    const phone = room.tile(1, true, tileId(91));
    vi.setSystemTime(14_000);
    phone.close();
    expect(lastEntry()).toEqual({
      action: "disconnect",
      clientId: tileId(91),
      connectedMs: 4000,
      devices: 1,
      event: "room_connections",
      room: "room-id",
      roomSession: room.roomSession(),
      sockets: 2,
    });
  });

  it("gives a reopened room a new session, and keeps the old one on late disconnects", async () => {
    const room = openRoom();
    const first = room.roomSession();
    const phone = room.tile(1, true, tileId(91));
    vi.setSystemTime(100_000);
    await room.alarm();
    expect(room.open(ADMIN_SECRET)?.roomSession).not.toBe(first);
    phone.close();
    expect(lastEntry().roomSession).toBe(first);
  });
});
