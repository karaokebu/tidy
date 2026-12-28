import { bindings, defineConfig, exports } from "cf/config";

import * as entrypoint from "#/worker.ts" with { type: "cf-worker" };

const isProduction = process.env.KARAOKEBU_ENV === "production";
const isPreview = process.env.KARAOKEBU_ENV === "preview";

export default defineConfig(() => ({
  worker: {
    compatibilityDate: "2026-12-07",
    compatibilityFlags: ["nodejs_compat"],
    domains: [isProduction ? "tidy.stream" : "dev.tidy.stream"],
    entrypoint,
    env: {
      FEEDBACK_DISCORD_WEBHOOK_URL: bindings.secret(),
      FEEDBACK_LIMIT: bindings.rateLimit({
        namespace: isProduction ? "1009" : "1010",
        simple: { limit: 5, period: 60 },
      }),
      MOQ_CAT_SIGNING_KEY: bindings.secret(),
      MOQ_RELAY_ID: bindings.secret(),
      MOQ_RELAY_PUBLISH_TOKEN: bindings.secret(),
      MOQ_RELAY_SUBSCRIBE_TOKEN: bindings.secret(),
      ROOM_CONNECT_LIMIT: bindings.rateLimit({
        namespace: isProduction ? "1003" : "1004",
        simple: { limit: 300, period: 60 },
      }),
      ROOM_CREATE_LIMIT: bindings.rateLimit({
        namespace: isProduction ? "1005" : "1006",
        simple: { limit: 30, period: 60 },
      }),
      ROOM_LOOKUP_LIMIT: bindings.rateLimit({
        namespace: isProduction ? "1001" : "1002",
        simple: { limit: 120, period: 60 },
      }),
      SPEED_TEST_LIMIT: bindings.rateLimit({
        namespace: isProduction ? "1007" : "1008",
        simple: { limit: 300, period: 60 },
      }),
    },
    exports: {
      PuzzleRoom: exports.durableObject({ storage: "sqlite" }),
      Room: exports.durableObject({ state: "deleted" }),
    },
    name: isProduction ? "karaokebu" : "karaokebu-dev",
    observability: isPreview
      ? { enabled: false, logs: { enabled: false }, traces: { enabled: false } }
      : {
          enabled: true,
          logs: { destinations: ["newrelic-logs"], enabled: true },
          traces: { destinations: ["newrelic-traces"], enabled: true },
        },
    previewUrls: !isProduction,
    workersDev: !isProduction,
  },
}));
