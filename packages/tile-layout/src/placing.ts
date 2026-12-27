import {
  bodyRect,
  contactSide,
  EDGES,
  fitImage,
  oppositeEdge,
  rectsOverlap,
  rotateVec,
  ROTATIONS,
  unionBounds,
  viewRect,
  worldEdge,
  type Edge,
  type Placement,
  type Rect,
  type TileSpec,
} from "tiling-puzzle";

export type LayoutTile = { id: string; spec: TileSpec };

export type ArrangeOptions = { mediaAspect: number; random: () => number };

export type Placed = { placement: Placement; rect: Rect; view: Rect };

export type Placing = {
  random: () => number;
  choices?: number;
  cost?: (candidate: Placed, placed: readonly Placed[]) => number;
};

const MIN_CONTACT_RATIO = 0.4;
const ATTEMPTS_PER_TILE = 400;
const TOP_CLEARANCE = { maxMm: 50, ofShortSide: 0.75 };

export const placedOf = (placement: Placement, spec: TileSpec): Placed => ({
  placement,
  rect: bodyRect(placement, spec),
  view: viewRect(placement, spec),
});

export const placedFrom = (
  placements: readonly Placement[],
  specs: ReadonlyMap<string, TileSpec>,
): Placed[] =>
  placements.flatMap((placement) => {
    const spec = specs.get(placement.id);
    return spec ? [placedOf(placement, spec)] : [];
  });

export const normalize = (placed: readonly Placed[]): Placement[] => {
  const bounds = unionBounds(placed.map((p) => p.rect));
  return placed.map(({ placement: { id, rotation, x, y } }) => ({
    id,
    rotation,
    x: x - Math.floor(bounds.x),
    y: y - Math.floor(bounds.y),
  }));
};

const pick = <T>(items: readonly T[], random: () => number): T =>
  items[Math.min(items.length - 1, Math.floor(random() * items.length))];

const attachCenter = (
  anchor: Rect,
  { edge, size, slide }: { edge: Edge; size: { width: number; height: number }; slide: number },
) => {
  const along = edge === "left" || edge === "right" ? "y" : "x";
  const anchorLength = along === "y" ? anchor.height : anchor.width;
  const ownLength = along === "y" ? size.height : size.width;
  const contact = Math.min(anchorLength, ownLength) * MIN_CONTACT_RATIO;
  const range = (anchorLength + ownLength) / 2 - contact;
  const offset = (slide * 2 - 1) * range;
  const cx = anchor.x + anchor.width / 2;
  const cy = anchor.y + anchor.height / 2;
  return {
    bottom: { x: cx + offset, y: anchor.y + anchor.height + size.height / 2 },
    left: { x: anchor.x - size.width / 2, y: cy + offset },
    right: { x: anchor.x + anchor.width + size.width / 2, y: cy + offset },
    top: { x: cx + offset, y: anchor.y - size.height / 2 },
  }[edge];
};

const topCenter = ({ placement: { rotation }, rect }: Placed) => {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  return {
    bottom: { x: cx, y: rect.y + rect.height },
    left: { x: rect.x, y: cy },
    right: { x: rect.x + rect.width, y: cy },
    top: { x: cx, y: rect.y },
  }[worldEdge("top", rotation)];
};

export const topsMeet = (a: Placed, b: Placed) => {
  const topA = topCenter(a);
  const topB = topCenter(b);
  const contact = contactSide(a.rect, b.rect);
  const facing =
    contact !== null &&
    worldEdge("top", a.placement.rotation) === contact.edge &&
    worldEdge("top", b.placement.rotation) === oppositeEdge(contact.edge);
  const shortSide = Math.min(a.rect.width, a.rect.height, b.rect.width, b.rect.height);
  const clearance = Math.min(TOP_CLEARANCE.maxMm, shortSide * TOP_CLEARANCE.ofShortSide);
  return facing || Math.hypot(topA.x - topB.x, topA.y - topB.y) < clearance;
};

export const placeTiles = (
  fixed: readonly Placed[],
  tiles: readonly LayoutTile[],
  { random, choices = 1, cost = () => 0 }: Placing,
): Placement[] => {
  const placed = [...fixed];
  for (const tile of tiles) {
    const candidates: { candidate: Placed; cost: number }[] = [];
    for (let attempt = 0; attempt < ATTEMPTS_PER_TILE && candidates.length < choices; attempt++) {
      const rotation = pick(ROTATIONS, random);
      const probe: Placement = { id: tile.id, rotation, x: 0, y: 0 };
      const size = bodyRect(probe, tile.spec);
      const anchor = placed.length > 0 ? pick(placed, random) : null;
      const center = anchor
        ? attachCenter(anchor.rect, { edge: pick(EDGES, random), size, slide: random() })
        : { x: 0, y: 0 };
      const candidate = placedOf(
        { ...probe, x: Math.round(center.x), y: Math.round(center.y) },
        tile.spec,
      );
      if (
        placed.every(
          (other) => !rectsOverlap(other.rect, candidate.rect) && !topsMeet(other, candidate),
        )
      ) {
        candidates.push({ candidate, cost: cost(candidate, placed) });
      }
    }
    const best = candidates.toSorted((a, b) => a.cost - b.cost).at(0);
    if (!best) {
      throw new Error("failed to place every tile");
    }
    placed.push(best.candidate);
  }
  return normalize(placed);
};

const mediaCoverArea = (placed: readonly Placed[], mediaAspect: number) => {
  const cover = fitImage(
    unionBounds(placed.map((p) => p.view)),
    { height: 1, width: mediaAspect },
    "cover",
  );
  return cover.width * cover.height;
};

export const turnToMedia = (
  upright: Placement[],
  specs: ReadonlyMap<string, TileSpec>,
  mediaAspect: number,
): Placement[] => {
  const turned = normalize(
    placedFrom(
      upright.map(({ id, rotation, x, y }) => ({
        id,
        rotation: ROTATIONS[(ROTATIONS.indexOf(rotation) + 1) % ROTATIONS.length],
        ...rotateVec({ x, y }, 90),
      })),
      specs,
    ),
  );
  return mediaCoverArea(placedFrom(turned, specs), mediaAspect) <
    mediaCoverArea(placedFrom(upright, specs), mediaAspect)
    ? turned
    : upright;
};
