import type { Game, Interruption, Pinch, Roster, Seats } from "#/server/puzzle/lib/game.ts";

export type Room = {
  readonly game: () => Game;
  readonly saveGame: (game: Game) => void;
  readonly roster: () => Roster;
  readonly saveRoster: (roster: Roster) => void;
  readonly seats: () => Seats;
  readonly saveSeats: (seats: Seats) => void;
  readonly pinches: () => Pinch[];
  readonly savePinches: (pinches: Pinch[]) => void;
  readonly interruptions: () => Interruption[];
  readonly saveInterruptions: (interruptions: Interruption[]) => void;
  readonly warnOfAirdrop: (ids: readonly string[]) => void;
  readonly saveLettersUntil: (at: number) => void;
  readonly closeAt: () => number | undefined;
  readonly saveCloseAt: (closeAt: number | null) => void;
  readonly adminSecret: () => string | undefined;
  readonly saveAdminSecret: (secret: string) => void;
  readonly connectedTileIds: () => Set<string>;
  readonly disconnectTile: (id: string, close: { code: number; reason: string }) => void;
  readonly replan: () => void;
  readonly broadcast: () => void;
  readonly scheduleAlarm: (at: number) => void;
};
