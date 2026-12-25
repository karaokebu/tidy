import { useDeferredValue, useId, useSyncExternalStore } from "react";

import { ArrowsOutIcon, CheckIcon } from "@phosphor-icons/react";
import { ownPinches } from "tiling-puzzle";
import { PUZZLE_LIMITS } from "websocket-contract";

import { CARD_SHORT_SIDE_MM } from "#/pages/puzzle-tile/model/device-catalog.ts";
import { AddToHomeScreen } from "#/pages/puzzle-tile/ui/AddToHomeScreen/index.ts";
import { CardCalibration } from "#/pages/puzzle-tile/ui/CardCalibration/index.ts";
import { DebugOverlay } from "#/pages/puzzle-tile/ui/DebugOverlay/index.ts";
import styles from "#/pages/puzzle-tile/ui/PuzzleTilePage/PuzzleTilePage.module.css";
import { APP_NAME } from "#/shared/config/index.ts";
import {
  BackButton,
  Button,
  ClayBadge,
  DrawnArrow,
  GlassDialog,
  HomeButton,
  Ink,
  LiveStatus,
  Screen,
  Spinner,
  VisuallyHidden,
} from "#/shared/ui/index.ts";
import { HowToPlay } from "#/widgets/how-to-play/index.ts";

import type { DebugMonitor } from "#/pages/puzzle-tile/model/debug-stats.ts";
import type { TileClient } from "#/pages/puzzle-tile/model/tile-client.ts";

type PuzzleTilePageProps = {
  roomId: string;
  client: TileClient;
  debug: DebugMonitor | null;
};

export const PuzzleTilePage = ({ roomId, client, debug }: PuzzleTilePageProps) => {
  const tile = useDeferredValue(useSyncExternalStore(client.subscribe, client.getSnapshot));
  const calibrationFormId = useId();
  const fullscreenTitleId = useId();
  const airdropHelpId = useId();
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
  const step =
    tile.status === "open"
      ? tile.fullscreen === "off"
        ? "fullscreen"
        : tile.detection.size.sizeSource === "estimate"
          ? "calibrate"
          : tile.guided
            ? "ready"
            : "guide"
      : "connecting";

  return (
    <>
      {phase === "lobby" || !self ? (
        <Screen
          step={step}
          back={<BackButton to="/puzzles/join" />}
          heading={
            <>
              <VisuallyHidden as="h1">
                <span translate="no">{APP_NAME}</span> room {roomId}
              </VisuallyHidden>
              <LiveStatus>
                {
                  {
                    calibrate: "Adjust to a bank card",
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
                    ready:
                      phase === "lobby"
                        ? "You're ready!"
                        : full
                          ? "The room is full"
                          : "Joining the room…",
                  }[step]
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
                Go full screen
              </Button>
            ) : step === "calibrate" ? (
              <Button
                type="submit"
                form={calibrationFormId}
                variant="primary"
                icon={<CheckIcon weight="bold" aria-hidden="true" />}
              >
                Done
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
                    Got it!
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
              <Ink>This room is full.</Ink>
            </p>
          )}
          {tile.status === "closed" && (
            <p className={styles.note}>
              <Ink>The host left.</Ink>
            </p>
          )}
          {tile.status === "removed" && (
            <p className={styles.note}>
              <Ink>You were removed.</Ink>
            </p>
          )}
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
            <span translate="no">{APP_NAME}</span> room {roomId}
          </VisuallyHidden>
          <canvas
            ref={client.attachCanvas}
            className={styles.canvas}
            role="img"
            aria-label="Your part of the picture"
            onPointerDown={(event) => {
              client.trackPointer("down", event);
            }}
            onPointerMove={(event) => {
              client.trackPointer("move", event);
            }}
            onPointerUp={(event) => {
              client.trackPointer("up", event);
            }}
            onPointerCancel={(event) => {
              client.trackPointer("cancel", event);
            }}
            onPointerLeave={(event) => {
              client.trackPointer("up", event);
            }}
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={fullscreenTitleId}
            className={styles.fullscreenDialog}
            data-open={tile.fullscreen === "off" ? "" : undefined}
          >
            <div className={styles.fullscreenBody}>
              <h2 id={fullscreenTitleId} className={styles.dialogTitle}>
                Go full screen
                <br />
                to keep playing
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
              Go full screen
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
              <p className={styles.clearedText}>Solved!</p>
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
                  {tile.state?.puzzle?.image.kind === "live"
                    ? "Starting the video…"
                    : "Loading the picture…"}
                </LiveStatus>
              </div>
            )}

          {(tile.status !== "open" || tile.mediaStatus === "error") && (
            <div className={styles.notice} inert={tile.fullscreen === "off"}>
              <p className={styles.noticeText}>
                {tile.status === "open"
                  ? "Couldn't load"
                  : {
                      closed: "The host left",
                      connecting: "Reconnecting…",
                      full: "This room is full",
                      reconnecting: "Reconnecting…",
                      rejected: "Couldn't join",
                      removed: "You were removed",
                      replaced: "Open in another tab",
                    }[tile.status]}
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
            data-open={
              tile.state?.puzzle?.image.kind === "live" && tile.state.streamStopped ? "" : undefined
            }
          >
            <h2 className={styles.dialogTitle}>
              The host stopped
              <br />
              the video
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
      {tile.airdropWarnings > 0 && (
        <GlassDialog
          key={tile.airdropWarnings}
          openOnMount
          title="Did AirDrop pop up?"
          describedBy={airdropHelpId}
        >
          <ClayBadge tone="info" icon="info" />
          <p id={airdropHelpId} className={styles.airdropHelp}>
            We recommend turning off AirDrop
          </p>
        </GlassDialog>
      )}
      {debug && <DebugOverlay monitor={debug} />}
      <LiveStatus className={styles.announcer}>
        <VisuallyHidden>
          {[
            letter && `This phone is ${letter}.`,
            self && tile.countdown !== null && "Shuffled. A new round is about to start",
            phase === "playing" &&
              judgement &&
              ownResult &&
              {
                alone: "The other phone's touch wasn't detected",
                apart: "Those two phones aren't neighbors",
                flipped: "A phone is facing the wrong way",
                linked: `Connected. ${judgement.remaining} to go`,
                shifted: "Pinch at the same spot on both phones",
              }[ownResult.outcome],
            phase !== "lobby" &&
              tile.state?.puzzle?.image.kind === "live" &&
              tile.state.streamStopped &&
              "The host stopped the video",
            phase === "solved" && "Puzzle solved",
          ]
            .filter(Boolean)
            .join(" ")}
        </VisuallyHidden>
      </LiveStatus>
    </>
  );
};
