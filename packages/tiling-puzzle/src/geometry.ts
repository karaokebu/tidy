export const ROTATIONS = [0, 90, 180, 270] as const;
export const EDGES = ["top", "right", "bottom", "left"] as const;

export type Rotation = (typeof ROTATIONS)[number];
export type Edge = (typeof EDGES)[number];

export type Vec = { x: number; y: number };

export type Rect = { x: number; y: number; width: number; height: number };

export type TileSpec = {
  bodyWidthMm: number;
  bodyHeightMm: number;
  viewWidthMm: number;
  viewHeightMm: number;
};

export type Placement = { id: string; x: number; y: number; rotation: Rotation };

const quarterTurns = (rotation: number) => ((Math.round(rotation / 90) % 4) + 4) % 4;

export const rotateVec = ({ x, y }: Vec, degrees: number): Vec =>
  [
    { x, y },
    { x: -y, y: x },
    { x: -x, y: -y },
    { x: y, y: -x },
  ][quarterTurns(degrees)];

export const worldEdge = (edge: Edge, rotation: number): Edge =>
  EDGES[(EDGES.indexOf(edge) + quarterTurns(rotation)) % 4];

export const oppositeEdge = (edge: Edge): Edge => EDGES[(EDGES.indexOf(edge) + 2) % 4];

const centeredRect = (
  center: Vec & { rotation: number },
  { width, height }: { width: number; height: number },
): Rect => {
  const sideways = quarterTurns(center.rotation) % 2 === 1;
  const w = sideways ? height : width;
  const h = sideways ? width : height;
  return { height: h, width: w, x: center.x - w / 2, y: center.y - h / 2 };
};

export const bodyRect = (placement: Placement, spec: TileSpec): Rect =>
  centeredRect(placement, { height: spec.bodyHeightMm, width: spec.bodyWidthMm });

export const viewRect = (placement: Placement, spec: TileSpec): Rect =>
  centeredRect(placement, { height: spec.viewHeightMm, width: spec.viewWidthMm });

export const unionBounds = (rects: readonly Rect[]): Rect => {
  if (rects.length === 0) {
    return { height: 0, width: 0, x: 0, y: 0 };
  }
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  return { height: bottom - top, width: right - left, x: left, y: top };
};

export const fitImage = (
  bounds: Rect,
  image: { width: number; height: number },
  mode: "cover" | "contain",
): Rect => {
  const scales = [bounds.width / image.width, bounds.height / image.height];
  const scale = mode === "cover" ? Math.max(...scales) : Math.min(...scales);
  const width = image.width * scale;
  const height = image.height * scale;
  return {
    height,
    width,
    x: bounds.x + (bounds.width - width) / 2,
    y: bounds.y + (bounds.height - height) / 2,
  };
};

const TOUCH_GAP_MM = 1.5;
const MIN_CONTACT_MM = 5;

const overlap = ([a0, a1]: [number, number], [b0, b1]: [number, number]) =>
  Math.min(a1, b1) - Math.max(a0, b0);

export const contactSide = (a: Rect, b: Rect): { edge: Edge; from: number; to: number } | null => {
  const horizontal = overlap([a.y, a.y + a.height], [b.y, b.y + b.height]);
  const vertical = overlap([a.x, a.x + a.width], [b.x, b.x + b.width]);
  const sides: { edge: Edge; gap: number; length: number; from: number; to: number }[] = [
    {
      edge: "right",
      from: Math.max(a.y, b.y),
      gap: b.x - (a.x + a.width),
      length: horizontal,
      to: Math.min(a.y + a.height, b.y + b.height),
    },
    {
      edge: "left",
      from: Math.max(a.y, b.y),
      gap: a.x - (b.x + b.width),
      length: horizontal,
      to: Math.min(a.y + a.height, b.y + b.height),
    },
    {
      edge: "bottom",
      from: Math.max(a.x, b.x),
      gap: b.y - (a.y + a.height),
      length: vertical,
      to: Math.min(a.x + a.width, b.x + b.width),
    },
    {
      edge: "top",
      from: Math.max(a.x, b.x),
      gap: a.y - (b.y + b.height),
      length: vertical,
      to: Math.min(a.x + a.width, b.x + b.width),
    },
  ];
  const side = sides.find(
    (s) => s.gap >= -TOUCH_GAP_MM && s.gap <= TOUCH_GAP_MM && s.length >= MIN_CONTACT_MM,
  );
  return side ? { edge: side.edge, from: side.from, to: side.to } : null;
};

export const rectsOverlap = (a: Rect, b: Rect, tolerance = 0.5) =>
  overlap([a.x, a.x + a.width], [b.x, b.x + b.width]) > tolerance &&
  overlap([a.y, a.y + a.height], [b.y, b.y + b.height]) > tolerance;

const PINCH = {
  awayMm: 8,
  edgeGestureMm: 10,
  farApproachMm: 20,
  nearBorderMm: 12,
  restMm: 2,
} as const;

export type TimedVec = Vec & { at: number };

const edgesByHeading = (from: Vec, to: Vec, size: { width: number; height: number }): Edge[] => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const hits: { edge: Edge; t: number }[] = [
    { edge: "left", t: dx < 0 ? -to.x / dx : Infinity },
    { edge: "right", t: dx > 0 ? (size.width - to.x) / dx : Infinity },
    { edge: "top", t: dy < 0 ? -to.y / dy : Infinity },
    { edge: "bottom", t: dy > 0 ? (size.height - to.y) / dy : Infinity },
  ];
  return hits.toSorted((a, b) => a.t - b.t).map((hit) => hit.edge);
};

const distancesToBorder = (
  p: Vec,
  size: { width: number; height: number },
): Record<Edge, number> => ({
  bottom: size.height - p.y,
  left: p.x,
  right: size.width - p.x,
  top: p.y,
});

export const isVerticalEdge = (edge: Edge) => edge === "left" || edge === "right";

const NO_INSETS: Record<Edge, number> = { bottom: 0, left: 0, right: 0, top: 0 };

export const pinchEdge = (
  points: readonly TimedVec[],
  size: { width: number; height: number },
  hidden = NO_INSETS,
): { edge: Edge; offsetMm: number; startAt: number } | null => {
  const visible = {
    height: size.height - hidden.top - hidden.bottom,
    width: size.width - hidden.left - hidden.right,
  };
  const shown = points.map((p) => ({ x: p.x - hidden.left, y: p.y - hidden.top }));
  const last = shown.at(-1);
  const end = points.at(-1);
  if (!last || !end) {
    return null;
  }
  const reached = distancesToBorder(last, visible);
  const approached = new Set(
    EDGES.filter((candidate) => {
      const span = isVerticalEdge(candidate) ? visible.width : visible.height;
      const farthest = Math.max(...shown.map((p) => distancesToBorder(p, visible)[candidate]));
      const approach = farthest - reached[candidate];
      if (reached[candidate] <= PINCH.nearBorderMm) {
        return approach >= PINCH.awayMm;
      }
      return (
        reached[candidate] < span / 2 &&
        farthest < span - PINCH.edgeGestureMm &&
        approach >= PINCH.farApproachMm
      );
    }),
  );
  const before = shown.findLast((p) => Math.hypot(p.x - last.x, p.y - last.y) >= PINCH.awayMm);
  const edge =
    before && edgesByHeading(before, last, visible).find((heading) => approached.has(heading));
  if (!edge) {
    return null;
  }
  const distances = shown.map((p) => distancesToBorder(p, visible)[edge]);
  const farthest = Math.max(...distances);
  const approachFrom = distances.findLastIndex((d) => d >= farthest - PINCH.restMm);
  return {
    edge,
    offsetMm: isVerticalEdge(edge) ? end.y - size.height / 2 : end.x - size.width / 2,
    startAt: points[approachFrom].at,
  };
};
