import { useId, type ReactNode, type Ref } from "react";

import { XIcon } from "@phosphor-icons/react";

import { useLocale } from "#/shared/lib/locale.ts";
import { Button } from "#/shared/ui/Button/index.ts";
import styles from "#/shared/ui/GlassDialog/GlassDialog.module.css";

type GlassDialogProps = {
  title: ReactNode;
  children?: ReactNode;
  titleClassName?: string;
  titleAction?: ReactNode;
  actions?: ReactNode;
  describedBy?: string;
  alert?: boolean;
  lightDismiss?: boolean;
  onClose?: () => void;
} & ({ ref: Ref<HTMLDialogElement>; openOnMount?: never } | { ref?: never; openOnMount: true });

export const GlassDialog = ({
  ref,
  title,
  children,
  titleClassName,
  titleAction,
  actions,
  describedBy,
  alert = false,
  lightDismiss = true,
  onClose,
  openOnMount,
}: GlassDialogProps) => {
  const locale = useLocale();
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
      closedby={lightDismiss ? undefined : "closerequest"}
      className={styles.dialog}
      onClose={onClose}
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
      {actions === undefined ? (
        <form method="dialog">
          <Button
            type="submit"
            className={styles.close}
            aria-label={{ en: "Close", ja: "閉じる" }[locale]}
          >
            <XIcon weight="bold" aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <div className={styles.actions}>
          <form method="dialog">
            <Button
              type="submit"
              className={styles.closeBeside}
              aria-label={{ en: "Close", ja: "閉じる" }[locale]}
            >
              <XIcon weight="bold" aria-hidden="true" />
            </Button>
          </form>
          {actions}
        </div>
      )}
    </dialog>
  );
};
