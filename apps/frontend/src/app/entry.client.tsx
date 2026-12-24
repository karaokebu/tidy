import { startTransition, StrictMode } from "react";

import { BrowserAgent } from "@newrelic/browser-agent/loaders/browser-agent";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { z } from "zod";

import { reportError, setErrorReporter } from "#/shared/lib/monitoring.ts";

const newRelic = z
  .looseObject({
    info: z.looseObject({ applicationID: z.coerce.string(), licenseKey: z.string() }),
  })
  .safeParse(import.meta.env.NEW_RELIC_BROWSER_CONFIG);
if (newRelic.success) {
  const agent = new BrowserAgent(newRelic.data);
  setErrorReporter((error, attributes) => {
    agent.noticeError(error, attributes);
  });
}

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
    {
      onRecoverableError: (error) => {
        if (
          error instanceof DOMException &&
          (error.name === "AbortError" ||
            /Document hidden|Viewport size changed/.test(error.message))
        ) {
          return;
        }
        reportError("React recovered from an error", error);
      },
    },
  );
});
