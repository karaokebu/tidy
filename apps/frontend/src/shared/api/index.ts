import { hc } from "hono/client";
import { createContext } from "react-router";

import type { AppType } from "backend";

const createApiClient = (fetch: typeof globalThis.fetch) =>
  hc<AppType>("http://localhost", { fetch });

type ApiClient = ReturnType<typeof createApiClient>;

const apiContext = createContext<ApiClient>();

export { apiContext, createApiClient };
