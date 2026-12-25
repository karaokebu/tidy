import { isPlaced, resizePlacedView } from "#/server/puzzle/lib/game.ts";

import type { Room } from "#/server/puzzle/lib/room.ts";

import type { TileDevice } from "websocket-contract";

export class UpdateTileDeviceUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(id: string, device: TileDevice) {
    if (isPlaced(this.room.game(), id)) {
      const resized = resizePlacedView(this.room.roster(), id, device.spec);
      if (resized) {
        this.room.saveRoster(resized);
        this.room.replan();
        this.room.broadcast();
      }
      return;
    }
    this.room.saveRoster(
      this.room
        .roster()
        .map((t) => (t.id === id ? { device, id: t.id, ready: t.ready, secret: t.secret } : t)),
    );
    this.room.broadcast();
  }
}
