import { useId, type ReactNode, type Ref } from "react";

import { ShuffleIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/ShuffleDialog/ShuffleDialog.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { Button, GlassDialog } from "#/shared/ui/index.ts";

type ShuffleDialogProps = {
  ref: Ref<HTMLDialogElement>;
  title: string;
  startAction: (form: FormData) => void;
  starting: boolean;
  ready: boolean;
  message: string;
  children: ReactNode;
};

export const ShuffleDialog = ({
  ref,
  title,
  startAction,
  starting,
  ready,
  message,
  children,
}: ShuffleDialogProps) => {
  const locale = useLocale();
  const formId = useId();
  const otherId = useId();

  return (
    <GlassDialog
      ref={ref}
      title={title}
      actions={
        ready && (
          <Button
            type="submit"
            form={formId}
            variant="primary"
            pending={starting}
            icon={<ShuffleIcon weight="bold" aria-hidden="true" />}
          >
            {{ en: "Shuffle", ja: "シャッフル" }[locale]}
          </Button>
        )
      }
    >
      <form id={formId} action={startAction} />
      {message !== "" && <p role="alert">{message}</p>}
      <div role="group" aria-labelledby={otherId} className={styles.other}>
        <p id={otherId} className={styles.otherLabel}>
          {{ en: "Or choose another video", ja: "または別の動画を選択" }[locale]}
        </p>
        {children}
      </div>
    </GlassDialog>
  );
};
