import { ScheduleCloseUsecase } from "#/server/puzzle/usecase/schedule-close.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

export class OpenRoomUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(secret: string) {
    if (this.room.adminSecret() !== undefined) {
      return false;
    }
    this.room.saveAdminSecret(secret);
    new ScheduleCloseUsecase(this.room).execute();
    return true;
  }
}
