import { z } from "zod";

import {
  createLetterTimer,
  openPuzzleSocket,
  reportPlayProgress,
} from "#/entities/puzzle/index.ts";
import { publishFailure } from "#/pages/puzzle-admin/model/connection-failure.ts";
import { lineSpeed } from "#/pages/puzzle-admin/model/line-speed.ts";
import { carries2K } from "#/pages/puzzle-admin/model/video-quality.ts";
import { documentLocale } from "#/shared/lib/locale.ts";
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
  {
    getSnapshot: getPublishing,
    lowerQuality,
    start: startVideo,
    subscribe: subscribePublishing,
  }: PublishController,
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
      return { en: "Start the video first", ja: "先に動画を開始してください" }[documentLocale()];
    }
    socket?.send({ mediaAspect: size.width / size.height, type: "start" });
    return "";
  };

  const waitForVideo = async () => {
    const preparing = () => {
      const { kind, prepared, status } = getPublishing();
      return kind === "file" && !prepared && status === "live";
    };
    let stopWaiting: (() => void) | null = null;
    await new Promise<void>((resolve) => {
      const settle = () => {
        if (!preparing()) {
          stopWaiting?.();
          resolve();
        }
      };
      stopWaiting = subscribePublishing(settle);
      settle();
    });
    const { kind, prepared, status, message } = getPublishing();
    return kind !== "file" || (prepared && status === "live")
      ? ""
      : message || publishFailure("stopped");
  };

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
    start,
    startWithVideo: async (form: FormData) => {
      const failure = (await startVideo(form)) || (await waitForVideo());
      return failure || start();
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
  };
};

export type AdminClient = ReturnType<typeof createAdminClient>;
