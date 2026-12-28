import regularFontUrl from "@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?url";
import boldFontUrl from "@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?url";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  redirect,
  Scripts,
  ScrollRestoration,
  useLocation,
  useRevalidator,
  useRouteLoaderData,
} from "react-router";

import "#/shared/styles/tokens.css";
import "#/app/styles/fonts.css";
import "@fontsource/ibm-plex-sans-jp/400.css";
import "@fontsource/ibm-plex-sans-jp/700.css";

import "#/app/styles/global.css";
import appleTouchIconUrl from "#/app/apple-touch-icon.png";
import faviconUrl from "#/app/favicon.png";
import ogImageUrl from "#/app/og-image.png";
import { ErrorPage, retryAfter, retryDelayOf } from "#/pages/error/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { lightDismiss } from "#/shared/lib/interaction.ts";
import { localeOfPathname, pathIn, preferredLocaleOf, useLocale } from "#/shared/lib/locale.ts";
import { FluidBackdrop, LoadingScreen } from "#/shared/ui/index.ts";
import {
  inAppBrowserOf,
  lineExternalUrl,
  OpenInBrowserDialog,
} from "#/widgets/open-in-browser/index.ts";

import type { Route } from "./+types/root";

export const links: Route.LinksFunction = () => [
  { href: faviconUrl, rel: "icon", type: "image/png" },
  { href: appleTouchIconUrl, rel: "apple-touch-icon", sizes: "180x180" },
  ...[regularFontUrl, boldFontUrl].map((href) => ({
    as: "font" as const,
    crossOrigin: "anonymous" as const,
    href,
    rel: "preload",
    type: "font/woff2",
  })),
];

export const loader = ({ request }: Route.LoaderArgs) => {
  const url = new URL(request.url);
  const userAgent = (request.headers.get("User-Agent") ?? "").slice(0, 1000);
  const inAppBrowser = inAppBrowserOf(userAgent);
  if (inAppBrowser?.app === "line" && !url.searchParams.has("openExternalBrowser")) {
    throw redirect(lineExternalUrl(url).href);
  }
  const preferred = preferredLocaleOf(request);
  if (preferred !== null && preferred !== localeOfPathname(url.pathname)) {
    throw redirect(`${pathIn(preferred, url.pathname)}${url.search}`, {
      headers: { Vary: "Accept-Language" },
    });
  }
  return { inAppBrowser, origin: url.origin };
};

export const headers = () => ({ Vary: "Accept-Language" });

export const shouldRevalidate = () => false;

export const Layout = ({ children }: { children: React.ReactNode }) => {
  const { inAppBrowser, origin } = useRouteLoaderData<typeof loader>("root") ?? {};
  const locale = useLocale();
  const { pathname, search } = useLocation();
  return (
    <html lang={locale}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta property="og:site_name" content={APP_NAME} />
        <meta property="og:type" content="website" />
        <meta property="og:locale" content={{ en: "en_US", ja: "ja_JP" }[locale]} />
        <meta property="og:locale:alternate" content={{ en: "ja_JP", ja: "en_US" }[locale]} />
        {origin !== undefined && (
          <>
            <meta property="og:url" content={`${origin}${pathname}`} />
            <link rel="alternate" hrefLang="ja" href={`${origin}${pathIn("ja", pathname)}`} />
            <link rel="alternate" hrefLang="en" href={`${origin}${pathIn("en", pathname)}`} />
            <meta property="og:image" content={`${origin}${ogImageUrl}`} />
            <meta property="og:image:type" content="image/png" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta
              property="og:image:alt"
              content={
                {
                  en: `The ${APP_NAME} logo on a flowing blue and teal background.`,
                  ja: `青と青緑が流れる背景に置かれた${APP_NAME}のロゴ。`,
                }[locale]
              }
            />
          </>
        )}
        <meta name="twitter:card" content="summary_large_image" />
        <Meta />
        <Links />
        <link rel="manifest" href="/manifest.webmanifest" />
      </head>
      <body ref={lightDismiss}>
        <FluidBackdrop />
        {children}
        {inAppBrowser && origin !== undefined && (
          <OpenInBrowserDialog
            browser={inAppBrowser}
            url={new URL(`${pathname}${search}`, origin)}
          />
        )}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
};

const App = () => <Outlet />;

export default App;

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => {
  const locale = useLocale();
  const { key } = useLocation();
  const revalidator = useRevalidator();
  const retryMs = retryDelayOf(key, error);
  if (retryMs !== null) {
    const message = { en: "Trying again…", ja: "再試行中…" }[locale];
    return (
      <>
        <title>{`${message} | ${APP_NAME}`}</title>
        <LoadingScreen
          ref={
            revalidator.state === "idle" ? retryAfter(retryMs, revalidator.revalidate) : undefined
          }
          message={message}
        />
      </>
    );
  }
  if (isRouteErrorResponse(error)) {
    return (
      <ErrorPage
        heading={String(error.status)}
        message={
          error.status === 404
            ? { en: "Page not found", ja: "ページが見つかりません" }[locale]
            : error.status === 429
              ? {
                  en: "Too many tries. Try again later",
                  ja: "操作が多すぎます。時間をおいてお試しください",
                }[locale]
              : error.statusText
        }
      />
    );
  }
  return (
    <ErrorPage
      heading={{ en: "Error", ja: "エラー" }[locale]}
      message={
        import.meta.env.DEV && error instanceof Error
          ? error.message
          : { en: "Something went wrong", ja: "エラーが発生しました" }[locale]
      }
    />
  );
};
