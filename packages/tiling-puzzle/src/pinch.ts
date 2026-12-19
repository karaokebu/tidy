import { neighborsOf } from "#/adjacency.ts";
import {
  isVerticalEdge,
  oppositeEdge,
  rotateVec,
  worldEdge,
  type Edge,
  type Placement,
  type TileSpec,
} from "#/geometry.ts";

export type PinchStroke = {
  deviceId: string;
  edge: Edge;
  offsetMm: number;
  startAt: number;
  endAt: number;
};

export type Link = { a: string; b: string };

export const PINCH_OUTCOMES = ["linked", "flipped", "shifted", "apart", "alone"] as const;

export type PinchOutcome = (typeof PINCH_OUTCOMES)[number];

export type PinchResult = {
  outcome: PinchOutcome;
  strokes: { deviceId: string; edge: Edge }[];
};

const PINCH_MAX_START_GAP_MS = 500;
const PINCH_MAX_OFFSET_MM = 30;

const touchPoint = (placement: Placement, { edge, offsetMm }: PinchStroke) => {
  const along = rotateVec(
    isVerticalEdge(edge) ? { x: 0, y: offsetMm } : { x: offsetMm, y: 0 },
    placement.rotation,
  );
  return { x: placement.x + along.x, y: placement.y + along.y };
};

const judgePinch = (
  placements: readonly Placement[],
  specs: ReadonlyMap<string, TileSpec>,
  [a, b]: readonly [PinchStroke, PinchStroke],
): Exclude<PinchOutcome, "alone"> => {
  const placementA = placements.find((p) => p.id === a.deviceId);
  const placementB = placements.find((p) => p.id === b.deviceId);
  const contacts = neighborsOf(a.deviceId, placements, specs).filter((n) => n.id === b.deviceId);
  if (!placementA || !placementB || contacts.length === 0) {
    return "apart";
  }
  const outward = worldEdge(a.edge, placementA.rotation);
  const facing = contacts.some((n) => n.edge === outward);
  if (!facing || worldEdge(b.edge, placementB.rotation) !== oppositeEdge(outward)) {
    return "flipped";
  }
  const axis = isVerticalEdge(outward) ? "y" : "x";
  const gap = Math.abs(touchPoint(placementA, a)[axis] - touchPoint(placementB, b)[axis]);
  return gap <= PINCH_MAX_OFFSET_MM ? "linked" : "shifted";
};

export const resolvePinches = (
  placements: readonly Placement[],
  specs: ReadonlyMap<string, TileSpec>,
  strokes: readonly PinchStroke[],
): PinchResult[] => {
  const sorted = strokes.toSorted((a, b) => a.startAt - b.startAt);
  const candidates = sorted
    .flatMap((a, i) =>
      sorted
        .slice(i + 1)
        .flatMap((b) =>
          a.deviceId !== b.deviceId && b.startAt - a.startAt <= PINCH_MAX_START_GAP_MS
            ? [{ a, b, outcome: judgePinch(placements, specs, [a, b]) }]
            : [],
        ),
    )
    .toSorted(
      (x, y) =>
        Number(y.outcome === "linked") - Number(x.outcome === "linked") ||
        x.b.startAt - x.a.startAt - (y.b.startAt - y.a.startAt),
    );
  const paired = new Set<PinchStroke>();
  const results: PinchResult[] = [];
  for (const { a, b, outcome } of candidates) {
    if (!paired.has(a) && !paired.has(b)) {
      paired.add(a);
      paired.add(b);
      results.push({
        outcome,
        strokes: [
          { deviceId: a.deviceId, edge: a.edge },
          { deviceId: b.deviceId, edge: b.edge },
        ],
      });
    }
  }
  return [
    ...results,
    ...sorted.flatMap(({ deviceId, edge }, i) =>
      paired.has(sorted[i]) ? [] : [{ outcome: "alone" as const, strokes: [{ deviceId, edge }] }],
    ),
  ];
};

export const ownPinches = (results: readonly PinchResult[], deviceId: string) => {
  const strokes = results.flatMap(({ outcome, strokes: pinched }) =>
    pinched.flatMap((stroke) =>
      stroke.deviceId === deviceId ? [{ edge: stroke.edge, outcome }] : [],
    ),
  );
  const shown = strokes.find((stroke) => stroke.outcome === "linked") ?? strokes.at(-1);
  return shown ? { outcome: shown.outcome, strokes } : null;
};

export const addLinks = (links: readonly Link[], added: readonly Link[]): Link[] => {
  const merged = [...links];
  for (const { a, b } of added) {
    const [first, second] = a < b ? [a, b] : [b, a];
    if (!merged.some((l) => l.a === first && l.b === second)) {
      merged.push({ a: first, b: second });
    }
  }
  return merged;
};

export const countGroups = (ids: readonly string[], links: readonly Link[]) => {
  const parent = new Map(ids.map((id) => [id, id]));
  const root = (id: string): string => {
    const up = parent.get(id) ?? id;
    return up === id ? id : root(up);
  };
  for (const { a, b } of links) {
    if (parent.has(a) && parent.has(b)) {
      parent.set(root(a), root(b));
    }
  }
  return new Set(ids.map((id) => root(id))).size;
};
