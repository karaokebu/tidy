import { hc } from "hono/client";
import { roomIdSchema } from "websocket-contract";

import { createStore } from "#/shared/lib/store.ts";

import type { AppType } from "backend";

export type JoinScannerSnapshot = {
  camera: "idle" | "starting" | "scanning" | "unavailable";
  roomId: string | null;
};

export const roomIdFromJoinText = (text: string) => {
  const trimmed = text.trim().slice(0, 2000);
  const candidate = URL.canParse(trimmed)
    ? /^(?:\/en)?\/puzzles\/(?<roomId>[^/]+)\/?$/.exec(new URL(trimmed).pathname)?.groups?.roomId
    : trimmed.replaceAll(/\s/g, "");
  const roomId = roomIdSchema.safeParse(candidate);
  return roomId.success ? roomId.data : null;
};

const closeDialog = async (dialog: HTMLDialogElement | null) => {
  if (!dialog?.open) {
    return;
  }
  dialog.close();
  await Promise.allSettled(
    dialog.getAnimations().map(async ({ finished }) => {
      await finished;
    }),
  );
};

export const confirmRoomCode = async (code: string, pad: HTMLDialogElement | null) => {
  const roomId = roomIdFromJoinText(code);
  const res =
    roomId === null
      ? null
      : await hc<AppType>(window.location.origin)
          .api.puzzles[":roomId"].$get({ param: { roomId } })
          .catch(() => null);
  await closeDialog(pad);
  return res?.ok === true ? roomId : null;
};

export const createJoinScanner = () => {
  const { getSnapshot, subscribe, update } = createStore<JoinScannerSnapshot>({
    camera: "idle",
    roomId: null,
  });
  let video: HTMLVideoElement | null = null;
  let stop: (() => void) | null = null;

  const scan = async (target: HTMLVideoElement) => {
    const { default: QrScanner } = await import("qr-scanner");
    const scanner = new QrScanner(
      target,
      (result) => {
        const roomId = roomIdFromJoinText(result.data);
        if (roomId !== null) {
          stop?.();
          update({ roomId });
        }
      },
      { preferredCamera: "environment", returnDetailedScanResult: true },
    );
    stop = () => {
      scanner.destroy();
      stop = null;
    };
    await scanner.start();
    if (video === target) {
      update({ camera: "scanning" });
    } else {
      stop();
    }
  };

  return {
    attachVideo: (element: HTMLVideoElement) => {
      video = element;
      return () => {
        video = null;
        stop?.();
      };
    },
    getSnapshot,
    start: () => {
      const { camera } = getSnapshot();
      if (!video || camera === "starting" || camera === "scanning") {
        return;
      }
      update({ camera: "starting" });
      scan(video).catch((error: unknown) => {
        console.warn("QR scanner failed to start", error);
        stop?.();
        update({ camera: "unavailable" });
      });
    },
    subscribe,
  };
};

export type JoinScanner = ReturnType<typeof createJoinScanner>;
