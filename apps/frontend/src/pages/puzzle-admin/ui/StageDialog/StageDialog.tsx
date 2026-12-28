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
import { useLocale } from "#/shared/lib/locale.ts";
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
  const locale = useLocale();
  const qualities =
    publishing.kind === "file" && publishing.source && !playing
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
      aria-label={
        {
          en: { camera: "Camera settings", file: "Video settings", screen: "Screen settings" },
          ja: { camera: "カメラの設定", file: "動画の設定", screen: "画面の設定" },
        }[locale][publishing.kind ?? "file"]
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
          {
            en: { camera: "Camera preview", file: "Video preview", screen: "Screen preview" },
            ja: {
              camera: "カメラのプレビュー",
              file: "動画のプレビュー",
              screen: "画面のプレビュー",
            },
          }[locale][publishing.kind ?? "file"]
        }
        crops={crops}
        footer={
          <div className={styles.controls}>
            {publishing.kind === "file" ? (
              <Button
                className={styles.control}
                tooltip={
                  {
                    en: publishing.paused ? "Play" : "Pause",
                    ja: publishing.paused ? "再生" : "一時停止",
                  }[locale]
                }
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
                tooltip={{ en: "Stop sharing", ja: "共有を停止" }[locale]}
                onClick={() => {
                  publisher.togglePlayback();
                }}
              >
                <StopIcon weight="bold" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                className={styles.control}
                tooltip={
                  {
                    en: publishing.paused ? "Turn on the camera" : "Turn off the camera",
                    ja: publishing.paused ? "カメラをオン" : "カメラをオフ",
                  }[locale]
                }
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
                tooltip={{ en: "Play the sound on the phones", ja: "端末で音声を再生" }[locale]}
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
                  tooltip={{ en: "Change quality", ja: "画質を変更" }[locale]}
                  onClick={() => {
                    publisher.changeQuality(
                      qualities[(qualities.indexOf(quality) + 1) % qualities.length],
                    );
                  }}
                >
                  {quality.label}
                </Button>
                <VisuallyHidden>
                  <span role="status">
                    {{ en: `Quality: ${quality.label}`, ja: `画質: ${quality.label}` }[locale]}
                  </span>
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
          aria-label={{ en: "Close", ja: "閉じる" }[locale]}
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
