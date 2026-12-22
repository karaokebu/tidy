type PuzzleRoomStub = {
  fetch: (request: Request) => Promise<Response>;
};

export type AppBindings = {
  PUZZLE_ROOM: {
    getByName: (roomId: string) => PuzzleRoomStub;
  };
  ROOM_ACCESS_LIMIT: {
    limit: (options: { key: string }) => Promise<{ success: boolean }>;
  };
};
