import { interruptedTogether } from "#/server/puzzle/lib/game.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

export class ReportInterruptionUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(id: string) {
    const { together, waiting } = interruptedTogether(this.room.interruptions(), {
      at: Date.now(),
      id,
    });
    this.room.saveInterruptions(waiting);
    if (together.length > 0) {
      this.room.warnOfAirdrop(together);
    }
  }
}
