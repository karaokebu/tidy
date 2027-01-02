import { useActionState, useOptimistic } from "react";

import { UploadSimpleIcon } from "@phosphor-icons/react";

import sampleThumb from "#/pages/puzzle-admin/assets/big-buck-bunny-thumb.webp";
import { connectionFailed, playBlocked } from "#/pages/puzzle-admin/model/connection-failure.ts";
import { ConnectionErrorDialog } from "#/pages/puzzle-admin/ui/ConnectionErrorDialog/index.ts";
import { PlayBlockedDialog } from "#/pages/puzzle-admin/ui/PlayBlockedDialog/index.ts";
import { UploadErrorDialog } from "#/pages/puzzle-admin/ui/UploadErrorDialog/index.ts";
import styles from "#/pages/puzzle-admin/ui/VideoChoices/VideoChoices.module.css";
import { VideoProgress } from "#/pages/puzzle-admin/ui/VideoProgress/index.ts";
import { useLocale } from "#/shared/lib/locale.ts";

import type { PublishSnapshot } from "#/pages/puzzle-admin/model/publish-controller.ts";

type Started = { at: number; message: string };

const NOT_STARTED: Started = { at: 0, message: "" };

type VideoChoicesProps = {
  publishing: PublishSnapshot;
  prepare: () => void;
  start: (form: FormData) => Promise<string>;
};

export const VideoChoices = ({ publishing, prepare, start }: VideoChoicesProps) => {
  const locale = useLocale();
  const [picked, setPicked] = useOptimistic<"file" | "sample" | null>(null);
  const [started, startAction, starting] = useActionState(
    async (_previous: Started, form: FormData): Promise<Started> => {
      setPicked(form.get("source") === "sample" ? "sample" : "file");
      return { at: Date.now(), message: await start(form) };
    },
    NOT_STARTED,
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
            onClick={prepare}
            onChange={(event) => {
              event.currentTarget.form?.requestSubmit();
            }}
          />
          <UploadSimpleIcon weight="bold" aria-hidden="true" />
          {{ en: "Use your own video", ja: "動画ファイルを選択" }[locale]}
        </label>
        {picked === "file" && <VideoProgress value={publishing.progress} />}
      </form>
      <form action={startAction} className={styles.sampleForm}>
        <input type="hidden" name="source" value="sample" />
        <button
          type="submit"
          className={styles.sample}
          disabled={busy}
          onClick={prepare}
          data-busy={busy ? "" : undefined}
        >
          <img src={sampleThumb} alt="" className={styles.sampleThumb} />
          <span className={styles.sampleLabel}>Big Buck Bunny</span>
          {picked === "sample" && <VideoProgress value={publishing.progress} />}
        </button>
      </form>
      {started.message === connectionFailed() && (
        <ConnectionErrorDialog key={started.at} message={started.message} />
      )}
      {started.message === playBlocked() && (
        <PlayBlockedDialog
          key={started.at}
          message={started.message}
          prepare={prepare}
          playAction={startAction}
        />
      )}
      {!["", connectionFailed(), playBlocked()].includes(started.message) && (
        <UploadErrorDialog
          key={started.at}
          message={started.message}
          prepare={prepare}
          uploadAction={startAction}
        />
      )}
    </>
  );
};
