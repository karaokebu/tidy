import { useActionState, useId, useDeferredValue, useRef, useSyncExternalStore } from "react";

import {
  CameraIcon,
  CaretRightIcon,
  EyeIcon,
  EyeSlashIcon,
  PlayIcon,
  QrCodeIcon,
  ShuffleIcon,
} from "@phosphor-icons/react";
import { Navigate } from "react-router";
import { PUZZLE_LIMITS } from "websocket-contract";

import { mediaUrl } from "#/entities/puzzle/index.ts";
import { DevicePanel } from "#/pages/puzzle-admin/ui/DevicePanel/index.ts";
import { KindChoices } from "#/pages/puzzle-admin/ui/KindChoices/index.ts";
import { LayoutPreview } from "#/pages/puzzle-admin/ui/LayoutPreview/index.ts";
import { LiveSource } from "#/pages/puzzle-admin/ui/LiveSource/index.ts";
import { OtherPictures } from "#/pages/puzzle-admin/ui/OtherPictures/index.ts";
import { PictureChoices } from "#/pages/puzzle-admin/ui/PictureChoices/index.ts";
import styles from "#/pages/puzzle-admin/ui/PuzzleAdminPage/PuzzleAdminPage.module.css";
import { QrCode } from "#/pages/puzzle-admin/ui/QrCode/index.ts";
import { RoomCode } from "#/pages/puzzle-admin/ui/RoomCode/index.ts";
import { ShuffleDialog } from "#/pages/puzzle-admin/ui/ShuffleDialog/index.ts";
import { SolvedResult } from "#/pages/puzzle-admin/ui/SolvedResult/index.ts";
import { UploadErrorDialog } from "#/pages/puzzle-admin/ui/UploadErrorDialog/index.ts";
import { VideoChoices } from "#/pages/puzzle-admin/ui/VideoChoices/index.ts";
import { YoutubePlayer } from "#/pages/puzzle-admin/ui/YoutubePlayer/index.ts";
import {
  BackButton,
  Button,
  GlassDialog,
  Ink,
  VisuallyHidden,
  LiveStatus,
  Screen,
} from "#/shared/ui/index.ts";
import { HelpButton } from "#/widgets/how-to-play/index.ts";

import type { AdminClient, MEDIA_MODES } from "#/pages/puzzle-admin/model/admin-client.ts";
import type { PublishController } from "#/pages/puzzle-admin/model/publish-controller.ts";

type PuzzleAdminPageProps = {
  roomId: string;
  joinUrl: string;
  client: AdminClient;
  publisher: PublishController;
  chosenMode: (typeof MEDIA_MODES)[number] | null;
  gathering: boolean;
  image: string | null;
  modes: readonly (typeof MEDIA_MODES)[number][];
};

export const PuzzleAdminPage = ({
  roomId,
  joinUrl,
  client,
  publisher,
  chosenMode,
  gathering,
  image,
  modes,
}: PuzzleAdminPageProps) => {
  const admin = useDeferredValue(useSyncExternalStore(client.subscribe, client.getSnapshot));
  const publishing = useSyncExternalStore(publisher.subscribe, publisher.getSnapshot);
  const streaming = publishing.plan === null || publishing.relayUrl !== null;
  const mode = streaming ? chosenMode : "picture";
  const adminPath = `/puzzles/${roomId}/admin`;
  const startFormId = useId();
  const pickFormId = useId();
  const addPhoneRef = useRef<HTMLDialogElement>(null);
  const shuffleRef = useRef<HTMLDialogElement>(null);
  const [upload, uploadAction, uploading] = useActionState(
    async (_previous: { at: number; message: string }, form: FormData) => {
      const failure = await client.upload(form);
      if (failure !== "" || !form.has("image")) {
        return { at: Date.now(), message: failure };
      }
      const message = await client.start(form, null);
      if (message === "") {
        shuffleRef.current?.close();
      }
      return { at: Date.now(), message };
    },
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
  const modeSource =
    mode === "video" ? "file" : mode === "screen" || mode === "youtube" ? mode : "camera";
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
        : mode === "camera"
          ? gathering || !canStart
            ? "gather"
            : "media"
          : gathering && chosen
            ? "gather"
            : "media"
      : phase;
  const roundImage = state?.puzzle?.image;
  const videoRound =
    (view === "playing" || view === "solved") && roundImage?.kind === "live" && source === "file";
  const pictureSolved = view === "solved" && roundImage !== undefined && roundImage.kind !== "live";
  const roundImageValue = roundImage?.kind === "sample" ? roundImage.id : (roundImage?.kind ?? "");
  const shuffleReady = canStart && (pictureSolved || live);
  const sourceLost = view === "playing" && state?.puzzle?.image.kind === "live" && !live;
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
                    picture: "Choose a picture",
                    screen: "Choose a screen",
                    video: "Choose a video",
                    youtube: "Paste a YouTube link",
                  }[mode ?? "picture"],
                  playing: sourceLost
                    ? {
                        camera: "Use the camera",
                        file: "Choose a video",
                        screen: "Choose a screen",
                        youtube: "Paste a YouTube link",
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
            <BackButton
              to={mode === "camera" ? `${adminPath}/camera/gather` : streaming ? adminPath : "/"}
            />
          ) : view === "gather" ? (
            <BackButton
              to={
                mode === "picture"
                  ? `${adminPath}/picture?${new URLSearchParams({ image: image ?? "" })}`
                  : mode === "video" || mode === "screen" || mode === "youtube"
                    ? `${adminPath}/${mode}`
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
            {view === "media" && mode !== "picture" && mode !== "camera" && live && (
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
            {(videoRound || pictureSolved) && shuffleReady && (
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
            {(view === "playing" || view === "solved") &&
              state?.puzzle &&
              !videoRound &&
              !pictureSolved && (
                <form action={startAction} className={styles.restart}>
                  <input type="hidden" name="image" value={roundImageValue} />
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
            {mode !== "camera" && (
              <form id={startFormId} action={startAction} hidden>
                <input
                  type="hidden"
                  name="image"
                  value={mode === "picture" ? (image ?? "") : "live"}
                />
              </form>
            )}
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

        {view === "choose" && <KindChoices adminPath={adminPath} modes={modes} />}

        {view === "media" && (mode === "video" || mode === "screen" || mode === "youtube") && (
          <LiveSource
            key={mode}
            publisher={publisher}
            publishing={publishing}
            source={modeSource}
          />
        )}
        {view === "media" && mode === "camera" && (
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
            {view === "solved" && <SolvedResult seconds={solvedSeconds} />}
            <div className={styles.stage}>
              {state.puzzle.image.kind === "live" && (
                <LiveSource
                  key={state.puzzle.startedAt}
                  crops={view === "solved" ? "shown" : "toggle"}
                  publisher={publisher}
                  publishing={publishing}
                  source={source}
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
              image={roundImageValue}
              startAction={startAction}
              starting={starting}
              ready={shuffleReady}
              message={startMessage}
              otherLabel={pictureSolved ? "Or choose another picture" : "Or choose another video"}
            >
              {pictureSolved ? (
                <OtherPictures
                  current={roundImageValue}
                  uploadUrl={admin.uploadUrl}
                  startAction={startAction}
                  uploadAction={uploadAction}
                  busy={starting || uploading}
                />
              ) : (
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
              )}
            </ShuffleDialog>
          </>
        )}
      </Screen>
      {(mode === "youtube" || publishing.youtube !== null) && (
        <YoutubePlayer publisher={publisher} front={view === "media" && live} />
      )}
      <LiveStatus className={styles.announcer}>
        <VisuallyHidden>
          {[
            uploading && "Uploading…",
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
