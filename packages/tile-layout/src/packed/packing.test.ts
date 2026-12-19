import { describe, expect, it } from "vitest";

import { packRects, type Packing } from "#/packed/packing.ts";

import type { Size } from "tiling-puzzle";

type Box = { bottom: number; left: number; right: number; top: number };

const seeded = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
    return state / 2 ** 32;
  };
};

const randomSizes = (count: number, maxSide: number, random: () => number): Size[] =>
  Array.from({ length: count }, () => ({
    height: 1 + Math.floor(random() * maxSide),
    width: 1 + Math.floor(random() * maxSide),
  }));

const minSide = (sizes: readonly Size[]) =>
  Math.min(...sizes.flatMap((size) => [size.width, size.height]));

const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.bottom < b.top && b.bottom < a.top;

const touch = (a: Box, b: Box, minContact: number) =>
  ((a.right === b.left || b.right === a.left) &&
    Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) >= minContact) ||
  ((a.top === b.bottom || b.top === a.bottom) &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) >= minContact);

const isConnected = (boxes: readonly Box[], minContact: number) => {
  const reached = new Set([0]);
  const queue = [0];
  for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
    for (const [j, box] of boxes.entries()) {
      if (!reached.has(j) && touch(boxes[i], box, minContact)) {
        reached.add(j);
        queue.push(j);
      }
    }
  }
  return reached.size === boxes.length;
};

const boxesOf = (sizes: readonly Size[], packing: Packing): Box[] =>
  packing.rects.map(({ rotation, x, y }, i) => ({
    bottom: y,
    left: x,
    right: x + (rotation === 90 ? sizes[i].height : sizes[i].width),
    top: y + (rotation === 90 ? sizes[i].width : sizes[i].height),
  }));

const expectValid = (sizes: readonly Size[], packing: Packing) => {
  const boxes = boxesOf(sizes, packing);
  expect(boxes).toHaveLength(sizes.length);
  expect(boxes.every((box) => Number.isInteger(box.left) && Number.isInteger(box.bottom))).toBe(
    true,
  );
  expect(Math.min(...boxes.map((box) => box.left))).toBe(0);
  expect(Math.min(...boxes.map((box) => box.bottom))).toBe(0);
  expect(Math.max(...boxes.map((box) => box.right))).toBe(packing.width);
  expect(Math.max(...boxes.map((box) => box.top))).toBe(packing.height);
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      expect(overlap(a, b)).toBe(false);
    }
  }
  expect(isConnected(boxes, minSide(sizes))).toBe(true);
};

const searchWholeGrid = (sizes: readonly Size[]) => {
  const minContact = minSide(sizes);
  for (let side = 1; ; side++) {
    let area = Infinity;
    const boxes: Box[] = [];
    const place = (index: number) => {
      if (index === sizes.length) {
        if (isConnected(boxes, minContact)) {
          const width =
            Math.max(...boxes.map((box) => box.right)) - Math.min(...boxes.map((box) => box.left));
          const height =
            Math.max(...boxes.map((box) => box.top)) - Math.min(...boxes.map((box) => box.bottom));
          area = Math.min(area, width * height);
        }
        return;
      }
      const { height, width } = sizes[index];
      for (const [w, h] of width === height
        ? [[width, height]]
        : [
            [width, height],
            [height, width],
          ]) {
        for (let left = 0; left + w <= side; left++) {
          for (let bottom = 0; bottom + h <= side; bottom++) {
            const box = { bottom, left, right: left + w, top: bottom + h };
            if (boxes.every((other) => !overlap(other, box))) {
              boxes.push(box);
              place(index + 1);
              boxes.pop();
            }
          }
        }
      }
    };
    place(0);
    if (area < Infinity) {
      return { area, side };
    }
  }
};

const standard: Size = { height: 153, width: 72 };
const large: Size = { height: 164, width: 79 };
const mini: Size = { height: 196, width: 133 };
const tablet: Size = { height: 250, width: 180 };

const sideOf = (packing: Packing) => Math.max(packing.width, packing.height);

describe("packRects", () => {
  it("returns nothing for no rectangles", () => {
    expect(packRects([])).toEqual({ height: 0, rects: [], width: 0 });
  });

  it("places a single rectangle at the origin", () => {
    const sizes = [{ height: 5, width: 3 }];
    const packing = packRects(sizes);
    expectValid(sizes, packing);
    expect([packing.width, packing.height].toSorted((a, b) => a - b)).toEqual([3, 5]);
  });

  it("fills a square exactly when the rectangles allow it", () => {
    const sizes = [
      { height: 2, width: 4 },
      { height: 4, width: 2 },
    ];
    const packing = packRects(sizes);
    expectValid(sizes, packing);
    expect(packing).toMatchObject({ height: 4, width: 4 });
  });

  it("does not count corner contact or contact shorter than the shortest side", () => {
    const sizes = [
      { height: 2, width: 2 },
      { height: 2, width: 2 },
      { height: 2, width: 2 },
    ];
    const packing = packRects(sizes);
    expectValid(sizes, packing);
    expect(packing).toMatchObject({ height: 4, width: 4 });
    const boxes = boxesOf(sizes, packing);
    expect(boxes.every((box) => box.left % 2 === 0 && box.bottom % 2 === 0)).toBe(true);
  });

  it("prefers the smaller area among layouts with the same longest side", () => {
    const sizes = [
      { height: 1, width: 4 },
      { height: 1, width: 1 },
    ];
    const packing = packRects(sizes);
    expectValid(sizes, packing);
    expect([packing.width, packing.height].toSorted((a, b) => a - b)).toEqual([2, 4]);
  });

  it.each([
    { cases: 40, count: 2, maxSide: 5 },
    { cases: 40, count: 3, maxSide: 4 },
  ])("matches a search over the whole grid for $count rectangles", ({ cases, count, maxSide }) => {
    const random = seeded(count);
    for (let i = 0; i < cases; i++) {
      const sizes = randomSizes(count, maxSide, random);
      const packing = packRects(sizes);
      expectValid(sizes, packing);
      expect({
        area: packing.width * packing.height,
        side: Math.max(packing.width, packing.height),
      }).toEqual(searchWholeGrid(sizes));
    }
  });

  it.each([
    { expected: 216, name: "3 phones", sizes: [standard, standard, standard] },
    { expected: 236, name: "4 mixed phones", sizes: [standard, standard, large, large] },
    { expected: 322, name: "3 phones and a tablet", sizes: [standard, standard, standard, tablet] },
    {
      expected: 340,
      name: "3 phones and 2 tablets",
      sizes: [standard, standard, large, mini, tablet],
    },
  ])("finds the smallest square for $name", ({ expected, sizes }) => {
    const packing = packRects(sizes);
    expectValid(sizes, packing);
    expect(sideOf(packing)).toBe(expected);
  });

  it("packs ten mixed devices tighter than shelves can", () => {
    const sizes = [
      ...Array.from({ length: 4 }, () => standard),
      large,
      large,
      mini,
      mini,
      tablet,
      tablet,
    ];
    const packing = packRects(sizes);
    expectValid(sizes, packing);
    expect(sideOf(packing)).toBeLessThanOrEqual(482);
  });

  it("stays valid when ten different sizes have to share classes", () => {
    const random = seeded(1);
    for (let i = 0; i < 20; i++) {
      const sizes = randomSizes(10, 240, random).map(({ height, width }) => ({
        height: height + 60,
        width: width + 60,
      }));
      expectValid(sizes, packRects(sizes));
    }
  });

  it("places landscape and square rectangles in the orientation it reports", () => {
    const sizes = [
      { height: 72, width: 153 },
      { height: 100, width: 100 },
      { height: 153, width: 72 },
    ];
    expectValid(sizes, packRects(sizes));
  });
});
