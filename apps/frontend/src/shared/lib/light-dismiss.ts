export const lightDismiss = (root: HTMLBodyElement) => {
  const controller = new AbortController();
  root.addEventListener(
    "click",
    ({ target, clientX, clientY }) => {
      if (!(target instanceof HTMLElement) || !target.matches("dialog, [popover]")) {
        return;
      }
      const clearance = 20;
      const clear = [-clearance, clearance].every((dx) =>
        [-clearance, clearance].every((dy) => {
          const hit = document.elementFromPoint(clientX + dx, clientY + dy);
          return hit === null || hit === target;
        }),
      );
      if (!clear) {
        return;
      }
      if (target instanceof HTMLDialogElement) {
        target.requestClose();
      } else {
        target.hidePopover();
      }
    },
    { signal: controller.signal },
  );
  return () => {
    controller.abort();
  };
};
