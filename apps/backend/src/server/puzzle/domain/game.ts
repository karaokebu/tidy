import { ARRANGEMENTS, generateLayout, shrinkLayout } from "tile-layout";
import { countGroups, EDGES, isConnectedLayout } from "tiling-puzzle";
import { PUZZLE_LIMITS, puzzleStateSchema, tileDeviceSchema } from "websocket-contract";
import { z } from "zod";

export const pinchesSchema = z.array(
  z.object({
    deviceId: z.uuid(),
    edge: z.enum(EDGES),
    endAt: z.number(),
    offsetMm: z.number(),
    startAt: z.number(),
  }),
);

export type Pinch = z.infer<typeof pinchesSchema>[number];

export const rosterSchema = z.array(
  z.object({
    device: tileDeviceSchema,
    id: z.uuid(),
    ready: z.boolean().default(false),
    secret: z.string(),
  }),
);

export type Roster = z.infer<typeof rosterSchema>;

export const gameSchema = puzzleStateSchema
  .pick({
    judgement: true,
    links: true,
    phase: true,
    puzzle: true,
    solvedAt: true,
    streamStopped: true,
  })
  .extend({ arrangement: z.enum(ARRANGEMENTS).default("packed") });

export type Game = z.infer<typeof gameSchema>;

export const LOBBY: Game = {
  arrangement: "packed",
  judgement: null,
  links: [],
  phase: "lobby",
  puzzle: null,
  solvedAt: null,
  streamStopped: false,
};

export const arrangementAfter = (solved: Game["arrangement"]) =>
  ({ centered: "scattered", packed: "centered", scattered: "scattered" } as const)[solved];

export const isPlaced = (game: Game, id: string) =>
  game.puzzle?.placements.some((p) => p.id === id) ?? false;

export const withoutTile = (
  game: Game,
  puzzle: NonNullable<Game["puzzle"]>,
  { id, roster }: { id: string; roster: Roster },
): Game => {
  const specs = new Map(roster.map((t) => [t.id, t.device.spec]));
  const kept = shrinkLayout(puzzle.placements, specs, id);
  if (kept.length < PUZZLE_LIMITS.minTiles) {
    return LOBBY;
  }
  if (!isConnectedLayout(kept, specs)) {
    return {
      arrangement: game.arrangement,
      judgement: null,
      links: [],
      phase: "playing",
      puzzle: {
        ...puzzle,
        placements: generateLayout(
          roster.flatMap((t) =>
            kept.some((p) => p.id === t.id) ? [{ id: t.id, spec: t.device.spec }] : [],
          ),
          { arrangement: game.arrangement, mediaAspect: puzzle.mediaAspect, random: Math.random },
        ),
      },
      solvedAt: null,
      streamStopped: game.streamStopped,
    };
  }
  const links = game.links.filter((l) => l.a !== id && l.b !== id);
  const solved =
    countGroups(
      kept.map((p) => p.id),
      links,
    ) === 1;
  return {
    ...game,
    links,
    phase: solved ? "solved" : "playing",
    puzzle: { ...puzzle, placements: kept },
    solvedAt: solved ? (game.solvedAt ?? Date.now()) : null,
  };
};
