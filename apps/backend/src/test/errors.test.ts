import { describe, expect, it, vi } from "vitest";

import app, { CLIENT_IP_HEADER } from "#/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

const allow = async () => {
  await Promise.resolve();
  return { success: true };
};

const bindings = (
  fetch: (request: Request) => Promise<Response>,
  limits: Partial<Omit<AppBindings, "PUZZLE_ROOM">> = {},
): AppBindings => ({
  FEEDBACK_LIMIT: { limit: allow },
  PUZZLE_ROOM: {
    getByName: () => ({
      fetch,
      open: async () => {
        await Promise.resolve();
        return null;
      },
    }),
  },
  ROOM_CONNECT_LIMIT: { limit: allow },
  ROOM_CREATE_LIMIT: { limit: allow },
  ROOM_LOOKUP_LIMIT: { limit: allow },
  SPEED_TEST_LIMIT: { limit: allow },
  ...limits,
});

const found = async () => {
  await Promise.resolve();
  return new Response(null, { status: 204 });
};

const missing = async () => {
  await Promise.resolve();
  return new Response(null, { status: 404 });
};

describe("the API's error responses", () => {
  it("returns the room when it exists", async () => {
    const res = await app.request("/api/puzzles/1234", {}, bindings(found));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ roomId: "1234" });
  });

  it("answers a missing room with a 404", async () => {
    const res = await app.request("/api/puzzles/1234", {}, bindings(missing));
    expect(res.status).toBe(404);
    await expect(res.text()).resolves.toBe("Room not found");
  });

  it("rejects an invalid room code", async () => {
    const res = await app.request("/api/puzzles/not-a-room", {}, bindings(found));
    expect(res.status).toBe(400);
  });

  it("refuses a plain request to the WebSocket endpoint", async () => {
    const res = await app.request("/api/puzzles/1234/ws", {}, bindings(found));
    expect(res.status).toBe(426);
    await expect(res.text()).resolves.toBe("Expected WebSocket upgrade");
  });

  it.each([
    { limiter: "ROOM_LOOKUP_LIMIT", path: "/api/puzzles/1234" },
    { limiter: "ROOM_CONNECT_LIMIT", path: "/api/puzzles/1234/ws" },
  ])(
    "stops $path before it reaches the room once $limiter is used up",
    async ({ limiter, path }) => {
      const room = vi.fn(found);
      const limit = vi.fn(async () => {
        await Promise.resolve();
        return { success: false };
      });
      const res = await app.request(
        path,
        { headers: { [CLIENT_IP_HEADER]: "192.0.2.1", Upgrade: "websocket" } },
        bindings(room, { [limiter]: { limit } }),
      );
      expect(res.status).toBe(429);
      expect(limit).toHaveBeenCalledExactlyOnceWith({ key: "192.0.2.1" });
      expect(room).not.toHaveBeenCalled();
    },
  );

  it("hides the details of an unexpected failure and logs its status", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await app.request(
      "/api/puzzles/1234",
      {},
      bindings(async () => {
        await Promise.resolve();
        throw new Error("storage exploded");
      }),
    );
    expect(res.status).toBe(500);
    await expect(res.text()).resolves.toBe("Internal Server Error");
    const logged = String(log.mock.calls.at(-1)?.[0]);
    expect(JSON.parse(logged)).toMatchObject({ status: 500 });
    error.mockRestore();
    log.mockRestore();
  });
});
