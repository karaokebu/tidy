import { LETTERS_SHOWN_MS } from "websocket-contract";

import type { Room } from "#/server/puzzle/lib/room.ts";

export class ShowLettersUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(shown: boolean) {
    this.room.saveLettersUntil(shown ? Date.now() + LETTERS_SHOWN_MS : 0);
    this.room.broadcast();
  }
}
