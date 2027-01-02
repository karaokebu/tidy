import { useDeferredValue, useId, useSyncExternalStore } from "react";

import { ArrowsOutIcon, CheckIcon } from "@phosphor-icons/react";
import { ownPinches } from "tiling-puzzle";
import { PUZZLE_LIMITS } from "websocket-contract";

import { CARD_SHORT_SIDE_MM } from "#/pages/puzzle-tile/model/device-catalog.ts";
import { setupStepOf } from "#/pages/puzzle-tile/model/setup-step.ts";
import { AddToHomeScreen } from "#/pages/puzzle-tile/ui/AddToHomeScreen/index.ts";
import { CardCalibration } from "#/pages/puzzle-tile/ui/CardCalibration/index.ts";
import { CardPreparation } from "#/pages/puzzle-tile/ui/CardPreparation/index.ts";
import { PlayMenu } from "#/pages/puzzle-tile/ui/PlayMenu/index.ts";
import styles from "#/pages/puzzle-tile/ui/PuzzleTilePage/PuzzleTilePage.module.css";
import { ReloadPrompt } from "#/pages/puzzle-tile/ui/ReloadPrompt/index.ts";
import { APP_NAME } from "#/shared/config/index.ts";
import { useLocale } from "#/shared/lib/locale.ts";
import {
  BackButton,
  Button,
  ClayBadge,
  DebugOverlay,
  DrawnArrow,
  HomeButton,
  Ink,
  LiveStatus,
  Screen,
  Spinner,
  VisuallyHidden,
} from "#/shared/ui/index.ts";
import { FeedbackButton } from "#/widgets/feedback/index.ts";
import { HowToPlay } from "#/widgets/how-to-play/index.ts";

import type { DebugMonitor } from "#/pages/puzzle-tile/model/debug-stats.ts";
import type { PlayMenu as PlayMenuStore } from "#/pages/puzzle-tile/model/play-menu.ts";
import type { TileClient } from "#/pages/puzzle-tile/model/tile-client.ts";

type PuzzleTilePageProps = {
  roomId: string;
  client: TileClient;
  menu: PlayMenuStore;
  debug: DebugMonitor | null;
};

export const PuzzleTilePage = ({ roomId, client, menu, debug }: PuzzleTilePageProps) => {
  const locale = useLocale();
  const tile = useDeferredValue(useSyncExternalStore(client.subscribe, client.getSnapshot));
  const menuView = useSyncExternalStore(menu.subscribe, menu.getSnapshot).view;
  const calibrationFormId = useId();
  const fullscreenTitleId = useId();
  const phase = tile.state?.phase ?? "lobby";
  const self = tile.state?.puzzle?.placements.find((p) => p.id === client.deviceId);
  const letter = tile.lettersShown
    ? tile.state?.tiles.find((t) => t.id === client.deviceId)?.letter
    : undefined;
  const judgement = tile.state?.judgement;
  const ownResult = judgement && ownPinches(judgement.results, client.deviceId);
  const full = (tile.state?.puzzle?.placements.length ?? 0) >= PUZZLE_LIMITS.maxTiles;
  const refused =
    tile.status === "rejected" ||
    tile.status === "full" ||
    tile.status === "removed" ||
    tile.status === "closed";
  const step = setupStepOf(tile);

  return (
    <>
      {phase === "lobby" || !self ? (
        <Screen
          step={step}
          back={
            step === "calibrate" ? (
              <BackButton
                onClick={() => {
                  client.setCardReady(false);
                }}
              />
            ) : (
              <BackButton to="/puzzles/join" />
            )
          }
          status={!refused && <FeedbackButton />}
          heading={
            <>
              <VisuallyHidden as="h1">
                <span translate="no">{APP_NAME}</span>
                <span>{{ en: ` room ${roomId}`, ja: `のルーム${roomId}` }[locale]}</span>
              </VisuallyHidden>
              <LiveStatus>
                {
                  {
                    en: {
                      calibrate: "Adjust to your card",
                      connecting: {
                        closed: "This room was closed",
                        connecting: "Joining the room…",
                        full: "Couldn't join",
                        open: "",
                        reconnecting: "Reconnecting…",
                        rejected: "Couldn't join",
                        removed: "Couldn't join",
                        replaced: "Open in another tab",
                      }[tile.status],
                      fullscreen: "Go full screen to start",
                      guide: "Match up, then pinch",
                      prepare: "Get a card ready",
                      ready:
                        phase === "lobby"
                          ? "You're ready!"
                          : full
                            ? "The room is full"
                            : "Joining the room…",
                    },
                    ja: {
                      calibrate: "カードの幅に合わせて調整",
                      connecting: {
                        closed: "ルームが終了しました",
                        connecting: "ルームに参加中…",
                        full: "参加できませんでした",
                        open: "",
                        reconnecting: "再接続中…",
                        rejected: "参加できませんでした",
                        removed: "参加できませんでした",
                        replaced: "別のタブで開いています",
                      }[tile.status],
                      fullscreen: "全画面表示にして開始",
                      guide: "映像を合わせてピンチ",
                      prepare: "カードを準備してください",
                      ready:
                        phase === "lobby"
                          ? "準備完了！"
                          : full
                            ? "ルームは満員です"
                            : "ルームに参加中…",
                    },
                  }[locale][step]
                }
              </LiveStatus>
            </>
          }
          actions={
            step === "fullscreen" ? (
              <Button
                variant="primary"
                icon={<ArrowsOutIcon weight="bold" aria-hidden="true" />}
                onClick={() => {
                  client.enterFullscreen();
                }}
              >
                {{ en: "Go full screen", ja: "全画面表示" }[locale]}
              </Button>
            ) : step === "prepare" ? (
              <Button
                variant="primary"
                direction="forward"
                icon={<CheckIcon weight="bold" aria-hidden="true" />}
                onClick={() => {
                  client.setCardReady(true);
                }}
              >
                {{ en: "Ready", ja: "準備できた" }[locale]}
              </Button>
            ) : step === "calibrate" ? (
              <Button
                type="submit"
                form={calibrationFormId}
                variant="primary"
                icon={<CheckIcon weight="bold" aria-hidden="true" />}
              >
                {{ en: "Done", ja: "完了" }[locale]}
              </Button>
            ) : step === "connecting" ? (
              <HomeButton
                className={refused || tile.status === "replaced" ? undefined : styles.late}
              />
            ) : (
              step === "guide" && (
                <>
                  <Button
                    variant="primary"
                    icon={<CheckIcon weight="bold" aria-hidden="true" />}
                    onClick={() => {
                      client.finishGuide();
                    }}
                  >
                    {{ en: "Got it!", ja: "OK" }[locale]}
                  </Button>
                  <DrawnArrow
                    className={styles.nudge}
                    curl="M70 6C60 30 20 30 22 52c2 20 34 18 30 0C48 36 16 60 12 110"
                    head="M3 97l9 14 12-11"
                  />
                </>
              )
            )
          }
        >
          {step === "guide" && <HowToPlay />}
          {step === "fullscreen" && (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              className={styles.badgeButton}
              onClick={() => {
                client.enterFullscreen();
              }}
            >
              <ClayBadge tone="primary" icon="expand" />
            </button>
          )}
          {(step === "ready" || step === "connecting") && (
            <ClayBadge
              tone={
                step === "ready"
                  ? phase === "lobby"
                    ? "success"
                    : "waiting"
                  : refused
                    ? "danger"
                    : "waiting"
              }
              icon={
                step === "ready"
                  ? phase === "lobby"
                    ? "check"
                    : "dots"
                  : refused
                    ? "cross"
                    : "dots"
              }
            />
          )}
          {tile.status === "full" && (
            <p className={styles.note}>
              <Ink>{{ en: "This room is full.", ja: "このルームは満員です。" }[locale]}</Ink>
            </p>
          )}
          {tile.status === "closed" && (
            <p className={styles.note}>
              <Ink>{{ en: "The host left.", ja: "ホストが退出しました。" }[locale]}</Ink>
            </p>
          )}
          {tile.status === "removed" && (
            <p className={styles.note}>
              <Ink>{{ en: "You were removed.", ja: "ルームから削除されました。" }[locale]}</Ink>
            </p>
          )}
          {step === "prepare" && <CardPreparation />}
          {step === "calibrate" && (
            <CardCalibration
              formId={calibrationFormId}
              initialWidthPx={CARD_SHORT_SIDE_MM / tile.detection.size.mmPerPx}
              onConfirm={(widthPx) => {
                client.calibrateWithCard(widthPx);
              }}
            />
          )}
          {step === "ready" &&
            phase === "lobby" &&
            tile.fullscreen === "unsupported" &&
            (tile.detection.platform === "iPhone" || tile.detection.platform === "iPad") && (
              <AddToHomeScreen platform={tile.detection.platform} />
            )}
        </Screen>
      ) : (
        <main
          className={
            tile.fullscreen === "standalone" ? `${styles.root} ${styles.standalone}` : styles.root
          }
        >
          <VisuallyHidden as="h1">
            <span translate="no">{APP_NAME}</span>
            <span>{{ en: ` room ${roomId}`, ja: `のルーム${roomId}` }[locale]}</span>
          </VisuallyHidden>
          <canvas
            ref={client.attachCanvas}
            className={styles.canvas}
            role="img"
            aria-label={
              { en: "Your part of the picture", ja: "この端末に表示される映像の一部" }[locale]
            }
            onPointerDown={(event) => {
              client.trackPointer("down", event);
              menu.trackPointer("down", event, phase === "playing");
            }}
            onPointerMove={(event) => {
              client.trackPointer("move", event);
            }}
            onPointerUp={(event) => {
              client.trackPointer("up", event);
              menu.trackPointer("up", event, phase === "playing");
            }}
            onPointerCancel={(event) => {
              client.trackPointer("cancel", event);
              menu.trackPointer("cancel", event, phase === "playing");
            }}
            onPointerLeave={(event) => {
              client.trackPointer("up", event);
              menu.trackPointer("cancel", event, phase === "playing");
            }}
          />

          {phase === "playing" && (
            <Button
              className={styles.menuOpener}
              aria-expanded={menuView === "menu"}
              onClick={() => {
                menu.show(menuView === "menu" ? "closed" : "menu");
              }}
            >
              {{ en: "Menu", ja: "メニュー" }[locale]}
            </Button>
          )}

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={fullscreenTitleId}
            className={styles.fullscreenDialog}
            data-open={tile.fullscreen === "off" ? "" : undefined}
          >
            <div className={styles.fullscreenBody}>
              <h2 id={fullscreenTitleId} className={styles.dialogTitle}>
                {{ en: "Go full screen", ja: "全画面表示にして" }[locale]}
                <br />
                {{ en: "to keep playing", ja: "続けてください" }[locale]}
              </h2>
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                className={styles.badgeButton}
                onClick={() => {
                  client.enterFullscreen();
                }}
              >
                <ClayBadge tone="primary" icon="expand" />
              </button>
            </div>
            <Button
              ref={(button) => {
                if (tile.fullscreen === "off") {
                  button?.focus();
                }
              }}
              variant="primary"
              className={styles.fullscreenAction}
              icon={<ArrowsOutIcon weight="bold" aria-hidden="true" />}
              onClick={() => {
                client.enterFullscreen();
              }}
            >
              {{ en: "Go full screen", ja: "全画面表示" }[locale]}
            </Button>
          </div>

          {phase === "playing" && judgement && ownResult && (
            <div key={judgement.at} className={styles.result}>
              <ClayBadge
                tone={ownResult.outcome === "linked" ? "success" : "danger"}
                icon={ownResult.outcome === "linked" ? "check" : "cross"}
                size="large"
              />
            </div>
          )}

          {phase === "solved" && (
            <div
              className={styles.cleared}
              style={{ rotate: `${-(tile.screenAngle + self.rotation)}deg` }}
            >
              <ClayBadge tone="success" icon="check" size="large" />
              <p className={styles.clearedText}>{{ en: "Solved!", ja: "完成！" }[locale]}</p>
            </div>
          )}

          {tile.countdown !== null && (
            <div
              className={styles.countdown}
              style={{ rotate: `${-(tile.screenAngle + self.rotation)}deg` }}
              aria-hidden="true"
            >
              <span key={tile.countdown} className={styles.countdownNumber}>
                {tile.countdown}
              </span>
            </div>
          )}

          {phase === "playing" &&
            tile.countdown === null &&
            tile.status === "open" &&
            tile.mediaStatus === "loading" &&
            !tile.state?.streamStopped && (
              <div className={styles.buffering} style={{ rotate: `${-tile.screenAngle}deg` }}>
                <span className={styles.bufferingBadge}>
                  <Spinner size="large" />
                </span>
                <LiveStatus className={styles.bufferingText}>
                  {{ en: "Starting the video…", ja: "動画を開始中…" }[locale]}
                </LiveStatus>
              </div>
            )}

          {(tile.status !== "open" || tile.mediaStatus === "error") && (
            <div className={styles.notice} inert={tile.fullscreen === "off"}>
              <p className={styles.noticeText}>
                {tile.status === "open"
                  ? { en: "Couldn't load", ja: "読み込めませんでした" }[locale]
                  : {
                      en: {
                        closed: "The host left",
                        connecting: "Reconnecting…",
                        full: "This room is full",
                        reconnecting: "Reconnecting…",
                        rejected: "Couldn't join",
                        removed: "You were removed",
                        replaced: "Open in another tab",
                      },
                      ja: {
                        closed: "ホストが退出しました",
                        connecting: "再接続中…",
                        full: "このルームは満員です",
                        reconnecting: "再接続中…",
                        rejected: "参加できませんでした",
                        removed: "ルームから削除されました",
                        replaced: "別のタブで開いています",
                      },
                    }[locale][tile.status]}
              </p>
              <HomeButton
                className={
                  tile.status === "connecting" || tile.status === "reconnecting"
                    ? `${styles.noticeAction} ${styles.late}`
                    : styles.noticeAction
                }
              />
            </div>
          )}

          <div
            className={styles.stoppedDialog}
            data-open={tile.state?.puzzle && tile.state.streamStopped ? "" : undefined}
          >
            <h2 className={styles.dialogTitle}>
              {{ en: "The host stopped", ja: "ホストが動画を" }[locale]}
              <br />
              {{ en: "the video", ja: "停止しました" }[locale]}
            </h2>
            <ClayBadge tone="waiting" icon="dots" />
          </div>
        </main>
      )}
      {letter && (
        <div className={styles.letter} aria-hidden="true">
          <span
            className={`${styles.countdownNumber} ${styles.letterBadge}`}
            style={self && { rotate: `${-(tile.screenAngle + self.rotation)}deg` }}
          >
            {letter}
          </span>
        </div>
      )}
      <PlayMenu
        view={phase === "playing" && self ? menuView : "closed"}
        playing={phase === "playing" && self !== undefined}
        onView={(view) => {
          menu.show(view);
        }}
      />
      {phase === "playing" && self && <ReloadPrompt />}
      {debug && <DebugOverlay monitor={debug} />}
      <LiveStatus className={styles.announcer}>
        <VisuallyHidden>
          {[
            letter && { en: `This phone is ${letter}.`, ja: `この端末は${letter}です。` }[locale],
            self &&
              tile.countdown !== null &&
              {
                en: "Shuffled. A new round is about to start",
                ja: "シャッフルしました。まもなく次が始まります",
              }[locale],
            phase === "playing" &&
              judgement &&
              ownResult &&
              {
                en: {
                  alone: "The other phone's touch wasn't detected",
                  apart: "Those two phones aren't neighbors",
                  flipped: "A phone is facing the wrong way",
                  linked: `Connected. ${judgement.remaining} to go`,
                  shifted: "Pinch at the same spot on both phones",
                },
                ja: {
                  alone: "もう一方の端末のタッチを検出できませんでした",
                  apart: "その2台は隣り合っていません",
                  flipped: "端末の向きが違います",
                  linked: `つながりました。残り${judgement.remaining}か所`,
                  shifted: "2台の同じ位置をつまんでください",
                },
              }[locale][ownResult.outcome],
            phase !== "lobby" &&
              tile.state?.streamStopped &&
              { en: "The host stopped the video", ja: "ホストが動画を停止しました" }[locale],
            phase === "solved" && { en: "Puzzle solved", ja: "パズルが完成しました" }[locale],
          ]
            .filter(Boolean)
            .join(" ")}
        </VisuallyHidden>
      </LiveStatus>
    </>
  );
};
