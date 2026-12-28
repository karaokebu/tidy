import { STREAM_TIMING } from "tiling-puzzle";
import { describe, expect, it } from "vitest";

import { insertPending, PLAYOUT, selectShown, takeDecodable } from "#/shared/lib/moq/playout.ts";

import type { StreamFrame } from "#/shared/lib/moq/stream-frame.ts";

type Arrival = { frame: StreamFrame; at: number };

const setup = { codec: "avc1.42e02a", codedHeight: 1280, codedWidth: 720 };
const frameAt = (capturedAt: number): StreamFrame => ({
  capturedAt,
  data: new Uint8Array(),
  layoutVersion: 1,
  setup: capturedAt % 1000 === 0 ? setup : null,
});
const capturedBetween = (from: number, to: number) =>
  Array.from({ length: (to - from) / 50 }, (_, i) => from + i * 50);
const arriving = (times: readonly number[], delay: (capturedAt: number) => number): Arrival[] =>
  times.map((t) => ({ at: t + delay(t), frame: frameAt(t) }));

const play = (arrivals: readonly Arrival[], until: number) => {
  let pending: StreamFrame[] = [];
  const decoded: number[] = [];
  let submittedUntil = -Infinity;
  let waitingForKey = true;
  const submitted: number[] = [];
  const shown = new Map<number, number | null>();
  const queue = arrivals.toSorted((a, b) => a.at - b.at);
  for (let now = 0; now <= until; now += 10) {
    const playoutTime = now - STREAM_TIMING.playoutDelayMs;
    for (const { frame } of queue.filter(({ at }) => at > now - 10 && at <= now)) {
      const inserted = insertPending(pending, frame, { submittedUntil });
      ({ pending } = inserted);
      waitingForKey ||= inserted.broken;
    }
    const taken = takeDecodable(pending, {
      playoutTime,
      room: PLAYOUT.maxDecoded - decoded.length,
      waitingForKey,
    });
    ({ pending, waitingForKey } = taken);
    for (const frame of taken.submit) {
      submittedUntil = frame.capturedAt;
      submitted.push(frame.capturedAt);
      decoded.push(frame.capturedAt);
    }
    const selected = selectShown(decoded, playoutTime);
    decoded.splice(0, selected.stale);
    shown.set(now, selected.shown ? (decoded[0] ?? null) : null);
  }
  return { shown, submitted };
};

describe("playout", () => {
  it("shows each frame at capturedAt + playoutDelayMs", () => {
    const { shown } = play(
      arriving(capturedBetween(1000, 3000), () => 30),
      4000,
    );
    expect(shown.get(1240)).toBeNull();
    expect(shown.get(1250)).toBe(1000);
    expect(shown.get(1290)).toBe(1000);
    expect(shown.get(1300)).toBe(1050);
    expect(shown.get(1670)).toBe(1400);
  });

  it("keeps the same timing when frames arrive in bursts", () => {
    const times = capturedBetween(1000, 4000);
    const steady = play(
      arriving(times, () => 30),
      5000,
    );
    const bursty = play(
      arriving(times, (t) => Math.ceil((t + 1) / 100) * 100 + 40 - t),
      5000,
    );
    expect(bursty.shown).toEqual(steady.shown);
  });

  it("puts a late frame of the previous group in order", () => {
    const arrivals = arriving(capturedBetween(1000, 2100), (t) => (t === 1950 ? 140 : 30));
    expect(play(arrivals, 4500).submitted).toEqual(capturedBetween(1000, 2100));
  });

  it("drops a frame older than one already submitted", () => {
    const arrivals = [
      ...arriving(capturedBetween(1000, 2100), () => 30),
      { at: 1240, frame: frameAt(1025) },
    ];
    expect(play(arrivals, 4500).submitted).not.toContain(1025);
    expect(insertPending([], frameAt(1025), { submittedUntil: 1050 })).toEqual({
      broken: false,
      dropped: 1,
      pending: [],
    });
  });

  it("keeps playing when the last frame of a group arrives after the next group started", () => {
    const { shown, submitted } = play(
      arriving(capturedBetween(1000, 3000), (t) => (t === 1950 ? 400 : 30)),
      3500,
    );
    expect(submitted).not.toContain(1950);
    expect(shown.get(2550)).toBe(2300);
  });

  it("decodes a frame that arrives after its playout time and catches up before the next keyframe", () => {
    const { shown, submitted } = play(
      arriving(capturedBetween(1000, 2000), (t) => (t >= 1300 ? Math.max(1900 - t, 30) : 30)),
      2200,
    );
    expect(submitted).toEqual(capturedBetween(1000, 2000));
    expect(shown.get(1890)).toBe(1250);
    expect(shown.get(1950)).toBe(1700);
  });

  it("keeps showing every frame when all of them arrive after their playout time", () => {
    const { shown } = play(
      arriving(capturedBetween(1000, 3000), () => 400),
      3500,
    );
    expect(shown.get(1400)).toBe(1000);
    expect(shown.get(1650)).toBe(1250);
    expect(shown.get(2850)).toBe(2450);
  });

  it("starts from a keyframe older than the playout time when joining in the middle of a group", () => {
    const joinedAt = 1700;
    const { shown } = play(
      arriving(capturedBetween(1000, 2000), (t) => Math.max(joinedAt, t + 30) - t),
      2000,
    );
    expect(shown.get(joinedAt - 10)).toBeNull();
    expect(shown.get(joinedAt + 50)).toBe(1500);
  });

  it("skips to a keyframe that is already due instead of decoding what comes before it", () => {
    const taken = takeDecodable(
      capturedBetween(1500, 2400).map((t) => frameAt(t)),
      { playoutTime: 2100, room: 2, waitingForKey: false },
    );
    expect(taken.submit.map((f) => f.capturedAt)).toEqual([2000, 2050]);
  });

  it("waits for a keyframe after the buffer overflowed", () => {
    const pending = Array.from({ length: PLAYOUT.maxPending }, (_, i) => frameAt(1000 + i));
    expect(insertPending(pending, frameAt(5000), { submittedUntil: -Infinity })).toMatchObject({
      broken: true,
      dropped: 1,
    });
  });

  it("starts decoding from the newest keyframe while waiting for one", () => {
    const pending = capturedBetween(500, 2100).map((t) => frameAt(t));
    const taken = takeDecodable(pending, {
      playoutTime: 2000,
      room: PLAYOUT.maxDecoded,
      waitingForKey: true,
    });
    expect(taken.submit.map((f) => f.capturedAt)).toEqual([2000, 2050]);
    expect(taken.waitingForKey).toBe(false);

    const withoutKey = takeDecodable(
      capturedBetween(1050, 1500).map((t) => frameAt(t)),
      {
        playoutTime: 1300,
        room: PLAYOUT.maxDecoded,
        waitingForKey: true,
      },
    );
    expect(withoutKey.submit).toEqual([]);
    expect(withoutKey.pending.map((f) => f.capturedAt)).toEqual([1450]);
    expect(withoutKey.waitingForKey).toBe(true);
  });

  it("picks the same frame on separate buffers given the same frames and time", () => {
    const times = capturedBetween(1000, 6000);
    const [first, ...others] = [0, 1, 2].map(
      (seed) =>
        play(
          arriving(times, (t) => ((t * 7 + seed * 101) % 120) + 20),
          7000,
        ).shown,
    );
    for (const shown of others) {
      expect(shown).toEqual(first);
    }
    expect(first.get(5000)).toBe(4750);
  });
});
