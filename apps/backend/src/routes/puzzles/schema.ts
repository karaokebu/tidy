import { roomIdSchema } from "websocket-contract";
import { z } from "zod";

export const roomRequest = z.object({ roomId: roomIdSchema });

export type UpgradeRequiredResponse = { error: "Expected WebSocket upgrade" };

export type GetRoomResponse = { roomId: string };

export type RoomNotFoundResponse = { error: "Room not found" };
