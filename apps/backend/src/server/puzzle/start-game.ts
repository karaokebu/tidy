import { startGame } from "#/server/puzzle/game.ts";

import type { Room } from "#/server/puzzle/room.ts";

import type { PuzzleClientMessage } from "websocket-contract";

export class StartGameUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(start: Extract<PuzzleClientMessage, { type: "start" }>) {
    const connected = this.room.connectedTileIds();
    const tiles = this.room.roster().filter((t) => connected.has(t.id));
    const started = startGame({
      imageVersion: this.room.imageVersion(),
      now: Date.now(),
      previous: this.room.game(),
      start,
      tiles,
    });
    if (!started) {
      return;
    }
    this.room.saveRoster(tiles);
    this.room.savePinches([]);
    this.room.saveGame(started);
    this.room.broadcast();
  }
}
