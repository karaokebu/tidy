import { redirect } from "react-router";

import {
  createJoinScanner,
  PuzzleJoinPage,
  roomIdFromJoinText,
} from "#/pages/puzzle-join/index.ts";
import { apiContext } from "#/shared/api/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { localeOfPathname, pathIn, useLocale } from "#/shared/lib/locale.ts";
import { NOINDEX, pageMeta } from "#/shared/lib/page-meta.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";
import { outdatedPlatform, UpdateRequired } from "#/widgets/update-required/index.ts";

import type { Route } from "./+types/puzzle-join";

export const meta = ({ location }: Route.MetaArgs) => {
  const locale = localeOfPathname(location.pathname);
  return [
    ...pageMeta({
      locale,
      title: { en: `Join a room | ${APP_NAME}`, ja: `ルームに参加 | ${APP_NAME}` }[locale],
    }),
    NOINDEX,
  ];
};

export const action = async ({ context, request }: Route.ActionArgs) => {
  const form = await request.formData().catch(() => null);
  const code = form?.get("code");
  const roomId = typeof code === "string" ? roomIdFromJoinText(code) : null;
  if (roomId === null) {
    return { rejected: "invalid" as const };
  }
  const res = await context.get(apiContext).api.puzzles[":roomId"].$get({ param: { roomId } });
  if (res.status === 429) {
    return { rejected: "limited" as const };
  }
  if (!res.ok) {
    return { rejected: "missing" as const };
  }
  const locale = localeOfPathname(new URL(request.url).pathname);
  return redirect(pathIn(locale, `/puzzles/${roomId}`));
};

export const clientLoader = () => {
  const outdated = outdatedPlatform();
  return outdated
    ? { outdated }
    : {
        numpad: window.matchMedia("(pointer: coarse)").matches,
        outdated,
        scanner: createJoinScanner(),
      };
};

clientLoader.hydrate = true as const;

export const shouldRevalidate = () => false;

export const HydrateFallback = () => (
  <LoadingScreen message={{ en: "Getting ready to join…", ja: "参加の準備中…" }[useLocale()]} />
);

const PuzzleJoin = ({ actionData, loaderData }: Route.ComponentProps) =>
  loaderData.outdated ? (
    <UpdateRequired platform={loaderData.outdated} />
  ) : (
    <PuzzleJoinPage
      scanner={loaderData.scanner}
      numpad={loaderData.numpad}
      rejection={actionData ?? null}
    />
  );

export default PuzzleJoin;
