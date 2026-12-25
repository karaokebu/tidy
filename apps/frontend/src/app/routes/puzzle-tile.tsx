import { data } from "react-router";
import { roomIdSchema } from "websocket-contract";

import {
  createDebugMonitor,
  createTileClient,
  platformOf,
  PuzzleTilePage,
  UpdateRequired,
} from "#/pages/puzzle-tile/index.ts";
import { apiContext } from "#/shared/api/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { NOINDEX, pageMeta } from "#/shared/lib/page-meta.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";

import type { Route } from "./+types/puzzle-tile";

export const meta = ({ params }: Route.MetaArgs) => [
  ...pageMeta({
    description: "Open this link on your phone to join the room and piece the picture together.",
    shareTitle: `Join room ${params.roomId} on ${APP_NAME}`,
    title: `Room ${params.roomId} | ${APP_NAME}`,
  }),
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
    throw data(null, { status: 429, statusText: "Too many tries. Wait a minute and try again" });
  }
  if (!res.ok) {
    throw data("Room not found", { status: 404 });
  }
  return { roomId: roomId.data };
};

export const clientLoader = async ({ serverLoader }: Route.ClientLoaderArgs) => {
  const loaded = await serverLoader();
  if (typeof WebTransport === "undefined") {
    return { ...loaded, platform: platformOf(navigator), supported: false as const };
  }
  const client = createTileClient(loaded.roomId);
  return {
    ...loaded,
    client,
    debug: import.meta.env.KARAOKEBU_DEBUG === true ? createDebugMonitor(client) : null,
    supported: true as const,
  };
};

clientLoader.hydrate = true as const;

export const HydrateFallback = () => <LoadingScreen message="Getting ready to join…" />;

const PuzzleTile = ({ loaderData }: Route.ComponentProps) =>
  loaderData.supported ? (
    <PuzzleTilePage
      roomId={loaderData.roomId}
      client={loaderData.client}
      debug={loaderData.debug}
    />
  ) : (
    <UpdateRequired platform={loaderData.platform} />
  );

export default PuzzleTile;
