import { joinRoster, takeSeat } from "#/server/puzzle/lib/game.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

import type { PuzzleClientMessage } from "websocket-contract";

export class JoinTileUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(
    hello: Extract<PuzzleClientMessage, { role: "tile" }>,
  ): { code: number; reason: string } | null {
    const joined = joinRoster({
      connected: this.room.connectedTileIds(),
      game: this.room.game(),
      hello,
      open: this.room.adminSecret() !== undefined,
      roster: this.room.roster(),
    });
    if ("reason" in joined) {
      return joined;
    }
    this.room.saveRoster(joined.roster);
    this.room.saveSeats(takeSeat(this.room.seats(), hello.id, joined.roster));
    return null;
  }
}
