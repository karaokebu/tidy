import { describe, expect, it } from "vitest";

import app, { CLIENT_IP_HEADER } from "#/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

const allow = async () => {
  await Promise.resolve();
  return { success: true };
};

const bindings = (taken: (roomId: string) => boolean) => {
  const opened: { roomId: string; roomKey: string; roomSession: string; secret: string }[] = [];
  const env: AppBindings = {
    FEEDBACK_LIMIT: { limit: allow },
    PUZZLE_ROOM: {
      getByName: (roomId) => ({
        fetch: async () => {
          await Promise.resolve();
          return new Response(null, { status: 204 });
        },
        open: async (secret) => {
          await Promise.resolve();
          if (taken(roomId)) {
            return null;
          }
          const metrics = { roomKey: "room-key", roomSession: crypto.randomUUID() };
          opened.push({ ...metrics, roomId, secret });
          return metrics;
        },
      }),
    },
    ROOM_CONNECT_LIMIT: { limit: allow },
    ROOM_CREATE_LIMIT: { limit: allow },
    ROOM_LOOKUP_LIMIT: { limit: allow },
    SPEED_TEST_LIMIT: { limit: allow },
  };
  return { env, opened };
};

describe("creating a room", () => {
  it("opens a room under a fresh code and hands its host secret only to the creator", async () => {
    const { env, opened } = bindings(() => false);
    const res = await app.request("/api/puzzles", { method: "POST" }, env);
    expect(res.status).toBe(201);
    const body: unknown = await res.json();
    expect(opened).toHaveLength(1);
    expect(opened[0]?.roomId).toMatch(/^\d{4}$/);
    expect(body).toEqual(opened[0]);
  });

  it("opens no room for a client that has created too many", async () => {
    const { env, opened } = bindings(() => false);
    const keys: string[] = [];
    const limit = async ({ key }: { key: string }) => {
      await Promise.resolve();
      keys.push(key);
      return { success: false };
    };
    const res = await app.request(
      "/api/puzzles",
      { headers: { [CLIENT_IP_HEADER]: "192.0.2.1" }, method: "POST" },
      { ...env, ROOM_CREATE_LIMIT: { limit } },
    );
    expect(res.status).toBe(429);
    expect(keys).toEqual(["192.0.2.1"]);
    expect(opened).toHaveLength(0);
  });

  it("tries another code while the drawn one is already in use", async () => {
    let calls = 0;
    const { env, opened } = bindings(() => {
      calls += 1;
      return calls <= 2;
    });
    const res = await app.request("/api/puzzles", { method: "POST" }, env);
    expect(res.status).toBe(201);
    expect(calls).toBe(3);
    expect(opened).toHaveLength(1);
  });

  it("gives up with a 503 when no code comes up free", async () => {
    const { env } = bindings(() => true);
    const res = await app.request("/api/puzzles", { method: "POST" }, env);
    expect(res.status).toBe(503);
  });
});
