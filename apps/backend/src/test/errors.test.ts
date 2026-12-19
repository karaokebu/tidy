import { describe, expect, it, vi } from "vitest";

import app from "#/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

const bindings = (fetch: (request: Request) => Promise<Response>): AppBindings => ({
  PUZZLE_ROOM: { getByName: () => ({ fetch }) },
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

  it("answers a missing room with a 404 from the global handler", async () => {
    const res = await app.request("/api/puzzles/1234", {}, bindings(missing));
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: "Room not found" });
  });

  it("answers an invalid room code with the same error shape", async () => {
    const res = await app.request("/api/puzzles/not-a-room", {}, bindings(found));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "Invalid request" });
  });

  it("refuses a plain request to the WebSocket endpoint", async () => {
    const res = await app.request("/api/puzzles/1234/ws", {}, bindings(found));
    expect(res.status).toBe(426);
    await expect(res.json()).resolves.toEqual({ error: "Expected WebSocket upgrade" });
  });

  it("answers an unknown path with the same error shape", async () => {
    const res = await app.request("/api/nowhere", {}, bindings(found));
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: "Not Found" });
  });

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
    await expect(res.json()).resolves.toEqual({ error: "Internal Server Error" });
    const logged = String(log.mock.calls.at(-1)?.[0]);
    expect(JSON.parse(logged)).toMatchObject({ status: 500 });
    error.mockRestore();
    log.mockRestore();
  });
});
