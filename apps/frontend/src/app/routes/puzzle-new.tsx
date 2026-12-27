import { data, redirect } from "react-router";

import { createRoom, reportRoomCreated } from "#/entities/puzzle/index.ts";
import { measureLineSpeed, saveHostSecret } from "#/pages/puzzle-admin/index.ts";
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
      statusText:
        status === 429 ? "Too many tries. Wait a minute and try again" : "Couldn't create a room",
    });
  }
  reportRoomCreated(room);
  saveHostSecret(room.roomId, room.secret);
  measureLineSpeed().catch(() => {});
  return redirect(`/puzzles/${room.roomId}/admin`);
};

export const HydrateFallback = () => <LoadingScreen message="Creating a room…" />;

const PuzzleNew = ({ loaderData }: Route.ComponentProps) => (
  <UpdateRequired platform={loaderData.outdated} />
);

export default PuzzleNew;
