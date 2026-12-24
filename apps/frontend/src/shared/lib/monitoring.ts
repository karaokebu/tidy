type ErrorAttributes = Record<string, string | number | boolean | null>;

type ErrorReporter = (error: Error, attributes: ErrorAttributes) => void;

let reporter: ErrorReporter | null = null;

export const setErrorReporter = (next: ErrorReporter) => {
  reporter = next;
};

export const reportError = (context: string, error: unknown, attributes: ErrorAttributes = {}) => {
  console.warn(context, error);
  reporter?.(error instanceof Error ? error : new Error(String(error)), { ...attributes, context });
};
