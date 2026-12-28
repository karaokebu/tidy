import { hc } from "hono/client";

import { isInstalledApp } from "#/shared/lib/installed-app.ts";
import { documentLocale } from "#/shared/lib/locale.ts";
import { reportError, track } from "#/shared/lib/monitoring.ts";
import { platformOf } from "#/shared/lib/platform.ts";
import { tabId } from "#/shared/lib/tab-id.ts";

import type { AppType } from "backend";

export const FEEDBACK_MAX_LENGTH = 1000;

export const sendFeedback = async (
  form: FormData,
  source: string,
): Promise<"sent" | "failed" | "limited"> => {
  const kind = form.get("kind") === "idea" ? "idea" : "bug";
  const message = form.get("message");
  try {
    const res = await hc<AppType>(window.location.origin).api.feedback.$post({
      json: {
        client: {
          display: document.fullscreenElement
            ? "fullscreen"
            : isInstalledApp()
              ? "standalone"
              : "browser",
          language: navigator.language.slice(0, 40),
          locale: documentLocale(),
          page: window.location.pathname
            .replace(/\/puzzles\/\d+/, "/puzzles/:roomId")
            .slice(0, 200),
          platform: platformOf(navigator),
          tabId: tabId(),
          timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone.slice(0, 60),
          viewport: `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`.slice(
            0,
            40,
          ),
          webCodecs: "VideoDecoder" in window,
          webTransport: "WebTransport" in window,
        },
        kind,
        message: typeof message === "string" ? message : "",
        source,
      },
    });
    if (res.ok) {
      track("feedback_sent", { kind, source });
      return "sent";
    }
    const status: number = res.status;
    return status === 429 ? "limited" : "failed";
  } catch (error) {
    reportError("Sending feedback failed", error);
    return "failed";
  }
};
