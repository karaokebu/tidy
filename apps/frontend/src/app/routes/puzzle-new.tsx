import { redirect } from "react-router";

import { createRoom } from "#/entities/puzzle/index.ts";
import { saveHostSecret } from "#/pages/puzzle-admin/index.ts";
import { LoadingScreen } from "#/shared/ui/index.ts";

export const clientLoader = async () => {
  const { roomId, secret } = await createRoom();
  saveHostSecret(roomId, secret);
  return redirect(`/puzzles/${roomId}/admin`);
};

export const HydrateFallback = () => <LoadingScreen message="Creating a room…" />;

const PuzzleNew = () => null;

export default PuzzleNew;
