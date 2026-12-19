import { useId, type ReactNode, type Ref } from "react";

import { XIcon } from "@phosphor-icons/react";

import { Button } from "#/shared/ui/Button/index.ts";
import styles from "#/shared/ui/GlassDialog/GlassDialog.module.css";

type GlassDialogProps = {
  ref: Ref<HTMLDialogElement>;
  title: string;
  children: ReactNode;
};

export const GlassDialog = ({ ref, title, children }: GlassDialogProps) => {
  const titleId = useId();
  return (
    <dialog ref={ref} aria-labelledby={titleId} className={styles.dialog}>
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      {children}
      <form method="dialog">
        <Button type="submit" className={styles.close} aria-label="Close">
          <XIcon weight="bold" aria-hidden="true" />
        </Button>
      </form>
    </dialog>
  );
};
