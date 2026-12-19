import { generateLayout } from "tile-layout";
import { PUZZLE_LIMITS, RESTART_COUNTDOWN_MS, type PuzzleClientMessage } from "websocket-contract";

import { arrangementAfter } from "#/server/puzzle/domain/game.ts";

import type { Room } from "#/server/puzzle/usecases/room.ts";

export class StartGameUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute({ image, mediaAspect }: Extract<PuzzleClientMessage, { type: "start" }>) {
    const connected = this.room.connectedTileIds();
    const tiles = this.room.roster().filter((t) => connected.has(t.id));
    if (
      tiles.length < PUZZLE_LIMITS.minTiles ||
      tiles.length > PUZZLE_LIMITS.maxTiles ||
      tiles.some((t) => !t.ready) ||
      (image.kind === "upload" && this.room.imageVersion() !== image.version)
    ) {
      return;
    }
    const previous = this.room.game();
    const arrangement =
      previous.phase === "solved" ? arrangementAfter(previous.arrangement) : previous.arrangement;
    const now = Date.now();
    this.room.saveRoster(tiles);
    this.room.savePinches([]);
    this.room.saveGame({
      arrangement,
      judgement: null,
      links: [],
      phase: "playing",
      puzzle: {
        image,
        mediaAspect,
        placements: generateLayout(
          tiles.map((t) => ({ id: t.id, spec: t.device.spec })),
          { arrangement, mediaAspect, random: Math.random },
        ),
        startedAt: previous.phase === "lobby" ? now : now + RESTART_COUNTDOWN_MS,
      },
      solvedAt: null,
      streamStopped: image.kind === "live" && previous.streamStopped,
    });
    this.room.broadcast();
  }
}
