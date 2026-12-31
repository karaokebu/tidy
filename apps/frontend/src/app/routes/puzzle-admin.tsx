import { data, redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { roomIdSchema } from "websocket-contract";

import {
  createAdminClient,
  createDebugMonitor,
  createPublishController,
  MEDIA_MODES,
  PuzzleAdminPage,
  takePhoneHostWarning,
} from "#/pages/puzzle-admin/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { documentLocale, localeOfPathname, pathIn, useLocale } from "#/shared/lib/locale.ts";
import { NOINDEX, pageMeta } from "#/shared/lib/page-meta.ts";
import { platformOf } from "#/shared/lib/platform.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";

import type { Route } from "./+types/puzzle-admin";

export const meta = ({ location, params }: Route.MetaArgs) => {
  const locale = localeOfPathname(location.pathname);
  return [
    ...pageMeta({
      locale,
      title: {
        en: `Host room ${params.roomId} | ${APP_NAME}`,
        ja: `ルーム${params.roomId}のホスト | ${APP_NAME}`,
      }[locale],
    }),
    NOINDEX,
  ];
};

export const loader = ({ params, request }: Route.LoaderArgs) => {
  const roomId = roomIdSchema.safeParse(params.roomId);
  if (
    !roomId.success ||
    (params.mode !== undefined && MEDIA_MODES.every((mode) => mode !== params.mode)) ||
    (params.step !== undefined && params.step !== "gather")
  ) {
    throw data("Not found", { status: 404 });
  }
  const url = new URL(request.url);
  return {
    joinUrl: `${url.origin}${pathIn(localeOfPathname(url.pathname), `/puzzles/${roomId.data}`)}`,
    roomId: roomId.data,
  };
};

export const clientLoader = async ({ params, serverLoader }: Route.ClientLoaderArgs) => {
  const screenCapture =
    platformOf(navigator) === "PC" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    "mediaDevices" in navigator &&
    "getDisplayMedia" in navigator.mediaDevices;
  if (params.mode === "screen" && !screenCapture) {
    throw redirect(pathIn(documentLocale(), `/puzzles/${params.roomId}/admin`));
  }
  const loaded = await serverLoader();
  const publisher = createPublishController(loaded.roomId);
  const client = createAdminClient(loaded.roomId, publisher);
  return {
    ...loaded,
    client,
    debug: import.meta.env.KARAOKEBU_DEBUG === true ? createDebugMonitor(client, publisher) : null,
    phoneHostWarning: takePhoneHostWarning(loaded.roomId),
    publisher,
    screenCapture,
  };
};

clientLoader.hydrate = true as const;

export const shouldRevalidate = ({ currentParams, nextParams }: ShouldRevalidateFunctionArgs) =>
  currentParams.roomId !== nextParams.roomId;

export const HydrateFallback = () => (
  <LoadingScreen
    message={{ en: "Getting the host screen ready…", ja: "ホスト画面を準備中…" }[useLocale()]}
  />
);

const PuzzleAdmin = ({ loaderData, params }: Route.ComponentProps) => (
  <PuzzleAdminPage
    {...loaderData}
    chosenMode={MEDIA_MODES.find((mode) => mode === params.mode) ?? null}
    gathering={params.step === "gather"}
  />
);

export default PuzzleAdmin;
