import { useActionState, useId, useDeferredValue, useRef, useSyncExternalStore } from "react";

import {
  BroadcastIcon,
  CaretRightIcon,
  EyeIcon,
  EyeSlashIcon,
  FilmStripIcon,
  ImageIcon,
  PlayIcon,
  QrCodeIcon,
  QuestionIcon,
  ShuffleIcon,
  SwapIcon,
} from "@phosphor-icons/react";
import { Link, Navigate } from "react-router";
import { PUZZLE_LIMITS } from "websocket-contract";

import { mediaUrl } from "#/entities/puzzle/index.ts";
import { DeviceList } from "#/pages/puzzle-admin/ui/DeviceList/index.ts";
import { LayoutPreview } from "#/pages/puzzle-admin/ui/LayoutPreview/index.ts";
import { LiveSource } from "#/pages/puzzle-admin/ui/LiveSource/index.ts";
import { PictureChoices } from "#/pages/puzzle-admin/ui/PictureChoices/index.ts";
import styles from "#/pages/puzzle-admin/ui/PuzzleAdminPage/PuzzleAdminPage.module.css";
import { QrCode } from "#/pages/puzzle-admin/ui/QrCode/index.ts";
import { RollingNumber } from "#/pages/puzzle-admin/ui/RollingNumber/index.ts";
import { RoomCode } from "#/pages/puzzle-admin/ui/RoomCode/index.ts";
import { ShuffleDialog } from "#/pages/puzzle-admin/ui/ShuffleDialog/index.ts";
import { UploadErrorDialog } from "#/pages/puzzle-admin/ui/UploadErrorDialog/index.ts";
import {
  BackButton,
  Button,
  ClayBadge,
  DebugOverlay,
  GlassDialog,
  VisuallyHidden,
  LiveStatus,
  Screen,
} from "#/shared/ui/index.ts";
import { HowToPlay } from "#/widgets/how-to-play/index.ts";

import type { AdminClient, MEDIA_MODES } from "#/pages/puzzle-admin/model/admin-client.ts";
import type { PublishController } from "#/pages/puzzle-admin/model/publish-controller.ts";
import type { PublishMonitor } from "#/pages/puzzle-admin/model/publish-stats.ts";

type PuzzleAdminPageProps = {
  roomId: string;
  joinUrl: string;
  client: AdminClient;
  publisher: PublishController;
  debug: PublishMonitor | null;
  chosenMode: (typeof MEDIA_MODES)[number] | null;
  gathering: boolean;
  image: string | null;
};

export const PuzzleAdminPage = ({
  roomId,
  joinUrl,
  client,
  publisher,
  debug,
  chosenMode,
  gathering,
  image,
}: PuzzleAdminPageProps) => {
  const admin = useDeferredValue(useSyncExternalStore(client.subscribe, client.getSnapshot));
  const publishing = useSyncExternalStore(publisher.subscribe, publisher.getSnapshot);
  const streaming = publishing.plan === null || publishing.relayUrl !== null;
  const mode = streaming ? chosenMode : "picture";
  const adminPath = `/puzzles/${roomId}/admin`;
  const startFormId = useId();
  const pickFormId = useId();
  const addPhoneRef = useRef<HTMLDialogElement>(null);
  const helpRef = useRef<HTMLDialogElement>(null);
  const shuffleRef = useRef<HTMLDialogElement>(null);
  const changeVideoId = useId();
  const [upload, uploadAction, uploading] = useActionState(
    async (_previous: { at: number; message: string }, form: FormData) => ({
      at: Date.now(),
      message: await client.upload(form),
    }),
    { at: 0, message: "" },
  );
  const [startMessage, startAction, starting] = useActionState(
    async (_previous: string, form: FormData) => {
      const message = await client.start(form, publishing.source);
      if (message === "") {
        shuffleRef.current?.close();
      }
      return message;
    },
    "",
  );
  const { state } = admin;
  const phase = state?.phase ?? "lobby";
  const modeSource = mode === "video" ? "file" : "camera";
  const source = phase === "lobby" ? modeSource : (publishing.kind ?? modeSource);
  const live = publishing.status === "live" && publishing.kind === source;
  const connected = state?.tiles.filter((t) => t.connected) ?? [];
  const canStart =
    admin.status === "open" &&
    connected.length >= PUZZLE_LIMITS.minTiles &&
    connected.length <= PUZZLE_LIMITS.maxTiles &&
    connected.every((t) => t.ready);
  const chosen =
    mode === "picture"
      ? image !== null && (image !== "upload" || admin.uploadVersion !== null)
      : live;
  const view =
    phase === "lobby"
      ? mode === null
        ? "choose"
        : mode === "live"
          ? gathering || !canStart
            ? "gather"
            : "media"
          : gathering && chosen
            ? "gather"
            : "media"
      : phase;
  const videoPlaying =
    view === "playing" && state?.puzzle?.image.kind === "live" && source === "file";
  const placedIds = state?.puzzle?.placements.map((p) => p.id) ?? [];
  const previewUrl = state?.puzzle ? mediaUrl(state.puzzle.image, admin.uploadUrl) : null;
  const solvedSeconds =
    state?.puzzle && state.solvedAt !== null
      ? Math.max(Math.round((state.solvedAt - state.puzzle.startedAt) / 1000), 0)
      : null;

  return (
    <>
      {admin.status === "closed" && <Navigate to="/" replace />}
      <Screen
        step={view === "media" && mode ? mode : view}
        fit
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
                  className={styles.addCompact}
                  aria-haspopup="dialog"
                  onClick={() => {
                    addPhoneRef.current?.showModal();
                  }}
                  icon={<QrCodeIcon weight="bold" aria-hidden="true" />}
                >
                  Add a phone
                </Button>
              )}
              <Button
                className={styles.helpOpen}
                aria-label="How to play"
                aria-haspopup="dialog"
                onClick={() => {
                  helpRef.current?.showModal();
                }}
              >
                <QuestionIcon weight="bold" aria-hidden="true" />
              </Button>
            </div>
          </>
        }
        heading={
          view === "solved" ? undefined : view === "gather" ? (
            <h1 aria-live="polite" aria-atomic="true">
              <RollingNumber value={connected.length} />{" "}
              {connected.length === 1 ? "phone" : "phones"} joined
            </h1>
          ) : (
            <h1>
              {
                {
                  choose: "Choose what to show",
                  media: {
                    live: "Go live",
                    picture: "Choose a picture",
                    video: "Choose a video",
                  }[mode ?? "picture"],
                  playing: "Line up & connect",
                }[view]
              }
            </h1>
          )
        }
        back={
          view === "choose" ? (
            <BackButton to="/" />
          ) : view === "media" ? (
            <BackButton
              to={mode === "live" ? `${adminPath}/live/gather` : streaming ? adminPath : "/"}
            />
          ) : view === "gather" ? (
            <BackButton
              to={
                mode === "picture"
                  ? `${adminPath}/picture?${new URLSearchParams({ image: image ?? "" })}`
                  : mode === "video"
                    ? `${adminPath}/video`
                    : adminPath
              }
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
            {view === "media" && mode === "picture" && (
              <Button
                type="submit"
                form={pickFormId}
                variant="primary"
                direction="forward"
                icon={<CaretRightIcon weight="bold" aria-hidden="true" />}
              >
                Next
              </Button>
            )}
            {view === "media" && mode === "video" && live && (
              <Button
                to={`${adminPath}/video/gather`}
                variant="primary"
                icon={<CaretRightIcon weight="bold" aria-hidden="true" />}
              >
                Next
              </Button>
            )}
            {view === "gather" && mode === "live" && canStart && (
              <Button
                to={`${adminPath}/live`}
                variant="primary"
                icon={<BroadcastIcon weight="bold" aria-hidden="true" />}
              >
                Go live
              </Button>
            )}
            {canStart &&
              ((view === "gather" && mode !== "live") ||
                (view === "media" && mode === "live" && live)) && (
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
                  <LiveStatus className={styles.startStatus}>{startMessage}</LiveStatus>
                </>
              )}
            {videoPlaying && live && (
              <Button
                onClick={() => {
                  document.querySelector<HTMLElement>(`#${CSS.escape(changeVideoId)}`)?.click();
                }}
                icon={<SwapIcon weight="bold" aria-hidden="true" />}
              >
                Change video
              </Button>
            )}
            {(view === "playing" || view === "solved") && state?.puzzle && !videoPlaying && (
              <form action={startAction} className={styles.restart}>
                <input
                  type="hidden"
                  name="image"
                  value={
                    state.puzzle.image.kind === "sample"
                      ? state.puzzle.image.id
                      : state.puzzle.image.kind
                  }
                />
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
            <div className={styles.qr}>
              <QrCode value={joinUrl} label={`QR code for the join URL: ${joinUrl}`} />
            </div>
            <RoomCode roomId={roomId} />
            {mode !== "live" && (
              <form id={startFormId} action={startAction} hidden>
                <input
                  type="hidden"
                  name="image"
                  value={mode === "picture" ? (image ?? "") : "live"}
                />
              </form>
            )}
            <div className={connected.length > 0 ? styles.joinedFilled : styles.joined}>
              <DeviceList
                tiles={connected}
                statusOf={(tile) => (tile.ready ? "" : "Reading the guide")}
                onRemove={(id) => {
                  client.remove(id);
                }}
              />
            </div>
          </>
        )}

        {view === "choose" && (
          <nav aria-label="What to show" className={styles.kinds}>
            {[
              {
                icon: <ImageIcon weight="duotone" aria-hidden="true" />,
                label: "Picture",
                to: "picture",
              },
              {
                icon: <FilmStripIcon weight="duotone" aria-hidden="true" />,
                label: "Video",
                to: "video",
              },
              {
                icon: <BroadcastIcon weight="duotone" aria-hidden="true" />,
                label: "Live",
                to: "live/gather",
              },
            ].map((kind) => (
              <Link
                key={kind.to}
                to={`${adminPath}/${kind.to}`}
                prefetch="intent"
                className={styles.kind}
                onClick={() => {
                  document.documentElement.dataset.direction = "forward";
                }}
              >
                <span className={styles.kindIcon}>{kind.icon}</span>
                {kind.label}
              </Link>
            ))}
          </nav>
        )}

        {view === "media" && mode === "video" && (
          <LiveSource
            key={mode}
            publisher={publisher}
            publishing={publishing}
            source="file"
            changeVideoId={changeVideoId}
          />
        )}
        {view === "media" && mode === "live" && (
          <>
            <form id={startFormId} action={startAction} hidden>
              <input type="hidden" name="image" value="live" />
            </form>
            <LiveSource key={mode} publisher={publisher} publishing={publishing} source="camera" />
          </>
        )}
        {view === "media" && mode === "picture" && (
          <PictureChoices
            formId={pickFormId}
            action={`${adminPath}/picture/gather`}
            selected={image}
            uploadUrl={admin.uploadUrl}
            uploadAction={uploadAction}
            uploading={uploading}
          />
        )}

        {(view === "playing" || view === "solved") && state?.puzzle && (
          <>
            {view === "solved" && (
              <VisuallyHidden>
                <h1>Solved!</h1>
              </VisuallyHidden>
            )}
            {view === "solved" && <ClayBadge tone="success" icon="check" />}
            {view === "solved" && solvedSeconds !== null && (
              <p className={styles.progress}>
                Time: {Math.floor(solvedSeconds / 60)}m {solvedSeconds % 60}s
              </p>
            )}
            {state.puzzle.image.kind === "live" && (
              <LiveSource
                key={state.puzzle.startedAt}
                crops={view === "solved" ? "shown" : "toggle"}
                publisher={publisher}
                publishing={publishing}
                source={source}
                changeVideoId={changeVideoId}
                canShuffle={canStart}
                onShuffle={
                  videoPlaying
                    ? () => {
                        shuffleRef.current?.showModal();
                      }
                    : undefined
                }
              />
            )}
            {state.puzzle.image.kind === "live" ? null : view === "solved" ? (
              <div className={styles.solution}>
                <LayoutPreview
                  placements={state.puzzle.placements}
                  tiles={state.tiles}
                  imageUrl={previewUrl}
                />
              </div>
            ) : (
              <div key={state.puzzle.startedAt} className={styles.solutionReveal}>
                <span className={styles.solutionPreview}>
                  <LayoutPreview
                    placements={state.puzzle.placements}
                    tiles={state.tiles}
                    imageUrl={previewUrl}
                  />
                </span>
                <label className={styles.reveal}>
                  <input
                    type="checkbox"
                    className={styles.solutionInput}
                    aria-label="Reveal the answer"
                  />
                  <EyeIcon className={styles.revealShow} weight="bold" aria-hidden="true" />
                  <EyeSlashIcon className={styles.revealHide} weight="bold" aria-hidden="true" />
                  <span className={styles.revealShow}>Reveal the answer</span>
                </label>
              </div>
            )}
            <DeviceList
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
              onRemove={(id) => {
                client.remove(id);
              }}
            />
            <GlassDialog ref={addPhoneRef} title="Add a phone">
              <div className={styles.qr}>
                <QrCode value={joinUrl} label={`QR code for the join URL: ${joinUrl}`} />
              </div>
              <RoomCode roomId={roomId} surface="glass" />
            </GlassDialog>
            <ShuffleDialog
              ref={shuffleRef}
              startAction={startAction}
              starting={starting}
              canStart={canStart}
              message={startMessage}
            />
          </>
        )}
      </Screen>
      <GlassDialog ref={helpRef} title="Match up, then pinch">
        <HowToPlay />
      </GlassDialog>
      <LiveStatus className={styles.announcer}>
        <VisuallyHidden>
          {uploading && "Uploading… "}
          {starting && "Starting… "}
          {view === "solved" && "Puzzle solved. "}
          {(view === "playing" || view === "solved") &&
            state &&
            `${state.tiles.length} ${state.tiles.length === 1 ? "phone" : "phones"} in the room`}
        </VisuallyHidden>
      </LiveStatus>
      {debug && <DebugOverlay monitor={debug} />}
      {upload.message !== "" && (
        <UploadErrorDialog
          key={upload.at}
          kind="image"
          message={upload.message}
          uploadAction={uploadAction}
        />
      )}
    </>
  );
};
