type ErrorAttributes = Record<string, string | number | boolean | null>;

type Tracker = (name: string, attributes: Record<string, string | number | undefined>) => void;

type ErrorReporter = (error: Error, attributes: ErrorAttributes) => void;

let reporter: ErrorReporter | null = null;
let tracker: Tracker | null = null;

export const setErrorReporter = (next: ErrorReporter) => {
  reporter = next;
};

export const reportError = (context: string, error: unknown, attributes: ErrorAttributes = {}) => {
  console.warn(context, error);
  reporter?.(error instanceof Error ? error : new Error(String(error)), { ...attributes, context });
};

export const setTracker = (next: Tracker) => {
  tracker = next;
};

export const track: Tracker = (name, attributes) => {
  try {
    tracker?.(name, attributes);
  } catch (error) {
    console.warn("Failed to record an event", error);
  }
};
