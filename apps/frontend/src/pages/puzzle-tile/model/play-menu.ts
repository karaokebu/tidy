import { createStore } from "#/shared/lib/store.ts";

type PlayMenuView = "closed" | "menu" | "guide";

type Touch = { x: number; y: number; at: number };

const TAP = { ms: 300, px: 10 };

export const isTap = (start: Touch, end: Touch) =>
  end.at - start.at < TAP.ms && Math.hypot(end.x - start.x, end.y - start.y) < TAP.px;

export const leaveRoom = (navigate: () => void | Promise<void>) => {
  const leave = async () => {
    await navigate();
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    }
  };
  leave().catch((error: unknown) => {
    console.warn("Could not leave full screen", error);
  });
};

export const createPlayMenu = () => {
  const store = createStore<{ view: PlayMenuView }>({ view: "closed" });
  const touches = new Map<number, Touch & { opens: boolean }>();
  return {
    getSnapshot: store.getSnapshot,
    show: (view: PlayMenuView) => {
      store.update({ view });
    },
    subscribe: store.subscribe,
    trackPointer: (
      phase: "down" | "up" | "cancel",
      { pointerId, clientX, clientY }: { pointerId: number; clientX: number; clientY: number },
      playing = true,
    ) => {
      if (!playing) {
        touches.clear();
        store.update({ view: "closed" });
        return;
      }
      const end = { at: performance.now(), x: clientX, y: clientY };
      const start = touches.get(pointerId);
      touches.delete(pointerId);
      if (phase === "down") {
        for (const [id, touch] of touches) {
          touches.set(id, { ...touch, opens: false });
        }
        const closed = store.getSnapshot().view === "closed";
        touches.set(pointerId, { ...end, opens: closed && touches.size === 0 });
        if (!closed) {
          store.update({ view: "closed" });
        }
      } else if (phase === "up" && start?.opens && touches.size === 0 && isTap(start, end)) {
        store.update({ view: "menu" });
      }
    },
  };
};

export type PlayMenu = ReturnType<typeof createPlayMenu>;
