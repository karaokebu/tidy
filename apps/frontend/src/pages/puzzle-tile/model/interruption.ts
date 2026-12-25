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
  return () => {
    controller.abort();
  };
};
