import type { TileSnapshot } from "#/pages/puzzle-tile/model/tile-client.ts";

export const setupStepOf = ({
  cardReady,
  detection,
  fullscreen,
  guided,
  status,
}: Pick<TileSnapshot, "cardReady" | "detection" | "fullscreen" | "guided" | "status">) => {
  if (status !== "open") {
    return "connecting";
  }
  if (fullscreen === "off") {
    return "fullscreen";
  }
  if (detection.size.sizeSource === "estimate") {
    return cardReady ? "calibrate" : "prepare";
  }
  return guided ? "ready" : "guide";
};
