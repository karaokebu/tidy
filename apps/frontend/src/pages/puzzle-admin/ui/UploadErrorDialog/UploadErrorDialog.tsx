import { useId } from "react";

import { UploadSimpleIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/UploadErrorDialog/UploadErrorDialog.module.css";
import { useLocale } from "#/shared/lib/locale.ts";
import { GlassDialog } from "#/shared/ui/index.ts";
import { FeedbackButton } from "#/widgets/feedback/index.ts";

type UploadErrorDialogProps = {
  message: string;
  uploadAction: (form: FormData) => void;
};

export const UploadErrorDialog = ({ message, uploadAction }: UploadErrorDialogProps) => {
  const locale = useLocale();
  const messageId = useId();

  return (
    <GlassDialog
      openOnMount
      alert
      describedBy={messageId}
      title={{ en: "Couldn't use that video", ja: "この動画は使用できません" }[locale]}
    >
      <p id={messageId} className={styles.message}>
        {message}
      </p>
      <form action={uploadAction}>
        <input type="hidden" name="source" value="file" />
        <label className={styles.choose}>
          <input
            className={styles.input}
            type="file"
            name="file"
            accept="video/*"
            onChange={(event) => {
              event.currentTarget.form?.requestSubmit();
              event.currentTarget.closest("dialog")?.close();
            }}
          />
          <UploadSimpleIcon weight="bold" aria-hidden="true" />
          <span>{{ en: "Choose another video", ja: "別の動画を選択" }[locale]}</span>
        </label>
      </form>
      <FeedbackButton report="host: couldn't use that video" />
    </GlassDialog>
  );
};
