import type { TileSnapshot } from "#/pages/puzzle-tile/model/tile-client.ts";

export const setupStepOf = ({
  detection,
  fullscreen,
  guided,
  status,
}: Pick<TileSnapshot, "detection" | "fullscreen" | "guided" | "status">) => {
  if (status !== "open") {
    return "connecting";
  }
  if (fullscreen === "off") {
    return "fullscreen";
  }
  if (detection.size.sizeSource === "estimate") {
    return "calibrate";
  }
  return guided ? "ready" : "guide";
};
