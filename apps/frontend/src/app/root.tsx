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
import { ErrorPage } from "#/pages/error/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { lightDismiss } from "#/shared/lib/interaction.ts";
import { FluidBackdrop } from "#/shared/ui/index.ts";
import {
  inAppBrowserOf,
  lineExternalUrl,
  OpenInBrowserDialog,
} from "#/widgets/open-in-browser/index.ts";
import { ReloadPrompt } from "#/widgets/reload-prompt/index.ts";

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
  return { inAppBrowser, origin: url.origin };
};

export const shouldRevalidate = () => false;

export const Layout = ({ children }: { children: React.ReactNode }) => {
  const { inAppBrowser, origin } = useRouteLoaderData<typeof loader>("root") ?? {};
  const { pathname, search } = useLocation();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta property="og:site_name" content={APP_NAME} />
        <meta property="og:type" content="website" />
        <meta property="og:locale" content="en_US" />
        {origin !== undefined && (
          <>
            <meta property="og:url" content={`${origin}${pathname}`} />
            <meta property="og:image" content={`${origin}${ogImageUrl}`} />
            <meta property="og:image:type" content="image/png" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta
              property="og:image:alt"
              content={`The ${APP_NAME} logo on a flowing blue and teal background.`}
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
        <ReloadPrompt />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
};

const App = () => <Outlet />;

export default App;

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => {
  if (isRouteErrorResponse(error)) {
    return (
      <ErrorPage
        heading={String(error.status)}
        message={error.status === 404 ? "Page not found" : error.statusText}
      />
    );
  }
  return (
    <ErrorPage
      heading="Error"
      message={
        import.meta.env.DEV && error instanceof Error ? error.message : "Something went wrong"
      }
    />
  );
};
