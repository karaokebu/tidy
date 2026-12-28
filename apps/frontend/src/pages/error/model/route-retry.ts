import { isRouteErrorResponse } from "react-router";

import { backoffMs } from "#/shared/lib/backoff.ts";

const RETRY = { limit: 6, maxMs: 30_000 };

let tried: { key: string; error: unknown; failures: number } = {
  error: null,
  failures: 0,
  key: "",
};

export const retryDelayOf = (key: string, error: unknown) => {
  if (isRouteErrorResponse(error) && error.status !== 429 && error.status < 500) {
    return null;
  }
  if (import.meta.env.SSR) {
    return backoffMs(1, RETRY.maxMs);
  }
  if (error !== tried.error) {
    tried = { error, failures: key === tried.key ? tried.failures + 1 : 1, key };
  }
  return tried.failures <= RETRY.limit ? backoffMs(tried.failures, RETRY.maxMs) : null;
};

export const retryAfter = (ms: number, retry: () => Promise<void>) => () => {
  const timer = setTimeout(() => {
    retry().catch(() => {});
  }, ms);
  return () => {
    clearTimeout(timer);
  };
};
