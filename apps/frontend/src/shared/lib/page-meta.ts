import { APP_DESCRIPTION } from "#/shared/config/index.ts";

type PageMetaOptions = {
  description?: string;
  shareTitle?: string;
  title: string;
};

export const pageMeta = ({ description = APP_DESCRIPTION, shareTitle, title }: PageMetaOptions) => [
  { title },
  { content: description, name: "description" },
  { content: shareTitle ?? title, property: "og:title" },
  { content: description, property: "og:description" },
];

export const NOINDEX = { content: "noindex", name: "robots" };
