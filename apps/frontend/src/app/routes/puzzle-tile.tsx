import { data } from "react-router";
import { roomIdSchema } from "websocket-contract";

import {
  createDebugMonitor,
  createPlayMenu,
  createTileClient,
  PuzzleTilePage,
} from "#/pages/puzzle-tile/index.ts";
import { apiContext } from "#/shared/api/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { localeOfPathname, useLocale } from "#/shared/lib/locale.ts";
import { NOINDEX, pageMeta } from "#/shared/lib/page-meta.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";
import { outdatedPlatform, UpdateRequired } from "#/widgets/update-required/index.ts";

import type { Route } from "./+types/puzzle-tile";

export const meta = ({ location, params }: Route.MetaArgs) => [
  ...pageMeta(
    {
      en: {
        description:
          "Open this link on your phone to join the room and piece the picture together.",
        locale: "en" as const,
        shareTitle: `Join room ${params.roomId} on ${APP_NAME}`,
        title: `Room ${params.roomId} | ${APP_NAME}`,
      },
      ja: {
        description:
          "リンクを開くとルームに参加できます。端末を並べて、みんなで1つの映像を完成させるパズルです。",
        locale: "ja" as const,
        shareTitle: `${APP_NAME}のルーム${params.roomId}に参加`,
        title: `ルーム${params.roomId} | ${APP_NAME}`,
      },
    }[localeOfPathname(location.pathname)],
  ),
  NOINDEX,
  { content: "yes", name: "mobile-web-app-capable" },
  { content: "yes", name: "apple-mobile-web-app-capable" },
  { content: "black-translucent", name: "apple-mobile-web-app-status-bar-style" },
  { content: APP_NAME, name: "apple-mobile-web-app-title" },
];

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const roomId = roomIdSchema.safeParse(params.roomId);
  if (!roomId.success) {
    throw data("Room not found", { status: 404 });
  }
  const res = await context
    .get(apiContext)
    .api.puzzles[":roomId"].$get({ param: { roomId: roomId.data } });
  if (res.status === 429) {
    throw data(null, { status: 429 });
  }
  if (!res.ok) {
    throw data("Room not found", { status: 404 });
  }
  return { roomId: roomId.data };
};

export const clientLoader = async ({ serverLoader }: Route.ClientLoaderArgs) => {
  const loaded = await serverLoader();
  const outdated = outdatedPlatform();
  if (outdated) {
    return { outdated };
  }
  const client = createTileClient(loaded.roomId);
  return {
    ...loaded,
    client,
    debug: import.meta.env.KARAOKEBU_DEBUG === true ? createDebugMonitor(client) : null,
    menu: createPlayMenu(),
    outdated,
  };
};

clientLoader.hydrate = true as const;

export const HydrateFallback = () => (
  <LoadingScreen message={{ en: "Getting ready to join…", ja: "参加の準備中…" }[useLocale()]} />
);

const PuzzleTile = ({ loaderData }: Route.ComponentProps) =>
  loaderData.outdated ? (
    <UpdateRequired platform={loaderData.outdated} />
  ) : (
    <PuzzleTilePage
      roomId={loaderData.roomId}
      client={loaderData.client}
      menu={loaderData.menu}
      debug={loaderData.debug}
    />
  );

export default PuzzleTile;
