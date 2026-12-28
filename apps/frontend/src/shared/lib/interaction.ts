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
      if (
        !(target instanceof HTMLElement) ||
        !target.matches('dialog:not([closedby="closerequest"]), [popover]')
      ) {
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

export const holdToRepeat = (button: HTMLElement | null) => {
  const controller = new AbortController();
  const { signal } = controller;
  let pointerId: number | null = null;
  let pressed = false;
  let repeated = false;
  let timer = 0;
  const cleanup = () => {
    clearTimeout(timer);
    controller.abort();
  };
  if (button === null) {
    return cleanup;
  }
  const repeat = () => {
    repeated = true;
    button.click();
    timer = window.setTimeout(repeat, 50);
  };
  button.addEventListener(
    "pointerdown",
    (event) => {
      if (pointerId !== null || event.button !== 0) {
        return;
      }
      ({ pointerId } = event);
      pressed = true;
      repeated = false;
      button.setPointerCapture(event.pointerId);
      timer = window.setTimeout(repeat, 400);
    },
    { signal },
  );
  button.addEventListener(
    "pointerup",
    (event) => {
      if (
        event.pointerId === pointerId &&
        !repeated &&
        button.contains(document.elementFromPoint(event.clientX, event.clientY))
      ) {
        button.click();
      }
    },
    { signal },
  );
  button.addEventListener(
    "lostpointercapture",
    (event) => {
      if (event.pointerId === pointerId) {
        clearTimeout(timer);
        pointerId = null;
      }
    },
    { signal },
  );
  button.addEventListener(
    "click",
    (event) => {
      if (event.isTrusted && event.detail > 0 && pressed) {
        pressed = false;
        event.stopPropagation();
      }
    },
    { capture: true, signal },
  );
  return cleanup;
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
