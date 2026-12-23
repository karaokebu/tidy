export const morphStageDialog = (
  dialog: HTMLDialogElement | null,
  open: boolean,
  onSettled?: () => void,
) => {
  if (!dialog || dialog.open === open) {
    return;
  }
  const apply = () => {
    if (open) {
      dialog.showModal();
    } else {
      dialog.close();
    }
  };
  if (
    !("startViewTransition" in document) ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    apply();
    onSettled?.();
    return;
  }
  const root = document.documentElement;
  const settle = () => {
    delete root.dataset.stageMorph;
    onSettled?.();
  };
  root.dataset.stageMorph = open ? "open" : "close";
  document.startViewTransition(apply).finished.then(settle, settle);
};
