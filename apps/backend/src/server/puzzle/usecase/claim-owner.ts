import { CLOSE_CODE } from "websocket-contract";

import type { Room } from "#/server/puzzle/lib/room.ts";

export class ClaimOwnerUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(
    role: "admin" | "publisher",
    secret: string,
  ): { code: number; reason: string } | null {
    const admin = this.room.adminSecret();
    if (admin === undefined) {
      return { code: CLOSE_CODE.closed, reason: "room is not open" };
    }
    if (admin !== secret) {
      return { code: CLOSE_CODE.rejected, reason: "wrong host secret" };
    }
    if (role === "admin") {
      this.room.saveCloseAt(null);
    }
    return null;
  }
}
