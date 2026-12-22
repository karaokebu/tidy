import { roomIdSchema } from "websocket-contract";
import { z } from "zod";

export const roomRequest = z.object({ roomId: roomIdSchema });

export type GetRoomResponse = { roomId: string };

export type CreateRoomResponse = { roomId: string; secret: string };
