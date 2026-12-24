export type DebugRow = { label: string; value: string };

export const ms = (value: number | null) => (value === null ? "–" : `${Math.round(value)}ms`);

export const perSecond = (current: number, previous: number, elapsedMs: number) =>
  elapsedMs > 0 ? (Math.max(0, current - previous) * 1000) / elapsedMs : 0;
