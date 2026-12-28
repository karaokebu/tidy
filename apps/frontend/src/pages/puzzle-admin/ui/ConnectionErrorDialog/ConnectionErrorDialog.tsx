import { useId } from "react";

import { ArrowClockwiseIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/ConnectionErrorDialog/ConnectionErrorDialog.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { Button, GlassDialog } from "#/shared/ui/index.ts";

type ConnectionErrorDialogProps = { retryAction: () => void };

export const ConnectionErrorDialog = ({ retryAction }: ConnectionErrorDialogProps) => {
  const locale = useLocale();
  const messageId = useId();

  return (
    <GlassDialog
      openOnMount
      alert
      describedBy={messageId}
      title={{ en: "Couldn't start the video", ja: "動画を開始できませんでした" }[locale]}
    >
      <p id={messageId} className={styles.message}>
        {{ en: "Couldn't connect", ja: "接続できませんでした" }[locale]}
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
          {{ en: "Try again", ja: "再試行" }[locale]}
        </Button>
      </form>
    </GlassDialog>
  );
};
