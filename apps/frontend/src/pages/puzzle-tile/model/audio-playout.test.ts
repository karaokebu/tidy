import { describe, expect, it } from "vitest";

import { mixForPosition, planChunkStart } from "#/pages/puzzle-tile/model/audio-playout.ts";

describe("planChunkStart", () => {
  it("starts the first chunk at its own time", () => {
    expect(planChunkStart(10.5, null, 10)).toBe(10.5);
  });

  it("joins a chunk to the end of the previous one when they are close, so there is no click", () => {
    expect(planChunkStart(10.51, 10.5, 10)).toBe(10.5);
    expect(planChunkStart(10.49, 10.5, 10)).toBe(10.5);
  });

  it("jumps to the chunk's own time when the clocks have drifted too far apart", () => {
    expect(planChunkStart(10.6, 10.5, 10)).toBe(10.6);
  });

  it("skips a chunk that is already too late to play", () => {
    expect(planChunkStart(9.9, null, 10)).toBeNull();
    expect(planChunkStart(10.01, 9.99, 10)).toBeNull();
  });
});

describe("mixForPosition", () => {
  const chunk = { left: new Float32Array([0.5, -0.5]), right: new Float32Array([0.25, 0.25]) };

  it("plays only the left channel at the left edge and only the right at the right edge", () => {
    expect([...mixForPosition(chunk, 0)]).toEqual([0.5, -0.5]);
    expect([...mixForPosition(chunk, 1)]).toEqual([0.25, 0.25]);
  });

  it("blends both channels at equal power in the middle", () => {
    const [first, second] = mixForPosition(chunk, 0.5);
    expect(first).toBeCloseTo(0.75 * Math.SQRT1_2);
    expect(second).toBeCloseTo(-0.25 * Math.SQRT1_2);
  });

  it("clamps positions outside the wall and samples that would clip", () => {
    const loud = { left: new Float32Array([1]), right: new Float32Array([1]) };
    expect([...mixForPosition(loud, 0.5)]).toEqual([1]);
    expect([...mixForPosition(chunk, -3)]).toEqual([...mixForPosition(chunk, 0)]);
  });
});
