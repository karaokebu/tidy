import { mixForPosition, openAudioPlayout } from "#/pages/puzzle-tile/model/audio-playout.ts";
import { reportError } from "#/shared/lib/monitoring.ts";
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
  layoutVersion: number | null;
};

export type PuzzleMedia = {
  frame: (elapsedMs: number) => MediaFrame | null;
  stats: () => FrameDecoderStats | null;
  dispose: () => void;
};

type LiveSource = { relayUrl: string; relayCat: string | null; streamId: string; track: string };

type LiveMediaStatus = "loading" | "ready" | "error";

export const openLiveMedia = (
  { relayUrl, relayCat, streamId, track }: LiveSource,
  {
    now,
    position,
    onStatus,
  }: {
    now: () => number;
    position: () => number | null;
    onStatus: (status: LiveMediaStatus) => void;
  },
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
    const scheduleRetry = (stage: "decode" | "relay", error: unknown) => {
      if (disposed || failed) {
        return;
      }
      failed = true;
      failures++;
      const stats = decoder?.stats();
      reportError("The live video was interrupted", error, {
        codec: stats?.codec ?? null,
        dropped: stats?.dropped ?? null,
        failures,
        queued: stats?.queued ?? null,
        received: stats?.received ?? null,
        shown: stats?.shown ?? null,
        stage,
      });
      teardown();
      report(failures >= 3 ? "error" : "loading");
      retry = setTimeout(() => {
        retry = null;
        connect();
      }, 2000);
    };
    const current = openFrameDecoder(now, (error) => {
      scheduleRetry("decode", error);
    });
    decoder = current;
    openStreamSubscriber({
      onAudio: (chunk) => {
        const at = position();
        if (at !== null) {
          sound.push({ capturedAt: chunk.capturedAt, samples: mixForPosition(chunk, at) });
        }
      },
      onClosed: (error) => {
        scheduleRetry("relay", error);
      },
      onFrame: (frame) => {
        current.decode(frame);
      },
      relayCat,
      streamId,
      track,
      url: new URL(relayUrl),
    }).then(
      (opened) => {
        if (disposed || decoder !== current) {
          opened.close();
          return;
        }
        subscriber = opened;
      },
      (error: unknown) => {
        scheduleRetry("relay", error);
      },
    );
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
        height: latest.frame.displayHeight,
        layoutVersion: latest.layoutVersion,
        source: latest.frame,
        width: latest.frame.displayWidth,
      };
    },
    stats: () => decoder?.stats() ?? null,
  };
};
