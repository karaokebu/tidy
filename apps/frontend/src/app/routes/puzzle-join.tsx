import { data, redirect } from "react-router";

import {
  createJoinScanner,
  PuzzleJoinPage,
  roomIdFromJoinText,
} from "#/pages/puzzle-join/index.ts";
import { apiContext } from "#/shared/api/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { NOINDEX, pageMeta } from "#/shared/lib/page-meta.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";
import { outdatedPlatform, UpdateRequired } from "#/widgets/update-required/index.ts";

import type { Route } from "./+types/puzzle-join";

export const meta = () => [...pageMeta({ title: `Join a room | ${APP_NAME}` }), NOINDEX];

export const action = async ({ context, request }: Route.ActionArgs) => {
  const form = await request.formData().catch(() => null);
  const code = form?.get("code");
  const roomId = typeof code === "string" ? roomIdFromJoinText(code) : null;
  if (roomId === null) {
    return { rejected: "invalid" as const };
  }
  const res = await context.get(apiContext).api.puzzles[":roomId"].$get({ param: { roomId } });
  if (res.status === 429) {
    throw data(null, { status: 429, statusText: "Too many tries. Wait a minute and try again" });
  }
  if (!res.ok) {
    return { rejected: "missing" as const };
  }
  return redirect(`/puzzles/${roomId}`);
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

export const HydrateFallback = () => <LoadingScreen message="Getting ready to join…" />;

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
