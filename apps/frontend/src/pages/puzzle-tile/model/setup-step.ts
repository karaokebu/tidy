import type { TileSnapshot } from "#/pages/puzzle-tile/model/tile-client.ts";

export const setupStepOf = ({
  detection,
  fullscreen,
  guided,
  sizing,
  status,
}: Pick<TileSnapshot, "detection" | "fullscreen" | "guided" | "sizing" | "status">) => {
  if (status !== "open") {
    return "connecting";
  }
  if (fullscreen === "off") {
    return "fullscreen";
  }
  if (detection.size.sizeSource === "estimate" && sizing !== "skipped") {
    return sizing === "card" ? "calibrate" : "prepare";
  }
  return guided ? "ready" : "guide";
};
