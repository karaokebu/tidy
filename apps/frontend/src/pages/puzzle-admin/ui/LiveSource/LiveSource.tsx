import { useActionState, useRef, useState } from "react";

import { ArrowsOutSimpleIcon, CameraIcon, UploadSimpleIcon } from "@phosphor-icons/react";

import sampleThumb from "#/pages/puzzle-admin/assets/big-buck-bunny-thumb.webp";
import { morphStageDialog } from "#/pages/puzzle-admin/model/stage-dialog.ts";
import { CropsToggle } from "#/pages/puzzle-admin/ui/CropsToggle/index.ts";
import styles from "#/pages/puzzle-admin/ui/LiveSource/LiveSource.module.css";
import { StageDialog } from "#/pages/puzzle-admin/ui/StageDialog/index.ts";
import { StageView } from "#/pages/puzzle-admin/ui/StageView/index.ts";
import { UploadErrorDialog } from "#/pages/puzzle-admin/ui/UploadErrorDialog/index.ts";
import { VideoProgress } from "#/pages/puzzle-admin/ui/VideoProgress/index.ts";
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
};

export const LiveSource = ({
  publisher,
  publishing,
  source,
  crops,
  changeVideoId,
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
  const busy = starting || publishing.status === "starting";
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
    <div className={live ? styles.live : source === "file" ? styles.chooser : styles.root}>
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
        <div className={styles.videos}>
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
              <UploadSimpleIcon weight="duotone" aria-hidden="true" />
              Use your own video
            </label>
            {starting && <VideoProgress value={publishing.progress} />}
          </form>
          <button
            type="button"
            className={styles.sample}
            disabled={busy}
            data-busy={busy ? "" : undefined}
            onClick={() => {
              publisher.startSample().catch(() => {});
            }}
          >
            <img src={sampleThumb} alt="" className={styles.sampleThumb} />
            <span className={styles.sampleLabel}>Big Buck Bunny</span>
            {busy && !starting && <VideoProgress value={publishing.progress} />}
          </button>
          <p className={styles.credit}>
            <Ink>
              © 2008{" "}
              <a href="https://www.bigbuckbunny.org" target="_blank" rel="noreferrer">
                Blender Foundation
              </a>
              ,{" "}
              <a
                href="https://creativecommons.org/licenses/by/3.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC BY 3.0
              </a>
            </Ink>
          </p>
        </div>
      )}
      <LiveStatus className={styles.status}>{failure && <Ink>{failure}</Ink>}</LiveStatus>
      <VisuallyHidden>
        <span role="status">
          {busy && (source === "camera" ? "Starting the camera…" : "Loading the video…")}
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
