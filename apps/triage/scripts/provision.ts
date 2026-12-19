import Anthropic from "@anthropic-ai/sdk";
import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { fileURLToPath } from "node:url";

import managedAgents from "#/managed-agents.json" with { type: "json" };

const NAME = "karaokebu-alert-triage";
const NEW_RELIC_HOST = "api.newrelic.com";
const CLOUDFLARE_HOST = "api.cloudflare.com";

const required = (name: string) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
};

const client = new Anthropic();
const template = await readFile(
  fileURLToPath(new URL("../agent/system-prompt.md", import.meta.url).href),
  "utf8",
);

const agentConfig = {
  description: "New Relic のアラートを一次調査して Discord のスレッドに報告する",
  model: "claude-opus-5-5",
  name: NAME,
  system: template
    .replaceAll("{{NEW_RELIC_ACCOUNT_ID}}", required("NEW_RELIC_ACCOUNT_ID"))
    .replaceAll("{{CLOUDFLARE_ACCOUNT_ID}}", required("CLOUDFLARE_ACCOUNT_ID")),
  tools: [
    {
      configs: [
        { enabled: false, name: "web_fetch" as const },
        { enabled: false, name: "web_search" as const },
      ],
      default_config: { enabled: true, permission_policy: { type: "auto" as const } },
      type: "agent_toolset_20260401" as const,
    },
  ],
};

let { agentId, environmentId, vaultId } = managedAgents;

if (agentId) {
  const current = await client.beta.agents.retrieve(agentId);
  await client.beta.agents.update(agentId, { ...agentConfig, version: current.version });
} else {
  const agent = await client.beta.agents.create(agentConfig);
  agentId = agent.id;
}

const environmentConfig = {
  config: {
    networking: {
      allow_package_managers: true,
      allowed_hosts: [NEW_RELIC_HOST, CLOUDFLARE_HOST, "github.com"],
      type: "limited" as const,
    },
    packages: { npm: ["cf@1.1.0"] },
    type: "cloud" as const,
  },
  name: NAME,
};

if (environmentId) {
  await client.beta.environments.update(environmentId, environmentConfig);
} else {
  const environment = await client.beta.environments.create(environmentConfig);
  environmentId = environment.id;
}

if (!vaultId) {
  const vault = await client.beta.vaults.create({ display_name: NAME });
  vaultId = vault.id;
}

const stored = new Set<string>();
for await (const credential of client.beta.vaults.credentials.list(vaultId)) {
  if (credential.auth.type === "environment_variable" && !credential.archived_at) {
    stored.add(credential.auth.secret_name);
  }
}

const credentials = [
  { host: NEW_RELIC_HOST, input: "TRIAGE_NEW_RELIC_API_KEY", secretName: "NEW_RELIC_API_KEY" },
  {
    host: CLOUDFLARE_HOST,
    input: "TRIAGE_CLOUDFLARE_API_TOKEN",
    secretName: "CLOUDFLARE_API_TOKEN",
  },
];
for (const { host, input, secretName } of credentials) {
  if (!stored.has(secretName)) {
    // oxlint-disable-next-line no-await-in-loop -- 認証情報は 2 件だけで、順に作れば足りる
    await client.beta.vaults.credentials.create(vaultId, {
      auth: {
        injection_location: { header: true },
        networking: { allowed_hosts: [host], type: "limited" },
        secret_name: secretName,
        secret_value: required(input),
        type: "environment_variable",
      },
      display_name: `${secretName} (調査用・読み取り専用)`,
    });
  }
}

await writeFile(
  fileURLToPath(new URL("../src/managed-agents.json", import.meta.url).href),
  `${JSON.stringify({ agentId, environmentId, vaultId }, null, 2)}\n`,
);
process.stdout.write(`agent ${agentId}\nenvironment ${environmentId}\nvault ${vaultId}\n`);
