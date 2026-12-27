import {
  type ImageChoice,
  imageChoiceSchema,
  type PuzzleClientMessage,
  type PuzzleState,
} from "websocket-contract";
import { z } from "zod";

import {
  createLetterTimer,
  loadImage,
  mediaUrl,
  openPuzzleSocket,
  reportPlayProgress,
} from "#/entities/puzzle/index.ts";
import { CONNECTION_FAILED } from "#/pages/puzzle-admin/model/connection-failure.ts";
import { lineSpeed } from "#/pages/puzzle-admin/model/line-speed.ts";
import { carries2K } from "#/pages/puzzle-admin/model/video-quality.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { PublishController } from "#/pages/puzzle-admin/model/publish-controller.ts";
import type { ConnectionStatus, RealtimeSocket } from "#/shared/lib/realtime.ts";

export const MEDIA_MODES = ["picture", "video", "camera"] as const;

export type AdminSnapshot = {
  status: ConnectionStatus;
  state: PuzzleState | null;
  lettersShown: boolean;
  uploadVersion: number | null;
  uploadUrl: string | null;
};

const shrinkImage = async (file: File) => {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.85);
    });
    if (!blob) {
      throw new Error("failed to encode the image");
    }
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
};

const hostSecretKey = (roomId: string) => `karaokebu:puzzle-admin:${roomId}`;

export const saveHostSecret = (roomId: string, secret: string) => {
  localStorage.setItem(hostSecretKey(roomId), secret);
};

export const readHostSecret = (roomId: string) =>
  z.uuid().safeParse(localStorage.getItem(hostSecretKey(roomId))).data ?? crypto.randomUUID();

export const createAdminClient = (
  roomId: string,
  { getSnapshot: getPublishing, lowerQuality, showStill, start: startVideo }: PublishController,
) => {
  const secret = readHostSecret(roomId);
  let socket: RealtimeSocket<PuzzleClientMessage> | null = null;
  const store = createStore<AdminSnapshot>({
    lettersShown: false,
    state: null,
    status: "connecting",
    uploadUrl: null,
    uploadVersion: null,
  });
  const letters = createLetterTimer(store.update);

  const fitQualityToLine = () => {
    const { state } = store.getSnapshot();
    const { down, step, up } = lineSpeed.getSnapshot();
    if (state?.phase !== "lobby" || step !== "done" || !up || !down) {
      return;
    }
    const phones = state.tiles.filter((tile) => tile.connected).length;
    if (!carries2K({ down: down.mbps, up: up.mbps }, phones)) {
      lowerQuality();
    }
  };

  return {
    getSnapshot: store.getSnapshot,
    remove: (id: string) => {
      socket?.send({ id, type: "remove" });
    },
    reset: () => {
      socket?.send({ type: "reset" });
    },
    showLetters: (shown: boolean) => {
      socket?.send({ shown, type: "letters" });
    },
    start: async (form: FormData, liveSource: { width: number; height: number } | null) => {
      const field = form.get("image");
      const raw = typeof field === "string" ? field : "";
      const choice: unknown =
        raw === "live"
          ? { kind: "live" }
          : raw === "upload"
            ? { kind: "upload", version: store.getSnapshot().uploadVersion }
            : { id: raw, kind: "sample" };
      const image: ImageChoice | undefined = imageChoiceSchema.safeParse(choice).data;
      if (!image) {
        return "Choose a picture";
      }
      const url = mediaUrl(image, store.getSnapshot().uploadUrl);
      if (image.kind !== "live" && url === null) {
        return "Choose a picture";
      }
      try {
        const still = url === null ? null : await loadImage(url);
        const size = still
          ? { height: still.naturalHeight, width: still.naturalWidth }
          : liveSource;
        if (!size) {
          return "Start the video first";
        }
        const failure = url === null ? "" : await showStill(url);
        if (failure !== "") {
          console.warn("Failed to publish the puzzle image", failure);
          return failure === CONNECTION_FAILED ? failure : "Couldn't load the picture";
        }
        socket?.send({ image, mediaAspect: size.width / size.height, type: "start" });
        return "";
      } catch (error) {
        console.warn("Failed to load the puzzle image", error);
        return "Couldn't load the picture";
      }
    },
    startWithVideo: async (form: FormData) => {
      const failure = await startVideo(form);
      const size = getPublishing().source;
      if (failure !== "" || !size) {
        return failure || "Start the video first";
      }
      socket?.send({
        image: { kind: "live" },
        mediaAspect: size.width / size.height,
        type: "start",
      });
      return "";
    },
    subscribe: store.subscribeWith(() => {
      const puzzleSocket = openPuzzleSocket(roomId, {
        onMessage: (message) => {
          if (message.type === "state") {
            const { type: _type, ...state } = message;
            store.update({ state });
            fitQualityToLine();
            reportPlayProgress(state);
            letters.sync(state.lettersMs);
            const url =
              state.phase === "lobby"
                ? null
                : mediaUrl(state.puzzle.image, store.getSnapshot().uploadUrl);
            if (url !== null) {
              showStill(url).catch((error: unknown) => {
                console.warn("Failed to publish the puzzle image", error);
              });
            }
          }
        },
        onOpen: () => {
          puzzleSocket.send({ role: "admin", secret, type: "hello" });
        },
        onStatus: (status) => {
          store.update({ status });
        },
      });
      socket = puzzleSocket;
      const stopFitting = lineSpeed.subscribe(fitQualityToLine);
      return () => {
        stopFitting();
        socket = null;
        letters.stop();
        puzzleSocket.dispose();
      };
    }),
    upload: async (form: FormData) => {
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) {
        return "Choose an image file";
      }
      try {
        const blob = await shrinkImage(file);
        const previous = store.getSnapshot();
        store.update({
          uploadUrl: URL.createObjectURL(blob),
          uploadVersion: (previous.uploadVersion ?? 0) + 1,
        });
        if (previous.uploadUrl !== null) {
          URL.revokeObjectURL(previous.uploadUrl);
        }
        return "";
      } catch (error) {
        console.warn("Failed to read the puzzle image", error);
        return "Couldn't load the image";
      }
    },
  };
};

export type AdminClient = ReturnType<typeof createAdminClient>;
