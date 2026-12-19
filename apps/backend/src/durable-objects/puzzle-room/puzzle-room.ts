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
import { ClaimOwnerUsecase } from "#/server/puzzle/claim-owner.ts";
import { EnterGameUsecase } from "#/server/puzzle/enter-game.ts";
import { publicState, type Game } from "#/server/puzzle/game.ts";
import { readImage, readImageMeta, writeImage } from "#/server/puzzle/image-store.ts";
import { JoinTileUsecase } from "#/server/puzzle/join-tile.ts";
import { JudgePinchesUsecase } from "#/server/puzzle/judge-pinches.ts";
import { LeaveTileUsecase } from "#/server/puzzle/leave-tile.ts";
import { MarkTileReadyUsecase } from "#/server/puzzle/mark-tile-ready.ts";
import { RecordPinchUsecase } from "#/server/puzzle/record-pinch.ts";
import { createRelayCats, relayUrl } from "#/server/puzzle/relay.ts";
import { RemoveTileUsecase } from "#/server/puzzle/remove-tile.ts";
import { ResetGameUsecase } from "#/server/puzzle/reset-game.ts";
import { ScheduleCloseUsecase } from "#/server/puzzle/schedule-close.ts";
import { SetStreamLiveUsecase } from "#/server/puzzle/set-stream-live.ts";
import { StartGameUsecase } from "#/server/puzzle/start-game.ts";
import { UpdateTileDeviceUsecase } from "#/server/puzzle/update-tile-device.ts";
import { UploadImageUsecase } from "#/server/puzzle/upload-image.ts";

import type { Room } from "#/server/puzzle/room.ts";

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
    const room = this.room();
    const closeAt = room.closeAt();
    if (closeAt !== undefined && Date.now() >= closeAt) {
      for (const ws of openSockets(this.ctx)) {
        ws.serializeAttachment({ role: "none" } satisfies Attachment);
        ws.close(CLOSE_CODE.closed, "the host left");
      }
      await this.ctx.storage.deleteAll();
      return;
    }
    new JudgePinchesUsecase(room).execute();
    if (closeAt !== undefined) {
      this.setAlarmAt(closeAt);
    }
  }

  private room(exclude?: WebSocket): Room {
    const { kv } = this.ctx.storage;
    return {
      broadcast: () => {
        this.broadcast(exclude);
      },
      closeAt: () => readCloseAt(kv),
      connectedTileIds: () => connectedTileIds(this.ctx, exclude),
      disconnectTile: (id, close) => {
        closeTileSockets(this.ctx, id, close);
      },
      game: () => readGame(kv),
      imageVersion: () => readImageMeta(kv)?.version,
      ownerSecret: (role) => readOwnerSecret(kv, role),
      pinches: () => readPinches(kv),
      roster: () => readRoster(kv),
      saveCloseAt: (closeAt) => {
        writeCloseAt(kv, closeAt);
      },
      saveGame: (game) => {
        this.saveGame(game);
      },
      saveImage: (image) => writeImage(kv, image),
      saveOwnerSecret: (role, secret) => {
        writeOwnerSecret(kv, role, secret);
      },
      savePinches: (pinches) => {
        writePinches(kv, pinches);
      },
      saveRoster: (roster) => {
        writeRoster(kv, roster);
      },
      scheduleAlarm: (at) => {
        this.setAlarmAt(at);
      },
    };
  }

  private async uploadImage(request: Request) {
    const result = await new UploadImageUsecase(this.room()).execute({
      readBytes: async () => {
        const bytes = await request.arrayBuffer();
        return bytes;
      },
      secret: request.headers.get("X-Puzzle-Secret"),
      type: request.headers.get("Content-Type") ?? "",
    });
    return result.ok
      ? Response.json({ version: result.version })
      : new Response(
          { 403: "Forbidden", 413: "Image is too large", 415: "Unsupported image type" }[
            result.status
          ],
          { status: result.status },
        );
  }

  private handle(ws: WebSocket, message: PuzzleClientMessage) {
    const attachment = readAttachment(ws);
    const room = this.room();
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
          new UpdateTileDeviceUsecase(room).execute(attachment.id, message.device);
        }
        return;
      }
      case "start": {
        if (attachment.role === "admin") {
          new StartGameUsecase(room).execute(message);
        }
        return;
      }
      case "reset": {
        if (attachment.role === "admin") {
          new ResetGameUsecase(room).execute();
        }
        return;
      }
      case "enter": {
        if (attachment.role === "tile") {
          new EnterGameUsecase(room).execute(attachment.id);
        }
        return;
      }
      case "ready": {
        if (attachment.role === "tile") {
          new MarkTileReadyUsecase(room).execute(attachment.id);
        }
        return;
      }
      case "remove": {
        if (attachment.role === "admin") {
          new RemoveTileUsecase(room).execute(message.id);
        }
        return;
      }
      case "pinch": {
        if (attachment.role === "tile") {
          new RecordPinchUsecase(room).execute({ deviceId: attachment.id, ...message.stroke });
        }
        return;
      }
      case "stream": {
        if (attachment.role === "publisher") {
          new SetStreamLiveUsecase(room).execute(message.live);
        }
        return;
      }
      default: {
        message satisfies never;
      }
    }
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
      this.broadcast();
    } else {
      this.sendPlan(ws);
    }
  }

  private joinTile(ws: WebSocket, hello: Extract<PuzzleClientMessage, { role: "tile" }>) {
    const rejected = new JoinTileUsecase(this.room(ws)).execute(hello);
    if (rejected) {
      ws.close(rejected.code, rejected.reason);
      return;
    }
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
    const attachment = readAttachment(ws);
    const room = this.room(ws);
    if (attachment.role === "tile") {
      new LeaveTileUsecase(room).execute(attachment.id);
    }
    if (
      attachment.role === "admin" &&
      !openSockets(this.ctx, ws).some((other) => readAttachment(other).role === "admin")
    ) {
      new ScheduleCloseUsecase(room).execute();
    }
    this.broadcast(ws);
    this.logConnections(ws);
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
