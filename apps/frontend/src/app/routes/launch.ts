import { redirect } from "react-router";

import { FORGET_LAUNCH_ROOM, launchRoomOf } from "#/pages/puzzle-tile/index.ts";
import { apiContext } from "#/shared/api/index.ts";
import { pathIn, preferredLocaleOf } from "#/shared/lib/locale.ts";

import type { Route } from "./+types/launch";

export const loader = async ({ context, request }: Route.LoaderArgs) => {
  const roomId = launchRoomOf(request.headers.get("Cookie") ?? "");
  const res =
    roomId === null
      ? null
      : await context.get(apiContext).api.puzzles[":roomId"].$get({ param: { roomId } });
  return redirect(
    pathIn(preferredLocaleOf(request) ?? "ja", res?.ok ? `/puzzles/${roomId}` : "/"),
    { headers: { "Cache-Control": "no-store", "Set-Cookie": FORGET_LAUNCH_ROOM } },
  );
};
