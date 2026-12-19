export const dismissOnEscape = (root: HTMLElement) => {
  const controller = new AbortController();
  const { signal } = controller;
  const restore = () => {
    delete root.dataset.dismissed;
  };
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key === "Escape" &&
        root.dataset.dismissed === undefined &&
        root.matches(":hover, :has(:focus-visible)")
      ) {
        root.dataset.dismissed = "";
        event.preventDefault();
        event.stopPropagation();
      }
    },
    { capture: true, signal },
  );
  root.addEventListener("pointerleave", restore, { signal });
  root.addEventListener("focusout", restore, { signal });
  return () => {
    controller.abort();
  };
};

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

export const restoreFocus = (root: HTMLElement | null) => {
  if (
    root !== null &&
    navigator.userActivation.hasBeenActive &&
    document.activeElement === document.body
  ) {
    root.focus({ preventScroll: true });
  }
};
