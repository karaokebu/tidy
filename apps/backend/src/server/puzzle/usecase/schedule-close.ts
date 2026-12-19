import type { Room } from "#/server/puzzle/lib/room.ts";

export class ScheduleCloseUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute() {
    const closeAt = Date.now() + 30_000;
    this.room.saveCloseAt(closeAt);
    this.room.scheduleAlarm(this.room.pinches().length === 0 ? closeAt : Date.now() + 700);
  }
}
