import { getDestination } from "@web-kits/audio";
import { STREAM_TIMING } from "tiling-puzzle";

import { STREAM_AUDIO, type AudioChunk } from "#/shared/lib/moq/index.ts";

type MonoChunk = { capturedAt: number; samples: Int16Array };

export const mixForPosition = (
  { left, right }: Pick<AudioChunk, "left" | "right">,
  position: number,
): Int16Array => {
  const angle = (Math.min(1, Math.max(0, position)) * Math.PI) / 2;
  const [gainLeft, gainRight] = [Math.cos(angle), Math.sin(angle)];
  return Int16Array.from(left, (l, i) =>
    Math.round(Math.min(32_767, Math.max(-32_767, l * gainLeft + (right[i] ?? 0) * gainRight))),
  );
};

const SCHEDULE = {
  aheadMs: 300,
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
  preferMediaPlayback();
  for (const type of WAKE_EVENTS) {
    window.addEventListener(type, wakeSound, { capture: true });
  }

  const playChunk = (output: AudioContext, chunk: MonoChunk, start: number) => {
    const buffer = output.createBuffer(1, chunk.samples.length, STREAM_AUDIO.sampleRate);
    buffer.getChannelData(0).set(Float32Array.from(chunk.samples, (s) => s / 32_768));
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
    },
    push: (chunk: MonoChunk) => {
      pending = [...pending.filter((p) => p.capturedAt !== chunk.capturedAt), chunk]
        .toSorted((a, b) => a.capturedAt - b.capturedAt)
        .slice(-SCHEDULE.maxPending);
    },
  };
};
