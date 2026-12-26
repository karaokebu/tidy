import { useId } from "react";

import { ArrowClockwiseIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/ConnectionErrorDialog/ConnectionErrorDialog.module.css";
import { Button, GlassDialog } from "#/shared/ui/index.ts";

type ConnectionErrorDialogProps = { retryAction: () => void };

export const ConnectionErrorDialog = ({ retryAction }: ConnectionErrorDialogProps) => {
  const messageId = useId();

  return (
    <GlassDialog openOnMount alert describedBy={messageId} title="Couldn't start the video">
      <p id={messageId} className={styles.message}>
        Couldn&apos;t connect
      </p>
      <form action={retryAction}>
        <Button
          type="submit"
          variant="primary"
          icon={<ArrowClockwiseIcon weight="bold" aria-hidden="true" />}
          onClick={(event) => {
            event.currentTarget.closest("dialog")?.close();
          }}
        >
          Try again
        </Button>
      </form>
    </GlassDialog>
  );
};
