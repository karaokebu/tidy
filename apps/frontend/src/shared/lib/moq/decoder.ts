import { STREAM_TIMING } from "tiling-puzzle";

import { insertPending, PLAYOUT, selectShown, takeDecodable } from "#/shared/lib/moq/playout.ts";

import type { DecoderSetup, StreamFrame } from "#/shared/lib/moq/stream-frame.ts";

export const openFrameDecoder = (now: () => number, onError: (error: unknown) => void) => {
  let pending: StreamFrame[] = [];
  let decoded: VideoFrame[] = [];
  let setup: DecoderSetup | null = null;
  let submittedUntil = -Infinity;
  let waitingForKey = true;
  let received = 0;
  let dropped = 0;
  let bytes = 0;
  let recentLags: number[] = [];
  let shown = 0;
  let shownTimestamp: number | null = null;
  let layouts: { from: number; version: number }[] = [];
  const decoder = new VideoDecoder({
    error: onError,
    output: (frame) => {
      decoded = [...decoded, frame];
      for (const old of decoded.splice(0, decoded.length - PLAYOUT.maxDecoded)) {
        old.close();
      }
    },
  });
  const playoutTime = () => now() - STREAM_TIMING.playoutDelayMs;

  const submit = ({ capturedAt, data, setup: frameSetup }: StreamFrame) => {
    if (
      frameSetup &&
      !(
        setup?.codec === frameSetup.codec &&
        setup.codedWidth === frameSetup.codedWidth &&
        setup.codedHeight === frameSetup.codedHeight
      )
    ) {
      decoder.configure({
        codec: frameSetup.codec,
        codedHeight: frameSetup.codedHeight,
        codedWidth: frameSetup.codedWidth,
        hardwareAcceleration: "prefer-hardware",
        optimizeForLatency: true,
      });
      setup = frameSetup;
    }
    if (frameSetup && frameSetup.layoutVersion !== layouts.at(-1)?.version) {
      layouts = [...layouts.slice(-3), { from: capturedAt, version: frameSetup.layoutVersion }];
    }
    submittedUntil = capturedAt;
    decoder.decode(
      new EncodedVideoChunk({
        data,
        timestamp: Math.round(capturedAt * 1000),
        type: frameSetup ? "key" : "delta",
      }),
    );
  };

  return {
    close: () => {
      for (const frame of decoded) {
        frame.close();
      }
      decoded = [];
      pending = [];
      if (decoder.state !== "closed") {
        decoder.close();
      }
    },
    decode: (frame: StreamFrame) => {
      received++;
      bytes += frame.data.byteLength;
      recentLags = [...recentLags.slice(-29), now() - frame.capturedAt];
      const inserted = insertPending(pending, frame, {
        playoutTime: playoutTime(),
        submittedUntil,
      });
      ({ pending } = inserted);
      dropped += inserted.dropped ? 1 : 0;
      waitingForKey ||= inserted.dropped;
    },
    latest: () => {
      if (decoder.state === "closed") {
        return null;
      }
      const time = playoutTime();
      const taken = takeDecodable(pending, {
        playoutTime: time,
        room: PLAYOUT.maxDecoded - decoded.length - decoder.decodeQueueSize,
        waitingForKey,
      });
      ({ pending, waitingForKey } = taken);
      for (const frame of taken.submit) {
        submit(frame);
      }
      const selected = selectShown(
        decoded.map((frame) => frame.timestamp / 1000),
        time,
      );
      for (const frame of decoded.splice(0, selected.stale)) {
        frame.close();
      }
      const current = selected.shown ? (decoded[0] ?? null) : null;
      if (current && current.timestamp !== shownTimestamp) {
        shown++;
        shownTimestamp = current.timestamp;
      }
      return current
        ? {
            frame: current,
            layoutVersion:
              layouts.findLast((layout) => layout.from * 1000 <= current.timestamp + 1)?.version ??
              null,
          }
        : null;
    },
    stats: () => ({
      bytes,
      codec: setup ? `${setup.codec} ${setup.codedWidth}×${setup.codedHeight}` : null,
      decoded: decoded.length,
      dropped,
      lagMaxMs: recentLags.length > 0 ? Math.max(...recentLags) : null,
      lagMs: recentLags.at(-1) ?? null,
      pending: pending.length,
      queued: decoder.state === "closed" ? 0 : decoder.decodeQueueSize,
      received,
      shown,
      shownDelayMs: shownTimestamp === null ? null : now() - shownTimestamp / 1000,
    }),
  };
};

export type FrameDecoder = ReturnType<typeof openFrameDecoder>;

export type FrameDecoderStats = ReturnType<FrameDecoder["stats"]>;
