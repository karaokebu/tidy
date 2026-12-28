import { useLocation } from "react-router";

const LOCALES = ["en", "ja"] as const;

export type Locale = (typeof LOCALES)[number];

export const localeOfPathname = (pathname: string): Locale =>
  /^\/en(?:\/|$)/.test(pathname) ? "en" : "ja";

export const pathIn = (locale: Locale, pathname: string) => {
  const bare = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
  return locale === "en" ? `/en${bare === "/" ? "" : bare}` : bare;
};

export const preferredLocaleOf = (request: Request): Locale | null => {
  const languages = (request.headers.get("Accept-Language") ?? "")
    .slice(0, 1000)
    .split(",")
    .map((entry) => {
      const [tag = "", ...params] = entry.toLowerCase().split(";");
      const weight = params.find((param) => param.trim().startsWith("q="))?.split("=")[1];
      return {
        language: tag.trim().split("-")[0],
        quality: weight === undefined ? 1 : Number(weight) || 0,
      };
    })
    .filter(({ language, quality }) => language !== "" && language !== "*" && quality > 0)
    .toSorted((a, b) => b.quality - a.quality)
    .map(({ language }) => LOCALES.find((locale) => locale === language));
  return languages.length === 0 ? null : (languages.find((locale) => locale !== undefined) ?? "en");
};

export const documentLocale = (): Locale =>
  (typeof document === "undefined"
    ? undefined
    : LOCALES.find((locale) => locale === document.documentElement.lang)) ?? "ja";

export const useLocale = (): Locale => localeOfPathname(useLocation().pathname);
