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
