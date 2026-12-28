import { useId } from "react";

import styles from "#/pages/puzzle-admin/ui/ConnectionErrorDialog/ConnectionErrorDialog.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { GlassDialog } from "#/shared/ui/index.ts";
import { FeedbackButton } from "#/widgets/feedback/index.ts";

type ConnectionErrorDialogProps = { message: string };

export const ConnectionErrorDialog = ({ message }: ConnectionErrorDialogProps) => {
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
        {message}
      </p>
      <FeedbackButton report="host: couldn't start the video" />
    </GlassDialog>
  );
};
