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
import { AdminAnnouncer } from "#/pages/puzzle-admin/ui/AdminAnnouncer/index.ts";
import { AdminHeading } from "#/pages/puzzle-admin/ui/AdminHeading/index.ts";
import { BackgroundDialog } from "#/pages/puzzle-admin/ui/BackgroundDialog/index.ts";
import { ConnectionStatus } from "#/pages/puzzle-admin/ui/ConnectionStatus/index.ts";
import { DevicePanel } from "#/pages/puzzle-admin/ui/DevicePanel/index.ts";
import { KindChoices } from "#/pages/puzzle-admin/ui/KindChoices/index.ts";
import { LiveSource } from "#/pages/puzzle-admin/ui/LiveSource/index.ts";
import { PhoneHostDialog } from "#/pages/puzzle-admin/ui/PhoneHostDialog/index.ts";
import styles from "#/pages/puzzle-admin/ui/PuzzleAdminPage/PuzzleAdminPage.module.css";
import { QrCode } from "#/pages/puzzle-admin/ui/QrCode/index.ts";
import { RoomCode } from "#/pages/puzzle-admin/ui/RoomCode/index.ts";
import { ShuffleDialog } from "#/pages/puzzle-admin/ui/ShuffleDialog/index.ts";
import { SolvedResult } from "#/pages/puzzle-admin/ui/SolvedResult/index.ts";
import { VideoChoices } from "#/pages/puzzle-admin/ui/VideoChoices/index.ts";
import { pathIn, useLocale } from "#/shared/lib/locale.ts";
import {
  BackButton,
  Button,
  DebugOverlay,
  GlassDialog,
  Ink,
  LiveStatus,
  Screen,
} from "#/shared/ui/index.ts";
import { FeedbackButton } from "#/widgets/feedback/index.ts";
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
  phoneHostWarning: boolean;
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
  phoneHostWarning,
}: PuzzleAdminPageProps) => {
  const locale = useLocale();
  const admin = useDeferredValue(useSyncExternalStore(client.subscribe, client.getSnapshot));
  const publishing = useSyncExternalStore(publisher.subscribe, publisher.getSnapshot);
  const adminPath = pathIn(locale, `/puzzles/${roomId}/admin`);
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
  const qrLabel = {
    en: `QR code for the join URL: ${joinUrl}`,
    ja: `参加用URLのQRコード: ${joinUrl}`,
  }[locale];
  const guiding = { en: "Reading the guide", ja: "遊び方を確認中" }[locale];

  return (
    <>
      {admin.status === "closed" && <Navigate to={pathIn(locale, "/")} replace />}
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
            <ConnectionStatus status={admin.status} />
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
                  {{ en: "Add a phone", ja: "端末を追加" }[locale]}
                </Button>
              )}
              <FeedbackButton />
              <HelpButton />
            </div>
          </>
        }
        heading={
          view === "solved" ? undefined : (
            <AdminHeading
              view={view}
              mode={mode ?? "screen"}
              lostSource={sourceLost ? source : null}
            />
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
                {{ en: "Next", ja: "次へ" }[locale]}
              </Button>
            )}
            {view === "gather" && mode === "camera" && canStart && (
              <Button
                to={`${adminPath}/camera`}
                variant="primary"
                icon={<CameraIcon weight="bold" aria-hidden="true" />}
              >
                {{ en: "Use the camera", ja: "カメラを使用" }[locale]}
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
                    {{ en: "Let's play!", ja: "スタート" }[locale]}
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
                {
                  {
                    en: view === "solved" ? "Shuffle and replay!" : "Shuffle",
                    ja: view === "solved" ? "シャッフルしてもう一度" : "シャッフル",
                  }[locale]
                }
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
                  {
                    {
                      en: view === "solved" ? "Shuffle and replay!" : "Shuffle",
                      ja: view === "solved" ? "シャッフルしてもう一度" : "シャッフル",
                    }[locale]
                  }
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
                <QrCode value={joinUrl} label={qrLabel} />
              </div>
              <RoomCode roomId={roomId} />
            </div>
            {mode !== "camera" && <form id={startFormId} action={startAction} hidden />}
            <div className={connected.length > 0 ? styles.joinedFilled : styles.joined}>
              <DevicePanel
                tiles={connected}
                statusOf={(tile) => (tile.ready ? "" : guiding)}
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
                      : { en: "Offline", ja: "オフライン" }[locale]
                    : tile.ready
                      ? { en: "Waiting", ja: "待機中" }[locale]
                      : guiding
                }
                lettersShown={admin.lettersShown}
                client={client}
              />
            </div>
            <GlassDialog ref={addPhoneRef} title={{ en: "Add a phone", ja: "端末を追加" }[locale]}>
              <div className={styles.qr}>
                <QrCode value={joinUrl} label={qrLabel} />
              </div>
              <RoomCode roomId={roomId} surface="glass" />
            </GlassDialog>
            <ShuffleDialog
              ref={shuffleRef}
              title={
                {
                  en: view === "solved" ? "Shuffle and replay?" : "Shuffle and start over?",
                  ja:
                    view === "solved"
                      ? "シャッフルしてもう一度遊びますか？"
                      : "シャッフルしてやり直しますか？",
                }[locale]
              }
              startAction={startAction}
              starting={starting}
              ready={shuffleReady}
              message={startMessage}
            >
              <div className={styles.otherVideos}>
                <VideoChoices
                  publishing={publishing}
                  prepare={publisher.prepareVideo}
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
      <AdminAnnouncer
        starting={starting}
        solved={view === "solved"}
        joined={view === "gather" ? connected.length : null}
        inRoom={(view === "playing" || view === "solved") && state ? state.tiles.length : null}
      />
      {debug && <DebugOverlay monitor={debug} />}
      {view === "playing" && <BackgroundDialog />}
      {phoneHostWarning && <PhoneHostDialog />}
    </>
  );
};
