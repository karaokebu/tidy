import { hc } from "hono/client";
import {
  CLOSE_CODE,
  parsePuzzleServerMessage,
  type ImageChoice,
  type PuzzleClientMessage,
  type PuzzleServerMessage,
} from "websocket-contract";

import auroraThumb from "#/entities/puzzle/assets/aurora-thumb.webp";
import aurora from "#/entities/puzzle/assets/aurora.webp";
import beachThumb from "#/entities/puzzle/assets/beach-thumb.webp";
import beach from "#/entities/puzzle/assets/beach.webp";
import forestThumb from "#/entities/puzzle/assets/forest-thumb.webp";
import forest from "#/entities/puzzle/assets/forest.webp";
import lakeThumb from "#/entities/puzzle/assets/lake-thumb.webp";
import lake from "#/entities/puzzle/assets/lake.webp";
import peaksThumb from "#/entities/puzzle/assets/peaks-thumb.webp";
import peaks from "#/entities/puzzle/assets/peaks.webp";
import starsThumb from "#/entities/puzzle/assets/stars-thumb.webp";
import stars from "#/entities/puzzle/assets/stars.webp";
import { createRealtimeSocket, type ConnectionStatus } from "#/shared/lib/realtime.ts";

import type { AppType } from "backend";

export const SAMPLE_IMAGES = [
  { id: "lake", label: "Lake and boat", thumb: lakeThumb, url: lake },
  { id: "beach", label: "Beach at sunset", thumb: beachThumb, url: beach },
  { id: "stars", label: "Starry peaks", thumb: starsThumb, url: stars },
  { id: "aurora", label: "Aurora", thumb: auroraThumb, url: aurora },
  { id: "forest", label: "Forest path", thumb: forestThumb, url: forest },
  { id: "peaks", label: "Mountain lake", thumb: peaksThumb, url: peaks },
] as const;

const socketUrl = (roomId: string) =>
  hc<AppType>(window.location.origin).api.puzzles[":roomId"].ws.$url({ param: { roomId } });

export const uploadUrl = (roomId: string) =>
  hc<AppType>(window.location.origin).api.puzzles[":roomId"].image.$url({ param: { roomId } });

export const mediaUrl = (roomId: string, choice: ImageChoice) => {
  if (choice.kind === "live") {
    return null;
  }
  if (choice.kind === "sample") {
    return (SAMPLE_IMAGES.find((s) => s.id === choice.id) ?? SAMPLE_IMAGES[0]).url;
  }
  const url = uploadUrl(roomId);
  url.searchParams.set("v", String(choice.version));
  return url.href;
};

export const loadImage = async (url: string) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};

export const openPuzzleSocket = (
  roomId: string,
  handlers: {
    onOpen: () => void;
    onMessage: (message: PuzzleServerMessage) => void;
    onStatus: (status: ConnectionStatus) => void;
  },
) =>
  createRealtimeSocket<PuzzleServerMessage, PuzzleClientMessage>({
    closeCodes: CLOSE_CODE,
    onMessage: handlers.onMessage,
    onOpen: handlers.onOpen,
    onStatus: handlers.onStatus,
    parse: parsePuzzleServerMessage,
    url: () => socketUrl(roomId),
  });
