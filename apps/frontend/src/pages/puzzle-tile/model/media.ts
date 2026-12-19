import { loadImage } from "#/entities/puzzle/index.ts";
import { openAudioPlayout } from "#/pages/puzzle-tile/model/audio-playout.ts";
import {
  openFrameDecoder,
  openStreamSubscriber,
  type FrameDecoder,
  type FrameDecoderStats,
  type StreamSubscriber,
} from "#/shared/lib/moq/index.ts";

export type MediaFrame = {
  source: CanvasImageSource;
  width: number;
  height: number;
  fit: "bounds" | "self";
};

export type PuzzleMedia = {
  frame: (elapsedMs: number) => MediaFrame | null;
  stats: () => FrameDecoderStats | null;
  dispose: () => void;
};

type LiveSource = { relayUrl: string; relayCat: string | null; streamId: string; track: string };

type LiveMediaStatus = "loading" | "ready" | "error";

export const openStillMedia = async (url: string): Promise<PuzzleMedia> => {
  const image = await loadImage(url);
  const frame: MediaFrame = {
    fit: "bounds",
    height: image.naturalHeight,
    source: image,
    width: image.naturalWidth,
  };
  return { dispose: () => {}, frame: () => frame, stats: () => null };
};

export const openLiveMedia = (
  { relayUrl, relayCat, streamId, track }: LiveSource,
  now: () => number,
  onStatus: (status: LiveMediaStatus) => void,
): PuzzleMedia => {
  let disposed = false;
  let decoder: FrameDecoder | null = null;
  let subscriber: StreamSubscriber | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;
  const sound = openAudioPlayout(now);
  let reported: LiveMediaStatus = "loading";

  const report = (status: LiveMediaStatus) => {
    if (status !== reported) {
      reported = status;
      onStatus(status);
    }
  };

  const teardown = () => {
    subscriber?.close();
    subscriber = null;
    decoder?.close();
    decoder = null;
  };

  const connect = () => {
    let failed = false;
    const scheduleRetry = (error: unknown) => {
      if (disposed || failed) {
        return;
      }
      failed = true;
      failures++;
      console.warn("The live video was interrupted", error);
      teardown();
      report(failures >= 3 ? "error" : "loading");
      retry = setTimeout(() => {
        retry = null;
        connect();
      }, 2000);
    };
    const current = openFrameDecoder(now, scheduleRetry);
    decoder = current;
    openStreamSubscriber({
      onAudio: sound.push,
      onClosed: scheduleRetry,
      onFrame: (frame) => {
        current.decode(frame);
      },
      relayCat,
      streamId,
      track,
      url: new URL(relayUrl),
    }).then((opened) => {
      if (disposed || decoder !== current) {
        opened.close();
        return;
      }
      subscriber = opened;
    }, scheduleRetry);
  };

  connect();
  return {
    dispose: () => {
      disposed = true;
      sound.close();
      if (retry !== null) {
        clearTimeout(retry);
      }
      teardown();
    },
    frame: () => {
      const latest = decoder?.latest() ?? null;
      if (!latest) {
        return null;
      }
      failures = 0;
      report("ready");
      return {
        fit: "self",
        height: latest.displayHeight,
        source: latest,
        width: latest.displayWidth,
      };
    },
    stats: () => decoder?.stats() ?? null,
  };
};
