import { HomePage } from "#/pages/home/index.ts";
import { APP_NAME, SITE_ORIGIN } from "#/shared/config/index.ts";
import { localeOfMatches } from "#/shared/lib/locale.ts";
import { pageMeta } from "#/shared/lib/page-meta.ts";

import type { Route } from "./+types/home";

export const meta = ({ matches }: Route.MetaArgs) => [
  ...pageMeta({ locale: localeOfMatches(matches), title: APP_NAME }),
  { href: `${SITE_ORIGIN}/`, rel: "canonical", tagName: "link" },
];

const Home = () => <HomePage />;

export default Home;
