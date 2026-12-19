import { WorkerEntrypoint } from "cloudflare:workers";
import { z } from "zod";

import { parseJson } from "#/json.ts";

export const EGRESS_HOSTS = ["api.newrelic.com", "api.cloudflare.com", "github.com"];

const READ_METHODS = new Set(["GET", "HEAD"]);

const graphqlBody = z.object({
  query: z.string(),
  variables: z.record(z.string(), z.unknown()).optional(),
});

export const egressRule = ({
  accountId,
  body,
  hostname,
  method,
  pathname,
}: {
  accountId: string;
  body: string;
  hostname: string;
  method: string;
  pathname: string;
}): "cloudflare" | "deny" | "newrelic" | "plain" => {
  if (hostname === "api.newrelic.com") {
    const query = graphqlBody.safeParse(parseJson(body)).data?.query;
    return method === "POST" &&
      pathname === "/graphql" &&
      query !== undefined &&
      !/\b(?:mutation|subscription)\b/iu.test(query)
      ? "newrelic"
      : "deny";
  }
  if (hostname === "api.cloudflare.com") {
    if (!pathname.startsWith(`/client/v4/accounts/${accountId}/`)) {
      return "deny";
    }
    const query =
      method === "POST" && /\/observability\/telemetry\/(?:query|keys|values)$/u.test(pathname);
    return READ_METHODS.has(method) || query ? "cloudflare" : "deny";
  }
  if (hostname === "github.com" && /^\/karaokebu\/tidy(?:\.git)?(?:\/|$)/u.test(pathname)) {
    const clone = method === "POST" && pathname.endsWith("/git-upload-pack");
    return READ_METHODS.has(method) || clone ? "plain" : "deny";
  }
  return "deny";
};

export class Egress extends WorkerEntrypoint<Env> {
  public override async fetch(request: Request): Promise<Response> {
    const { hostname, pathname, protocol } = new URL(request.url);
    const readsBody =
      hostname === "api.newrelic.com" &&
      Number(request.headers.get("Content-Length") ?? Infinity) <= 100_000;
    const body = readsBody ? await request.clone().text() : "";
    const rule =
      protocol === "https:"
        ? egressRule({
            accountId: this.env.CLOUDFLARE_ACCOUNT_ID,
            body,
            hostname,
            method: request.method,
            pathname,
          })
        : "deny";
    if (rule === "deny") {
      return new Response("この通信は許可されていません (読み取りの操作だけが通ります)", {
        status: 403,
      });
    }
    const headers = new Headers(request.headers);
    if (rule === "newrelic") {
      headers.set("API-Key", this.env.NEW_RELIC_API_KEY);
    }
    if (rule === "cloudflare") {
      headers.set("Authorization", `Bearer ${this.env.CLOUDFLARE_READ_TOKEN}`);
    }
    const res = await fetch(new Request(request, { headers, redirect: "manual" }));
    return res;
  }
}
