import { z } from "zod";

import { createLetterTimer, openPuzzleSocket } from "#/entities/puzzle/index.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { PublishController } from "#/pages/puzzle-admin/model/publish-controller.ts";
import type { ConnectionStatus, RealtimeSocket } from "#/shared/lib/realtime.ts";

import type { PuzzleClientMessage, PuzzleState } from "websocket-contract";

export const MEDIA_MODES = ["screen", "video", "camera"] as const;

export type AdminSnapshot = {
  status: ConnectionStatus;
  state: PuzzleState | null;
  lettersShown: boolean;
};

const hostSecretKey = (roomId: string) => `karaokebu:puzzle-admin:${roomId}`;

export const saveHostSecret = (roomId: string, secret: string) => {
  localStorage.setItem(hostSecretKey(roomId), secret);
};

export const readHostSecret = (roomId: string) =>
  z.uuid().safeParse(localStorage.getItem(hostSecretKey(roomId))).data ?? crypto.randomUUID();

export const createAdminClient = (
  roomId: string,
  { getSnapshot: getPublishing, start: startVideo }: PublishController,
) => {
  const secret = readHostSecret(roomId);
  let socket: RealtimeSocket<PuzzleClientMessage> | null = null;
  const store = createStore<AdminSnapshot>({
    lettersShown: false,
    state: null,
    status: "connecting",
  });
  const letters = createLetterTimer(store.update);
  const start = () => {
    const size = getPublishing().source;
    if (!size) {
      return "Start the video first";
    }
    socket?.send({ mediaAspect: size.width / size.height, type: "start" });
    return "";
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
    start,
    startWithVideo: async (form: FormData) => {
      const failure = await startVideo(form);
      return failure || start();
    },
    subscribe: store.subscribeWith(() => {
      const puzzleSocket = openPuzzleSocket(roomId, {
        onMessage: (message) => {
          if (message.type === "state") {
            const { type: _type, ...state } = message;
            store.update({ state });
            letters.sync(state.lettersMs);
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
      return () => {
        socket = null;
        letters.stop();
        puzzleSocket.dispose();
      };
    }),
  };
};

export type AdminClient = ReturnType<typeof createAdminClient>;
