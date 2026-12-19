import { WorkerEntrypoint } from "cloudflare:workers";

const READ_METHODS = new Set(["GET", "HEAD"]);

export const egressRule = ({
  body,
  hostname,
  method,
  pathname,
}: {
  body: string;
  hostname: string;
  method: string;
  pathname: string;
}): "cloudflare" | "deny" | "newrelic" | "plain" => {
  if (hostname === "api.newrelic.com") {
    return method === "POST" && pathname === "/graphql" && !/\bmutation\b/iu.test(body)
      ? "newrelic"
      : "deny";
  }
  if (hostname === "api.cloudflare.com") {
    const query =
      method === "POST" && /\/observability\/telemetry\/(?:query|keys|values)$/u.test(pathname);
    return READ_METHODS.has(method) || query ? "cloudflare" : "deny";
  }
  if (hostname === "github.com") {
    const clone = method === "POST" && pathname.endsWith("/git-upload-pack");
    return READ_METHODS.has(method) || clone ? "plain" : "deny";
  }
  return "deny";
};

export class Egress extends WorkerEntrypoint<Env> {
  public override async fetch(request: Request): Promise<Response> {
    const { hostname, pathname, protocol } = new URL(request.url);
    const body = READ_METHODS.has(request.method) ? "" : await request.clone().text();
    const rule =
      protocol === "https:"
        ? egressRule({ body, hostname, method: request.method, pathname })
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
