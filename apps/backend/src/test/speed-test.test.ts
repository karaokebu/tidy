import { describe, expect, it } from "vitest";

import app, { CLIENT_IP_HEADER } from "#/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

const limiter = (success: boolean) => ({
  limit: async () => {
    await Promise.resolve();
    return { success };
  },
});

const upload = async (bytes: number, allowed = true) => {
  const env: AppBindings = {
    FEEDBACK_LIMIT: limiter(true),
    PUZZLE_ROOM: {
      getByName: () => {
        throw new Error("The speed test must not touch a room");
      },
    },
    ROOM_CONNECT_LIMIT: limiter(true),
    ROOM_CREATE_LIMIT: limiter(true),
    ROOM_LOOKUP_LIMIT: limiter(true),
    SPEED_TEST_LIMIT: limiter(allowed),
  };
  const res = await app.request(
    "/api/speed-test",
    {
      body: new Uint8Array(bytes),
      headers: { [CLIENT_IP_HEADER]: "192.0.2.1", "Content-Length": String(bytes) },
      method: "POST",
    },
    env,
  );
  return res.status;
};

describe("measuring the upload speed", () => {
  it("takes up to 250 KB and answers with nothing", async () => {
    expect(await upload(250_000)).toBe(204);
  });

  it("refuses a larger body", async () => {
    expect(await upload(250_001)).toBe(413);
  });

  it("refuses a client that measures too often", async () => {
    expect(await upload(10, false)).toBe(429);
  });
});
