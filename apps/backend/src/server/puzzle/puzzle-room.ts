import { DurableObject } from "cloudflare:workers";
import { EMPTY_STREAM_PLAN, nextStreamPlan, type StreamPlan } from "tiling-puzzle";
import {
  CLOSE_CODE,
  parsePuzzleClientMessage,
  PUZZLE_LIMITS,
  type PuzzleClientMessage,
  type PuzzleServerMessage,
  type PuzzleState,
  streamPlanSchema,
} from "websocket-contract";
import { z } from "zod";

import {
  enterGame,
  gameSchema,
  isPlaced,
  joinRoster,
  judgePinches,
  LOBBY,
  pinchesSchema,
  rosterSchema,
  startGame,
  withoutTile,
  type Game,
  type Pinch,
  type Roster,
} from "#/server/puzzle/game.ts";
import { readImage, readImageMeta, writeImage } from "#/server/puzzle/image-store.ts";
import { createRelayCats, relayUrl } from "#/server/puzzle/relay.ts";

const attachmentSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("none") }),
  z.object({ role: z.literal("admin") }),
  z.object({ role: z.literal("publisher") }),
  z.object({ id: z.uuid(), role: z.literal("tile") }),
]);

type Attachment = z.infer<typeof attachmentSchema>;

const readAttachment = (ws: WebSocket): Attachment =>
  attachmentSchema.safeParse(ws.deserializeAttachment()).data ?? { role: "none" };

const send = (ws: WebSocket, message: PuzzleServerMessage) => {
  try {
    ws.send(JSON.stringify(message));
  } catch (error) {
    console.warn("Failed to send to a puzzle socket", error);
  }
};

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
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/image")) {
      if (request.method !== "GET") {
        const uploaded = await this.uploadImage(request);
        return uploaded;
      }
      const blob = readImage(this.ctx.storage.kv);
      return blob
        ? new Response(blob, {
            headers: { "Cache-Control": "private, max-age=3600", "Content-Type": blob.type },
          })
        : new Response("No image", { status: 404 });
    }
    if (!pathname.endsWith("/ws")) {
      return new Response(null, {
        status: this.ctx.storage.kv.get("adminSecret") === undefined ? 404 : 204,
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
    const closeAt = this.closeAt();
    if (closeAt !== undefined && Date.now() >= closeAt) {
      for (const ws of this.openSockets()) {
        ws.serializeAttachment({ role: "none" } satisfies Attachment);
        ws.close(CLOSE_CODE.closed, "the host left");
      }
      await this.ctx.storage.deleteAll();
      return;
    }
    const strokes = this.pinches();
    this.savePinches([]);
    const judged = judgePinches({
      game: this.game(),
      now: Date.now(),
      roster: this.roster(),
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
    const owner = kv.get<string>("adminSecret");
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
        if (attachment.role === "tile" && !isPlaced(this.game(), attachment.id)) {
          const { device } = message;
          kv.put(
            "roster",
            this.roster().map((t) =>
              t.id === attachment.id ? { device, id: t.id, ready: t.ready, secret: t.secret } : t,
            ),
          );
          this.broadcast();
        }
        return;
      }
      case "start": {
        if (attachment.role === "admin") {
          const connected = this.connectedTileIds();
          const tiles = this.roster().filter((t) => connected.has(t.id));
          const started = startGame({
            imageVersion: readImageMeta(kv)?.version,
            now: Date.now(),
            previous: this.game(),
            start: message,
            tiles,
          });
          if (started) {
            kv.put("roster", tiles);
            this.savePinches([]);
            this.saveGame(started);
            this.broadcast();
          }
        }
        return;
      }
      case "reset": {
        if (attachment.role === "admin") {
          const connected = this.connectedTileIds();
          kv.put(
            "roster",
            this.roster().filter((t) => connected.has(t.id)),
          );
          this.savePinches([]);
          this.saveGame(LOBBY);
          this.broadcast();
        }
        return;
      }
      case "enter": {
        if (attachment.role === "tile") {
          const game = this.game();
          const entered = enterGame({
            connected: this.connectedTileIds(),
            game,
            id: attachment.id,
            now: Date.now(),
            roster: this.roster(),
          });
          if (entered) {
            kv.put("roster", entered.roster);
            if (game.phase === "solved") {
              this.savePinches([]);
            }
            this.saveGame(entered.game);
            this.broadcast();
          }
        }
        return;
      }
      case "ready": {
        if (attachment.role === "tile") {
          kv.put(
            "roster",
            this.roster().map((t) =>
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
        const game = this.game();
        if (
          attachment.role === "tile" &&
          game.phase === "playing" &&
          game.puzzle &&
          Date.now() >= game.puzzle.startedAt
        ) {
          this.savePinches(
            [...this.pinches(), { deviceId: attachment.id, ...message.stroke }].slice(
              -PUZZLE_LIMITS.pinchesPerJudgement,
            ),
          );
          this.setAlarmAt(Date.now() + 700);
        }
        return;
      }
      case "stream": {
        if (attachment.role === "publisher") {
          this.saveGame({ ...this.game(), streamStopped: !message.live });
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
    const game = this.game();
    const roster = this.roster().filter((t) => t.id !== id);
    this.ctx.storage.kv.put("roster", roster);
    this.closeTileSockets(id, { code: CLOSE_CODE.removed, reason: "removed by the admin" });
    if (game.puzzle && isPlaced(game, id)) {
      this.savePinches([]);
      this.saveGame(withoutTile(game, game.puzzle, { id, roster }));
    }
    this.broadcast();
  }

  private closeAt() {
    return z.number().safeParse(this.ctx.storage.kv.get("closeAt")).data;
  }

  private setAlarmAt(at: number) {
    this.ctx.storage.setAlarm(Math.min(at, this.closeAt() ?? at)).catch((error: unknown) => {
      console.error("Failed to set the room alarm", error);
    });
  }

  private pinches(): Pinch[] {
    return pinchesSchema.safeParse(this.ctx.storage.kv.get("pinches")).data ?? [];
  }

  private savePinches(pinches: Pinch[]) {
    if (pinches.length === 0) {
      this.ctx.storage.kv.delete("pinches");
    } else {
      this.ctx.storage.kv.put("pinches", pinches);
    }
  }

  private game(): Game {
    return gameSchema.safeParse(this.ctx.storage.kv.get("game")).data ?? LOBBY;
  }

  private saveGame(game: Game) {
    const { puzzle: before } = this.game();
    this.ctx.storage.kv.put("game", game);
    if (
      JSON.stringify([game.puzzle?.placements, game.puzzle?.startedAt]) !==
      JSON.stringify([before?.placements, before?.startedAt])
    ) {
      this.replan(game.puzzle?.placements ?? []);
    }
  }

  private plan(): StreamPlan {
    return streamPlanSchema.safeParse(this.ctx.storage.kv.get("plan")).data ?? EMPTY_STREAM_PLAN;
  }

  private replan(placements: NonNullable<Game["puzzle"]>["placements"]) {
    const plan = nextStreamPlan(this.plan(), {
      devices: new Map(this.roster().map((t) => [t.id, t.device])),
      now: Date.now(),
      placements,
    });
    this.ctx.storage.kv.put("plan", plan);
    for (const ws of this.openSockets()) {
      this.sendPlan(ws, plan);
    }
  }

  private sendPlan(ws: WebSocket, plan = this.plan()) {
    this.planMessage(ws, plan)
      .then((message) => {
        if (message && plan.layoutVersion === this.plan().layoutVersion) {
          send(ws, message);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to send a stream plan", error);
      });
  }

  private async planMessage(ws: WebSocket, plan: StreamPlan): Promise<PuzzleServerMessage | null> {
    const attachment = readAttachment(ws);
    if (attachment.role === "publisher") {
      return {
        ...plan,
        relayCat: await this.relayCats.get("publisher"),
        relayUrl: relayUrl(this.env.MOQ_RELAY_PUBLISH_TOKEN),
        startAt: this.game().puzzle?.startedAt ?? 0,
        type: "plan",
      };
    }
    if (attachment.role === "tile") {
      const own = plan.tiles.find((tile) => tile.placement.id === attachment.id);
      return {
        layoutVersion: plan.layoutVersion,
        relayCat: await this.relayCats.get("subscriber"),
        relayUrl: relayUrl(this.env.MOQ_RELAY_SUBSCRIBE_TOKEN),
        switchAt: plan.switchAt,
        track: own ? { name: own.track, rotation: own.placement.rotation } : null,
        type: "track",
      };
    }
    return null;
  }

  private roster(): Roster {
    return rosterSchema.safeParse(this.ctx.storage.kv.get("roster")).data ?? [];
  }

  private openSockets(exclude?: WebSocket) {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws !== exclude && ws.readyState === WebSocket.OPEN);
  }

  private closeTileSockets(
    id: string,
    { code, reason }: { code: number; reason: string },
    exclude?: WebSocket,
  ) {
    for (const ws of this.openSockets(exclude)) {
      const attachment = readAttachment(ws);
      if (attachment.role === "tile" && attachment.id === id) {
        ws.serializeAttachment({ role: "none" } satisfies Attachment);
        ws.close(code, reason);
      }
    }
  }

  private joinOwner(
    ws: WebSocket,
    { role, secret }: Extract<PuzzleClientMessage, { role: "admin" | "publisher" }>,
  ) {
    const { kv } = this.ctx.storage;
    const owner = kv.get<string>(`${role}Secret`);
    if (owner !== undefined && owner !== secret) {
      ws.close(CLOSE_CODE.rejected, `this room already has a ${role}`);
      return;
    }
    kv.put(`${role}Secret`, secret);
    ws.serializeAttachment({ role } satisfies Attachment);
    if (role === "admin") {
      kv.delete("closeAt");
      this.broadcast();
    } else {
      this.sendPlan(ws);
    }
  }

  private joinTile(ws: WebSocket, hello: Extract<PuzzleClientMessage, { role: "tile" }>) {
    const joined = joinRoster({
      connected: this.connectedTileIds(ws),
      game: this.game(),
      hello,
      open: this.ctx.storage.kv.get("adminSecret") !== undefined,
      roster: this.roster(),
    });
    if ("reason" in joined) {
      ws.close(joined.code, joined.reason);
      return;
    }
    this.ctx.storage.kv.put("roster", joined.roster);
    this.closeTileSockets(
      hello.id,
      { code: CLOSE_CODE.replaced, reason: "replaced by a new connection" },
      ws,
    );
    ws.serializeAttachment({ id: hello.id, role: "tile" } satisfies Attachment);
    this.broadcast();
    this.sendPlan(ws);
  }

  private leave(ws: WebSocket) {
    const attachment = readAttachment(ws);
    if (
      attachment.role === "tile" &&
      !isPlaced(this.game(), attachment.id) &&
      !this.connectedTileIds(ws).has(attachment.id)
    ) {
      this.ctx.storage.kv.put(
        "roster",
        this.roster().filter((t) => t.id !== attachment.id),
      );
    }
    if (
      attachment.role === "admin" &&
      !this.openSockets(ws).some((other) => readAttachment(other).role === "admin")
    ) {
      const closeAt = Date.now() + 30_000;
      this.ctx.storage.kv.put("closeAt", closeAt);
      this.setAlarmAt(this.pinches().length === 0 ? closeAt : Date.now() + 700);
    }
    this.broadcast(ws);
    this.logConnections(ws);
  }

  private logConnections(exclude?: WebSocket) {
    const entry = {
      event: "room_connections",
      room: this.ctx.id.toString(),
      sockets: this.openSockets(exclude).length,
    };
    // oxlint-disable-next-line no-console -- 接続数の記録は info レベルで出す
    console.log(JSON.stringify(entry));
  }

  private connectedTileIds(exclude?: WebSocket) {
    return new Set(
      this.openSockets(exclude).flatMap((ws) => {
        const attachment = readAttachment(ws);
        return attachment.role === "tile" ? [attachment.id] : [];
      }),
    );
  }

  private broadcast(exclude?: WebSocket) {
    const sockets = this.openSockets(exclude);
    const connected = this.connectedTileIds(exclude);
    const { arrangement: _arrangement, ...game } = this.game();
    const state: PuzzleState = {
      ...game,
      adminConnected: sockets.some((ws) => readAttachment(ws).role === "admin"),
      tiles: this.roster().map(
        ({ device: { label, resolution, sizeSource, spec }, id, ready }) => ({
          connected: connected.has(id),
          id,
          label,
          ready,
          resolution,
          sizeSource,
          spec,
        }),
      ),
    };
    for (const ws of sockets) {
      const { role } = readAttachment(ws);
      if (role === "admin" || role === "tile") {
        send(ws, { ...state, type: "state" });
      }
    }
  }
}
