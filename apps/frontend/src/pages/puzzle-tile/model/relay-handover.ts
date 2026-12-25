export const RELAY_HANDOVER = {
  idleMs: 1000,
  minBytes: 11 * 1024 * 1024,
  rememberedFrames: 600,
  retryMs: 2000,
  spreadBytes: 1024 * 1024,
} as const;

export const handoverBytes = (userAgent: string, random: number): number =>
  userAgent.includes("AppleWebKit/") && !/(?:Chrome|Chromium|Edg|OPR)\//.test(userAgent)
    ? RELAY_HANDOVER.minBytes + random * RELAY_HANDOVER.spreadBytes
    : Infinity;

export const firstArrival = (seen: Set<number>, capturedAt: number): boolean => {
  if (seen.has(capturedAt)) {
    return false;
  }
  seen.add(capturedAt);
  if (seen.size > RELAY_HANDOVER.rememberedFrames) {
    seen.delete(seen.values().next().value ?? capturedAt);
  }
  return true;
};

type LinkProgress = { bytes: number; latest: number; lastArrival: number };

export const handoverAction = ({
  active,
  candidate,
  threshold,
  now,
}: {
  active: LinkProgress;
  candidate: (LinkProgress & { overlapped: boolean }) | null;
  threshold: number;
  now: number;
}): "open" | "switch" | null => {
  if (!candidate) {
    return active.bytes >= threshold ? "open" : null;
  }
  const caughtUp = candidate.latest >= active.latest;
  const activeIdle = now - active.lastArrival >= RELAY_HANDOVER.idleMs;
  return caughtUp && (candidate.overlapped || activeIdle) ? "switch" : null;
};
