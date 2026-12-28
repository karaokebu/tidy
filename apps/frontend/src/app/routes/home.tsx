import { HomePage } from "#/pages/home/index.ts";
import { APP_NAME, SITE_ORIGIN } from "#/shared/config/index.ts";
import { localeOfPathname, pathIn } from "#/shared/lib/locale.ts";
import { pageMeta } from "#/shared/lib/page-meta.ts";

import type { Route } from "./+types/home";

export const meta = ({ location }: Route.MetaArgs) => {
  const locale = localeOfPathname(location.pathname);
  return [
    ...pageMeta({ locale, title: APP_NAME }),
    { href: `${SITE_ORIGIN}${pathIn(locale, "/")}`, rel: "canonical", tagName: "link" },
  ];
};

const Home = () => <HomePage />;

export default Home;
