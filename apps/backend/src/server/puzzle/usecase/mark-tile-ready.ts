import type { Room } from "#/server/puzzle/lib/room.ts";

export class MarkTileReadyUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(id: string) {
    this.room.saveRoster(
      this.room
        .roster()
        .map((t) =>
          t.id === id ? { device: t.device, id: t.id, ready: true, secret: t.secret } : t,
        ),
    );
    this.room.broadcast();
  }
}
