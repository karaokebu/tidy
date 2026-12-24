import { useId, type ReactNode, type Ref } from "react";

import { XIcon } from "@phosphor-icons/react";

import { Button } from "#/shared/ui/Button/index.ts";
import styles from "#/shared/ui/GlassDialog/GlassDialog.module.css";

type GlassDialogProps = {
  title: string;
  children?: ReactNode;
  titleClassName?: string;
  titleAction?: ReactNode;
  describedBy?: string;
  alert?: boolean;
} & ({ ref: Ref<HTMLDialogElement>; openOnMount?: never } | { ref?: never; openOnMount: true });

export const GlassDialog = ({
  ref,
  title,
  children,
  titleClassName,
  titleAction,
  describedBy,
  alert = false,
  openOnMount,
}: GlassDialogProps) => {
  const titleId = useId();
  const heading = (
    <h2
      id={titleId}
      className={titleClassName ? `${styles.title} ${titleClassName}` : styles.title}
    >
      {title}
    </h2>
  );
  return (
    <dialog
      ref={
        openOnMount
          ? (dialog) => {
              if (dialog && dialog.dataset.shown === undefined) {
                dialog.dataset.shown = "";
                dialog.showModal();
              }
            }
          : ref
      }
      role={alert ? "alertdialog" : undefined}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      className={styles.dialog}
    >
      {titleAction ? (
        <div className={styles.header}>
          {heading}
          {titleAction}
        </div>
      ) : (
        heading
      )}
      {children}
      <form method="dialog">
        <Button type="submit" className={styles.close} aria-label="Close">
          <XIcon weight="bold" aria-hidden="true" />
        </Button>
      </form>
    </dialog>
  );
};
