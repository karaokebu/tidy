import { WALL_TRACK, wallRegion } from "tiling-puzzle";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LETTERS_SHOWN_MS,
  MOQ_RELAY_URL,
  PUZZLE_LIMITS,
  RESTART_COUNTDOWN_MS,
} from "websocket-contract";

import { ADMIN_SECRET, openRoom, phone, settle, tileId } from "#/test/open-room.ts";

const RELAY = {
  publish: `${MOQ_RELAY_URL}/publish-token`,
  subscribe: `${MOQ_RELAY_URL}/subscribe-token`,
};
const decoded = (cat: string | null | undefined) =>
  new TextDecoder().decode(Uint8Array.fromBase64(cat ?? "", { alphabet: "base64url" }));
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

  it("plans every placed tile on start and tells each tile its own part of the wall track", async () => {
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
      })),
    );
    for (const [index, { ws }] of tiles.entries()) {
      expect(ws.last("track")).toEqual({
        layoutVersion: 1,
        relayCat: null,
        relayUrl: RELAY.subscribe,
        switchAt: 11_000,
        track: { name: WALL_TRACK, region: wallRegion(plan?.tiles ?? [], tileId(index + 1)) },
        type: "track",
      });
      expect(JSON.stringify(ws.received)).not.toContain("publish-token");
    }
    const regions = tiles.map(({ ws }) => ws.last("track")?.track?.region);
    expect(new Set(regions.map((region) => JSON.stringify(region))).size).toBe(3);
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
    expect(shrunk?.tiles.map((t) => t.placement.id).toSorted()).toEqual([tileId(1), tileId(2)]);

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
      track: { name: WALL_TRACK },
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

  it("replans when a placed tile reports a different view size, and keeps its body", async () => {
    const room = openRoom();
    const admin = room.admin();
    const publisher = room.publisher();
    const tile = room.tile(1);
    room.tile(2);
    await settle();
    admin.send(start);
    await settle();
    const placements = admin.ws.last("state")?.puzzle?.placements;
    tile.send({
      device: {
        ...phone,
        spec: { bodyHeightMm: 300, bodyWidthMm: 300, viewHeightMm: 110, viewWidthMm: 200 },
      },
      type: "device",
    });
    await settle();
    expect(admin.ws.last("state")?.tiles[0].spec).toEqual({
      ...phone.spec,
      viewHeightMm: 110,
      viewWidthMm: phone.spec.bodyWidthMm,
    });
    expect(admin.ws.last("state")?.puzzle?.placements).toEqual(placements);
    expect(publisher.ws.received.filter((m) => m.type === "plan")).toHaveLength(3);
    expect(
      publisher.ws.last("plan")?.tiles.find((t) => t.placement.id === tileId(1))?.spec.viewHeightMm,
    ).toBe(110);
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

  it("starts a game with as many tiles as a room holds and turns away one more", () => {
    const room = openRoom();
    const admin = room.admin();
    const tiles = Array.from({ length: PUZZLE_LIMITS.maxTiles }, (_, n) => room.tile(n + 1));
    const late = room.tile(PUZZLE_LIMITS.maxTiles + 1);
    expect(late.ws.closedWith).toBe("room is full");
    expect(tiles.every(({ ws }) => ws.closedWith === null)).toBe(true);

    admin.send(start);
    expect(admin.ws.last("state")?.puzzle?.placements).toHaveLength(PUZZLE_LIMITS.maxTiles);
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

  it("keeps tiles out of a room until it has been created", () => {
    const room = openRoom({}, { opened: false });
    const early = room.tile(1);
    expect(early.ws.closedWith).toBe("room is not open");
    expect(early.ws.received).toEqual([]);
    room.open(ADMIN_SECRET);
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

  it("lets in only an admin or publisher that holds the host secret handed out on creation", () => {
    const room = openRoom();
    const admin = room.admin("someone-else-0123456789");
    const publisher = room.publisher("someone-else-0123456789");
    expect(admin.ws.closedWith).toBe("wrong host secret");
    expect(publisher.ws.closedWith).toBe("wrong host secret");
    expect([...admin.ws.received, ...publisher.ws.received]).toEqual([]);
    expect(room.admin().ws.closedWith).toBeNull();
    expect(room.publisher().ws.closedWith).toBeNull();
  });

  it("turns away an admin of a room nobody has created, so a code can't be claimed ahead", () => {
    const room = openRoom({}, { opened: false });
    expect(room.admin().ws.closedWith).toBe("room is not open");
    expect(room.open("host-secret-0123456789")).toBe(true);
    expect(room.admin().ws.closedWith).toBe("wrong host secret");
  });

  it("does not open a room that is already open", () => {
    const room = openRoom();
    expect(room.open("someone-else-0123456789")).toBe(false);
    expect(room.admin().ws.closedWith).toBeNull();
  });

  it("does not hand a dropped tile's seat to a newcomer that copies its device", () => {
    const room = openRoom();
    const admin = room.admin();
    const victim = room.tile(1);
    room.tile(2);
    admin.send(start);
    victim.close();
    const thief = room.tile(3);
    thief.send({ type: "enter" });
    const placed = admin.ws.last("state")?.puzzle?.placements.map((p) => p.id);
    expect(placed).toContain(tileId(1));
    expect(placed).toContain(tileId(3));
    const back = room.tile(1);
    expect(back.ws.closedWith).toBeNull();
    expect(admin.ws.last("state")?.puzzle?.placements.map((p) => p.id)).toContain(tileId(1));
  });

  it("gives each tile a letter that stays the same when it reconnects or another tile leaves", () => {
    const room = openRoom();
    const admin = room.admin();
    const letters = () => admin.ws.last("state")?.tiles.map((t) => t.letter);
    room.tile(1);
    const second = room.tile(2);
    room.tile(3);
    expect(letters()).toEqual(["A", "B", "C"]);

    admin.send({ id: tileId(1), type: "remove" });
    second.close();
    room.tile(2);
    expect(letters()).toEqual(["C", "B"]);
    room.tile(4);
    expect(letters()).toEqual(["C", "B", "D"]);
  });

  it("gives every tile of a full room its own letter", () => {
    const room = openRoom();
    const admin = room.admin();
    for (let n = 1; n <= PUZZLE_LIMITS.maxTiles; n++) {
      room.tile(n);
    }
    const letters = admin.ws.last("state")?.tiles.map((t) => t.letter) ?? [];
    expect(new Set(letters).size).toBe(PUZZLE_LIMITS.maxTiles);
    expect(letters.slice(21, 24)).toEqual(["Y", "AA", "AB"]);
  });

  it("hands a letter to another tile only after every letter has been used", () => {
    const room = openRoom();
    const admin = room.admin();
    room.tile(1);
    for (let n = 2; n <= PUZZLE_LIMITS.sockets; n++) {
      room.tile(n).close();
    }
    room.tile(PUZZLE_LIMITS.sockets + 1);
    expect(admin.ws.last("state")?.tiles.map((t) => t.letter)).toEqual(["A", "B"]);
  });

  it("shows the letters for ten seconds, and only when the admin asks", () => {
    const room = openRoom();
    const admin = room.admin();
    const tile = room.tile(1);
    tile.send({ shown: true, type: "letters" });
    expect(tile.ws.last("state")?.lettersMs).toBe(0);

    admin.send({ shown: true, type: "letters" });
    expect(tile.ws.last("state")?.lettersMs).toBe(LETTERS_SHOWN_MS);
    vi.setSystemTime(14_200);
    const late = room.tile(2);
    expect(late.ws.last("state")?.lettersMs).toBe(6000);
    vi.setSystemTime(30_000);
    room.tile(3);
    expect(tile.ws.last("state")?.lettersMs).toBe(0);

    admin.send({ shown: true, type: "letters" });
    admin.send({ shown: false, type: "letters" });
    expect(tile.ws.last("state")?.lettersMs).toBe(0);
  });

  it("warns two phones of AirDrop when both were interrupted within a second, however late they say so", () => {
    const room = openRoom();
    const [a, b, c] = [1, 2, 3].map((n) => room.tile(n));
    a.send({ at: 10_200, type: "interrupt" });
    vi.setSystemTime(25_000);
    b.send({ at: 11_200, type: "interrupt" });
    expect(a.ws.last("airdrop")).toEqual({ type: "airdrop" });
    expect(b.ws.last("airdrop")).toEqual({ type: "airdrop" });
    expect(c.ws.last("airdrop")).toBeUndefined();
  });

  it("does not warn a phone that was interrupted alone, again by itself, or over a minute ago", () => {
    const room = openRoom();
    const [a, b, c] = [1, 2, 3].map((n) => room.tile(n));
    a.send({ at: 10_000, type: "interrupt" });
    a.send({ at: 10_100, type: "interrupt" });
    vi.setSystemTime(12_000);
    b.send({ at: 11_200, type: "interrupt" });
    vi.setSystemTime(80_000);
    c.send({ at: 10_100, type: "interrupt" });
    for (const { ws } of [a, b, c]) {
      expect(ws.last("airdrop")).toBeUndefined();
    }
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
    tile.send({ role: "publisher", secret: ADMIN_SECRET, type: "hello" });
    expect(admin.ws.last("state")?.tiles.map((t) => t.id)).toEqual([tileId(1)]);
    expect(room.publisher().ws.closedWith).toBeNull();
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
