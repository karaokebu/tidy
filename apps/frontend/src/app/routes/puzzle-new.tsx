import { data, redirect } from "react-router";

import { createRoom } from "#/entities/puzzle/index.ts";
import { saveHostSecret } from "#/pages/puzzle-admin/index.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";

export const clientLoader = async () => {
  const { room, status } = await createRoom();
  if (room === null) {
    throw data(null, {
      status,
      statusText:
        status === 429 ? "Too many tries. Wait a minute and try again" : "Couldn't create a room",
    });
  }
  saveHostSecret(room.roomId, room.secret);
  return redirect(`/puzzles/${room.roomId}/admin`);
};

export const HydrateFallback = () => <LoadingScreen message="Creating a room…" />;

const PuzzleNew = () => null;

export default PuzzleNew;
