import type { StreamFrame } from "#/shared/lib/moq/stream-frame.ts";

export const PLAYOUT = { decodeLeadMs: 100, maxDecoded: 6, maxPending: 240 } as const;

export const insertPending = (
  pending: readonly StreamFrame[],
  frame: StreamFrame,
  { submittedUntil }: { submittedUntil: number },
): { pending: StreamFrame[]; dropped: number; broken: boolean } => {
  if (frame.capturedAt <= submittedUntil) {
    return { broken: false, dropped: 1, pending: [...pending] };
  }
  const index = pending.findLastIndex((p) => p.capturedAt <= frame.capturedAt);
  if (index !== -1 && pending[index]?.capturedAt === frame.capturedAt) {
    return { broken: false, dropped: 0, pending: [...pending] };
  }
  const inserted = [...pending.slice(0, index + 1), frame, ...pending.slice(index + 1)];
  const overflow = Math.max(0, inserted.length - PLAYOUT.maxPending);
  return { broken: overflow > 0, dropped: overflow, pending: inserted.slice(overflow) };
};

export const takeDecodable = (
  pending: readonly StreamFrame[],
  {
    playoutTime,
    waitingForKey,
    room,
  }: { playoutTime: number; waitingForKey: boolean; room: number },
): { submit: StreamFrame[]; pending: StreamFrame[]; waitingForKey: boolean } => {
  const due = pending.findLastIndex((p) => p.capturedAt <= playoutTime + PLAYOUT.decodeLeadMs) + 1;
  const joinable = waitingForKey ? playoutTime + PLAYOUT.decodeLeadMs : playoutTime;
  const keyIndex = pending.findLastIndex((p) => p.setup && p.capturedAt <= joinable);
  if (waitingForKey && keyIndex === -1) {
    return { pending: pending.slice(due), submit: [], waitingForKey };
  }
  const start = Math.max(0, keyIndex);
  const end = Math.min(due, start + Math.max(0, room));
  return {
    pending: pending.slice(end),
    submit: pending.slice(start, end),
    waitingForKey: waitingForKey && end === start,
  };
};

export const selectShown = (
  timestamps: readonly number[],
  playoutTime: number,
): { stale: number; shown: boolean } => {
  const next = timestamps.findLastIndex((t, i) => i > 0 && t <= playoutTime);
  const stale = Math.max(0, next);
  return { shown: stale < timestamps.length && timestamps[stale] <= playoutTime, stale };
};
