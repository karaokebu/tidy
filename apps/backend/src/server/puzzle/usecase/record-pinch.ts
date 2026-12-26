import { PUZZLE_LIMITS } from "websocket-contract";

import { isPlaced, type Pinch } from "#/server/puzzle/lib/game.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

const JUDGE = { maxWaitMs: 2000, quietMs: 700 };

export class RecordPinchUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(pinch: Pinch) {
    const game = this.room.game();
    const now = Date.now();
    if (
      game.phase !== "playing" ||
      now < game.puzzle.startedAt ||
      !isPlaced(game, pinch.deviceId)
    ) {
      return;
    }
    const pinches = [...this.room.pinches(), { ...pinch, receivedAt: now }];
    this.room.savePinches(pinches);
    const waitingSince = pinches[0]?.receivedAt ?? now;
    this.room.scheduleAlarm(
      pinches.length >= PUZZLE_LIMITS.pinchesPerJudgement
        ? now
        : Math.min(now + JUDGE.quietMs, waitingSince + JUDGE.maxWaitMs),
    );
  }
}
