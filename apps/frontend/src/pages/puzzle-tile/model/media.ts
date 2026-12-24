import { mixForPosition, openAudioPlayout } from "#/pages/puzzle-tile/model/audio-playout.ts";
import { networkInfo, streamHealth } from "#/pages/puzzle-tile/model/stream-health.ts";
import { reportError, reportSample } from "#/shared/lib/monitoring.ts";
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
    wsRttMs,
    onStatus,
  }: {
    now: () => number;
    position: () => number | null;
    wsRttMs: () => number | null;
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

  let measured: { at: number; stats: FrameDecoderStats | null } = {
    at: performance.now(),
    stats: null,
  };
  const measure = () => {
    const at = performance.now();
    const stats = decoder?.stats() ?? null;
    const health = streamHealth({
      current: stats,
      elapsedMs: at - measured.at,
      network: networkInfo(),
      previous: measured.stats,
      wsRttMs: wsRttMs(),
    });
    measured = { at, stats };
    return { ...health, room: streamId, status: reported };
  };
  const sampling = setInterval(() => {
    const health = measure();
    if (document.visibilityState === "visible") {
      reportSample("streamHealth", health);
    }
  }, 10_000);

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
      reportError("The live video was interrupted", error, { ...measure(), failures, stage });
      teardown();
      report(failures >= 3 ? "error" : "loading");
      retry = setTimeout(() => {
        retry = null;
        connect();
      }, 2000);
    };
    measured = { at: performance.now(), stats: null };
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
      clearInterval(sampling);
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
