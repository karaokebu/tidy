import type { ReactNode, Ref } from "react";

import {
  ArrowsInSimpleIcon,
  CameraIcon,
  CameraSlashIcon,
  MagicWandIcon,
  PauseIcon,
  PlayIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
  SwapIcon,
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
  changeVideoId?: string;
  children?: ReactNode;
};

export const StageDialog = ({
  ref,
  publisher,
  publishing,
  crops,
  playing,
  changeVideoId,
  children,
}: StageDialogProps) => {
  const qualities =
    publishing.kind === "file" && !playing && publishing.source
      ? qualitiesFor(publishing.source)
      : [];
  const quality = qualities.includes(publishing.quality) ? publishing.quality : qualities.at(-1);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-portrait-source={
        publishing.source && publishing.source.height > publishing.source.width ? "" : undefined
      }
      aria-label={publishing.kind === "camera" ? "Camera settings" : "Video settings"}
      onCancel={(event) => {
        event.preventDefault();
        morphStageDialog(event.currentTarget, false);
      }}
    >
      <StageView
        publisher={publisher}
        publishing={publishing}
        label={publishing.kind === "camera" ? "Camera preview" : "Video preview"}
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
            <Button
              className={styles.control}
              tooltip="Change effect"
              onClick={() => {
                publisher.rotateEffect();
              }}
            >
              <MagicWandIcon weight="bold" aria-hidden="true" />
              {publishing.effect !== "none" && <span className={styles.indicator} />}
            </Button>
            <VisuallyHidden>
              <span role="status">
                {`Effect: ${
                  {
                    blur: "Blur",
                    grayscale: "Black & white",
                    invert: "Invert",
                    none: "None",
                    sepia: "Sepia",
                  }[publishing.effect]
                }`}
              </span>
            </VisuallyHidden>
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
            {changeVideoId !== undefined && (
              <Button
                className={styles.control}
                tooltip="Change video"
                onClick={() => {
                  document.querySelector<HTMLElement>(`#${CSS.escape(changeVideoId)}`)?.click();
                }}
              >
                <SwapIcon weight="bold" aria-hidden="true" />
              </Button>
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
