import {
  CLOSE_CODE,
  type ImageChoice,
  imageChoiceSchema,
  parsePuzzleServerMessage,
  PUZZLE_LIMITS,
  type PuzzleClientMessage,
  type PuzzleServerMessage,
  type PuzzleState,
} from "websocket-contract";
import { z } from "zod";

import { loadImage, mediaUrl, socketUrl, uploadUrl } from "#/entities/puzzle/index.ts";
import {
  createRealtimeSocket,
  type ConnectionStatus,
  type RealtimeSocket,
} from "#/shared/lib/realtime.ts";
import { createStore } from "#/shared/lib/store.ts";

export const MEDIA_MODES = ["picture", "video", "live"] as const;

export type AdminSnapshot = {
  status: ConnectionStatus;
  state: PuzzleState | null;
  uploadVersion: number | null;
};

const uploadResultSchema = z.object({ version: z.number().int().positive() });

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

export const readOrCreateSecret = (key: string) => {
  const secret = z.uuid().safeParse(localStorage.getItem(key)).data ?? crypto.randomUUID();
  localStorage.setItem(key, secret);
  return secret;
};

export const createAdminClient = (roomId: string) => {
  const secret = readOrCreateSecret(`karaokebu:puzzle-admin:${roomId}`);
  let socket: RealtimeSocket<PuzzleClientMessage> | null = null;
  const store = createStore<AdminSnapshot>({
    state: null,
    status: "connecting",
    uploadVersion: null,
  });

  return {
    getSnapshot: store.getSnapshot,
    remove: (id: string) => {
      socket?.send({ id, type: "remove" });
    },
    reset: () => {
      socket?.send({ type: "reset" });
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
      const url = mediaUrl(roomId, image);
      try {
        const still = url === null ? null : await loadImage(url);
        const size = still
          ? { height: still.naturalHeight, width: still.naturalWidth }
          : liveSource;
        if (!size) {
          return "Start the video first";
        }
        socket?.send({ image, mediaAspect: size.width / size.height, type: "start" });
        return "";
      } catch (error) {
        console.warn("Failed to load the puzzle image", error);
        return "Couldn't load the picture";
      }
    },
    subscribe: store.subscribeWith(() => {
      const puzzleSocket = createRealtimeSocket<PuzzleServerMessage, PuzzleClientMessage>({
        closeCodes: CLOSE_CODE,
        onMessage: (message) => {
          if (message.type === "state") {
            const { type: _type, ...state } = message;
            store.update({ state });
          }
        },
        onOpen: () => {
          puzzleSocket.send({ role: "admin", secret, type: "hello" });
        },
        onStatus: (status) => {
          store.update({ status });
        },
        parse: parsePuzzleServerMessage,
        url: () => socketUrl(roomId),
      });
      socket = puzzleSocket;
      return () => {
        socket = null;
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
        if (blob.size > PUZZLE_LIMITS.imageBytes) {
          return "That image is too large";
        }
        const res = await fetch(uploadUrl(roomId), {
          body: blob,
          headers: { "Content-Type": blob.type, "X-Puzzle-Secret": secret },
          method: "PUT",
        });
        const result = uploadResultSchema.safeParse(await res.json().catch(() => null)).data;
        if (!res.ok || !result) {
          return `Upload failed (${res.status})`;
        }
        store.update({ uploadVersion: result.version });
        return "";
      } catch (error) {
        console.warn("Failed to upload the puzzle image", error);
        return "Couldn't load the image";
      }
    },
  };
};

export type AdminClient = ReturnType<typeof createAdminClient>;
