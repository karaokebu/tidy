import { type Rect, type TileCrop, worldEdge } from "tiling-puzzle";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

const topEdgeLine = (rect: Rect, rotation: number, inset: number) => {
  const left = rect.x + inset;
  const right = rect.x + rect.width - inset;
  const top = rect.y + inset;
  const bottom = rect.y + rect.height - inset;
  return {
    bottom: { x1: left, x2: right, y1: bottom, y2: bottom },
    left: { x1: left, x2: left, y1: top, y2: bottom },
    right: { x1: right, x2: right, y1: top, y2: bottom },
    top: { x1: left, x2: right, y1: top, y2: top },
  }[worldEdge("top", rotation)];
};

export const cropMarks = (video: { width: number }, crops: readonly TileCrop[]) =>
  crops.map(({ id, rotation, source }) => ({
    id,
    marker: topEdgeLine(source, rotation, video.width * 0.012),
    rect: source,
  }));

export const paintPreview = (
  canvas: HTMLCanvasElement,
  current: () => { image: CanvasImageSource; size: SourceSize } | null,
) => {
  const ctx = canvas.getContext("2d");
  let frame = requestAnimationFrame(function loop() {
    frame = requestAnimationFrame(loop);
    const source = current();
    if (!ctx || !source) {
      return;
    }
    const { image, size } = source;
    const shown = Math.round(canvas.clientWidth * window.devicePixelRatio);
    const width = shown === 0 ? canvas.width : Math.min(size.width, shown);
    const height = Math.round((size.height * width) / size.width);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.drawImage(image, 0, 0, width, height);
  });
  return () => {
    cancelAnimationFrame(frame);
  };
};
