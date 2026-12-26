import { PUZZLE_LIMITS } from "websocket-contract";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

export const VIDEO_QUALITIES = [
  { label: "HD", maxSide: 1280 },
  { label: "2K", maxSide: 2560 },
  { label: "4K", maxSide: 3840 },
] as const;

export type VideoQuality = (typeof VIDEO_QUALITIES)[number];

export const qualitiesFor = ({ width, height }: SourceSize): readonly VideoQuality[] => {
  const side = Math.max(width, height, Math.sqrt((width * height * 16) / 9));
  const useful = VIDEO_QUALITIES.filter(
    (_, index) => index === 0 || side > (VIDEO_QUALITIES[index - 1]?.maxSide ?? 0),
  );
  return useful.length > 1 ? useful : [];
};

export type LineSpeed = { up: number; down: number };

const MBPS_PER_2K_STREAM = 4.23 * 1.5;

export const speedFor2K = (phones: number): LineSpeed => ({
  down: MBPS_PER_2K_STREAM * Math.max(phones, PUZZLE_LIMITS.minTiles),
  up: MBPS_PER_2K_STREAM,
});

export const carries2K = ({ up, down }: LineSpeed, phones: number) => {
  const needed = speedFor2K(phones);
  return up >= needed.up && down >= needed.down;
};
