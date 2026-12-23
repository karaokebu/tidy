import { describe, expect, it } from "vitest";

import { EMPTY_STREAM_PLAN, nextStreamPlan } from "#/stream-plan.ts";

const spec = { bodyHeightMm: 150, bodyWidthMm: 70, viewHeightMm: 140, viewWidthMm: 60 };
const resolution = { height: 2532, width: 1170 };
const devices = new Map([
  ["a", { resolution, spec }],
  ["b", { resolution, spec }],
]);
const placements = [
  { id: "a", rotation: 0, x: 35, y: 75 },
  { id: "b", rotation: 90, x: 145, y: 35 },
] as const;

describe("nextStreamPlan", () => {
  it("lists every placed tile with its size and placement", () => {
    const plan = nextStreamPlan(EMPTY_STREAM_PLAN, { devices, now: 0, placements });
    expect(plan.layoutVersion).toBe(1);
    expect(plan.tiles).toEqual([
      { placement: placements[0], resolution, spec },
      { placement: placements[1], resolution, spec },
    ]);
  });

  it("raises the version from the previous plan", () => {
    const first = nextStreamPlan(EMPTY_STREAM_PLAN, { devices, now: 0, placements });
    const second = nextStreamPlan(first, { devices, now: 0, placements: [] });
    expect(second.layoutVersion).toBe(2);
    expect(second.tiles).toEqual([]);
  });

  it("switches on the next whole second that leaves time to reach the publisher", () => {
    expect(
      [10_000, 10_499, 10_501].map(
        (now) => nextStreamPlan(EMPTY_STREAM_PLAN, { devices, now, placements }).switchAt,
      ),
    ).toEqual([11_000, 11_000, 12_000]);
  });

  it("leaves out placements whose device is not in the roster", () => {
    const plan = nextStreamPlan(EMPTY_STREAM_PLAN, {
      devices: new Map([["a", { resolution, spec }]]),
      now: 0,
      placements,
    });
    expect(plan.tiles.map((tile) => tile.placement.id)).toEqual(["a"]);
  });
});
