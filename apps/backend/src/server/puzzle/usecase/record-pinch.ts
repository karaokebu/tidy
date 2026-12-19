import { PUZZLE_LIMITS } from "websocket-contract";

import type { Pinch } from "#/server/puzzle/lib/game.ts";
import type { Room } from "#/server/puzzle/lib/room.ts";

export class RecordPinchUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(pinch: Pinch) {
    const game = this.room.game();
    if (game.phase !== "playing" || !game.puzzle || Date.now() < game.puzzle.startedAt) {
      return;
    }
    this.room.savePinches(
      [...this.room.pinches(), pinch].slice(-PUZZLE_LIMITS.pinchesPerJudgement),
    );
    this.room.scheduleAlarm(Date.now() + 700);
  }
}
