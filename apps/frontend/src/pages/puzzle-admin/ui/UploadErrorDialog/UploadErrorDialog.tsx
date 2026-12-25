import { useId } from "react";

import { UploadSimpleIcon } from "@phosphor-icons/react";

import styles from "#/pages/puzzle-admin/ui/UploadErrorDialog/UploadErrorDialog.module.css";
import { GlassDialog } from "#/shared/ui/index.ts";

type UploadErrorDialogProps = {
  kind: "image" | "video";
  message: string;
  uploadAction: (form: FormData) => void;
};

export const UploadErrorDialog = ({ kind, message, uploadAction }: UploadErrorDialogProps) => {
  const messageId = useId();

  return (
    <GlassDialog
      openOnMount
      alert
      describedBy={messageId}
      title={kind === "video" ? "Couldn't use that video" : "Couldn't use that image"}
    >
      <p id={messageId} className={styles.message}>
        {message}
      </p>
      <form action={uploadAction}>
        {kind === "video" && <input type="hidden" name="source" value="file" />}
        <label className={styles.choose}>
          <input
            className={styles.input}
            type="file"
            name="file"
            accept={kind === "video" ? "video/*" : "image/*"}
            onChange={(event) => {
              event.currentTarget.form?.requestSubmit();
              event.currentTarget.closest("dialog")?.close();
            }}
          />
          <UploadSimpleIcon weight="bold" aria-hidden="true" />
          <span>{kind === "video" ? "Choose another video" : "Choose another image"}</span>
        </label>
      </form>
    </GlassDialog>
  );
};
