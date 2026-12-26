import { useActionState, useOptimistic } from "react";

import { UploadSimpleIcon } from "@phosphor-icons/react";

import sampleThumb from "#/pages/puzzle-admin/assets/big-buck-bunny-thumb.webp";
import { UploadErrorDialog } from "#/pages/puzzle-admin/ui/UploadErrorDialog/index.ts";
import styles from "#/pages/puzzle-admin/ui/VideoChoices/VideoChoices.module.css";
import { VideoProgress } from "#/pages/puzzle-admin/ui/VideoProgress/index.ts";

import type { PublishSnapshot } from "#/pages/puzzle-admin/model/publish-controller.ts";

type VideoChoicesProps = {
  publishing: PublishSnapshot;
  start: (form: FormData) => Promise<string>;
};

export const VideoChoices = ({ publishing, start }: VideoChoicesProps) => {
  const [picked, setPicked] = useOptimistic<"file" | "sample" | null>(null);
  const [started, startAction, starting] = useActionState(
    async (_previous: { at: number; message: string }, form: FormData) => {
      setPicked(form.get("source") === "sample" ? "sample" : "file");
      return { at: Date.now(), message: await start(form) };
    },
    { at: 0, message: "" },
  );
  const busy = starting || publishing.status === "starting";

  return (
    <>
      <form action={startAction} className={styles.uploadForm}>
        <input type="hidden" name="source" value="file" />
        <label className={styles.upload} data-busy={busy ? "" : undefined}>
          <input
            ref={(input) => {
              if (publishing.kind === "file" && document.activeElement === document.body) {
                input?.focus();
              }
            }}
            className={styles.input}
            type="file"
            name="file"
            accept="video/*"
            disabled={busy}
            onChange={(event) => {
              event.currentTarget.form?.requestSubmit();
            }}
          />
          <UploadSimpleIcon weight="bold" aria-hidden="true" />
          Use your own video
        </label>
        {picked === "file" && <VideoProgress value={publishing.progress} />}
      </form>
      <form action={startAction} className={styles.sampleForm}>
        <input type="hidden" name="source" value="sample" />
        <button
          type="submit"
          className={styles.sample}
          disabled={busy}
          data-busy={busy ? "" : undefined}
        >
          <img src={sampleThumb} alt="" className={styles.sampleThumb} />
          <span className={styles.sampleLabel}>Big Buck Bunny</span>
          {picked === "sample" && <VideoProgress value={publishing.progress} />}
        </button>
      </form>
      {started.message !== "" && (
        <UploadErrorDialog
          key={started.at}
          kind="video"
          message={started.message}
          uploadAction={startAction}
        />
      )}
    </>
  );
};
