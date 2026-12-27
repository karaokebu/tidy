import { DurableObject } from "cloudflare:workers";
import { nextStreamPlan } from "tiling-puzzle";
import {
  CLOSE_CODE,
  parsePuzzleClientMessage,
  PUZZLE_LIMITS,
  type Puzzle,
  type PuzzleClientMessage,
} from "websocket-contract";
import { z } from "zod";

import {
  admitSocket,
  assignRole,
  closeTileSockets,
  connectedTileIds,
  countDevices,
  openSockets,
  readAttachment,
  send,
  turnAwayIfFull,
} from "#/durable-objects/puzzle-room/sockets.ts";
import {
  readActiveAt,
  readAdminSecret,
  readCloseAt,
  readGame,
  readLettersUntil,
  readPinches,
  readPlan,
  readRoomSession,
  readRoster,
  readSeats,
  writeActiveAt,
  writeAdminSecret,
  writeCloseAt,
  writeGame,
  writeLettersUntil,
  writePinches,
  writePlan,
  writeRoomSession,
  writeRoster,
  writeSeats,
} from "#/durable-objects/puzzle-room/storage.ts";
import { planMessage } from "#/durable-objects/puzzle-room/stream-plan.ts";
import { publicState, type Game } from "#/server/puzzle/lib/game.ts";
import { ClaimOwnerUsecase } from "#/server/puzzle/usecase/claim-owner.ts";
import { EnterGameUsecase } from "#/server/puzzle/usecase/enter-game.ts";
import { IssueRelayAccessUsecase } from "#/server/puzzle/usecase/issue-relay-access.ts";
import { JoinTileUsecase } from "#/server/puzzle/usecase/join-tile.ts";
import { JudgePinchesUsecase } from "#/server/puzzle/usecase/judge-pinches.ts";
import { LeaveTileUsecase } from "#/server/puzzle/usecase/leave-tile.ts";
import { MarkTileReadyUsecase } from "#/server/puzzle/usecase/mark-tile-ready.ts";
import { OpenRoomUsecase } from "#/server/puzzle/usecase/open-room.ts";
import { RecordPinchUsecase } from "#/server/puzzle/usecase/record-pinch.ts";
import { RemoveTileUsecase } from "#/server/puzzle/usecase/remove-tile.ts";
import { ResetGameUsecase } from "#/server/puzzle/usecase/reset-game.ts";
import { ScheduleCloseUsecase } from "#/server/puzzle/usecase/schedule-close.ts";
import { SetStreamLiveUsecase } from "#/server/puzzle/usecase/set-stream-live.ts";
import { ShowLettersUsecase } from "#/server/puzzle/usecase/show-letters.ts";
import { StartGameUsecase } from "#/server/puzzle/usecase/start-game.ts";
import { UpdateTileDeviceUsecase } from "#/server/puzzle/usecase/update-tile-device.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

type PuzzleRoomEnv = {
  MOQ_CAT_SIGNING_KEY?: string;
  MOQ_RELAY_ID?: string;
  MOQ_RELAY_PUBLISH_TOKEN?: string;
  MOQ_RELAY_SUBSCRIBE_TOKEN?: string;
};

export class PuzzleRoom extends DurableObject<PuzzleRoomEnv> {
  private readonly relayAccess = new IssueRelayAccessUsecase(() => ({
    audience: this.env.MOQ_RELAY_ID,
    pem: this.env.MOQ_CAT_SIGNING_KEY,
    publishToken: this.env.MOQ_RELAY_PUBLISH_TOKEN,
    roomId: this.ctx.id.name,
    subscribeToken: this.env.MOQ_RELAY_SUBSCRIBE_TOKEN,
  }));

  public override fetch(request: Request): Response {
    const url = new URL(request.url);
    if (!url.pathname.endsWith("/ws")) {
      return new Response(null, {
        status: readAdminSecret(this.ctx.storage.kv) === undefined ? 404 : 204,
      });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    admitSocket(this.ctx, server, {
      clientId: z.uuid().safeParse(url.searchParams.get("clientId")).data,
      connectedAt: Date.now(),
      roomSession: readRoomSession(this.ctx.storage.kv),
    });
    this.logConnections("connect", server);
    return new Response(null, { status: 101, webSocket: client });
  }

  public open(secret: string) {
    if (!new OpenRoomUsecase(this.room()).execute(secret)) {
      return null;
    }
    const roomSession = crypto.randomUUID();
    writeRoomSession(this.ctx.storage.kv, roomSession);
    return { roomKey: this.ctx.id.toString(), roomSession };
  }

  public override webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (
      typeof raw !== "string" ||
      new TextEncoder().encode(raw).byteLength > PUZZLE_LIMITS.messageBytes
    ) {
      return;
    }
    if (turnAwayIfFull(ws)) {
      return;
    }
    const message = parsePuzzleClientMessage(raw);
    if (message && (message.type === "hello") === (readAttachment(ws).role === "none")) {
      this.handle(ws, message);
      if (message.type !== "ping" && readAttachment(ws).role !== "none") {
        this.recordActivity();
      }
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
    const now = Date.now();
    const hostLeft = now >= (room.closeAt() ?? Infinity);
    if (hostLeft || now >= this.closeDeadline()) {
      for (const ws of openSockets(this.ctx)) {
        assignRole(ws, { role: "none" });
        ws.close(CLOSE_CODE.closed, hostLeft ? "the host left" : "the room was idle for an hour");
      }
      await this.ctx.storage.deleteAll();
      return;
    }
    new JudgePinchesUsecase(room).execute();
    this.setAlarmAt(Infinity);
  }

  private room(exclude?: WebSocket): Room {
    const { kv } = this.ctx.storage;
    return {
      adminSecret: () => readAdminSecret(kv),
      broadcast: () => {
        this.broadcast(exclude);
      },
      closeAt: () => readCloseAt(kv),
      connectedTileIds: () => connectedTileIds(this.ctx, exclude),
      disconnectTile: (id, close) => {
        closeTileSockets(this.ctx, id, close);
      },
      game: () => readGame(kv),
      pinches: () => readPinches(kv),
      replan: () => {
        this.replan(readGame(kv).puzzle?.placements ?? []);
      },
      roster: () => readRoster(kv),
      saveAdminSecret: (secret) => {
        writeAdminSecret(kv, secret);
      },
      saveCloseAt: (closeAt) => {
        writeCloseAt(kv, closeAt);
      },
      saveGame: (game) => {
        this.saveGame(game);
      },
      saveLettersUntil: (at) => {
        writeLettersUntil(kv, at);
      },
      savePinches: (pinches) => {
        writePinches(kv, pinches);
      },
      saveRoster: (roster) => {
        writeRoster(kv, roster);
      },
      saveSeats: (seats) => {
        writeSeats(kv, seats);
      },
      scheduleAlarm: (at) => {
        this.setAlarmAt(at);
      },
      seats: () => readSeats(kv),
    };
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
      case "letters": {
        if (attachment.role === "admin") {
          new ShowLettersUsecase(room).execute(message.shown);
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
    const rejected = new ClaimOwnerUsecase(this.room()).execute(role, secret);
    if (rejected) {
      ws.close(rejected.code, rejected.reason);
      return;
    }
    assignRole(ws, { role });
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
    assignRole(ws, { id: hello.id, role: "tile" });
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
    this.logConnections("disconnect", ws);
  }

  private recordActivity() {
    const { kv } = this.ctx.storage;
    const armed = readActiveAt(kv) !== undefined;
    writeActiveAt(kv, Date.now());
    if (!armed) {
      this.setAlarmAt(Infinity);
    }
  }

  private closeDeadline() {
    const { kv } = this.ctx.storage;
    return Math.min(readCloseAt(kv) ?? Infinity, (readActiveAt(kv) ?? Infinity) + 60 * 60 * 1000);
  }

  private setAlarmAt(at: number) {
    const time = Math.min(at, this.closeDeadline());
    if (!Number.isFinite(time)) {
      return;
    }
    this.ctx.storage.setAlarm(time).catch((error: unknown) => {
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

  private replan(placements: Puzzle["placements"]) {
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
    planMessage(readAttachment(ws), plan, { kv, relayAccess: this.relayAccess })
      .then((message) => {
        if (message && plan.layoutVersion === readPlan(kv).layoutVersion) {
          send(ws, message);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to send a stream plan", error);
      });
  }

  private logConnections(action: "connect" | "disconnect", ws: WebSocket) {
    const exclude = action === "disconnect" ? ws : undefined;
    const { link } = readAttachment(ws);
    const entry = {
      action,
      clientId: link?.clientId,
      connectedMs: action === "disconnect" && link ? Date.now() - link.connectedAt : undefined,
      devices: countDevices(this.ctx, exclude),
      event: "room_connections",
      room: this.ctx.id.toString(),
      roomSession: link?.roomSession,
      sockets: openSockets(this.ctx, exclude).length,
    };
    // oxlint-disable-next-line no-console -- 接続数の記録は info レベルで出す
    console.log(JSON.stringify(entry));
  }

  private broadcast(exclude?: WebSocket) {
    const { kv } = this.ctx.storage;
    const sockets = openSockets(this.ctx, exclude);
    const roomSession = readRoomSession(kv);
    const state = publicState({
      adminConnected: sockets.some((ws) => readAttachment(ws).role === "admin"),
      connected: connectedTileIds(this.ctx, exclude),
      game: readGame(kv),
      lettersMs: Math.max(readLettersUntil(kv) - Date.now(), 0),
      metrics:
        roomSession === undefined
          ? null
          : {
              devices: countDevices(this.ctx, exclude),
              roomKey: this.ctx.id.toString(),
              roomSession,
            },
      roster: readRoster(kv),
      seats: readSeats(kv),
    });
    for (const ws of sockets) {
      const { role } = readAttachment(ws);
      if (role === "admin" || role === "tile") {
        send(ws, { ...state, type: "state" });
      }
    }
  }
}
