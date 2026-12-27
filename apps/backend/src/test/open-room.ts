import { vi } from "vitest";
import {
  parsePuzzleServerMessage,
  type PuzzleServerMessage,
  type TileDevice,
} from "websocket-contract";
import { z } from "zod";

import { PuzzleRoom } from "#/durable-objects/puzzle-room/puzzle-room.ts";
import { admitSocket } from "#/durable-objects/puzzle-room/sockets.ts";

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

export const phone: TileDevice = {
  label: "iPhone 15",
  resolution: { height: 2556, width: 1179 },
  sizeSource: "catalog",
  spec: { bodyHeightMm: 147.6, bodyWidthMm: 71.6, viewHeightMm: 139.8, viewWidthMm: 64.5 },
};

export const tileId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const ADMIN_SECRET = "admin-secret-0123456789";

export const settle = async () => {
  await vi.advanceTimersByTimeAsync(0);
};
export const openRoom = (env: Record<string, string> = {}, { opened = true } = {}) => {
  const sockets: FakeSocket[] = [];
  const storage = new Map<string, unknown>();
  let alarmAt: number | null = null;
  const ctx = {
    acceptWebSocket: (ws: FakeSocket) => {
      sockets.push(ws);
    },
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
      setAlarm: async (at: number) => {
        await Promise.resolve();
        alarmAt = at;
      },
    },
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- テストに要る DurableObjectState の一部だけを渡す
  const room = new PuzzleRoom(ctx as unknown as DurableObjectState, {
    MOQ_RELAY_PUBLISH_TOKEN: "publish-token",
    MOQ_RELAY_SUBSCRIBE_TOKEN: "subscribe-token",
    ...env,
  });
  const roomSession = () => z.uuid().safeParse(storage.get("roomSession")).data;
  if (opened) {
    room.open(ADMIN_SECRET);
  }
  const knock = (clientId?: string) => {
    const ws = new FakeSocket();
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- PuzzleRoom が使う WebSocket のメソッドだけを持つ偽物
    const socket = ws as unknown as WebSocket;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- テストに要る DurableObjectState の一部だけを渡す
    admitSocket(ctx as unknown as DurableObjectState, socket, {
      clientId,
      connectedAt: Date.now(),
      roomSession: roomSession(),
    });
    return { socket, ws };
  };
  const connect = (hello: object, clientId?: string) => {
    const { socket, ws } = knock(clientId);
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
    admin: (secret = ADMIN_SECRET, clientId?: string) =>
      connect({ role: "admin", secret }, clientId),
    alarm: async () => {
      await room.alarm();
    },
    alarmAt: () => alarmAt,
    knock: () => knock().ws,
    open: (secret: string) => room.open(secret),
    publisher: (secret = ADMIN_SECRET, clientId?: string) =>
      connect({ role: "publisher", secret }, clientId),
    roomSession,
    tile: (n: number, ready = true, clientId?: string) => {
      const tile = connect(
        {
          device: phone,
          id: tileId(n),
          role: "tile",
          secret: `tile-secret-${n}-0123456789`,
        },
        clientId,
      );
      if (ready) {
        tile.send({ type: "ready" });
      }
      return tile;
    },
  };
};
