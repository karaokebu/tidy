import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { openRoom, phone, settle, tileId } from "#/test/open-room.ts";

describe("PuzzleRoom without its admin", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_200);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("closes the room for everyone 30 seconds after the admin leaves", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    const tile = room.tile(1);
    admin.close();

    vi.setSystemTime(10_200 + 29_999);
    await room.alarm();
    expect(tile.ws.closedWith).toBeNull();

    vi.setSystemTime(10_200 + 30_000);
    await room.alarm();
    expect(tile.ws.closedWith).toBe("the host left");
    expect(publisher.ws.closedWith).toBe("the host left");
    expect(room.tile(2).ws.closedWith).toBe("room is not open");
  });

  it("keeps the room when the admin comes back in time", async () => {
    const room = openRoom();
    const admin = room.admin();
    const tile = room.tile(1);
    admin.close();
    vi.setSystemTime(20_000);
    const back = room.admin();

    vi.setSystemTime(10_200 + 30_000);
    await room.alarm();
    expect(tile.ws.closedWith).toBeNull();
    expect(back.ws.last("state")?.tiles.map((t) => t.id)).toEqual([tileId(1)]);
  });

  it("keeps the room while another admin socket stays connected", async () => {
    const room = openRoom();
    const first = room.admin();
    room.admin();
    const tile = room.tile(1);
    first.close();

    vi.setSystemTime(10_200 + 30_000);
    await room.alarm();
    expect(tile.ws.closedWith).toBeNull();
  });
});

describe("PuzzleRoom left idle", () => {
  const HOUR = 60 * 60 * 1000;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_200);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("closes the room for everyone an hour after the last message, not counting pings", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    const tile = room.tile(1);
    await settle();
    expect(room.alarmAt()).toBe(10_200 + HOUR);

    vi.setSystemTime(10_200 + HOUR / 2);
    tile.send({ t0: 0, type: "ping" });
    admin.send({ t0: 0, type: "ping" });

    vi.setSystemTime(10_200 + HOUR - 1);
    await room.alarm();
    expect(tile.ws.closedWith).toBeNull();

    vi.setSystemTime(10_200 + HOUR);
    await room.alarm();
    expect(admin.ws.closedWith).toBe("the room was idle for an hour");
    expect(publisher.ws.closedWith).toBe("the room was idle for an hour");
    expect(tile.ws.closedWith).toBe("the room was idle for an hour");
    expect(room.tile(2).ws.closedWith).toBe("room is not open");
  });

  it("waits another hour after each message", async () => {
    const room = openRoom();
    const admin = room.admin();
    const tile = room.tile(1);

    vi.setSystemTime(10_200 + HOUR / 2);
    tile.send({ device: phone, type: "device" });

    vi.setSystemTime(10_200 + HOUR);
    await room.alarm();
    await settle();
    expect(admin.ws.closedWith).toBeNull();
    expect(room.alarmAt()).toBe(10_200 + HOUR / 2 + HOUR);

    vi.setSystemTime(10_200 + HOUR / 2 + HOUR);
    await room.alarm();
    expect(admin.ws.closedWith).toBe("the room was idle for an hour");
  });

  it("does not keep a room for a socket that was turned away", async () => {
    const room = openRoom({}, { opened: false });
    expect(room.tile(1).ws.closedWith).toBe("room is not open");
    await settle();
    expect(room.alarmAt()).toBeNull();
  });

  it("closes a created room whose host never connects", async () => {
    const room = openRoom();
    await settle();
    expect(room.alarmAt()).toBe(Date.now() + 30_000);
    vi.setSystemTime(Date.now() + 30_000);
    await room.alarm();
    expect(room.admin().ws.closedWith).toBe("room is not open");
  });
});
