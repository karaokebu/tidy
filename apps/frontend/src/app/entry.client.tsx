import { startTransition, StrictMode } from "react";

import { BrowserAgent } from "@newrelic/browser-agent/loaders/browser-agent";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { z } from "zod";

import { captureSource } from "#/entities/puzzle/index.ts";
import { reportError, setErrorReporter, setTracker } from "#/shared/lib/monitoring.ts";

const newRelic = z
  .looseObject({
    info: z.looseObject({ applicationID: z.coerce.string(), licenseKey: z.string() }),
    init: z.looseObject({}).default({}),
  })
  .safeParse(import.meta.env.NEW_RELIC_BROWSER_CONFIG);
if (newRelic.success) {
  try {
    const obfuscate = [
      { regex: /\/puzzles\/\d{4}(?!\d)/g, replacement: "/puzzles/:roomId" },
      {
        eventFilter: ["PageAction"],
        regex: /^https?:\/\/(?<host>[^/?#]+).*$/,
        replacement: "$<host>",
      },
    ];
    const agent = new BrowserAgent({
      ...newRelic.data,
      init: {
        ...newRelic.data.init,
        generic_events: { enabled: true },
        obfuscate,
        page_action: { enabled: true },
      },
    });
    setErrorReporter((error, attributes) => {
      agent.noticeError(error, attributes);
    });
    setTracker((name, attributes) => {
      agent.addPageAction(name, attributes);
    });
  } catch (error) {
    console.warn("Failed to start monitoring", error);
  }
}
captureSource();

const STALE_RELOAD_KEY = "stale-chunk-reloaded-at";
window.addEventListener("vite:preloadError", (event) => {
  const lastReload = z.coerce
    .number()
    .catch(0)
    .parse(sessionStorage.getItem(STALE_RELOAD_KEY) ?? 0);
  if (Date.now() - lastReload < 30_000) {
    return;
  }
  event.preventDefault();
  reportError("Reloading after a newer build replaced this one", event.payload);
  sessionStorage.setItem(STALE_RELOAD_KEY, String(Date.now()));
  window.location.reload();
});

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
