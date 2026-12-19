import regularFontUrl from "@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?url";
import boldFontUrl from "@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?url";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useRouteLoaderData,
} from "react-router";

import "#/shared/styles/tokens.css";
import "#/app/styles/fonts.css";
import "#/app/styles/global.css";
import appleTouchIconUrl from "#/app/apple-touch-icon.png";
import faviconUrl from "#/app/favicon.png";
import ogImageUrl from "#/app/og-image.png";
import { APP_DESCRIPTION, APP_NAME } from "#/shared/config/index.ts";
import { FluidBackdrop } from "#/shared/ui/index.ts";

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

export const loader = ({ request }: Route.LoaderArgs) => ({
  origin: new URL(request.url).origin,
});

export const shouldRevalidate = () => false;

export const Layout = ({ children }: { children: React.ReactNode }) => {
  const origin = useRouteLoaderData<typeof loader>("root")?.origin;
  const { pathname } = useLocation();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="description" content={APP_DESCRIPTION} />
        <meta property="og:site_name" content={APP_NAME} />
        <meta property="og:title" content={APP_NAME} />
        <meta property="og:description" content={APP_DESCRIPTION} />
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
      </head>
      <body>
        <FluidBackdrop />
        {children}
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
      <main>
        <h1>{error.status}</h1>
        <p>{error.statusText}</p>
      </main>
    );
  }
  return (
    <main>
      <h1>Error</h1>
      <p>
        {import.meta.env.DEV && error instanceof Error ? error.message : "Something went wrong"}
      </p>
    </main>
  );
};
