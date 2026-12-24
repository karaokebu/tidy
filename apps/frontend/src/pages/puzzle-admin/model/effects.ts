import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

export const VIDEO_EFFECTS = ["none", "blur", "grayscale", "sepia", "invert"] as const;

export type VideoEffect = (typeof VIDEO_EFFECTS)[number];

export const createEffectStage = ({ width, height }: SourceSize) => {
  const ctx = new OffscreenCanvas(width, height).getContext("2d");
  if (!ctx) {
    throw new Error("Could not set up the canvas");
  }
  const blurRadius = Math.max(4, Math.round(Math.max(width, height) / 120));
  return (image: CanvasImageSource, effect: VideoEffect): CanvasImageSource => {
    if (effect === "none") {
      return image;
    }
    ctx.filter = {
      blur: `blur(${blurRadius}px)`,
      grayscale: "grayscale(1)",
      invert: "invert(1)",
      sepia: "sepia(1)",
    }[effect];
    const bleed = effect === "blur" ? blurRadius * 2 : 0;
    ctx.drawImage(image, -bleed, -bleed, width + bleed * 2, height + bleed * 2);
    return ctx.canvas;
  };
};
