export const backoffMs = (failures: number, maxMs: number) =>
  Math.min(500 * 2 ** Math.max(failures, 1), maxMs);
