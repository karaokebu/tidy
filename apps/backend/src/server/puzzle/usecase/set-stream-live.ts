import type { Room } from "#/server/puzzle/lib/room.ts";

export class SetStreamLiveUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(live: boolean) {
    this.room.saveGame({ ...this.room.game(), streamStopped: !live });
    this.room.broadcast();
  }
}
