import { bindings, defineConfig, defineContainer, exports } from "cf/config";

import * as entrypoint from "#/worker.ts" with { type: "cf-worker" };

const sandbox = defineContainer({
  images: { base: { dockerfile: "./container/Dockerfile" } },
  name: "karaokebu-triage-sandbox",
  schedulingPolicy: "durable-object",
});

export default defineConfig(() => ({
  containers: [sandbox],
  worker: {
    compatibilityDate: "2026-12-07",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint,
    env: {
      ALERT_WEBHOOK_TOKEN: bindings.secret(),
      CLAUDE: bindings.federatedCredential({
        federationRuleId: "fdrl_01THT7mAGLisEgAtniLGK5wK",
        organizationId: "707f39e6-1d2b-4a74-9605-2ef4be7ea1a0",
        provider: "anthropic",
        serviceAccountId: "svac_011hWE6YmkmhRFYn24QeAMCp",
        workspaceId: "wrkspc_01U31YjMvQxVUTXEand46VxP",
      }),
      CLOUDFLARE_ACCOUNT_ID: bindings.secret(),
      CLOUDFLARE_READ_TOKEN: bindings.secret(),
      DISCORD_BOT_TOKEN: bindings.secret(),
      DISCORD_CHANNEL_ID: bindings.secret(),
      DISCORD_GUILD_ID: bindings.secret(),
      DISCORD_PUBLIC_KEY: bindings.secret(),
      NEW_RELIC_ACCOUNT_ID: bindings.secret(),
      NEW_RELIC_API_KEY: bindings.secret(),
    },
    exports: {
      Directory: exports.durableObject({ storage: "sqlite" }),
      Egress: exports.worker(),
      Investigation: exports.durableObject({ container: sandbox, storage: "sqlite" }),
    },
    name: "karaokebu-triage",
    observability: { enabled: true, logs: { enabled: true } },
    workersDev: true,
  },
}));
