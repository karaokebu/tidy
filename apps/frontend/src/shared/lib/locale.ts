import { useRouteLoaderData } from "react-router";
import { z } from "zod";

const LOCALES = ["en", "ja"] as const;

export type Locale = (typeof LOCALES)[number];

export const localeOfRequest = (request: Request): Locale =>
  (request.headers.get("Accept-Language") ?? "")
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
    .filter(({ quality }) => quality > 0)
    .toSorted((a, b) => b.quality - a.quality)
    .map(({ language }) => LOCALES.find((locale) => locale === language))
    .find((locale) => locale !== undefined) ?? "en";

const rootDataSchema = z.object({ locale: z.enum(LOCALES) });

export const localeOfMatches = (
  matches: readonly ({ id: string; loaderData: unknown } | undefined)[],
): Locale =>
  rootDataSchema.safeParse(matches.find((match) => match?.id === "root")?.loaderData).data
    ?.locale ?? "en";

export const documentLocale = (): Locale =>
  (typeof document === "undefined"
    ? undefined
    : LOCALES.find((locale) => locale === document.documentElement.lang)) ?? "en";

export const useLocale = (): Locale =>
  useRouteLoaderData<{ locale: Locale }>("root")?.locale ?? "en";
