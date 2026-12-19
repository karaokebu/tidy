import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MOQ_RELAY_URL,
  parsePuzzleServerMessage,
  RESTART_COUNTDOWN_MS,
  type PuzzleServerMessage,
  type TileDevice,
} from "websocket-contract";

import { PuzzleRoom } from "#/durable-objects/puzzle-room/puzzle-room.ts";

class FakeSocket {
  public readyState: number = WebSocket.OPEN;
  public readonly received: PuzzleServerMessage[] = [];
  public closedWith: string | null = null;
  private attachment: unknown = { role: "none" };

  public send(raw: string) {
    const message = parsePuzzleServerMessage(raw);
    if (message) {
      this.received.push(message);
    }
  }

  public close(_code: number, reason: string) {
    this.readyState = WebSocket.CLOSED;
    this.closedWith = reason;
  }

  public serializeAttachment(value: unknown) {
    this.attachment = structuredClone(value);
  }

  public deserializeAttachment() {
    return this.attachment;
  }

  public last<T extends PuzzleServerMessage["type"]>(type: T) {
    return this.received.findLast(
      (message): message is Extract<PuzzleServerMessage, { type: T }> => message.type === type,
    );
  }
}

const phone: TileDevice = {
  label: "iPhone 15",
  resolution: { height: 2556, width: 1179 },
  sizeSource: "catalog",
  spec: { bodyHeightMm: 147.6, bodyWidthMm: 71.6, viewHeightMm: 139.8, viewWidthMm: 64.5 },
};

const tileId = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const SECRET = { admin: "admin-secret-0123456789", publisher: "publisher-secret-0123456" };
const RELAY = {
  publish: `${MOQ_RELAY_URL}/publish-token`,
  subscribe: `${MOQ_RELAY_URL}/subscribe-token`,
};

const settle = async () => {
  await vi.advanceTimersByTimeAsync(0);
};

const decoded = (cat: string | null | undefined) =>
  new TextDecoder().decode(Uint8Array.fromBase64(cat ?? "", { alphabet: "base64url" }));

const openRoom = (env: Record<string, string> = {}) => {
  const sockets: FakeSocket[] = [];
  const storage = new Map<string, unknown>();
  const ctx = {
    getWebSockets: () => sockets,
    id: { name: "1234", toString: () => "room-id" },
    storage: {
      deleteAll: async () => {
        await Promise.resolve();
        storage.clear();
      },
      kv: {
        delete: (key: string) => storage.delete(key),
        get: (key: string) => storage.get(key),
        put: (key: string, value: unknown) => {
          storage.set(key, structuredClone(value));
        },
      },
      setAlarm: async () => {},
    },
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- テストに要る DurableObjectState の一部だけを渡す
  const room = new PuzzleRoom(ctx as unknown as DurableObjectState, {
    MOQ_RELAY_PUBLISH_TOKEN: "publish-token",
    MOQ_RELAY_SUBSCRIBE_TOKEN: "subscribe-token",
    ...env,
  });
  const connect = (hello: object) => {
    const ws = new FakeSocket();
    sockets.push(ws);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- PuzzleRoom が使う WebSocket のメソッドだけを持つ偽物
    const socket = ws as unknown as WebSocket;
    room.webSocketMessage(socket, JSON.stringify({ ...hello, type: "hello" }));
    return {
      close: () => {
        ws.readyState = WebSocket.CLOSED;
        room.webSocketClose(socket);
      },
      send: (message: object) => {
        room.webSocketMessage(socket, JSON.stringify(message));
      },
      ws,
    };
  };
  return {
    admin: () => connect({ role: "admin", secret: SECRET.admin }),
    alarm: async () => {
      await room.alarm();
    },
    publisher: (secret = SECRET.publisher) => connect({ role: "publisher", secret }),
    tile: (n: number, ready = true) => {
      const tile = connect({
        device: phone,
        id: tileId(n),
        role: "tile",
        secret: `tile-secret-${n}-0123456789`,
      });
      if (ready) {
        tile.send({ type: "ready" });
      }
      return tile;
    },
  };
};

const start = { image: { id: "aurora", kind: "sample" }, mediaAspect: 1.6, type: "start" };

describe("PuzzleRoom stream plan", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_200);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends an empty plan to the publisher in the lobby and keeps game state from it", async () => {
    const room = openRoom();
    const { ws } = room.publisher();
    room.tile(1);
    await settle();
    expect(ws.received).toEqual([
      {
        layoutVersion: 0,
        relayCat: null,
        relayUrl: RELAY.publish,
        startAt: 0,
        switchAt: 0,
        tiles: [],
        type: "plan",
      },
    ]);
  });

  it("tells the publisher when a restarted round begins", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    room.tile(1);
    room.tile(2);
    admin.send(start);
    await settle();
    expect(publisher.ws.last("plan")?.startAt).toBe(10_200);

    vi.setSystemTime(20_000);
    admin.send(start);
    await settle();
    expect(publisher.ws.last("plan")?.startAt).toBe(20_000 + RESTART_COUNTDOWN_MS);
  });

  it("plans every placed tile on start and tells each tile its own track and rotation", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    const tiles = [room.tile(1), room.tile(2), room.tile(3)];
    admin.send(start);
    await settle();

    const plan = publisher.ws.last("plan");
    const placements = admin.ws.last("state")?.puzzle?.placements ?? [];
    expect(plan?.layoutVersion).toBe(1);
    expect(plan?.switchAt).toBe(11_000);
    expect(plan?.tiles).toEqual(
      placements.map((placement) => ({
        placement,
        resolution: phone.resolution,
        spec: phone.spec,
        track: `tile/${placement.id}`,
      })),
    );
    for (const [index, { ws }] of tiles.entries()) {
      const own = placements.find((p) => p.id === tileId(index + 1));
      expect(ws.last("track")).toEqual({
        layoutVersion: 1,
        relayCat: null,
        relayUrl: RELAY.subscribe,
        switchAt: 11_000,
        track: { name: `tile/${tileId(index + 1)}`, rotation: own?.rotation },
        type: "track",
      });
      expect(JSON.stringify(ws.received)).not.toContain("publish-token");
    }
  });

  it("replans when a tile is removed and empties the plan on reset", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    room.tile(1);
    room.tile(2);
    const third = room.tile(3);
    admin.send(start);

    vi.setSystemTime(20_700);
    admin.send({ id: tileId(3), type: "remove" });
    await settle();
    expect(third.ws.closedWith).toBe("removed by the admin");
    const shrunk = publisher.ws.last("plan");
    expect(shrunk?.layoutVersion).toBe(2);
    expect(shrunk?.switchAt).toBe(22_000);
    expect(shrunk?.tiles.map((t) => t.track).toSorted()).toEqual([
      `tile/${tileId(1)}`,
      `tile/${tileId(2)}`,
    ]);

    admin.send({ type: "reset" });
    await settle();
    expect(publisher.ws.last("plan")).toMatchObject({ layoutVersion: 3, tiles: [] });
  });

  it("sends the current plan to a tile that joins after start and leaves it out", async () => {
    const room = openRoom();
    const admin = room.admin();
    room.tile(1);
    room.tile(2);
    admin.send(start);
    const late = room.tile(4);
    await settle();
    expect(late.ws.last("track")).toEqual({
      layoutVersion: 1,
      relayCat: null,
      relayUrl: RELAY.subscribe,
      switchAt: 11_000,
      track: null,
      type: "track",
    });
  });

  it("gives a tile that enters mid-game a track in a new plan", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    room.tile(1);
    room.tile(2);
    admin.send(start);
    const late = room.tile(4);
    late.send({ type: "enter" });
    await settle();
    expect(publisher.ws.last("plan")?.tiles).toHaveLength(3);
    expect(late.ws.last("track")).toMatchObject({
      layoutVersion: 2,
      track: { name: `tile/${tileId(4)}` },
    });
  });

  it("counts down again when a tile enters a running game", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    room.tile(1);
    room.tile(2);
    admin.send(start);
    const late = room.tile(4);

    vi.setSystemTime(20_000);
    late.send({ type: "enter" });
    await settle();
    expect(admin.ws.last("state")).toMatchObject({
      phase: "playing",
      puzzle: { startedAt: 20_000 + RESTART_COUNTDOWN_MS },
    });
    expect(publisher.ws.last("plan")?.startAt).toBe(20_000 + RESTART_COUNTDOWN_MS);
  });

  it("does not replan when nothing moves", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    const tile = room.tile(1);
    room.tile(2);
    await settle();
    admin.send(start);
    tile.send({ device: { ...phone, label: "Other" }, type: "device" });
    tile.send({
      stroke: { edge: "left", endAt: 10_100, offsetMm: 0, startAt: 10_000 },
      type: "pinch",
    });
    await settle();
    expect(publisher.ws.received.filter((m) => m.type === "plan")).toHaveLength(2);
  });

  it("starts only after every connected tile has finished the guide", () => {
    const room = openRoom();
    const admin = room.admin();
    room.tile(1);
    const reading = room.tile(2, false);
    admin.send(start);
    expect(admin.ws.last("state")?.phase).toBe("lobby");
    expect(admin.ws.last("state")?.tiles.map((t) => t.ready)).toEqual([true, false]);

    reading.send({ type: "ready" });
    admin.send(start);
    expect(admin.ws.last("state")?.phase).toBe("playing");
  });

  it("starts at once from the lobby and three seconds later when a game is already running", () => {
    const room = openRoom();
    const admin = room.admin();
    room.tile(1);
    room.tile(2);
    admin.send(start);
    expect(admin.ws.last("state")?.puzzle?.startedAt).toBe(10_200);

    vi.setSystemTime(20_000);
    admin.send(start);
    expect(admin.ws.last("state")?.puzzle?.startedAt).toBe(20_000 + RESTART_COUNTDOWN_MS);

    admin.send({ type: "reset" });
    admin.send(start);
    expect(admin.ws.last("state")?.puzzle?.startedAt).toBe(20_000);
  });

  it("keeps a tile out of a running game until it has finished the guide", () => {
    const room = openRoom();
    const admin = room.admin();
    room.tile(1);
    room.tile(2);
    admin.send(start);
    const late = room.tile(4, false);
    late.send({ type: "enter" });
    expect(admin.ws.last("state")?.puzzle?.placements).toHaveLength(2);

    late.send({ type: "ready" });
    late.send({ type: "enter" });
    expect(admin.ws.last("state")?.puzzle?.placements).toHaveLength(3);
  });

  it("keeps tiles out until an admin has opened the room", () => {
    const room = openRoom();
    const early = room.tile(1);
    expect(early.ws.closedWith).toBe("room is not open");
    expect(early.ws.received).toEqual([]);
    const admin = room.admin();
    const tile = room.tile(2);
    expect(tile.ws.closedWith).toBeNull();
    expect(admin.ws.last("state")?.tiles.map((t) => t.id)).toEqual([tileId(2)]);
  });

  it("tells tiles when the publisher stops the video, until it sends video again", () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    const tile = room.tile(1);
    room.tile(2);
    admin.send({ ...start, image: { kind: "live" } });
    tile.send({ live: false, type: "stream" });
    expect(tile.ws.last("state")?.streamStopped).toBe(false);
    publisher.send({ live: false, type: "stream" });
    expect(tile.ws.last("state")?.streamStopped).toBe(true);
    admin.send({ ...start, image: { kind: "live" } });
    expect(tile.ws.last("state")?.streamStopped).toBe(true);
    publisher.send({ live: true, type: "stream" });
    expect(tile.ws.last("state")?.streamStopped).toBe(false);
    publisher.send({ live: false, type: "stream" });
    admin.send(start);
    expect(tile.ws.last("state")?.streamStopped).toBe(false);
  });

  it("hands the publisher and the tiles one CAT each for the room, reused across plans", async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    if (!("privateKey" in pair)) {
      throw new Error("Expected an ECDSA key pair");
    }
    const exported = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
    if (!(exported instanceof ArrayBuffer)) {
      throw new TypeError("Expected a PKCS#8 key");
    }
    const pkcs8 = new Uint8Array(exported);
    const room = openRoom({
      MOQ_CAT_SIGNING_KEY: `-----BEGIN PRIVATE KEY-----\n${pkcs8.toBase64()}\n-----END PRIVATE KEY-----`,
      MOQ_RELAY_ID: "relay-id",
    });
    const admin = room.admin();
    const publisher = room.publisher();
    const tiles = [room.tile(1), room.tile(2)];
    await vi.waitFor(() => {
      expect(tiles[1]?.ws.last("track")?.relayCat).toBeTruthy();
    });
    const lobbyCat = tiles[0]?.ws.last("track")?.relayCat;

    admin.send(start);
    await vi.waitFor(() => {
      expect(tiles[1]?.ws.last("track")?.layoutVersion).toBe(1);
      expect(publisher.ws.last("plan")?.layoutVersion).toBe(1);
    });
    const subscriberCat = tiles[0]?.ws.last("track")?.relayCat;
    expect(subscriberCat).toBe(lobbyCat);
    expect(tiles[1]?.ws.last("track")?.relayCat).toBe(subscriberCat);
    expect(decoded(subscriberCat)).toContain("karaokebu");
    expect(decoded(subscriberCat)).toContain("1234");

    const publisherCat = publisher.ws.last("plan")?.relayCat;
    expect(publisherCat).toBeTruthy();
    expect(publisherCat).not.toBe(subscriberCat);
  });

  it("lets only the first publisher secret in", () => {
    const room = openRoom();
    room.publisher();
    const other = room.publisher("someone-else-0123456789");
    expect(other.ws.closedWith).toBe("this room already has a publisher");
    expect(other.ws.received).toEqual([]);
  });

  it("ignores a second hello on a socket that has already joined", () => {
    const room = openRoom();
    const admin = room.admin();
    const tile = room.tile(1);
    tile.send({
      device: phone,
      id: tileId(2),
      role: "tile",
      secret: "tile-secret-2-0123456789",
      type: "hello",
    });
    tile.send({ role: "publisher", secret: SECRET.publisher, type: "hello" });
    expect(admin.ws.last("state")?.tiles.map((t) => t.id)).toEqual([tileId(1)]);
    expect(room.publisher().ws.closedWith).toBeNull();
  });
});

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

describe("PuzzleRoom connection log", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs how many sockets stay open when one leaves, without the room number", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const room = openRoom();
    room.admin();
    const tile = room.tile(1);
    tile.close();
    expect(log.mock.calls.map(([line]) => JSON.parse(String(line)) as unknown)).toEqual([
      { event: "room_connections", room: "room-id", sockets: 1 },
    ]);
  });
});
