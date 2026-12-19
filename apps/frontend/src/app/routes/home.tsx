import { HomePage } from "#/pages/home/index.ts";
import { APP_NAME, SITE_ORIGIN } from "#/shared/config/index.ts";
import { pageMeta } from "#/shared/lib/page-meta.ts";

export const meta = () => [
  ...pageMeta({ title: APP_NAME }),
  { href: `${SITE_ORIGIN}/`, rel: "canonical", tagName: "link" },
];

const Home = () => <HomePage />;

export default Home;
