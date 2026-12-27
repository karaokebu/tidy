import { hc } from "hono/client";
import {
  CLOSE_CODE,
  parsePuzzleServerMessage,
  type PuzzleClientMessage,
  type PuzzleServerMessage,
} from "websocket-contract";

import { createRealtimeSocket, type ConnectionStatus } from "#/shared/lib/realtime.ts";
import { tabId } from "#/shared/lib/tab-id.ts";

import type { AppType } from "backend";

export const createRoom = async () => {
  const res = await hc<AppType>(window.location.origin).api.puzzles.$post();
  const status: number = res.status;
  return { room: status === 201 ? await res.json() : null, status };
};

export const openPuzzleSocket = (
  roomId: string,
  options: {
    onlyActiveTab?: boolean;
    onOpen: () => void;
    onMessage: (message: PuzzleServerMessage) => void;
    onStatus: (status: ConnectionStatus) => void;
  },
) =>
  createRealtimeSocket<PuzzleServerMessage, PuzzleClientMessage>({
    closeCodes: CLOSE_CODE,
    ...options,
    parse: parsePuzzleServerMessage,
    url: () => {
      const url = hc<AppType>(window.location.origin).api.puzzles[":roomId"].ws.$url({
        param: { roomId },
      });
      url.searchParams.set("clientId", tabId());
      return url;
    },
  });
