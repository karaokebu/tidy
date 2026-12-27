import { useActionState, useId, useDeferredValue, useRef, useSyncExternalStore } from "react";

import {
  CameraIcon,
  CaretRightIcon,
  PlayIcon,
  QrCodeIcon,
  ShuffleIcon,
} from "@phosphor-icons/react";
import { Navigate } from "react-router";
import { PUZZLE_LIMITS } from "websocket-contract";

import { playSeconds } from "#/entities/puzzle/index.ts";
import { BackgroundDialog } from "#/pages/puzzle-admin/ui/BackgroundDialog/index.ts";
import { DevicePanel } from "#/pages/puzzle-admin/ui/DevicePanel/index.ts";
import { KindChoices } from "#/pages/puzzle-admin/ui/KindChoices/index.ts";
import { LiveSource } from "#/pages/puzzle-admin/ui/LiveSource/index.ts";
import styles from "#/pages/puzzle-admin/ui/PuzzleAdminPage/PuzzleAdminPage.module.css";
import { QrCode } from "#/pages/puzzle-admin/ui/QrCode/index.ts";
import { RoomCode } from "#/pages/puzzle-admin/ui/RoomCode/index.ts";
import { ShuffleDialog } from "#/pages/puzzle-admin/ui/ShuffleDialog/index.ts";
import { SolvedResult } from "#/pages/puzzle-admin/ui/SolvedResult/index.ts";
import { VideoChoices } from "#/pages/puzzle-admin/ui/VideoChoices/index.ts";
import {
  BackButton,
  Button,
  DebugOverlay,
  GlassDialog,
  Ink,
  VisuallyHidden,
  LiveStatus,
  Screen,
} from "#/shared/ui/index.ts";
import { HelpButton } from "#/widgets/how-to-play/index.ts";

import type { AdminClient, MEDIA_MODES } from "#/pages/puzzle-admin/model/admin-client.ts";
import type { DebugMonitor } from "#/pages/puzzle-admin/model/debug-stats.ts";
import type { PublishController } from "#/pages/puzzle-admin/model/publish-controller.ts";

type PuzzleAdminPageProps = {
  roomId: string;
  joinUrl: string;
  client: AdminClient;
  publisher: PublishController;
  debug: DebugMonitor | null;
  chosenMode: (typeof MEDIA_MODES)[number] | null;
  gathering: boolean;
  screenCapture: boolean;
};

export const PuzzleAdminPage = ({
  roomId,
  joinUrl,
  client,
  publisher,
  debug,
  chosenMode: mode,
  gathering,
  screenCapture,
}: PuzzleAdminPageProps) => {
  const admin = useDeferredValue(useSyncExternalStore(client.subscribe, client.getSnapshot));
  const publishing = useSyncExternalStore(publisher.subscribe, publisher.getSnapshot);
  const adminPath = `/puzzles/${roomId}/admin`;
  const startFormId = useId();
  const addPhoneRef = useRef<HTMLDialogElement>(null);
  const shuffleRef = useRef<HTMLDialogElement>(null);
  const [startMessage, startAction, starting] = useActionState((_previous: string) => {
    const message = client.start();
    if (message === "") {
      shuffleRef.current?.close();
    }
    return message;
  }, "");
  const { state } = admin;
  const phase = state?.phase ?? "lobby";
  const modeSource = mode === "video" ? "file" : mode === "screen" ? "screen" : "camera";
  const source = phase === "lobby" ? modeSource : (publishing.kind ?? modeSource);
  const live = publishing.status === "live" && publishing.kind === source;
  const connected = state?.tiles.filter((t) => t.connected) ?? [];
  const canStart =
    admin.status === "open" &&
    connected.length >= PUZZLE_LIMITS.minTiles &&
    connected.length <= PUZZLE_LIMITS.maxTiles &&
    connected.every((t) => t.ready);
  const view =
    phase === "lobby"
      ? mode === null
        ? "choose"
        : mode === "camera"
          ? gathering || !canStart
            ? "gather"
            : "media"
          : gathering && live
            ? "gather"
            : "media"
      : phase;
  const videoRound = (view === "playing" || view === "solved") && source === "file";
  const shuffleReady = canStart && live;
  const sourceLost = view === "playing" && !live;
  const placedIds = state?.puzzle?.placements.map((p) => p.id) ?? [];
  const solvedSeconds = state && playSeconds(state);

  return (
    <>
      {admin.status === "closed" && <Navigate to="/" replace />}
      <Screen
        step={view === "media" && mode ? mode : view}
        fit
        compact={view === "media" && mode === "video"}
        side={
          view === "choose" || view === "media"
            ? undefined
            : view === "gather" && connected.length === 0
              ? "hidden"
              : "shown"
        }
        wide={view === "playing" || view === "solved"}
        status={
          <>
            <LiveStatus className={styles.connection}>
              {
                {
                  closed: "",
                  connecting: "Connecting…",
                  full: "This room is full",
                  open: "",
                  reconnecting: "Connection lost. Reconnecting…",
                  rejected: "Someone else is hosting this room",
                  removed: "Connection closed",
                  replaced: "Open in another tab",
                }[admin.status]
              }
            </LiveStatus>
            <div className={styles.headerActions}>
              {(view === "playing" || view === "solved") && (
                <Button
                  size="compact"
                  aria-haspopup="dialog"
                  onClick={() => {
                    addPhoneRef.current?.showModal();
                  }}
                  icon={<QrCodeIcon weight="bold" aria-hidden="true" />}
                >
                  Add a phone
                </Button>
              )}
              <HelpButton />
            </div>
          </>
        }
        heading={
          view === "solved" ? undefined : (
            <h1>
              {
                {
                  choose: "Choose what to show",
                  gather: "Invite phones",
                  media: {
                    camera: "Use the camera",
                    screen: "Choose a screen",
                    video: "Choose a video",
                  }[mode ?? "screen"],
                  playing: sourceLost
                    ? {
                        camera: "Use the camera",
                        file: "Choose a video",
                        screen: "Choose a screen",
                      }[source]
                    : "Line up & connect",
                }[view]
              }
            </h1>
          )
        }
        back={
          view === "choose" ? (
            <BackButton to="/" />
          ) : view === "media" ? (
            <BackButton to={mode === "camera" ? `${adminPath}/camera/gather` : adminPath} />
          ) : view === "gather" ? (
            <BackButton
              to={mode === "video" || mode === "screen" ? `${adminPath}/${mode}` : adminPath}
            />
          ) : (
            <BackButton
              onClick={() => {
                client.reset();
              }}
            />
          )
        }
        actions={
          <>
            {view === "media" && (mode === "video" || mode === "screen") && live && (
              <Button
                to={`${adminPath}/${mode}/gather`}
                variant="primary"
                icon={<CaretRightIcon weight="bold" aria-hidden="true" />}
              >
                Next
              </Button>
            )}
            {view === "gather" && mode === "camera" && canStart && (
              <Button
                to={`${adminPath}/camera`}
                variant="primary"
                icon={<CameraIcon weight="bold" aria-hidden="true" />}
              >
                Use the camera
              </Button>
            )}
            {canStart &&
              ((view === "gather" && mode !== "camera") ||
                (view === "media" && mode === "camera" && live)) && (
                <>
                  <Button
                    type="submit"
                    form={startFormId}
                    variant="primary"
                    pending={starting}
                    icon={<PlayIcon weight="bold" aria-hidden="true" />}
                  >
                    Let&apos;s play!
                  </Button>
                  <LiveStatus className={styles.startStatus}>
                    {startMessage && <Ink>{startMessage}</Ink>}
                  </LiveStatus>
                </>
              )}
            {videoRound && shuffleReady && (
              <Button
                variant={view === "solved" ? "primary" : "secondary"}
                aria-haspopup="dialog"
                onClick={() => {
                  shuffleRef.current?.showModal();
                }}
                icon={<ShuffleIcon weight="bold" aria-hidden="true" />}
              >
                {view === "solved" ? "Shuffle and replay!" : "Shuffle"}
              </Button>
            )}
            {(view === "playing" || view === "solved") && state?.puzzle && !videoRound && (
              <form action={startAction} className={styles.restart}>
                <Button
                  type="submit"
                  variant={view === "solved" ? "primary" : "secondary"}
                  pending={starting}
                  disabled={!canStart}
                  icon={<ShuffleIcon weight="bold" aria-hidden="true" />}
                >
                  {view === "solved" ? "Shuffle and replay!" : "Shuffle"}
                </Button>
              </form>
            )}
          </>
        }
      >
        {view === "gather" && (
          <>
            <div className={styles.stage}>
              <div className={styles.qr}>
                <QrCode value={joinUrl} label={`QR code for the join URL: ${joinUrl}`} />
              </div>
              <RoomCode roomId={roomId} />
            </div>
            {mode !== "camera" && <form id={startFormId} action={startAction} hidden />}
            <div className={connected.length > 0 ? styles.joinedFilled : styles.joined}>
              <DevicePanel
                tiles={connected}
                statusOf={(tile) => (tile.ready ? "" : "Reading the guide")}
                lettersShown={admin.lettersShown}
                client={client}
              />
            </div>
          </>
        )}

        {view === "choose" && <KindChoices adminPath={adminPath} screenCapture={screenCapture} />}

        {view === "media" && mode === "video" && (
          <LiveSource key={mode} publisher={publisher} publishing={publishing} source="file" />
        )}
        {view === "media" && mode === "screen" && (
          <LiveSource key={mode} publisher={publisher} publishing={publishing} source="screen" />
        )}
        {view === "media" && mode === "camera" && (
          <>
            <form id={startFormId} action={startAction} hidden />
            <LiveSource key={mode} publisher={publisher} publishing={publishing} source="camera" />
          </>
        )}
        {(view === "playing" || view === "solved") && state?.puzzle && (
          <>
            {view === "solved" && <SolvedResult seconds={solvedSeconds} />}
            <div className={styles.stage}>
              <LiveSource
                key={state.puzzle.startedAt}
                crops={view === "solved" ? "shown" : "toggle"}
                publisher={publisher}
                publishing={publishing}
                source={source}
              />
            </div>
            <div className={styles.phones}>
              <DevicePanel
                tiles={state.tiles}
                statusOf={(tile) =>
                  placedIds.includes(tile.id)
                    ? tile.connected
                      ? ""
                      : "Offline"
                    : tile.ready
                      ? "Waiting"
                      : "Reading the guide"
                }
                lettersShown={admin.lettersShown}
                client={client}
              />
            </div>
            <GlassDialog ref={addPhoneRef} title="Add a phone">
              <div className={styles.qr}>
                <QrCode value={joinUrl} label={`QR code for the join URL: ${joinUrl}`} />
              </div>
              <RoomCode roomId={roomId} surface="glass" />
            </GlassDialog>
            <ShuffleDialog
              ref={shuffleRef}
              title={view === "solved" ? "Shuffle and replay?" : "Shuffle and start over?"}
              startAction={startAction}
              starting={starting}
              ready={shuffleReady}
              message={startMessage}
            >
              <div className={styles.otherVideos}>
                <VideoChoices
                  publishing={publishing}
                  start={async (form) => {
                    const message = await client.startWithVideo(form);
                    if (message === "") {
                      shuffleRef.current?.close();
                    }
                    return message;
                  }}
                />
              </div>
            </ShuffleDialog>
          </>
        )}
      </Screen>
      <LiveStatus className={styles.announcer}>
        <VisuallyHidden>
          {[
            starting && "Starting…",
            view === "solved" && "Puzzle solved.",
            view === "gather" &&
              `${connected.length} ${connected.length === 1 ? "phone" : "phones"} joined`,
            (view === "playing" || view === "solved") &&
              state &&
              `${state.tiles.length} ${state.tiles.length === 1 ? "phone" : "phones"} in the room`,
          ]
            .filter(Boolean)
            .join(" ")}
        </VisuallyHidden>
      </LiveStatus>
      {debug && <DebugOverlay monitor={debug} />}
      <BackgroundDialog />
    </>
  );
};
