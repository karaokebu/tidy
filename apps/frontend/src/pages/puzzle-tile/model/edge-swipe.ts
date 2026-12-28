import { isInstalledApp } from "#/shared/lib/installed-app.ts";

type Point = { x: number; y: number };

const SWIPE = { reach: 32, travel: 56 };
const HOLD = { duration: 700, slop: 10 };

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

export const revealOnGesture = (prompt: HTMLElement | null) => {
  const controller = new AbortController();
  if (prompt === null) {
    return () => {};
  }
  const { signal } = controller;
  const options = { capture: true, passive: true, signal };
  let start: Point | null = null;
  let holdTimer = 0;
  const show = () => {
    prompt.togglePopover(true);
  };
  const hide = () => {
    prompt.togglePopover(false);
  };
  window.addEventListener(
    "touchstart",
    ({ target, touches }) => {
      clearTimeout(holdTimer);
      if (!(target instanceof Node && prompt.contains(target))) {
        hide();
      }
      const touch = touches.item(0);
      start =
        touches.length === 1 && touch && isInstalledApp()
          ? { x: touch.clientX, y: touch.clientY }
          : null;
      if (
        start !== null &&
        !(target instanceof Element && target.closest("a, button, input, select, textarea, label"))
      ) {
        holdTimer = window.setTimeout(show, HOLD.duration);
      }
    },
    options,
  );
  window.addEventListener(
    "touchmove",
    ({ touches }) => {
      const touch = touches.item(0);
      if (start === null || touches.length !== 1 || !touch) {
        clearTimeout(holdTimer);
        return;
      }
      const end = { x: touch.clientX, y: touch.clientY };
      if (Math.hypot(end.x - start.x, end.y - start.y) > HOLD.slop) {
        clearTimeout(holdTimer);
      }
      if (swipedEdge(start, end, { height: window.innerHeight, width: window.innerWidth })) {
        start = null;
        show();
      }
    },
    options,
  );
  const release = () => {
    clearTimeout(holdTimer);
    start = null;
  };
  window.addEventListener("touchend", release, options);
  window.addEventListener("touchcancel", release, options);
  prompt.addEventListener("focus", show, { signal });
  prompt.addEventListener("blur", hide, { signal });
  return () => {
    clearTimeout(holdTimer);
    controller.abort();
  };
};
