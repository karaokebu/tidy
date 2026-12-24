import { getDestination } from "@web-kits/audio";
import { STREAM_TIMING } from "tiling-puzzle";

import { reportError } from "#/shared/lib/monitoring.ts";
import { STREAM_AUDIO, type AudioChunk } from "#/shared/lib/moq/index.ts";

type MonoChunk = { capturedAt: number; samples: Float32Array; sampleRate: number };

type Decoding = {
  decoder: AudioDecoder;
  awaiting: { capturedAt: number; position: number }[];
};

export const mixForPosition = (
  { left, right }: { left: Float32Array; right: Float32Array },
  position: number,
): Float32Array => {
  const angle = (Math.min(1, Math.max(0, position)) * Math.PI) / 2;
  const [gainLeft, gainRight] = [Math.cos(angle), Math.sin(angle)];
  return Float32Array.from(left, (l, i) =>
    Math.min(1, Math.max(-1, l * gainLeft + (right[i] ?? 0) * gainRight)),
  );
};

const SCHEDULE = {
  aheadMs: 300,
  decoderRetries: 3,
  joinSeconds: 0.025,
  maxPending: 300,
  tickMs: 50,
} as const;

export const planChunkStart = (
  desired: number,
  previousEnd: number | null,
  currentTime: number,
): number | null => {
  const start =
    previousEnd !== null && Math.abs(desired - previousEnd) < SCHEDULE.joinSeconds
      ? previousEnd
      : desired;
  return start > currentTime ? start : null;
};

const playAt = (chunk: MonoChunk) => chunk.capturedAt + STREAM_TIMING.playoutDelayMs;

const contextTimeAt = (context: AudioContext, serverTime: number, serverNow: number) => {
  const latency = context.outputLatency || context.baseLatency || 0;
  return context.currentTime - latency + (serverTime - serverNow) / 1000;
};

const preferMediaPlayback = () => {
  if ("audioSession" in navigator && typeof navigator.audioSession === "object") {
    Reflect.set(navigator.audioSession ?? {}, "type", "playback");
  }
};

const sharedContext = () => {
  const { context } = getDestination();
  return context instanceof AudioContext ? context : null;
};

const wakeSound = () => {
  const context = sharedContext();
  if (context && context.state !== "running") {
    context.resume().catch((error: unknown) => {
      console.warn("Could not play the sound of the video", error);
    });
  }
};

const WAKE_EVENTS = ["pointerdown", "touchend", "click"];

export const openAudioPlayout = (now: () => number) => {
  let pending: MonoChunk[] = [];
  let previousEnd: number | null = null;
  const playing = new Set<AudioBufferSourceNode>();
  let decoding: Decoding | null = null;
  let decoderFailures = 0;
  preferMediaPlayback();
  for (const type of WAKE_EVENTS) {
    window.addEventListener(type, wakeSound, { capture: true });
  }

  const playChunk = (output: AudioContext, chunk: MonoChunk, start: number) => {
    const buffer = output.createBuffer(1, chunk.samples.length, chunk.sampleRate);
    buffer.getChannelData(0).set(chunk.samples);
    const node = output.createBufferSource();
    node.buffer = buffer;
    node.connect(output.destination);
    node.addEventListener("ended", () => {
      playing.delete(node);
    });
    node.start(start);
    playing.add(node);
    return buffer.duration;
  };

  const failDecoding = (failed: Decoding | null, error: unknown) => {
    if (failed !== decoding) {
      return;
    }
    decoderFailures++;
    decoding = null;
    if (failed && failed.decoder.state !== "closed") {
      failed.decoder.close();
    }
    reportError("Could not decode the sound of the video", error);
  };

  const startDecoding = (): Decoding => {
    const started: Decoding = {
      awaiting: [],
      decoder: new AudioDecoder({
        error: (error) => {
          failDecoding(started, error);
        },
        output: (audio) => {
          const source = started.awaiting.shift();
          if (source && decoding === started) {
            const [left, right] = [0, Math.min(1, audio.numberOfChannels - 1)].map((planeIndex) => {
              const samples = new Float32Array(audio.numberOfFrames);
              audio.copyTo(samples, { format: "f32-planar", planeIndex });
              return samples;
            });
            pending = [
              ...pending.filter((p) => p.capturedAt !== source.capturedAt),
              {
                capturedAt: source.capturedAt,
                sampleRate: audio.sampleRate,
                samples: mixForPosition({ left, right }, source.position),
              },
            ]
              .toSorted((a, b) => a.capturedAt - b.capturedAt)
              .slice(-SCHEDULE.maxPending);
          }
          audio.close();
        },
      }),
    };
    started.decoder.configure({
      codec: STREAM_AUDIO.codec,
      numberOfChannels: STREAM_AUDIO.channels,
      sampleRate: STREAM_AUDIO.sampleRate,
    });
    return started;
  };

  const timer = setInterval(() => {
    const serverNow = now();
    pending = pending.filter((chunk) => playAt(chunk) + STREAM_AUDIO.chunkMs > serverNow);
    const context = pending.length > 0 ? sharedContext() : null;
    if (context?.state !== "running") {
      return;
    }
    const due = pending.filter((chunk) => playAt(chunk) < serverNow + SCHEDULE.aheadMs);
    pending = pending.slice(due.length);
    for (const chunk of due) {
      const start = planChunkStart(
        contextTimeAt(context, playAt(chunk), serverNow),
        previousEnd,
        context.currentTime,
      );
      previousEnd = start === null ? null : start + playChunk(context, chunk, start);
    }
  }, SCHEDULE.tickMs);

  return {
    close: () => {
      clearInterval(timer);
      for (const type of WAKE_EVENTS) {
        window.removeEventListener(type, wakeSound, { capture: true });
      }
      for (const node of playing) {
        node.stop();
      }
      playing.clear();
      pending = [];
      if (decoding && decoding.decoder.state !== "closed") {
        decoding.decoder.close();
      }
      decoding = null;
    },
    push: ({ capturedAt, data }: AudioChunk, position: number) => {
      if (decoderFailures >= SCHEDULE.decoderRetries) {
        return;
      }
      try {
        decoding ??= startDecoding();
        decoding.awaiting.push({ capturedAt, position });
        decoding.decoder.decode(
          new EncodedAudioChunk({ data, timestamp: Math.round(capturedAt * 1000), type: "key" }),
        );
      } catch (error) {
        failDecoding(decoding, error);
      }
    },
  };
};
