import { data, redirect } from "react-router";

import { createRoom, reportRoomCreated } from "#/entities/puzzle/index.ts";
import { markRoomCreated, measureLineSpeed, saveHostSecret } from "#/pages/puzzle-admin/index.ts";
import { documentLocale, pathIn, useLocale } from "#/shared/lib/locale.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";
import { outdatedPlatform, UpdateRequired } from "#/widgets/update-required/index.ts";

import type { Route } from "./+types/puzzle-new";

export const clientLoader = async () => {
  const outdated = outdatedPlatform();
  if (outdated) {
    return { outdated };
  }
  const { room, status } = await createRoom();
  if (room === null) {
    throw data(null, {
      status,
      statusText: { en: "Couldn't create a room", ja: "ルームを作成できませんでした" }[
        documentLocale()
      ],
    });
  }
  reportRoomCreated(room);
  saveHostSecret(room.roomId, room.secret);
  markRoomCreated(room.roomId);
  measureLineSpeed().catch(() => {});
  return redirect(pathIn(documentLocale(), `/puzzles/${room.roomId}/admin`));
};

export const HydrateFallback = () => (
  <LoadingScreen message={{ en: "Creating a room…", ja: "ルームを作成中…" }[useLocale()]} />
);

const PuzzleNew = ({ loaderData }: Route.ComponentProps) => (
  <UpdateRequired platform={loaderData.outdated} />
);

export default PuzzleNew;
