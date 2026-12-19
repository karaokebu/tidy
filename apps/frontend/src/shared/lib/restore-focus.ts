export const restoreFocus = (root: HTMLElement | null) => {
  if (
    root !== null &&
    navigator.userActivation.hasBeenActive &&
    document.activeElement === document.body
  ) {
    root.focus({ preventScroll: true });
  }
};
