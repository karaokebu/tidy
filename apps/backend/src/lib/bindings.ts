import type { RoomMetrics } from "websocket-contract";

type PuzzleRoomStub = {
  fetch: (request: Request) => Promise<Response>;
  open: (secret: string) => Promise<Omit<RoomMetrics, "devices"> | null>;
};

type RateLimiter = {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
};

export type AppBindings = {
  PUZZLE_ROOM: {
    getByName: (roomId: string) => PuzzleRoomStub;
  };
  FEEDBACK_DISCORD_WEBHOOK_URL?: string;
  FEEDBACK_LIMIT: RateLimiter;
  ROOM_CONNECT_LIMIT: RateLimiter;
  ROOM_CREATE_LIMIT: RateLimiter;
  ROOM_LOOKUP_LIMIT: RateLimiter;
  SPEED_TEST_LIMIT: RateLimiter;
};
