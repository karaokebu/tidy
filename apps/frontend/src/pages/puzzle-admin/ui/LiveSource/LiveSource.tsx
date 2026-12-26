import { useActionState, useRef, useState } from "react";

import { ArrowsOutSimpleIcon, CameraIcon, MonitorIcon } from "@phosphor-icons/react";

import { morphStageDialog } from "#/pages/puzzle-admin/model/stage-dialog.ts";
import { CropsToggle } from "#/pages/puzzle-admin/ui/CropsToggle/index.ts";
import styles from "#/pages/puzzle-admin/ui/LiveSource/LiveSource.module.css";
import { StageDialog } from "#/pages/puzzle-admin/ui/StageDialog/index.ts";
import { StageView } from "#/pages/puzzle-admin/ui/StageView/index.ts";
import { VideoChoices } from "#/pages/puzzle-admin/ui/VideoChoices/index.ts";
import { Ink, LiveStatus, Spinner, VisuallyHidden } from "#/shared/ui/index.ts";

import type {
  PublishController,
  PublishSnapshot,
} from "#/pages/puzzle-admin/model/publish-controller.ts";

type LiveSourceProps = {
  publisher: PublishController;
  publishing: PublishSnapshot;
  source: "camera" | "file" | "screen";
  crops?: "toggle" | "shown";
};

export const LiveSource = ({ publisher, publishing, source, crops }: LiveSourceProps) => {
  const [startMessage, startAction, starting] = useActionState(
    async (_previous: string, form: FormData) => {
      const message = await publisher.start(form);
      return message;
    },
    "",
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [revealed, setRevealed] = useState(false);
  const cropsShown = crops === "shown" || (crops === "toggle" && revealed);
  const current = publishing.kind === source;
  const busy = starting || publishing.status === "starting";
  const live = current && publishing.status === "live";
  const failure =
    (source !== "file" && startMessage) ||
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
            label={
              { camera: "Camera preview", file: "Video preview", screen: "Screen preview" }[source]
            }
            crops={cropsShown}
          >
            {cropsToggle}
            <button
              type="button"
              className={styles.expand}
              aria-label={
                { camera: "Camera settings", file: "Video settings", screen: "Screen settings" }[
                  source
                ]
              }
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
          >
            {cropsToggle}
          </StageDialog>
        </>
      )}
      {!live && source !== "file" && (
        <form action={startAction} className={styles.form}>
          <input type="hidden" name="source" value={source} />
          <button
            type="submit"
            className={styles.tile}
            disabled={starting}
            data-busy={starting ? "" : undefined}
          >
            {starting ? (
              <Spinner size="large" />
            ) : source === "screen" ? (
              <MonitorIcon weight="duotone" aria-hidden="true" />
            ) : (
              <CameraIcon weight="duotone" aria-hidden="true" />
            )}
            <span className={styles.tileLabel}>
              {source === "screen" ? "Share your screen" : "Turn on the camera"}
            </span>
          </button>
        </form>
      )}
      {!live && source === "file" && (
        <div className={styles.videos}>
          <VideoChoices publishing={publishing} start={publisher.start} />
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
          {busy &&
            {
              camera: "Starting the camera…",
              file: "Loading the video…",
              screen: "Starting the screen…",
            }[source]}
        </span>
      </VisuallyHidden>
    </div>
  );
};
