import { useId } from "react";

import { UploadSimpleIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/UploadErrorDialog/UploadErrorDialog.module.css";
import { GlassDialog } from "#/shared/ui/index.ts";

type UploadErrorDialogProps = {
  message: string;
  uploadAction: (form: FormData) => void;
};

export const UploadErrorDialog = ({ message, uploadAction }: UploadErrorDialogProps) => {
  const messageId = useId();

  return (
    <GlassDialog openOnMount alert describedBy={messageId} title="Couldn't use that video">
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
          <span>Choose another video</span>
        </label>
      </form>
    </GlassDialog>
  );
};
