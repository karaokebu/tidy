import { useId, type ReactNode, type Ref } from "react";

import { ShuffleIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/ShuffleDialog/ShuffleDialog.module.css";
import { Button, GlassDialog } from "#/shared/ui/index.ts";

type ShuffleDialogProps = {
  ref: Ref<HTMLDialogElement>;
  title: string;
  image: string;
  startAction: (form: FormData) => void;
  starting: boolean;
  ready: boolean;
  message: string;
  otherLabel: string;
  children: ReactNode;
};

export const ShuffleDialog = ({
  ref,
  title,
  image,
  startAction,
  starting,
  ready,
  message,
  otherLabel,
  children,
}: ShuffleDialogProps) => {
  const otherId = useId();

  return (
    <GlassDialog ref={ref} title={title}>
      <form action={startAction} className={styles.same}>
        <input type="hidden" name="image" value={image} />
        {ready && (
          <Button
            type="submit"
            variant="primary"
            pending={starting}
            icon={<ShuffleIcon weight="bold" aria-hidden="true" />}
          >
            Shuffle
          </Button>
        )}
      </form>
      {message !== "" && <p role="alert">{message}</p>}
      <div role="group" aria-labelledby={otherId} className={styles.other}>
        <p id={otherId} className={styles.otherLabel}>
          {otherLabel}
        </p>
        {children}
      </div>
    </GlassDialog>
  );
};
