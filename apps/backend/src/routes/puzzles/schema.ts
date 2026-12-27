import { roomIdSchema, type RoomMetrics } from "websocket-contract";
import { z } from "zod";

export const roomRequest = z.object({ roomId: roomIdSchema });

export type GetRoomResponse = { roomId: string };

export type CreateRoomResponse = Omit<RoomMetrics, "devices"> & {
  roomId: string;
  secret: string;
};
