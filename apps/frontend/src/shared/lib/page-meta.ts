import { APP_DESCRIPTION } from "#/shared/config/index.ts";

import type { Locale } from "#/shared/lib/locale.ts";

type PageMetaOptions = {
  locale: Locale;
  description?: string;
  shareTitle?: string;
  title: string;
};

export const pageMeta = ({
  locale,
  description = APP_DESCRIPTION[locale],
  shareTitle,
  title,
}: PageMetaOptions) => [
  { title },
  { content: description, name: "description" },
  { content: shareTitle ?? title, property: "og:title" },
  { content: description, property: "og:description" },
];

export const NOINDEX = { content: "noindex", name: "robots" };
