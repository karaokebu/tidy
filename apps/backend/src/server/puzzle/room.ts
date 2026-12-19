import type { Game, Pinch, Roster } from "#/server/puzzle/game.ts";

export type OwnerRole = "admin" | "publisher";

export type Room = {
  readonly game: () => Game;
  readonly saveGame: (game: Game) => void;
  readonly roster: () => Roster;
  readonly saveRoster: (roster: Roster) => void;
  readonly pinches: () => Pinch[];
  readonly savePinches: (pinches: Pinch[]) => void;
  readonly closeAt: () => number | undefined;
  readonly saveCloseAt: (closeAt: number | null) => void;
  readonly ownerSecret: (role: OwnerRole) => string | undefined;
  readonly saveOwnerSecret: (role: OwnerRole, secret: string) => void;
  readonly imageVersion: () => number | undefined;
  readonly saveImage: (image: { bytes: ArrayBuffer; type: string }) => number;
  readonly connectedTileIds: () => Set<string>;
  readonly disconnectTile: (id: string, close: { code: number; reason: string }) => void;
  readonly broadcast: () => void;
  readonly scheduleAlarm: (at: number) => void;
};
