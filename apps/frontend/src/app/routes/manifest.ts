import icon192Url from "#/app/app-icon-192.png";
import icon512Url from "#/app/app-icon-512.png";
import { APP_DESCRIPTION, APP_NAME } from "#/shared/config/index.ts";
import { preferredLocaleOf } from "#/shared/lib/locale.ts";

import type { Route } from "./+types/manifest";

export const loader = ({ request }: Route.LoaderArgs) => {
  const locale = preferredLocaleOf(request) ?? "ja";
  return Response.json(
    {
      background_color: "#07122b",
      description: APP_DESCRIPTION[locale],
      display: "standalone",
      icons: ["any", "maskable"].flatMap((purpose) => [
        { purpose, sizes: "192x192", src: icon192Url, type: "image/png" },
        { purpose, sizes: "512x512", src: icon512Url, type: "image/png" },
      ]),
      id: "/",
      lang: locale,
      name: APP_NAME,
      scope: "/",
      short_name: APP_NAME,
      start_url: "/launch",
      theme_color: "#07122b",
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600",
        "Content-Type": "application/manifest+json; charset=utf-8",
        Vary: "Accept-Language",
      },
    },
  );
};
