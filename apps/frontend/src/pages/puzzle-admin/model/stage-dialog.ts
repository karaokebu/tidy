export const morphStageDialog = (dialog: HTMLDialogElement | null, open: boolean) => {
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
    return;
  }
  const root = document.documentElement;
  const settle = () => {
    delete root.dataset.stageMorph;
  };
  root.dataset.stageMorph = open ? "open" : "close";
  document.startViewTransition(apply).finished.then(settle, settle);
};
