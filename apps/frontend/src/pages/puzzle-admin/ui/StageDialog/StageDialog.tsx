import type { ReactNode, Ref } from "react";

import {
  ArrowsInSimpleIcon,
  CameraIcon,
  CameraSlashIcon,
  PauseIcon,
  PlayIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
  StopIcon,
} from "@phosphor-icons/react";

import { morphStageDialog } from "#/pages/puzzle-admin/model/stage-dialog.ts";
import { qualitiesFor } from "#/pages/puzzle-admin/model/video-quality.ts";
import styles from "#/pages/puzzle-admin/ui/StageDialog/StageDialog.module.css";
import { StageView } from "#/pages/puzzle-admin/ui/StageView/index.ts";
import { Button, VisuallyHidden } from "#/shared/ui/index.ts";

import type {
  PublishController,
  PublishSnapshot,
} from "#/pages/puzzle-admin/model/publish-controller.ts";

type StageDialogProps = {
  ref: Ref<HTMLDialogElement>;
  publisher: PublishController;
  publishing: PublishSnapshot;
  crops: boolean;
  playing: boolean;
  children?: ReactNode;
};

export const StageDialog = ({
  ref,
  publisher,
  publishing,
  crops,
  playing,
  children,
}: StageDialogProps) => {
  const qualities =
    publishing.kind === "file" && publishing.source ? qualitiesFor(publishing.source) : [];
  const quality = qualities.includes(publishing.quality) ? publishing.quality : qualities.at(-1);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-portrait-source={
        publishing.source && publishing.source.height > publishing.source.width ? "" : undefined
      }
      aria-label={
        { camera: "Camera settings", file: "Video settings", screen: "Screen settings" }[
          publishing.kind ?? "file"
        ]
      }
      onCancel={(event) => {
        event.preventDefault();
        morphStageDialog(event.currentTarget, false);
      }}
    >
      <StageView
        publisher={publisher}
        publishing={publishing}
        label={
          { camera: "Camera preview", file: "Video preview", screen: "Screen preview" }[
            publishing.kind ?? "file"
          ]
        }
        crops={crops}
        footer={
          <div className={styles.controls}>
            {publishing.kind === "file" ? (
              <Button
                className={styles.control}
                tooltip={publishing.paused ? "Play" : "Pause"}
                onClick={() => {
                  publisher.togglePlayback();
                }}
              >
                {publishing.paused ? (
                  <PlayIcon weight="bold" aria-hidden="true" />
                ) : (
                  <PauseIcon weight="bold" aria-hidden="true" />
                )}
              </Button>
            ) : publishing.kind === "screen" ? (
              <Button
                className={styles.control}
                tooltip="Stop sharing"
                onClick={() => {
                  publisher.togglePlayback();
                }}
              >
                <StopIcon weight="bold" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                className={styles.control}
                tooltip={publishing.paused ? "Turn on the camera" : "Turn off the camera"}
                onClick={() => {
                  publisher.togglePlayback();
                }}
              >
                {publishing.paused ? (
                  <CameraIcon weight="bold" aria-hidden="true" />
                ) : (
                  <CameraSlashIcon weight="bold" aria-hidden="true" />
                )}
              </Button>
            )}
            {playing && publishing.sound !== null && (
              <Button
                className={styles.control}
                tooltip="Play the sound on the phones"
                aria-pressed={publishing.sound}
                onClick={() => {
                  publisher.toggleSound();
                }}
              >
                {publishing.sound ? (
                  <SpeakerHighIcon weight="bold" aria-hidden="true" />
                ) : (
                  <SpeakerSlashIcon weight="bold" aria-hidden="true" />
                )}
              </Button>
            )}
            {quality && (
              <>
                <Button
                  className={styles.control}
                  tooltip="Change quality"
                  onClick={() => {
                    publisher.changeQuality(
                      qualities[(qualities.indexOf(quality) + 1) % qualities.length],
                    );
                  }}
                >
                  {quality.label}
                </Button>
                <VisuallyHidden>
                  <span role="status">{`Quality: ${quality.label}`}</span>
                </VisuallyHidden>
              </>
            )}
          </div>
        }
      >
        {children}
        <button
          type="button"
          className={styles.shrink}
          aria-label="Close"
          onClick={(event) => {
            morphStageDialog(event.currentTarget.closest("dialog"), false);
          }}
        >
          <ArrowsInSimpleIcon weight="bold" aria-hidden="true" />
        </button>
      </StageView>
    </dialog>
  );
};
