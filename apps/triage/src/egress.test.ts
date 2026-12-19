import { describe, expect, it } from "vitest";

import { egressRule } from "#/egress.ts";

const rule = (method: string, url: string, body = "") => {
  const { hostname, pathname } = new URL(url);
  return egressRule({ accountId: "abc", body, hostname, method, pathname });
};

describe("egressRule", () => {
  it("lets New Relic queries through and stops mutations", () => {
    const graphql = "https://api.newrelic.com/graphql";
    expect(rule("POST", graphql, '{"query":"{ actor { account(id: 1) { name } } }"}')).toBe(
      "newrelic",
    );
    expect(rule("POST", graphql, '{"query":"mutation { alertsPolicyDelete(id: 1) { id } }"}')).toBe(
      "deny",
    );
    expect(
      rule(
        "POST",
        graphql,
        String.raw`{"query":"mut\u0061tion { alertsPolicyDelete(id: 1) { id } }"}`,
      ),
    ).toBe("deny");
    expect(rule("POST", graphql, '[{"query":"{ actor { user { name } } }"}]')).toBe("deny");
    expect(rule("GET", "https://api.newrelic.com/v2/applications.json")).toBe("deny");
  });

  it("lets Cloudflare reads and log queries through and stops writes", () => {
    const account = "https://api.cloudflare.com/client/v4/accounts/abc";
    expect(rule("GET", `${account}/workers/scripts/karaokebu/versions`)).toBe("cloudflare");
    expect(rule("POST", `${account}/workers/observability/telemetry/query`)).toBe("cloudflare");
    expect(rule("PUT", `${account}/workers/scripts/karaokebu`)).toBe("deny");
    expect(rule("DELETE", `${account}/workers/scripts/karaokebu`)).toBe("deny");
    expect(rule("POST", `${account}/workers/scripts/karaokebu/secrets`)).toBe("deny");
    expect(rule("GET", "https://api.cloudflare.com/client/v4/accounts/other/workers/scripts")).toBe(
      "deny",
    );
    expect(rule("GET", "https://api.cloudflare.com/client/v4/user/tokens/verify")).toBe("deny");
  });

  it("lets a clone from GitHub through and stops a push", () => {
    const repo = "https://github.com/karaokebu/tidy";
    expect(rule("GET", `${repo}/info/refs`)).toBe("plain");
    expect(rule("POST", `${repo}/git-upload-pack`)).toBe("plain");
    expect(rule("POST", `${repo}/git-receive-pack`)).toBe("deny");
    expect(rule("GET", "https://github.com/someone/else/info/refs")).toBe("deny");
  });

  it("stops every other host", () => {
    expect(rule("GET", "https://example.com/")).toBe("deny");
    expect(rule("POST", "https://discord.com/api/webhooks/1/x")).toBe("deny");
  });
});
