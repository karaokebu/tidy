import { DurableObject } from "cloudflare:workers";
import { nextStreamPlan } from "tiling-puzzle";
import {
  CLOSE_CODE,
  parsePuzzleClientMessage,
  PUZZLE_LIMITS,
  type PuzzleClientMessage,
} from "websocket-contract";

import {
  closeTileSockets,
  connectedTileIds,
  openSockets,
  readAttachment,
  send,
  type Attachment,
} from "#/durable-objects/puzzle-room/sockets.ts";
import {
  readCloseAt,
  readGame,
  readOwnerSecret,
  readPinches,
  readPlan,
  readRoster,
  writeCloseAt,
  writeGame,
  writeOwnerSecret,
  writePinches,
  writePlan,
  writeRoster,
} from "#/durable-objects/puzzle-room/storage.ts";
import { planMessage } from "#/durable-objects/puzzle-room/stream-plan.ts";
import {
  enterGame,
  isPlaced,
  joinRoster,
  judgePinches,
  LOBBY,
  publicState,
  startGame,
  withoutTile,
  type Game,
} from "#/server/puzzle/game.ts";
import { readImage, readImageMeta, writeImage } from "#/server/puzzle/image-store.ts";
import { createRelayCats, relayUrl } from "#/server/puzzle/relay.ts";

type PuzzleRoomEnv = {
  MOQ_CAT_SIGNING_KEY?: string;
  MOQ_RELAY_ID?: string;
  MOQ_RELAY_PUBLISH_TOKEN?: string;
  MOQ_RELAY_SUBSCRIBE_TOKEN?: string;
};

export class PuzzleRoom extends DurableObject<PuzzleRoomEnv> {
  private readonly relayCats = createRelayCats(() => ({
    audience: this.env.MOQ_RELAY_ID,
    pem: this.env.MOQ_CAT_SIGNING_KEY,
    roomId: this.ctx.id.name,
  }));

  public override async fetch(request: Request): Promise<Response> {
    const { kv } = this.ctx.storage;
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/image")) {
      if (request.method !== "GET") {
        const uploaded = await this.uploadImage(request);
        return uploaded;
      }
      const blob = readImage(kv);
      return blob
        ? new Response(blob, {
            headers: { "Cache-Control": "private, max-age=3600", "Content-Type": blob.type },
          })
        : new Response("No image", { status: 404 });
    }
    if (!pathname.endsWith("/ws")) {
      return new Response(null, {
        status: readOwnerSecret(kv, "admin") === undefined ? 404 : 204,
      });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    const full = this.ctx.getWebSockets().length >= PUZZLE_LIMITS.sockets;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: "none" } satisfies Attachment);
    if (full) {
      server.close(CLOSE_CODE.full, "room is full");
    }
    this.logConnections();
    return new Response(null, { status: 101, webSocket: client });
  }

  public override webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (
      typeof raw !== "string" ||
      new TextEncoder().encode(raw).byteLength > PUZZLE_LIMITS.messageBytes
    ) {
      return;
    }
    const message = parsePuzzleClientMessage(raw);
    if (message && (message.type === "hello") === (readAttachment(ws).role === "none")) {
      this.handle(ws, message);
    }
  }

  public override webSocketClose(ws: WebSocket) {
    this.leave(ws);
  }

  public override webSocketError(ws: WebSocket) {
    this.leave(ws);
  }

  public override async alarm() {
    const { kv } = this.ctx.storage;
    const closeAt = readCloseAt(kv);
    if (closeAt !== undefined && Date.now() >= closeAt) {
      for (const ws of openSockets(this.ctx)) {
        ws.serializeAttachment({ role: "none" } satisfies Attachment);
        ws.close(CLOSE_CODE.closed, "the host left");
      }
      await this.ctx.storage.deleteAll();
      return;
    }
    const strokes = readPinches(kv);
    writePinches(kv, []);
    const judged = judgePinches({
      game: readGame(kv),
      now: Date.now(),
      roster: readRoster(kv),
      strokes,
    });
    if (judged) {
      this.saveGame(judged);
      this.broadcast();
    }
    if (closeAt !== undefined) {
      this.setAlarmAt(closeAt);
    }
  }

  private async uploadImage(request: Request) {
    const { kv } = this.ctx.storage;
    const owner = readOwnerSecret(kv, "admin");
    if (owner === undefined || request.headers.get("X-Puzzle-Secret") !== owner) {
      return new Response("Forbidden", { status: 403 });
    }
    const type = request.headers.get("Content-Type") ?? "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(type)) {
      return new Response("Unsupported image type", { status: 415 });
    }
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > PUZZLE_LIMITS.imageBytes) {
      return new Response("Image is too large", { status: 413 });
    }
    return Response.json({ version: writeImage(kv, { bytes, type }) });
  }

  private handle(ws: WebSocket, message: PuzzleClientMessage) {
    const attachment = readAttachment(ws);
    const { kv } = this.ctx.storage;
    switch (message.type) {
      case "hello": {
        if (message.role === "tile") {
          this.joinTile(ws, message);
        } else {
          this.joinOwner(ws, message);
        }
        return;
      }
      case "ping": {
        send(ws, { serverTime: Date.now(), t0: message.t0, type: "pong" });
        return;
      }
      case "device": {
        if (attachment.role === "tile" && !isPlaced(readGame(kv), attachment.id)) {
          const { device } = message;
          writeRoster(
            kv,
            readRoster(kv).map((t) =>
              t.id === attachment.id ? { device, id: t.id, ready: t.ready, secret: t.secret } : t,
            ),
          );
          this.broadcast();
        }
        return;
      }
      case "start": {
        if (attachment.role === "admin") {
          const connected = connectedTileIds(this.ctx);
          const tiles = readRoster(kv).filter((t) => connected.has(t.id));
          const started = startGame({
            imageVersion: readImageMeta(kv)?.version,
            now: Date.now(),
            previous: readGame(kv),
            start: message,
            tiles,
          });
          if (started) {
            writeRoster(kv, tiles);
            writePinches(kv, []);
            this.saveGame(started);
            this.broadcast();
          }
        }
        return;
      }
      case "reset": {
        if (attachment.role === "admin") {
          const connected = connectedTileIds(this.ctx);
          writeRoster(
            kv,
            readRoster(kv).filter((t) => connected.has(t.id)),
          );
          writePinches(kv, []);
          this.saveGame(LOBBY);
          this.broadcast();
        }
        return;
      }
      case "enter": {
        if (attachment.role === "tile") {
          const game = readGame(kv);
          const entered = enterGame({
            connected: connectedTileIds(this.ctx),
            game,
            id: attachment.id,
            now: Date.now(),
            roster: readRoster(kv),
          });
          if (entered) {
            writeRoster(kv, entered.roster);
            if (game.phase === "solved") {
              writePinches(kv, []);
            }
            this.saveGame(entered.game);
            this.broadcast();
          }
        }
        return;
      }
      case "ready": {
        if (attachment.role === "tile") {
          writeRoster(
            kv,
            readRoster(kv).map((t) =>
              t.id === attachment.id
                ? { device: t.device, id: t.id, ready: true, secret: t.secret }
                : t,
            ),
          );
          this.broadcast();
        }
        return;
      }
      case "remove": {
        if (attachment.role === "admin") {
          this.removeTile(message.id);
        }
        return;
      }
      case "pinch": {
        const game = readGame(kv);
        if (
          attachment.role === "tile" &&
          game.phase === "playing" &&
          game.puzzle &&
          Date.now() >= game.puzzle.startedAt
        ) {
          writePinches(
            kv,
            [...readPinches(kv), { deviceId: attachment.id, ...message.stroke }].slice(
              -PUZZLE_LIMITS.pinchesPerJudgement,
            ),
          );
          this.setAlarmAt(Date.now() + 700);
        }
        return;
      }
      case "stream": {
        if (attachment.role === "publisher") {
          this.saveGame({ ...readGame(kv), streamStopped: !message.live });
          this.broadcast();
        }
        return;
      }
      default: {
        message satisfies never;
      }
    }
  }

  private removeTile(id: string) {
    const { kv } = this.ctx.storage;
    const game = readGame(kv);
    const roster = readRoster(kv).filter((t) => t.id !== id);
    writeRoster(kv, roster);
    closeTileSockets(this.ctx, id, { code: CLOSE_CODE.removed, reason: "removed by the admin" });
    if (game.puzzle && isPlaced(game, id)) {
      writePinches(kv, []);
      this.saveGame(withoutTile(game, game.puzzle, { id, roster }));
    }
    this.broadcast();
  }

  private setAlarmAt(at: number) {
    this.ctx.storage
      .setAlarm(Math.min(at, readCloseAt(this.ctx.storage.kv) ?? at))
      .catch((error: unknown) => {
        console.error("Failed to set the room alarm", error);
      });
  }

  private saveGame(game: Game) {
    const { kv } = this.ctx.storage;
    const { puzzle: before } = readGame(kv);
    writeGame(kv, game);
    if (
      JSON.stringify([game.puzzle?.placements, game.puzzle?.startedAt]) !==
      JSON.stringify([before?.placements, before?.startedAt])
    ) {
      this.replan(game.puzzle?.placements ?? []);
    }
  }

  private replan(placements: NonNullable<Game["puzzle"]>["placements"]) {
    const { kv } = this.ctx.storage;
    const plan = nextStreamPlan(readPlan(kv), {
      devices: new Map(readRoster(kv).map((t) => [t.id, t.device])),
      now: Date.now(),
      placements,
    });
    writePlan(kv, plan);
    for (const ws of openSockets(this.ctx)) {
      this.sendPlan(ws, plan);
    }
  }

  private sendPlan(ws: WebSocket, plan = readPlan(this.ctx.storage.kv)) {
    const { kv } = this.ctx.storage;
    planMessage(readAttachment(ws), plan, {
      cats: this.relayCats,
      kv,
      publishUrl: relayUrl(this.env.MOQ_RELAY_PUBLISH_TOKEN),
      subscribeUrl: relayUrl(this.env.MOQ_RELAY_SUBSCRIBE_TOKEN),
    })
      .then((message) => {
        if (message && plan.layoutVersion === readPlan(kv).layoutVersion) {
          send(ws, message);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to send a stream plan", error);
      });
  }

  private joinOwner(
    ws: WebSocket,
    { role, secret }: Extract<PuzzleClientMessage, { role: "admin" | "publisher" }>,
  ) {
    const { kv } = this.ctx.storage;
    const owner = readOwnerSecret(kv, role);
    if (owner !== undefined && owner !== secret) {
      ws.close(CLOSE_CODE.rejected, `this room already has a ${role}`);
      return;
    }
    writeOwnerSecret(kv, role, secret);
    ws.serializeAttachment({ role } satisfies Attachment);
    if (role === "admin") {
      writeCloseAt(kv, null);
      this.broadcast();
    } else {
      this.sendPlan(ws);
    }
  }

  private joinTile(ws: WebSocket, hello: Extract<PuzzleClientMessage, { role: "tile" }>) {
    const { kv } = this.ctx.storage;
    const joined = joinRoster({
      connected: connectedTileIds(this.ctx, ws),
      game: readGame(kv),
      hello,
      open: readOwnerSecret(kv, "admin") !== undefined,
      roster: readRoster(kv),
    });
    if ("reason" in joined) {
      ws.close(joined.code, joined.reason);
      return;
    }
    writeRoster(kv, joined.roster);
    closeTileSockets(this.ctx, hello.id, {
      code: CLOSE_CODE.replaced,
      exclude: ws,
      reason: "replaced by a new connection",
    });
    ws.serializeAttachment({ id: hello.id, role: "tile" } satisfies Attachment);
    this.broadcast();
    this.sendPlan(ws);
  }

  private leave(ws: WebSocket) {
    const { kv } = this.ctx.storage;
    const attachment = readAttachment(ws);
    if (
      attachment.role === "tile" &&
      !isPlaced(readGame(kv), attachment.id) &&
      !connectedTileIds(this.ctx, ws).has(attachment.id)
    ) {
      writeRoster(
        kv,
        readRoster(kv).filter((t) => t.id !== attachment.id),
      );
    }
    if (
      attachment.role === "admin" &&
      !openSockets(this.ctx, ws).some((other) => readAttachment(other).role === "admin")
    ) {
      const closeAt = Date.now() + 30_000;
      writeCloseAt(kv, closeAt);
      this.setAlarmAt(readPinches(kv).length === 0 ? closeAt : Date.now() + 700);
    }
    this.broadcast(ws);
    this.logConnections(ws);
  }

  private logConnections(exclude?: WebSocket) {
    const entry = {
      event: "room_connections",
      room: this.ctx.id.toString(),
      sockets: openSockets(this.ctx, exclude).length,
    };
    // oxlint-disable-next-line no-console -- 接続数の記録は info レベルで出す
    console.log(JSON.stringify(entry));
  }

  private broadcast(exclude?: WebSocket) {
    const { kv } = this.ctx.storage;
    const sockets = openSockets(this.ctx, exclude);
    const state = publicState({
      adminConnected: sockets.some((ws) => readAttachment(ws).role === "admin"),
      connected: connectedTileIds(this.ctx, exclude),
      game: readGame(kv),
      roster: readRoster(kv),
    });
    for (const ws of sockets) {
      const { role } = readAttachment(ws);
      if (role === "admin" || role === "tile") {
        send(ws, { ...state, type: "state" });
      }
    }
  }
}
