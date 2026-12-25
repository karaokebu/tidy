const DRAW_RATE = { dropRatio: 0.75, kept: 20, settled: 4, windowMs: 500 };

export const judgeDrawRate = (recent: readonly number[], rate: number) => {
  const usual = Math.max(0, ...recent);
  return {
    dropped: recent.length >= DRAW_RATE.settled && rate < usual * DRAW_RATE.dropRatio,
    recent: [...recent, rate].slice(-DRAW_RATE.kept),
    usual,
  };
};

export const watchDrawRate = (onDrop: (rate: number, usual: number) => void) => {
  const controller = new AbortController();
  let recent: number[] = [];
  let dropped = false;
  let frames = 0;
  let startedAt = performance.now();
  let frame = requestAnimationFrame(function count(now) {
    frames++;
    const elapsed = now - startedAt;
    if (elapsed >= DRAW_RATE.windowMs) {
      const rate = (frames * 1000) / elapsed;
      const judged = judgeDrawRate(recent, rate);
      if (judged.dropped && !dropped) {
        onDrop(rate, judged.usual);
      }
      ({ dropped, recent } = judged);
      frames = 0;
      startedAt = now;
    }
    frame = requestAnimationFrame(count);
  });
  document.addEventListener(
    "visibilitychange",
    () => {
      frames = 0;
      startedAt = performance.now();
    },
    { signal: controller.signal },
  );
  return () => {
    cancelAnimationFrame(frame);
    controller.abort();
  };
};

export const watchInterruptions = (report: () => void) => {
  const controller = new AbortController();
  const { signal } = controller;
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "hidden") {
        report();
      }
    },
    { signal },
  );
  window.addEventListener("blur", report, { signal });
  const unwatchDrawRate = watchDrawRate(report);
  return () => {
    controller.abort();
    unwatchDrawRate();
  };
};
