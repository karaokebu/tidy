type Attributes = Record<string, string | number | boolean | null>;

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

export const reportSample = (name: string, attributes: Attributes) => {
  monitor?.addPageAction(name, attributes);
};
