import { ARRANGEMENTS, extendLayout, generateLayout, shrinkLayout } from "tile-layout";
import { addLinks, countGroups, isConnectedLayout, resolvePinches } from "tiling-puzzle";
import {
  CLOSE_CODE,
  pinchStrokeSchema,
  PUZZLE_LIMITS,
  RESTART_COUNTDOWN_MS,
  roundFields,
  tileDeviceSchema,
  withPhase,
  type PuzzleClientMessage,
  type PuzzleState,
  type TileDevice,
} from "websocket-contract";
import { z } from "zod";

export const pinchesSchema = z.array(pinchStrokeSchema.extend({ deviceId: z.uuid() }));

export type Pinch = z.infer<typeof pinchesSchema>[number];

export const interruptionsSchema = z.array(z.object({ at: z.number(), id: z.uuid() }));

export type Interruption = z.infer<typeof interruptionsSchema>[number];

const INTERRUPTED_TOGETHER_MS = 1000;
const INTERRUPTION_KEPT_MS = 60_000;

export const interruptedTogether = (
  recent: readonly Interruption[],
  reported: Interruption,
  now: number,
): { together: string[]; waiting: Interruption[] } => {
  const latest = {
    at: Math.max(Math.min(reported.at, now), now - INTERRUPTION_KEPT_MS),
    id: reported.id,
  };
  const kept = recent.filter(({ at, id }) => id !== latest.id && now - at <= INTERRUPTION_KEPT_MS);
  const others = kept.filter(({ at }) => Math.abs(latest.at - at) <= INTERRUPTED_TOGETHER_MS);
  return others.length > 0
    ? {
        together: [latest.id, ...others.map(({ id }) => id)],
        waiting: kept.filter((interruption) => !others.includes(interruption)),
      }
    : { together: [], waiting: [...kept, latest] };
};

export const rosterSchema = z.array(
  z.object({
    device: tileDeviceSchema,
    id: z.uuid(),
    ready: z.boolean().default(false),
    secret: z.string(),
  }),
);

export type Roster = z.infer<typeof rosterSchema>;

export const seatsSchema = z.array(z.uuid());

export type Seats = z.infer<typeof seatsSchema>;

export const gameSchema = withPhase({
  ...roundFields,
  arrangement: z.enum(ARRANGEMENTS).default("packed"),
});

export type Game = z.infer<typeof gameSchema>;

type PlacedGame = Exclude<Game, { phase: "lobby" }>;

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

const LETTERS = "ABCDEFGHJKLMNPQRSTUVXY";

const letterAt = (seat: number) =>
  seat < LETTERS.length
    ? LETTERS.charAt(seat)
    : LETTERS.charAt(Math.floor(seat / LETTERS.length) - 1) + LETTERS.charAt(seat % LETTERS.length);

export const takeSeat = (seats: Seats, id: string, roster: Roster): Seats => {
  if (seats.includes(id)) {
    return seats;
  }
  if (seats.length < PUZZLE_LIMITS.sockets) {
    return [...seats, id];
  }
  const vacant = seats.findIndex((seat) => !roster.some((t) => t.id === seat));
  return seats.with(vacant, id);
};

export const publicState = ({
  game: { arrangement: _arrangement, ...game },
  roster,
  connected,
  adminConnected,
  lettersMs,
  seats,
}: {
  game: Game;
  roster: Roster;
  connected: Set<string>;
  adminConnected: boolean;
  lettersMs: number;
  seats: Seats;
}): PuzzleState => ({
  ...game,
  adminConnected,
  lettersMs,
  tiles: roster.map(({ device: { label, resolution, sizeSource, spec }, id, ready }) => ({
    connected: connected.has(id),
    id,
    label,
    letter: letterAt(seats.indexOf(id)),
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

export const resizePlacedView = (
  roster: Roster,
  id: string,
  { viewHeightMm, viewWidthMm }: TileDevice["spec"],
): Roster | null => {
  const placed = roster.find((t) => t.id === id);
  if (!placed) {
    return null;
  }
  const { spec } = placed.device;
  const resized = {
    ...spec,
    viewHeightMm: Math.min(viewHeightMm, spec.bodyHeightMm),
    viewWidthMm: Math.min(viewWidthMm, spec.bodyWidthMm),
  };
  return resized.viewHeightMm === spec.viewHeightMm && resized.viewWidthMm === spec.viewWidthMm
    ? null
    : roster.map((t) => (t === placed ? { ...t, device: { ...t.device, spec: resized } } : t));
};

export const startGame = ({
  previous,
  tiles,
  start: { image, mediaAspect },
  now,
}: {
  previous: Game;
  tiles: Roster;
  start: Extract<PuzzleClientMessage, { type: "start" }>;
  now: number;
}): Game | null => {
  if (
    tiles.length < PUZZLE_LIMITS.minTiles ||
    tiles.length > PUZZLE_LIMITS.maxTiles ||
    tiles.some((t) => !t.ready)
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
  id,
  now,
}: {
  game: Game;
  roster: Roster;
  id: string;
  now: number;
}): { game: Game; roster: Roster } | null => {
  const joining = roster.find((t) => t.id === id);
  if (!joining?.ready || game.phase === "lobby" || isPlaced(game, id)) {
    return null;
  }
  const { puzzle } = game;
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
  if (game.phase !== "playing" || strokes.length === 0) {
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
  const judged = { ...game, judgement: { at: now, remaining, results }, links };
  return remaining === 0
    ? { ...judged, phase: "solved", solvedAt: now + 800 }
    : { ...judged, phase: "playing", solvedAt: null };
};

export const withoutTile = (
  game: PlacedGame,
  { id, roster }: { id: string; roster: Roster },
): Game => {
  const { puzzle } = game;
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
  const shrunk = { ...game, links, puzzle: { ...puzzle, placements: kept } };
  return solved
    ? { ...shrunk, phase: "solved", solvedAt: game.solvedAt ?? Date.now() }
    : { ...shrunk, phase: "playing", solvedAt: null };
};
