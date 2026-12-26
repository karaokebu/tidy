import { data, useSearchParams, type ShouldRevalidateFunctionArgs } from "react-router";
import { roomIdSchema } from "websocket-contract";

import { SAMPLE_IMAGES } from "#/entities/puzzle/index.ts";
import {
  createAdminClient,
  createPublishController,
  MEDIA_MODES,
  PuzzleAdminPage,
} from "#/pages/puzzle-admin/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { NOINDEX, pageMeta } from "#/shared/lib/page-meta.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";

import type { Route } from "./+types/puzzle-admin";

export const meta = ({ params }: Route.MetaArgs) => [
  ...pageMeta({ title: `Host room ${params.roomId} | ${APP_NAME}` }),
  NOINDEX,
];

export const loader = ({ params, request }: Route.LoaderArgs) => {
  const roomId = roomIdSchema.safeParse(params.roomId);
  if (
    !roomId.success ||
    (params.mode !== undefined && !MEDIA_MODES.some((mode) => mode === params.mode)) ||
    (params.step !== undefined && params.step !== "gather")
  ) {
    throw data("Not found", { status: 404 });
  }
  return { joinUrl: `${new URL(request.url).origin}/puzzles/${roomId.data}`, roomId: roomId.data };
};

export const clientLoader = async ({ serverLoader }: Route.ClientLoaderArgs) => {
  const loaded = await serverLoader();
  const publisher = createPublishController(loaded.roomId);
  const screenCapture = "mediaDevices" in navigator && "getDisplayMedia" in navigator.mediaDevices;
  return {
    ...loaded,
    client: createAdminClient(loaded.roomId, publisher),
    modes: MEDIA_MODES.filter(
      (mode) =>
        (mode !== "screen" && mode !== "youtube") ||
        (screenCapture && (mode === "screen" || "RestrictionTarget" in window)),
    ),
    publisher,
  };
};

clientLoader.hydrate = true as const;

export const shouldRevalidate = ({ currentParams, nextParams }: ShouldRevalidateFunctionArgs) =>
  currentParams.roomId !== nextParams.roomId;

export const HydrateFallback = () => <LoadingScreen message="Getting the host screen ready…" />;

const PuzzleAdmin = ({ loaderData, params }: Route.ComponentProps) => {
  const [search] = useSearchParams();
  const image = search.get("image");
  return (
    <PuzzleAdminPage
      {...loaderData}
      chosenMode={MEDIA_MODES.find((mode) => mode === params.mode) ?? null}
      gathering={params.step === "gather"}
      image={
        image === "upload" || SAMPLE_IMAGES.some((sample) => sample.id === image) ? image : null
      }
    />
  );
};

export default PuzzleAdmin;
