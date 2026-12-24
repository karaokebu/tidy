import { useActionState, useRef, useState } from "react";

import { ArrowsOutSimpleIcon, CameraIcon, FilmStripIcon } from "@phosphor-icons/react";

import { morphStageDialog } from "#/pages/puzzle-admin/model/stage-dialog.ts";
import { CropsToggle } from "#/pages/puzzle-admin/ui/CropsToggle/index.ts";
import styles from "#/pages/puzzle-admin/ui/LiveSource/LiveSource.module.css";
import { StageDialog } from "#/pages/puzzle-admin/ui/StageDialog/index.ts";
import { StageView } from "#/pages/puzzle-admin/ui/StageView/index.ts";
import { UploadErrorDialog } from "#/pages/puzzle-admin/ui/UploadErrorDialog/index.ts";
import { Ink, LiveStatus, Spinner, VisuallyHidden } from "#/shared/ui/index.ts";

import type {
  PublishController,
  PublishSnapshot,
} from "#/pages/puzzle-admin/model/publish-controller.ts";

type LiveSourceProps = {
  publisher: PublishController;
  publishing: PublishSnapshot;
  source: "camera" | "file";
  crops?: "toggle" | "shown";
  changeVideoId?: string;
  canShuffle?: boolean;
  onShuffle?: () => void;
};

export const LiveSource = ({
  publisher,
  publishing,
  source,
  crops,
  changeVideoId,
  canShuffle,
  onShuffle,
}: LiveSourceProps) => {
  const [started, startAction, starting] = useActionState(
    async (_previous: { at: number; message: string }, form: FormData) => ({
      at: Date.now(),
      message: await publisher.start(form),
    }),
    { at: 0, message: "" },
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [revealed, setRevealed] = useState(false);
  const cropsShown = crops === "shown" || (crops === "toggle" && revealed);
  const current = publishing.kind === source;
  const live = current && publishing.status === "live";
  const failure =
    (source === "camera" && started.message) ||
    (current && publishing.status === "failed" && publishing.message);
  const cropsToggle = crops === "toggle" && (
    <CropsToggle
      shown={revealed}
      onToggle={() => {
        setRevealed(!revealed);
      }}
    />
  );

  return (
    <div className={live ? styles.live : styles.root}>
      {live && (
        <>
          <StageView
            publisher={publisher}
            publishing={publishing}
            label={source === "camera" ? "Camera preview" : "Video preview"}
            crops={cropsShown}
          >
            {cropsToggle}
            <button
              type="button"
              className={styles.expand}
              aria-label={source === "camera" ? "Camera settings" : "Video settings"}
              aria-haspopup="dialog"
              onClick={() => {
                morphStageDialog(dialogRef.current, true);
              }}
            >
              <ArrowsOutSimpleIcon weight="bold" aria-hidden="true" />
            </button>
          </StageView>
          <StageDialog
            ref={dialogRef}
            publisher={publisher}
            publishing={publishing}
            crops={cropsShown}
            playing={crops !== undefined}
            changeVideoId={changeVideoId}
            canShuffle={canShuffle}
            onShuffle={onShuffle}
          >
            {cropsToggle}
          </StageDialog>
        </>
      )}
      {!live && source === "camera" && (
        <form action={startAction} className={styles.form}>
          <input type="hidden" name="source" value="camera" />
          <button
            type="submit"
            className={styles.tile}
            disabled={starting}
            data-busy={starting ? "" : undefined}
          >
            {starting ? (
              <Spinner size="large" />
            ) : (
              <CameraIcon weight="duotone" aria-hidden="true" />
            )}
            <span className={styles.tileLabel}>Turn on the camera</span>
          </button>
        </form>
      )}
      {!live && source === "file" && (
        <form action={startAction} className={styles.form}>
          <input type="hidden" name="source" value="file" />
          <label className={styles.tile} data-busy={starting ? "" : undefined}>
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
              disabled={starting}
              onChange={(event) => {
                event.currentTarget.form?.requestSubmit();
              }}
            />
            <FilmStripIcon weight="duotone" aria-hidden="true" />
            <span className={styles.tileLabel}>Choose a video</span>
          </label>
          {starting && (
            <progress
              className={styles.progress}
              aria-label="Loading the video"
              value={publishing.progress ?? undefined}
            />
          )}
        </form>
      )}
      <LiveStatus className={styles.status}>{failure && <Ink>{failure}</Ink>}</LiveStatus>
      <VisuallyHidden>
        <span role="status">
          {starting && (source === "camera" ? "Starting the camera…" : "Loading the video…")}
        </span>
      </VisuallyHidden>
      {source === "file" && changeVideoId !== undefined && (
        <form action={startAction} hidden>
          <input type="hidden" name="source" value="file" />
          <input
            id={changeVideoId}
            type="file"
            name="file"
            accept="video/*"
            onChange={(event) => {
              morphStageDialog(dialogRef.current, false);
              event.currentTarget.form?.requestSubmit();
              event.currentTarget.value = "";
            }}
          />
        </form>
      )}
      {source === "file" && started.message !== "" && (
        <UploadErrorDialog
          key={started.at}
          kind="video"
          message={started.message}
          uploadAction={startAction}
        />
      )}
    </div>
  );
};
