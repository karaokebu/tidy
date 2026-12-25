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
