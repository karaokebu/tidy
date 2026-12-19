import { judgePinches } from "#/server/puzzle/lib/game.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

export class JudgePinchesUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute() {
    const strokes = this.room.pinches();
    this.room.savePinches([]);
    const judged = judgePinches({
      game: this.room.game(),
      now: Date.now(),
      roster: this.room.roster(),
      strokes,
    });
    if (!judged) {
      return;
    }
    this.room.saveGame(judged);
    this.room.broadcast();
  }
}
