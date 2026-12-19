import { STREAM_TIMING } from "tiling-puzzle";

import { insertPending, PLAYOUT, selectShown, takeDecodable } from "#/shared/lib/moq/playout.ts";

import type { DecoderSetup, StreamFrame } from "#/shared/lib/moq/stream-frame.ts";

export const openFrameDecoder = (now: () => number, onError: (error: unknown) => void) => {
  let pending: StreamFrame[] = [];
  let decoded: VideoFrame[] = [];
  let setup: DecoderSetup | null = null;
  let submittedUntil = -Infinity;
  let waitingForKey = true;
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
        ...frameSetup,
        hardwareAcceleration: "prefer-hardware",
        optimizeForLatency: true,
      });
      setup = frameSetup;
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
      const inserted = insertPending(pending, frame, {
        playoutTime: playoutTime(),
        submittedUntil,
      });
      ({ pending } = inserted);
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
      const { stale, shown } = selectShown(
        decoded.map((frame) => frame.timestamp / 1000),
        time,
      );
      for (const frame of decoded.splice(0, stale)) {
        frame.close();
      }
      return shown ? (decoded[0] ?? null) : null;
    },
  };
};

export type FrameDecoder = ReturnType<typeof openFrameDecoder>;
