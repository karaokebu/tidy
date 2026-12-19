import { bodyRect, contactSide, type Edge, type Placement, type TileSpec } from "#/geometry.ts";

export type Neighbor = { id: string; edge: Edge; from: number; to: number };

export const neighborsOf = (
  id: string,
  placements: readonly Placement[],
  specs: ReadonlyMap<string, TileSpec>,
): Neighbor[] => {
  const self = placements.find((p) => p.id === id);
  const selfSpec = specs.get(id);
  if (!self || !selfSpec) {
    return [];
  }
  const rect = bodyRect(self, selfSpec);
  return placements.flatMap((other) => {
    const spec = specs.get(other.id);
    const contact = other.id !== id && spec ? contactSide(rect, bodyRect(other, spec)) : null;
    return contact ? [{ id: other.id, ...contact }] : [];
  });
};

export const isConnectedLayout = (
  placements: readonly Placement[],
  specs: ReadonlyMap<string, TileSpec>,
) => {
  const reached = new Set(placements.slice(0, 1).map((p) => p.id));
  const queue = [...reached];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const neighbor of neighborsOf(id, placements, specs)) {
      if (!reached.has(neighbor.id)) {
        reached.add(neighbor.id);
        queue.push(neighbor.id);
      }
    }
  }
  return reached.size === placements.length;
};
