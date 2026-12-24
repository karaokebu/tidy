export type Attributes = Record<string, string | number | boolean | null>;

type Monitor = {
  noticeError: (error: Error, attributes: Attributes) => void;
  addPageAction: (name: string, attributes: Attributes) => void;
};

let monitor: Monitor | null = null;

export const setMonitor = (next: Monitor) => {
  monitor = next;
};

export const reportError = (context: string, error: unknown, attributes: Attributes = {}) => {
  console.warn(context, error);
  monitor?.noticeError(error instanceof Error ? error : new Error(String(error)), {
    ...attributes,
    context,
  });
};

export const perSecond = (current: number, previous: number, elapsedMs: number) =>
  elapsedMs > 0 ? (Math.max(0, current - previous) * 1000) / elapsedMs : 0;

export const reportSample = (name: string, attributes: Attributes) => {
  monitor?.addPageAction(name, attributes);
};
