import type { Size } from "tiling-puzzle";

type PackedRect = { rotation: 0 | 90; x: number; y: number };

export type Packing = { height: number; rects: PackedRect[]; width: number };

const isBetter = (a: Size, b: Size) => {
  const sideA = Math.max(a.width, a.height);
  const sideB = Math.max(b.width, b.height);
  return sideA < sideB || (sideA === sideB && a.width * a.height < b.width * b.height);
};

const shelfPack = (
  oriented: readonly Size[],
  turned: readonly boolean[],
  limit: number,
): Packing => {
  const rects = oriented.map((): PackedRect => ({ rotation: 0, x: 0, y: 0 }));
  const shelf = { height: 0, x: 0, y: 0 };
  let width = 0;
  for (const i of [...oriented.keys()].toSorted(
    (a, b) => oriented[b].height - oriented[a].height,
  )) {
    if (shelf.x > 0 && shelf.x + oriented[i].width > limit) {
      shelf.y += shelf.height;
      shelf.x = 0;
    }
    if (shelf.x === 0) {
      shelf.height = oriented[i].height;
    }
    rects[i] = { rotation: turned[i] ? 90 : 0, x: shelf.x, y: shelf.y };
    shelf.x += oriented[i].width;
    width = Math.max(width, shelf.x);
  }
  return { height: shelf.y + shelf.height, rects, width };
};

const greedyPacking = (sizes: readonly Size[]): Packing =>
  [true, false]
    .flatMap((landscape) => {
      const turned = sizes.map(
        (size) => size.width !== size.height && size.width < size.height === landscape,
      );
      const oriented = sizes.map((size, i) =>
        turned[i] ? { height: size.width, width: size.height } : size,
      );
      const widths = oriented.toSorted((a, b) => b.height - a.height).map((size) => size.width);
      return widths.flatMap((_, from) =>
        widths.slice(from).map((__, length) =>
          shelfPack(
            oriented,
            turned,
            widths.slice(from, from + length + 1).reduce((sum, width) => sum + width, 0),
          ),
        ),
      );
    })
    .toSorted((a, b) => Number(isBetter(b, a)) - Number(isBetter(a, b)))[0];

type SizeClass = { long: number; members: number[]; short: number };

const MAX_STATES = 144;

const closestPair = (classes: readonly SizeClass[]) =>
  classes
    .flatMap((a, i) =>
      classes.slice(i + 1).map((b) => {
        const long = Math.max(a.long, b.long);
        const short = Math.max(a.short, b.short);
        const addedArea =
          a.members.length * (long * short - a.long * a.short) +
          b.members.length * (long * short - b.long * b.short);
        return {
          addedArea,
          merged: { long, members: [...a.members, ...b.members], short },
          pair: [a, b],
        };
      }),
    )
    .toSorted((p, q) => p.addedArea - q.addedArea)[0];

const classify = (sizes: readonly Size[]): SizeClass[] => {
  const classes = sizes.map(({ height, width }, i): SizeClass => ({
    long: Math.max(height, width),
    members: [i],
    short: Math.min(height, width),
  }));
  while (classes.length > 1) {
    const { addedArea, merged, pair } = closestPair(classes);
    let states = 1;
    for (const { members } of classes) {
      states *= members.length + 1;
    }
    if (addedArea > 0 && states <= MAX_STATES) {
      break;
    }
    for (const merging of pair) {
      classes.splice(classes.indexOf(merging), 1);
    }
    classes.push(merged);
  }
  return classes;
};

type Plan =
  | { classIndex: number; kind: "device" }
  | { kind: "row"; left: Plan; right: Plan; alignTop: boolean }
  | { kind: "transposed"; plan: Plan };

type Block = Size & {
  bottomLeft: boolean;
  bottomRight: boolean;
  plan: Plan;
  topLeft: boolean;
  topRight: boolean;
};

const transposeBlock = (block: Block): Block => ({
  ...block,
  bottomRight: block.topLeft,
  height: block.width,
  plan: { kind: "transposed", plan: block.plan },
  topLeft: block.bottomRight,
  width: block.height,
});

const joinBlocks = (left: Block, right: Block, alignTop: boolean): Block => {
  const height = Math.max(left.height, right.height);
  const leftSpans = left.height === height;
  const rightSpans = right.height === height;
  return {
    bottomLeft: left.bottomLeft && (leftSpans || !alignTop),
    bottomRight: right.bottomRight && (rightSpans || !alignTop),
    height,
    plan: { alignTop, kind: "row", left: left.plan, right: right.plan },
    topLeft: left.topLeft && (leftSpans || alignTop),
    topRight: right.topRight && (rightSpans || alignTop),
    width: left.width + right.width,
  };
};

const covers = (a: Block, b: Block) =>
  a.width <= b.width &&
  a.height <= b.height &&
  (a.bottomLeft || !b.bottomLeft) &&
  (a.bottomRight || !b.bottomRight) &&
  (a.topLeft || !b.topLeft) &&
  (a.topRight || !b.topRight);

const keepBlock = (kept: readonly Block[], block: Block) =>
  kept.some((other) => covers(other, block))
    ? kept
    : [...kept.filter((other) => !covers(block, other)), block];

const joinsOf = (left: Block, right: Block, maxSide: number): Block[] =>
  left.width + right.width > maxSide
    ? []
    : [
        ...(left.bottomRight && right.bottomLeft ? [joinBlocks(left, right, false)] : []),
        ...(left.topRight && right.topLeft ? [joinBlocks(left, right, true)] : []),
      ];

const blocksOfAll = (classes: readonly SizeClass[], maxSide: number): readonly Block[] => {
  let states: number[][] = [[]];
  for (const { members } of classes) {
    states = states.flatMap((counts) =>
      Array.from({ length: members.length + 1 }, (_, count) => [...counts, count]),
    );
  }
  const blocks = new Map<string, readonly Block[]>();
  let kept: readonly Block[] = [];
  for (const [state, counts] of states.entries()) {
    kept = [];
    if (counts.reduce((sum, count) => sum + count, 0) === 1) {
      const classIndex = counts.indexOf(1);
      const device: Block = {
        bottomLeft: true,
        bottomRight: true,
        height: classes[classIndex].long,
        plan: { classIndex, kind: "device" },
        topLeft: true,
        topRight: true,
        width: classes[classIndex].short,
      };
      kept = keepBlock([device], transposeBlock(device));
    }
    for (const part of states.slice(1, state)) {
      const rights = blocks.get(counts.map((count, i) => count - part[i]).join(",")) ?? [];
      const lefts = rights.length > 0 ? (blocks.get(part.join(",")) ?? []) : [];
      for (const block of lefts.flatMap((left) =>
        rights.flatMap((right) => joinsOf(left, right, maxSide)),
      )) {
        kept = keepBlock(keepBlock(kept, block), transposeBlock(block));
      }
    }
    blocks.set(counts.join(","), kept);
  }
  return kept;
};

type Cell = Size & { index: number; x: number; y: number };

type Arrangement = Size & { cells: Cell[] };

const arrange = (plan: Plan, sizes: readonly Size[], waiting: readonly number[][]): Arrangement => {
  if (plan.kind === "device") {
    const index = waiting[plan.classIndex].pop() ?? 0;
    const height = Math.max(sizes[index].height, sizes[index].width);
    const width = Math.min(sizes[index].height, sizes[index].width);
    return { cells: [{ height, index, width, x: 0, y: 0 }], height, width };
  }
  if (plan.kind === "transposed") {
    const { cells, height, width } = arrange(plan.plan, sizes, waiting);
    return {
      cells: cells.map((cell) => ({
        height: cell.width,
        index: cell.index,
        width: cell.height,
        x: cell.y,
        y: cell.x,
      })),
      height: width,
      width: height,
    };
  }
  const left = arrange(plan.left, sizes, waiting);
  const right = arrange(plan.right, sizes, waiting);
  const height = Math.max(left.height, right.height);
  const shift = (block: Arrangement, offset: number) =>
    block.cells.map((cell): Cell => ({
      height: cell.height,
      index: cell.index,
      width: cell.width,
      x: cell.x + offset,
      y: cell.y + (plan.alignTop ? height - block.height : 0),
    }));
  return {
    cells: [...shift(left, 0), ...shift(right, left.width)],
    height,
    width: left.width + right.width,
  };
};

const isConnected = (cells: readonly Cell[], minContact: number) => {
  const reached = new Set(cells.slice(0, 1));
  for (const a of reached) {
    for (const b of cells) {
      const sharedX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const sharedY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      if (Math.min(sharedX, sharedY) === 0 && Math.max(sharedX, sharedY) >= minContact) {
        reached.add(b);
      }
    }
  }
  return reached.size === cells.length;
};

export const packRects = (sizes: readonly Size[]): Packing => {
  if (sizes.length === 0) {
    return { height: 0, rects: [], width: 0 };
  }
  const minContact = Math.min(...sizes.flatMap((size) => [size.width, size.height]));
  const classes = classify(sizes);
  const limit = greedyPacking(
    classes.flatMap(({ long, members, short }) =>
      members.map(() => ({ height: long, width: short })),
    ),
  );
  const packings = blocksOfAll(classes, Math.max(limit.width, limit.height)).flatMap(
    ({ plan }): Packing[] => {
      const { cells, height, width } = arrange(
        plan,
        sizes,
        classes.map(({ members }) => members.toReversed()),
      );
      const rects = cells
        .toSorted((a, b) => a.index - b.index)
        .map((cell): PackedRect => ({
          rotation: cell.width === sizes[cell.index].width ? 0 : 90,
          x: cell.x,
          y: cell.y,
        }));
      return isConnected(cells, minContact) ? [{ height, rects, width }] : [];
    },
  );
  let best = greedyPacking(sizes);
  for (const packing of packings) {
    if (isBetter(packing, best)) {
      best = packing;
    }
  }
  return best;
};
