import { afterEach, describe, expect, it, vi } from "vitest";

import app, { CLIENT_IP_HEADER } from "#/index.ts";

import type { AppBindings } from "#/lib/bindings.ts";

const WEBHOOK_URL = "https://discord.com/api/webhooks/1/token";

const limiter = (success: boolean) => ({
  limit: async () => {
    await Promise.resolve();
    return { success };
  },
});

const feedback = {
  client: {
    display: "browser",
    language: "ja-JP",
    locale: "ja",
    page: "/puzzles/:roomId",
    platform: "iPhone",
    tabId: "7f3c1e0a-5b7d-4c56-9a53-0d6c1c1f2b11",
    timeZone: "Asia/Tokyo",
    viewport: "390x844@3",
    webCodecs: true,
    webTransport: false,
  },
  kind: "bug",
  message: "The video stops @everyone",
  source: "header",
};

const send = async (
  body: unknown,
  { allowed = true, webhookUrl = WEBHOOK_URL }: { allowed?: boolean; webhookUrl?: string } = {},
) => {
  const env: AppBindings = {
    FEEDBACK_DISCORD_WEBHOOK_URL: webhookUrl,
    FEEDBACK_LIMIT: limiter(allowed),
    PUZZLE_ROOM: {
      getByName: () => {
        throw new Error("Feedback must not touch a room");
      },
    },
    ROOM_CONNECT_LIMIT: limiter(true),
    ROOM_CREATE_LIMIT: limiter(true),
    ROOM_LOOKUP_LIMIT: limiter(true),
    SPEED_TEST_LIMIT: limiter(true),
  };
  const res = await app.request(
    "/api/feedback",
    {
      body: JSON.stringify(body),
      headers: {
        [CLIENT_IP_HEADER]: "192.0.2.1",
        "Content-Type": "application/json",
        "User-Agent": "TestBrowser/1.0",
      },
      method: "POST",
    },
    env,
  );
  return res.status;
};

const discord = (status: number) => {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    await Promise.resolve();
    return new Response(null, { status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("sending feedback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("posts the message and the environment to Discord without pinging anyone", async () => {
    const fetchMock = discord(204);

    expect(await send(feedback)).toBe(204);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(WEBHOOK_URL);
    const posted = typeof init?.body === "string" ? init.body : "";
    expect(JSON.parse(posted)).toMatchObject({
      allowed_mentions: { parse: [] },
      embeds: [{ description: "The video stops @everyone", title: "Bug" }],
    });
    expect(posted).toContain("TestBrowser/1.0");
    expect(posted).toContain("390x844@3");
    expect(posted).not.toContain("192.0.2.1");
  });

  it("keeps the feedback in the log where no webhook is set", async () => {
    const fetchMock = discord(204);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    expect(await send(feedback, { webhookUrl: "" })).toBe(204);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(log.mock.calls.flat().join("\n")).toContain("The video stops");
  });

  it("fails when Discord refuses the post", async () => {
    discord(500);
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await send(feedback)).toBe(500);
  });

  it("refuses an empty or oversized message", async () => {
    const fetchMock = discord(204);

    expect(await send({ ...feedback, message: "   " })).toBe(400);
    expect(await send({ ...feedback, message: "a".repeat(1001) })).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a client that sends too often", async () => {
    const fetchMock = discord(204);

    expect(await send(feedback, { allowed: false })).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
