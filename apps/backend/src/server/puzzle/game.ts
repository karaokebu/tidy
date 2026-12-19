import { ARRANGEMENTS, extendLayout, generateLayout, shrinkLayout } from "tile-layout";
import { addLinks, countGroups, isConnectedLayout, resolvePinches } from "tiling-puzzle";
import {
  CLOSE_CODE,
  pinchStrokeSchema,
  PUZZLE_LIMITS,
  puzzleStateSchema,
  RESTART_COUNTDOWN_MS,
  tileDeviceSchema,
  type PuzzleClientMessage,
  type PuzzleState,
  type TileDevice,
} from "websocket-contract";
import { z } from "zod";

export const pinchesSchema = z.array(pinchStrokeSchema.extend({ deviceId: z.uuid() }));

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

const arrangementAfter = (solved: Game["arrangement"]) =>
  ({ centered: "scattered", packed: "centered", scattered: "scattered" } as const)[solved];

export const isPlaced = (game: Game, id: string) =>
  game.puzzle?.placements.some((p) => p.id === id) ?? false;

export const publicState = ({
  game: { arrangement: _arrangement, ...game },
  roster,
  connected,
  adminConnected,
}: {
  game: Game;
  roster: Roster;
  connected: Set<string>;
  adminConnected: boolean;
}): PuzzleState => ({
  ...game,
  adminConnected,
  tiles: roster.map(({ device: { label, resolution, sizeSource, spec }, id, ready }) => ({
    connected: connected.has(id),
    id,
    label,
    ready,
    resolution,
    sizeSource,
    spec,
  })),
});

const specsOf = (roster: Roster) => new Map(roster.map((t) => [t.id, t.device.spec]));

const layoutTiles = (roster: Roster) => roster.map((t) => ({ id: t.id, spec: t.device.spec }));

export const joinRoster = ({
  roster,
  game,
  hello,
  connected,
  open,
}: {
  roster: Roster;
  game: Game;
  hello: { device: TileDevice; id: string; secret: string };
  connected: Set<string>;
  open: boolean;
}): { roster: Roster } | { code: number; reason: string } => {
  const known = roster.find((t) => t.id === hello.id);
  if (!open) {
    return { code: CLOSE_CODE.rejected, reason: "room is not open" };
  }
  if (known && known.secret !== hello.secret) {
    return { code: CLOSE_CODE.rejected, reason: "device id is used by another client" };
  }
  if (
    !known &&
    (connected.size >= PUZZLE_LIMITS.maxTiles || roster.length >= PUZZLE_LIMITS.sockets)
  ) {
    return { code: CLOSE_CODE.full, reason: "room is full" };
  }
  const entry = {
    device: hello.device,
    id: hello.id,
    ready: known?.ready ?? false,
    secret: hello.secret,
  };
  const keepSpec = known && isPlaced(game, hello.id);
  return {
    roster: known
      ? roster.map((t) => (t.id === hello.id && !keepSpec ? entry : t))
      : [...roster, entry],
  };
};

export const startGame = ({
  previous,
  tiles,
  start: { image, mediaAspect },
  imageVersion,
  now,
}: {
  previous: Game;
  tiles: Roster;
  start: Extract<PuzzleClientMessage, { type: "start" }>;
  imageVersion: number | undefined;
  now: number;
}): Game | null => {
  if (
    tiles.length < PUZZLE_LIMITS.minTiles ||
    tiles.length > PUZZLE_LIMITS.maxTiles ||
    tiles.some((t) => !t.ready) ||
    (image.kind === "upload" && imageVersion !== image.version)
  ) {
    return null;
  }
  const arrangement =
    previous.phase === "solved" ? arrangementAfter(previous.arrangement) : previous.arrangement;
  return {
    arrangement,
    judgement: null,
    links: [],
    phase: "playing",
    puzzle: {
      image,
      mediaAspect,
      placements: generateLayout(layoutTiles(tiles), {
        arrangement,
        mediaAspect,
        random: Math.random,
      }),
      startedAt: previous.phase === "lobby" ? now : now + RESTART_COUNTDOWN_MS,
    },
    solvedAt: null,
    streamStopped: image.kind === "live" && previous.streamStopped,
  };
};

export const enterGame = ({
  game,
  roster,
  connected,
  id,
  now,
}: {
  game: Game;
  roster: Roster;
  connected: Set<string>;
  id: string;
  now: number;
}): { game: Game; roster: Roster } | null => {
  const joining = roster.find((t) => t.id === id);
  const { puzzle } = game;
  if (!joining?.ready || !puzzle || isPlaced(game, id)) {
    return null;
  }
  const absent = roster.find(
    ({ device, id: other }) =>
      other !== id &&
      !connected.has(other) &&
      isPlaced(game, other) &&
      device.label === joining.device.label &&
      device.resolution.width === joining.device.resolution.width &&
      device.resolution.height === joining.device.resolution.height &&
      device.spec.bodyWidthMm === joining.device.spec.bodyWidthMm &&
      device.spec.bodyHeightMm === joining.device.spec.bodyHeightMm,
  );
  if (absent) {
    const renamed = (other: string) => (other === absent.id ? id : other);
    return {
      game: {
        ...game,
        links: addLinks(
          [],
          game.links.map((l) => ({ a: renamed(l.a), b: renamed(l.b) })),
        ),
        puzzle: {
          ...puzzle,
          placements: puzzle.placements.map((p) => ({ ...p, id: renamed(p.id) })),
        },
      },
      roster: roster.filter((t) => t.id !== absent.id),
    };
  }
  if (puzzle.placements.length >= PUZZLE_LIMITS.maxTiles) {
    return null;
  }
  const startedAt = now + RESTART_COUNTDOWN_MS;
  if (game.phase === "solved") {
    const arrangement = arrangementAfter(game.arrangement);
    return {
      game: {
        ...game,
        arrangement,
        judgement: null,
        links: [],
        phase: "playing",
        puzzle: {
          ...puzzle,
          placements: generateLayout(
            layoutTiles(roster.filter((t) => t.id === id || isPlaced(game, t.id))),
            { arrangement, mediaAspect: puzzle.mediaAspect, random: Math.random },
          ),
          startedAt,
        },
        solvedAt: null,
      },
      roster,
    };
  }
  return {
    game: {
      ...game,
      puzzle: {
        ...puzzle,
        placements: extendLayout(
          { placements: puzzle.placements, specs: specsOf(roster) },
          { id, spec: joining.device.spec },
          Math.random,
        ),
        startedAt,
      },
    },
    roster,
  };
};

export const judgePinches = ({
  game,
  roster,
  strokes,
  now,
}: {
  game: Game;
  roster: Roster;
  strokes: Pinch[];
  now: number;
}): Game | null => {
  if (game.phase !== "playing" || !game.puzzle || strokes.length === 0) {
    return null;
  }
  const { placements } = game.puzzle;
  const results = resolvePinches(placements, specsOf(roster), strokes);
  const links = addLinks(
    game.links,
    results.flatMap(({ outcome, strokes: [a, b] }) =>
      outcome === "linked" ? [{ a: a.deviceId, b: b.deviceId }] : [],
    ),
  );
  const remaining =
    countGroups(
      placements.map((p) => p.id),
      links,
    ) - 1;
  return {
    ...game,
    judgement: { at: now, remaining, results },
    links,
    phase: remaining === 0 ? "solved" : "playing",
    solvedAt: remaining === 0 ? now + 800 : null,
  };
};

export const withoutTile = (
  game: Game,
  puzzle: NonNullable<Game["puzzle"]>,
  { id, roster }: { id: string; roster: Roster },
): Game => {
  const specs = specsOf(roster);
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
          layoutTiles(roster.filter((t) => kept.some((p) => p.id === t.id))),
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
