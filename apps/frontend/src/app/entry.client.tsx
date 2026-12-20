import { startTransition, StrictMode } from "react";

import { BrowserAgent } from "@newrelic/browser-agent/loaders/browser-agent";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { z } from "zod";

const newRelic = z
  .looseObject({ applicationID: z.coerce.string(), licenseKey: z.string() })
  .safeParse(import.meta.env.NEW_RELIC_BROWSER_CONFIG);
if (newRelic.success) {
  // oxlint-disable-next-line no-new -- エージェントは生成するだけで動き始める
  new BrowserAgent({ info: newRelic.data, loader_config: newRelic.data });
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
});
