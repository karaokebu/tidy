import { extendLayout, generateLayout } from "tile-layout";
import { addLinks } from "tiling-puzzle";
import { PUZZLE_LIMITS, RESTART_COUNTDOWN_MS, type TileDevice } from "websocket-contract";

import { arrangementAfter, isPlaced } from "#/server/puzzle/domain/game.ts";

import type { Room } from "#/server/puzzle/usecases/room.ts";

export class EnterGameUsecase {
  private readonly room: Room;

  public constructor(room: Room) {
    this.room = room;
  }

  public execute(id: string) {
    const game = this.room.game();
    const roster = this.room.roster();
    const joining = roster.find((t) => t.id === id);
    if (!joining?.ready || !game.puzzle || game.puzzle.placements.some((p) => p.id === id)) {
      return;
    }
    const connected = this.room.connectedTileIds();
    const sameDevice = (device: TileDevice) =>
      device.label === joining.device.label &&
      device.resolution.width === joining.device.resolution.width &&
      device.resolution.height === joining.device.resolution.height &&
      device.spec.bodyWidthMm === joining.device.spec.bodyWidthMm &&
      device.spec.bodyHeightMm === joining.device.spec.bodyHeightMm;
    const absent = roster.find(
      (t) =>
        t.id !== id &&
        !connected.has(t.id) &&
        game.puzzle?.placements.some((p) => p.id === t.id) &&
        sameDevice(t.device),
    );
    if (absent) {
      const renamed = (other: string) => (other === absent.id ? id : other);
      this.room.saveRoster(roster.filter((t) => t.id !== absent.id));
      this.room.saveGame({
        ...game,
        links: addLinks(
          [],
          game.links.map((l) => ({ a: renamed(l.a), b: renamed(l.b) })),
        ),
        puzzle: {
          ...game.puzzle,
          placements: game.puzzle.placements.map((p) => ({ ...p, id: renamed(p.id) })),
        },
      });
      this.room.broadcast();
      return;
    }
    if (game.puzzle.placements.length >= PUZZLE_LIMITS.maxTiles) {
      return;
    }
    const startedAt = Date.now() + RESTART_COUNTDOWN_MS;
    if (game.phase === "solved") {
      const arrangement = arrangementAfter(game.arrangement);
      this.room.savePinches([]);
      this.room.saveGame({
        ...game,
        arrangement,
        judgement: null,
        links: [],
        phase: "playing",
        puzzle: {
          ...game.puzzle,
          placements: generateLayout(
            roster.flatMap((t) =>
              t.id === id || isPlaced(game, t.id) ? [{ id: t.id, spec: t.device.spec }] : [],
            ),
            {
              arrangement,
              mediaAspect: game.puzzle.mediaAspect,
              random: Math.random,
            },
          ),
          startedAt,
        },
        solvedAt: null,
      });
      this.room.broadcast();
      return;
    }
    const specs = new Map(roster.map((t) => [t.id, t.device.spec]));
    this.room.saveGame({
      ...game,
      puzzle: {
        ...game.puzzle,
        placements: extendLayout(
          { placements: game.puzzle.placements, specs },
          { id, spec: joining.device.spec },
          Math.random,
        ),
        startedAt,
      },
    });
    this.room.broadcast();
  }
}
