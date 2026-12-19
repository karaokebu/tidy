import { DurableObject } from "cloudflare:workers";
import {
  importEs256PrivateKey,
  mintMoqtCat,
  PUBLISHER_ACTIONS,
  SUBSCRIBER_ACTIONS,
  toBase64Url,
} from "moqt-cat";
import { EMPTY_STREAM_PLAN, nextStreamPlan, type StreamPlan } from "tiling-puzzle";
import {
  broadcastPath,
  CLOSE_CODE,
  MOQ_RELAY_URL,
  parsePuzzleClientMessage,
  PUZZLE_LIMITS,
  type PuzzleClientMessage,
  type PuzzleServerMessage,
  type PuzzleState,
  streamPlanSchema,
} from "websocket-contract";
import { z } from "zod";

import {
  gameSchema,
  LOBBY,
  pinchesSchema,
  rosterSchema,
  type Game,
  type Roster,
} from "#/server/puzzle/domain/game.ts";
import {
  readImage,
  readImageMeta,
  writeImage,
} from "#/server/puzzle/infrastructure/room/image-store.ts";
import { ClaimOwnerUsecase } from "#/server/puzzle/usecases/claim-owner.ts";
import { EnterGameUsecase } from "#/server/puzzle/usecases/enter-game.ts";
import { JoinTileUsecase } from "#/server/puzzle/usecases/join-tile.ts";
import { JudgePinchesUsecase } from "#/server/puzzle/usecases/judge-pinches.ts";
import { LeaveTileUsecase } from "#/server/puzzle/usecases/leave-tile.ts";
import { MarkTileReadyUsecase } from "#/server/puzzle/usecases/mark-tile-ready.ts";
import { RecordPinchUsecase } from "#/server/puzzle/usecases/record-pinch.ts";
import { RemoveTileUsecase } from "#/server/puzzle/usecases/remove-tile.ts";
import { ResetGameUsecase } from "#/server/puzzle/usecases/reset-game.ts";
import { SetStreamLiveUsecase } from "#/server/puzzle/usecases/set-stream-live.ts";
import { StartGameUsecase } from "#/server/puzzle/usecases/start-game.ts";
import { UpdateTileDeviceUsecase } from "#/server/puzzle/usecases/update-tile-device.ts";
import { UploadImageUsecase } from "#/server/puzzle/usecases/upload-image.ts";

import type { Room } from "#/server/puzzle/usecases/room.ts";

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

const RELAY_CAT_TTL_SECONDS = 24 * 60 * 60;

type RelayRole = "publisher" | "subscriber";

const relayUrl = (token: string | undefined) =>
  token ? `${MOQ_RELAY_URL}/${encodeURIComponent(token)}` : null;

export class PuzzleRoom extends DurableObject<PuzzleRoomEnv> {
  private catKey: Promise<CryptoKey> | null = null;
  private readonly relayCats = new Map<
    RelayRole,
    { cat: Promise<string | null>; refreshAt: number }
  >();

  public override async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/image")) {
      const res = await this.handleImage(request);
      return res;
    }
    if (!pathname.endsWith("/ws")) {
      return new Response(null, {
        status: this.room().ownerSecret("admin") === undefined ? 404 : 204,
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
    if (typeof raw !== "string" || raw.length > PUZZLE_LIMITS.messageBytes) {
      return;
    }
    const message = parsePuzzleClientMessage(raw);
    if (message && (message.type === "hello" || readAttachment(ws).role !== "none")) {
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
    new JudgePinchesUsecase(this.room()).execute();
    if (closeAt !== undefined) {
      this.setAlarmAt(closeAt);
    }
  }

  private async handleImage(request: Request): Promise<Response> {
    if (request.method === "GET") {
      const blob = readImage(this.ctx.storage.kv);
      return blob
        ? new Response(blob, {
            headers: { "Cache-Control": "private, max-age=3600", "Content-Type": blob.type },
          })
        : new Response("No image", { status: 404 });
    }
    const result = await new UploadImageUsecase(this.room()).execute({
      readBytes: async () => {
        const bytes = await request.arrayBuffer();
        return bytes;
      },
      secret: request.headers.get("X-Puzzle-Secret"),
      type: request.headers.get("Content-Type") ?? "",
    });
    if (!result.ok) {
      const message = {
        403: "Forbidden",
        413: "Image is too large",
        415: "Unsupported image type",
      }[result.status];
      return new Response(message, { status: result.status });
    }
    return Response.json({ version: result.version });
  }

  private handle(ws: WebSocket, message: PuzzleClientMessage) {
    const attachment = readAttachment(ws);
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
        if (attachment.role === "tile") {
          new UpdateTileDeviceUsecase(this.room()).execute(attachment.id, message.device);
        }
        return;
      }
      case "start": {
        if (attachment.role === "admin") {
          new StartGameUsecase(this.room()).execute(message);
        }
        return;
      }
      case "reset": {
        if (attachment.role === "admin") {
          new ResetGameUsecase(this.room()).execute();
        }
        return;
      }
      case "enter": {
        if (attachment.role === "tile") {
          new EnterGameUsecase(this.room()).execute(attachment.id);
        }
        return;
      }
      case "ready": {
        if (attachment.role === "tile") {
          new MarkTileReadyUsecase(this.room()).execute(attachment.id);
        }
        return;
      }
      case "remove": {
        if (attachment.role === "admin") {
          new RemoveTileUsecase(this.room()).execute(message.id);
        }
        return;
      }
      case "pinch": {
        if (attachment.role === "tile") {
          new RecordPinchUsecase(this.room()).execute({
            deviceId: attachment.id,
            ...message.stroke,
          });
        }
        return;
      }
      case "stream": {
        if (attachment.role === "publisher") {
          new SetStreamLiveUsecase(this.room()).execute(message.live);
        }
        return;
      }
      default: {
        message satisfies never;
      }
    }
  }

  private room(exclude?: WebSocket): Room {
    const { kv } = this.ctx.storage;
    return {
      broadcast: () => {
        this.broadcast(exclude);
      },
      connectedTileIds: () => this.connectedTileIds(exclude),
      disconnectTile: (id) => {
        for (const ws of this.openSockets()) {
          const attachment = readAttachment(ws);
          if (attachment.role === "tile" && attachment.id === id) {
            ws.serializeAttachment({ role: "none" } satisfies Attachment);
            ws.close(CLOSE_CODE.removed, "removed by the admin");
          }
        }
      },
      game: () => this.game(),
      imageVersion: () => readImageMeta(kv)?.version,
      ownerSecret: (role) => kv.get<string>(`${role}Secret`),
      pinches: () => pinchesSchema.safeParse(kv.get("pinches")).data ?? [],
      roster: () => this.roster(),
      saveGame: (game) => {
        this.saveGame(game);
      },
      saveImage: (image) => writeImage(kv, image),
      saveOwnerSecret: (role, secret) => {
        kv.put(`${role}Secret`, secret);
      },
      savePinches: (pinches) => {
        if (pinches.length === 0) {
          kv.delete("pinches");
        } else {
          kv.put("pinches", pinches);
        }
      },
      saveRoster: (roster) => {
        kv.put("roster", roster);
      },
      scheduleJudge: (at) => {
        this.setAlarmAt(at);
      },
    };
  }

  private closeAt() {
    return z.number().safeParse(this.ctx.storage.kv.get("closeAt")).data;
  }

  private setAlarmAt(at: number) {
    this.ctx.storage.setAlarm(Math.min(at, this.closeAt() ?? at)).catch((error: unknown) => {
      console.error("Failed to set the room alarm", error);
    });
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
        relayCat: await this.relayCat("publisher"),
        relayUrl: relayUrl(this.env.MOQ_RELAY_PUBLISH_TOKEN),
        startAt: this.game().puzzle?.startedAt ?? 0,
        type: "plan",
      };
    }
    if (attachment.role === "tile") {
      const own = plan.tiles.find((tile) => tile.placement.id === attachment.id);
      return {
        layoutVersion: plan.layoutVersion,
        relayCat: await this.relayCat("subscriber"),
        relayUrl: relayUrl(this.env.MOQ_RELAY_SUBSCRIBE_TOKEN),
        switchAt: plan.switchAt,
        track: own ? { name: own.track, rotation: own.placement.rotation } : null,
        type: "track",
      };
    }
    return null;
  }

  private async relayCat(role: RelayRole) {
    const now = Date.now();
    let cached = this.relayCats.get(role);
    if (!cached || now >= cached.refreshAt) {
      cached = {
        cat: this.mintRoomCat(role, now),
        refreshAt: now + (RELAY_CAT_TTL_SECONDS * 1000) / 2,
      };
      this.relayCats.set(role, cached);
    }
    const cat = await cached.cat;
    return cat;
  }

  private async mintRoomCat(role: RelayRole, issuedAt: number) {
    const { MOQ_CAT_SIGNING_KEY: pem, MOQ_RELAY_ID: audience } = this.env;
    const roomId = this.ctx.id.name;
    if (!pem || !audience || !roomId) {
      return null;
    }
    try {
      this.catKey ??= importEs256PrivateKey(pem);
      const token = await mintMoqtCat({
        audience,
        expiresIn: RELAY_CAT_TTL_SECONDS,
        issuedAt: new Date(issuedAt),
        issuer: "https://tidy.stream",
        key: await this.catKey,
        scopes: [
          {
            actions:
              role === "publisher"
                ? [...PUBLISHER_ACTIONS, ...SUBSCRIBER_ACTIONS]
                : SUBSCRIBER_ACTIONS,
            namespace: broadcastPath(roomId).split("/"),
          },
        ],
      });
      return toBase64Url(token);
    } catch (error) {
      console.error("Failed to mint a relay CAT", error);
      this.catKey = null;
      this.relayCats.delete(role);
      return null;
    }
  }

  private roster(): Roster {
    return rosterSchema.safeParse(this.ctx.storage.kv.get("roster")).data ?? [];
  }

  private openSockets(exclude?: WebSocket) {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws !== exclude && ws.readyState === WebSocket.OPEN);
  }

  private joinOwner(
    ws: WebSocket,
    { role, secret }: Extract<PuzzleClientMessage, { role: "admin" | "publisher" }>,
  ) {
    if (!new ClaimOwnerUsecase(this.room()).execute(role, secret)) {
      ws.close(CLOSE_CODE.rejected, `this room already has a ${role}`);
      return;
    }
    ws.serializeAttachment({ role } satisfies Attachment);
    if (role === "admin") {
      this.ctx.storage.kv.delete("closeAt");
      this.broadcast();
    } else {
      this.sendPlan(ws);
    }
  }

  private joinTile(ws: WebSocket, hello: Extract<PuzzleClientMessage, { role: "tile" }>) {
    const joined = new JoinTileUsecase(this.room(ws)).execute(hello);
    if (!joined.ok) {
      ws.close(
        joined.reason === "room is full" ? CLOSE_CODE.full : CLOSE_CODE.rejected,
        joined.reason,
      );
      return;
    }
    for (const other of this.openSockets(ws)) {
      const attachment = readAttachment(other);
      if (attachment.role === "tile" && attachment.id === hello.id) {
        other.serializeAttachment({ role: "none" } satisfies Attachment);
        other.close(CLOSE_CODE.replaced, "replaced by a new connection");
      }
    }
    ws.serializeAttachment({ id: hello.id, role: "tile" } satisfies Attachment);
    this.broadcast();
    this.sendPlan(ws);
  }

  private leave(ws: WebSocket) {
    const attachment = readAttachment(ws);
    if (attachment.role === "tile") {
      new LeaveTileUsecase(this.room(ws)).execute(attachment.id);
    }
    if (
      attachment.role === "admin" &&
      !this.openSockets(ws).some((other) => readAttachment(other).role === "admin")
    ) {
      const closeAt = Date.now() + 30_000;
      this.ctx.storage.kv.put("closeAt", closeAt);
      if (this.room().pinches().length === 0) {
        this.setAlarmAt(closeAt);
      }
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
