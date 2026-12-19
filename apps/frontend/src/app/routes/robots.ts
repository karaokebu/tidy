import { SITE_ORIGIN } from "#/shared/config/index.ts";

import type { Route } from "./+types/robots";

export const loader = ({ request }: Route.LoaderArgs) => {
  const body =
    new URL(request.url).origin === SITE_ORIGIN
      ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`
      : "User-agent: *\nDisallow: /\n";
  return new Response(body, {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
