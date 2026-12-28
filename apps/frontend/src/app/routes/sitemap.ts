import { SITE_ORIGIN } from "#/shared/config/index.ts";

export const loader = () =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${["/", "/en"]
  .map(
    (path) => `  <url>
    <loc>${SITE_ORIGIN}${path}</loc>
    <xhtml:link rel="alternate" hreflang="ja" href="${SITE_ORIGIN}/" />
    <xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/en" />
  </url>`,
  )
  .join("\n")}
</urlset>
`,
    {
      headers: {
        "Cache-Control": "public, max-age=3600",
        "Content-Type": "application/xml; charset=utf-8",
      },
    },
  );
