import { isInstalledApp } from "#/shared/lib/installed-app.ts";

type Point = { x: number; y: number };

const SWIPE = { reach: 32, travel: 56 };

export const swipedEdge = (
  start: Point,
  end: Point,
  { width, height }: { width: number; height: number },
) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return (
    (
      [
        { across: dx, edge: "top", inward: dy, near: start.y <= SWIPE.reach },
        { across: dx, edge: "bottom", inward: -dy, near: start.y >= height - SWIPE.reach },
        { across: dy, edge: "left", inward: dx, near: start.x <= SWIPE.reach },
        { across: dy, edge: "right", inward: -dx, near: start.x >= width - SWIPE.reach },
      ] as const
    ).find(
      ({ across, inward, near }) => near && inward >= SWIPE.travel && inward > Math.abs(across),
    )?.edge ?? null
  );
};

export const revealOnEdgeSwipe = (prompt: HTMLElement | null) => {
  const controller = new AbortController();
  if (prompt === null) {
    return () => {};
  }
  const options = { capture: true, passive: true, signal: controller.signal };
  let start: Point | null = null;
  let timer = 0;
  const hide = () => {
    clearTimeout(timer);
    prompt.togglePopover(false);
  };
  window.addEventListener(
    "touchstart",
    ({ target, touches }) => {
      if (!(target instanceof Node && prompt.contains(target))) {
        hide();
      }
      const touch = touches.item(0);
      start =
        touches.length === 1 && touch && isInstalledApp()
          ? { x: touch.clientX, y: touch.clientY }
          : null;
    },
    options,
  );
  window.addEventListener(
    "touchmove",
    ({ touches }) => {
      const touch = touches.item(0);
      if (start === null || touches.length !== 1 || !touch) {
        return;
      }
      const edge = swipedEdge(
        start,
        { x: touch.clientX, y: touch.clientY },
        { height: window.innerHeight, width: window.innerWidth },
      );
      if (edge === null) {
        return;
      }
      start = null;
      prompt.dataset.edge = edge;
      prompt.togglePopover(true);
      clearTimeout(timer);
      timer = window.setTimeout(hide, 4000);
    },
    options,
  );
  const forget = () => {
    start = null;
  };
  window.addEventListener("touchend", forget, options);
  window.addEventListener("touchcancel", forget, options);
  return () => {
    clearTimeout(timer);
    controller.abort();
  };
};
