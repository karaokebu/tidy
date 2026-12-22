type PuzzleRoomStub = {
  fetch: (request: Request) => Promise<Response>;
  open: (secret: string) => Promise<boolean>;
};

export type AppBindings = {
  PUZZLE_ROOM: {
    getByName: (roomId: string) => PuzzleRoomStub;
  };
};
