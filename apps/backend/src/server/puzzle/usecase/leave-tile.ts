import { isPlaced } from "#/server/puzzle/lib/game.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

export class LeaveTileUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(id: string) {
    if (!isPlaced(this.room.game(), id) && !this.room.connectedTileIds().has(id)) {
      this.room.saveRoster(this.room.roster().filter((t) => t.id !== id));
    }
  }
}
