import { enterGame } from "#/server/puzzle/lib/game.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

export class EnterGameUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(id: string) {
    const game = this.room.game();
    const entered = enterGame({
      connected: this.room.connectedTileIds(),
      game,
      id,
      now: Date.now(),
      roster: this.room.roster(),
    });
    if (!entered) {
      return;
    }
    this.room.saveRoster(entered.roster);
    if (game.phase === "solved") {
      this.room.savePinches([]);
    }
    this.room.saveGame(entered.game);
    this.room.broadcast();
  }
}
