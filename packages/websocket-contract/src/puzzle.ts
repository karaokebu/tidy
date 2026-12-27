import { EDGES, PINCH_OUTCOMES, ROTATIONS, WALL_TRACK } from "tiling-puzzle";
import { z } from "zod";

export const PUZZLE_LIMITS = {
  labelLength: 40,
  maxTiles: 32,
  messageBytes: 8192,
  minTiles: 2,
  mm: { max: 600, min: 10 },
  pinchesPerJudgement: 64,
  sockets: 48,
} as const;

export const RESTART_COUNTDOWN_MS = 3000;

export const LETTERS_SHOWN_MS = 10_000;

const mm = z.number().min(PUZZLE_LIMITS.mm.min).max(PUZZLE_LIMITS.mm.max);
const time = z.number().nonnegative();

const tileSpecSchema = z.object({
  bodyHeightMm: mm,
  bodyWidthMm: mm,
  viewHeightMm: mm,
  viewWidthMm: mm,
});

const pixels = z.number().int().min(1).max(20_000);

const resolutionSchema = z.object({ height: pixels, width: pixels });

const hevcSchema = z.boolean().optional();

export const tileDeviceSchema = z.object({
  hevc: hevcSchema,
  label: z.string().min(1).max(PUZZLE_LIMITS.labelLength),
  resolution: resolutionSchema,
  sizeSource: z.enum(["catalog", "card", "estimate"]),
  spec: tileSpecSchema,
});

export const imageChoiceSchema = z.discriminatedUnion("kind", [
  z.object({ id: z.string().regex(/^[a-z0-9-]{1,32}$/), kind: z.literal("sample") }),
  z.object({ kind: z.literal("upload"), version: z.number().int().positive() }),
  z.object({ kind: z.literal("live") }),
]);

const mediaAspectSchema = z.number().min(0.1).max(10);

const secretSchema = z.string().min(16).max(128);

const helloSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("admin"), secret: secretSchema, type: z.literal("hello") }),
  z.object({ role: z.literal("publisher"), secret: secretSchema, type: z.literal("hello") }),
  z.object({
    device: tileDeviceSchema,
    id: z.uuid(),
    role: z.literal("tile"),
    secret: secretSchema,
    type: z.literal("hello"),
  }),
]);

export const pinchStrokeSchema = z.object({
  edge: z.enum(EDGES),
  endAt: time,
  offsetMm: z.number().min(-PUZZLE_LIMITS.mm.max).max(PUZZLE_LIMITS.mm.max),
  startAt: time,
});

const clientMessageSchema = z.discriminatedUnion("type", [
  helloSchema,
  z.object({ device: tileDeviceSchema, type: z.literal("device") }),
  z.object({ t0: z.number(), type: z.literal("ping") }),
  z.object({ image: imageChoiceSchema, mediaAspect: mediaAspectSchema, type: z.literal("start") }),
  z.object({ type: z.literal("reset") }),
  z.object({ type: z.literal("enter") }),
  z.object({ type: z.literal("ready") }),
  z.object({ id: z.uuid(), type: z.literal("remove") }),
  z.object({ shown: z.boolean(), type: z.literal("letters") }),
  z.object({ stroke: pinchStrokeSchema, type: z.literal("pinch") }),
  z.object({ live: z.boolean(), type: z.literal("stream") }),
]);

const rotationSchema = z.union(ROTATIONS.map((r) => z.literal(r)));

const placementSchema = z.object({
  id: z.uuid(),
  rotation: rotationSchema,
  x: z.number(),
  y: z.number(),
});

const share = z.number().min(0).max(1);

const wallTrackSchema = z.object({
  name: z.literal(WALL_TRACK),
  region: z.object({ height: share, width: share, x: share, y: share }),
});

const relayFields = {
  relayCat: z
    .string()
    .regex(/^[\w-]+$/)
    .max(4096)
    .nullable(),
  relayUrl: z
    .url({ protocol: /^https$/ })
    .max(4096)
    .nullable(),
};

export const streamPlanSchema = z.object({
  layoutVersion: z.number().int().nonnegative(),
  switchAt: time,
  tiles: z
    .array(
      z.object({
        hevc: hevcSchema,
        placement: placementSchema,
        resolution: resolutionSchema,
        spec: tileSpecSchema,
      }),
    )
    .max(PUZZLE_LIMITS.maxTiles),
});

const roomTileSchema = tileDeviceSchema.extend({
  connected: z.boolean(),
  id: z.uuid(),
  letter: z.string().max(2),
  ready: z.boolean(),
});

const pinchedEdgeSchema = z.object({ deviceId: z.uuid(), edge: z.enum(EDGES) });

const pinchResultSchema = z.object({
  outcome: z.enum(PINCH_OUTCOMES),
  strokes: z.array(pinchedEdgeSchema).min(1).max(2),
});

const judgementSchema = z.object({
  at: time,
  remaining: z.number().int().nonnegative(),
  results: z.array(pinchResultSchema).max(PUZZLE_LIMITS.pinchesPerJudgement),
});

const linkSchema = z.object({ a: z.uuid(), b: z.uuid() });

const puzzleSchema = z.object({
  image: imageChoiceSchema,
  mediaAspect: mediaAspectSchema.default(16 / 10),
  placements: z.array(placementSchema).max(PUZZLE_LIMITS.maxTiles),
  startedAt: time,
});

export const roundFields = {
  judgement: judgementSchema.nullable(),
  links: z.array(linkSchema).max(PUZZLE_LIMITS.maxTiles ** 2),
  streamStopped: z.boolean().default(false),
};

export const withPhase = <Shape extends z.ZodRawShape>(shape: Shape) =>
  z.discriminatedUnion("phase", [
    z.object({ ...shape, phase: z.literal("lobby"), puzzle: z.null(), solvedAt: z.null() }),
    z.object({ ...shape, phase: z.literal("playing"), puzzle: puzzleSchema, solvedAt: z.null() }),
    z.object({ ...shape, phase: z.literal("solved"), puzzle: puzzleSchema, solvedAt: time }),
  ]);

const roomMetricsSchema = z.object({
  devices: z.number().int().nonnegative(),
  roomKey: z.string().min(1).max(64),
  roomSession: z.uuid(),
});

const stateFields = {
  ...roundFields,
  adminConnected: z.boolean(),
  lettersMs: z.number().min(0).max(LETTERS_SHOWN_MS).default(0),
  metrics: roomMetricsSchema.nullable().default(null),
  tiles: z.array(roomTileSchema).max(PUZZLE_LIMITS.sockets),
};

const puzzleStateSchema = withPhase(stateFields);

const serverMessageSchema = z.discriminatedUnion("type", [
  withPhase({ ...stateFields, type: z.literal("state") }),
  z.object({ serverTime: z.number(), t0: z.number(), type: z.literal("pong") }),
  streamPlanSchema.extend({ ...relayFields, startAt: time, type: z.literal("plan") }),
  streamPlanSchema.pick({ layoutVersion: true, switchAt: true }).extend({
    ...relayFields,
    track: wallTrackSchema.nullable(),
    type: z.literal("track"),
  }),
]);

export type TileDevice = z.infer<typeof tileDeviceSchema>;
export type ImageChoice = z.infer<typeof imageChoiceSchema>;
export type RoomMetrics = z.infer<typeof roomMetricsSchema>;
export type RoomTile = z.infer<typeof roomTileSchema>;
export type PuzzleState = z.infer<typeof puzzleStateSchema>;
export type Puzzle = z.infer<typeof puzzleSchema>;
export type PuzzleClientMessage = z.infer<typeof clientMessageSchema>;
export type PuzzleServerMessage = z.infer<typeof serverMessageSchema>;

const parseJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

export const parsePuzzleClientMessage = (raw: string) =>
  clientMessageSchema.safeParse(parseJson(raw)).data;

export const parsePuzzleServerMessage = (raw: string) =>
  serverMessageSchema.safeParse(parseJson(raw)).data;
