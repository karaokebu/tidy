import { ALL_FORMATS, AudioBufferSink, BlobSource, Input, type InputAudioTrack } from "mediabunny";

import {
  createEncodedQueue,
  fillQueue,
  headEndFor,
  type EncodedQueue,
  type Visit,
} from "#/pages/puzzle-admin/model/encoded-queue.ts";
import { openVideoCoordinator } from "#/pages/puzzle-admin/model/video-coordinator.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import { reportError } from "#/shared/lib/monitoring.ts";
import { STREAM_AUDIO } from "#/shared/lib/moq/index.ts";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

const RECORDING = {
  audioBudgetBytes: 4 * 1024 * 1024,
  audioEncodeQueue: 200,
  audioLeadInMs: 120,
} as const;

const AUDIO_CHUNK_FRAMES = (STREAM_AUDIO.sampleRate * STREAM_AUDIO.chunkMs) / 1000;

const audioReader = (track: InputAudioTrack, inRate: number, durationMs: number) => {
  const sink = new AudioBufferSink(track);
  const padIn = inRate / 25;
  const padOut = STREAM_AUDIO.sampleRate / 25;
  const blockOut = STREAM_AUDIO.sampleRate;

  const resample = async (left: Float32Array<ArrayBuffer>, right: Float32Array<ArrayBuffer>) => {
    const context = new OfflineAudioContext(2, blockOut + padOut * 2, STREAM_AUDIO.sampleRate);
    const buffer = context.createBuffer(2, left.length, inRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(context.destination);
    node.start();
    const rendered = await context.startRendering();
    return [0, 1].map((channel) =>
      rendered.getChannelData(channel).subarray(padOut, padOut + blockOut),
    );
  };

  return async (fromMs: number, visit: Visit<Float32Array<ArrayBuffer>>) => {
    const startIn = Math.round((fromMs / 1000) * inRate);
    const stored = {
      from: startIn - padIn,
      left: new Float32Array(0),
      right: new Float32Array(0),
    };
    let blockStart = startIn;
    let mediaAt = fromMs;

    const segment = (channel: Float32Array<ArrayBuffer>) => {
      const out = new Float32Array(inRate + padIn * 2);
      const offset = blockStart - padIn - stored.from;
      out.set(channel.subarray(offset, offset + out.length));
      return out;
    };

    const emitBlock = async (frames: number) => {
      const [left, right] = await resample(segment(stored.left), segment(stored.right));
      const chunks = Math.ceil(((frames / inRate) * 1000) / STREAM_AUDIO.chunkMs);
      for (let index = 0; index < chunks && mediaAt < durationMs; index++) {
        const start = index * AUDIO_CHUNK_FRAMES;
        const data = new Float32Array(AUDIO_CHUNK_FRAMES * 2);
        data.set(left.subarray(start, start + AUDIO_CHUNK_FRAMES));
        data.set(right.subarray(start, start + AUDIO_CHUNK_FRAMES), AUDIO_CHUNK_FRAMES);
        // oxlint-disable-next-line no-await-in-loop -- 20 ms ずつ、キューに入れられるようになってから渡す
        if (!(await visit(data, mediaAt))) {
          return false;
        }
        mediaAt += STREAM_AUDIO.chunkMs;
      }
      blockStart += inRate;
      const drop = blockStart - padIn - stored.from;
      stored.left = stored.left.slice(drop);
      stored.right = stored.right.slice(drop);
      stored.from += drop;
      return true;
    };

    for await (const { buffer, timestamp } of sink.buffers(
      Math.max(0, stored.from / inRate),
      durationMs / 1000,
    )) {
      if (buffer.sampleRate !== inRate) {
        throw new Error("The sound changed its sample rate partway through");
      }
      const at = Math.round(timestamp * inRate) - stored.from;
      const end = at + buffer.length;
      if (end > stored.left.length) {
        const left = new Float32Array(end);
        const right = new Float32Array(end);
        left.set(stored.left);
        right.set(stored.right);
        stored.left = left;
        stored.right = right;
      }
      const skip = Math.max(0, -at);
      const left = buffer.getChannelData(0).subarray(skip);
      const right = buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0).subarray(skip);
      stored.left.set(left, at + skip);
      stored.right.set(right, at + skip);
      while (stored.from + stored.left.length >= blockStart + inRate + padIn) {
        // oxlint-disable-next-line no-await-in-loop -- 1 秒ずつ、順に変換する
        if (!(await emitBlock(inRate))) {
          return;
        }
      }
    }
    for (
      let rest = stored.from + stored.left.length - blockStart;
      rest > 0;
      rest = stored.from + stored.left.length - blockStart
    ) {
      // oxlint-disable-next-line no-await-in-loop -- 残りも 1 秒ずつ変換する
      if (!(await emitBlock(Math.min(rest, inRate)))) {
        return;
      }
    }
  };
};

export const recordMedia = ({
  file,
  size,
  durationMs,
  frameRate,
  bitsPerPixel,
  maxSide,
  onError,
  onSoundless,
}: {
  file: File;
  size: SourceSize;
  durationMs: number;
  frameRate: number;
  bitsPerPixel: number;
  maxSide: number;
  onError: (error: unknown) => void;
  onSoundless: () => void;
}) => {
  const cleanup = createCleanup("the recording");
  let audio: EncodedQueue | null = null;
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  cleanup.add(() => {
    input.dispose();
  });
  const video = openVideoCoordinator({
    bitsPerPixel,
    durationMs,
    file,
    frameRate,
    maxSide,
    onError,
    size,
  });
  cleanup.add(video.close);

  const recordAudio = async () => {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode()) || !(durationMs > 0)) {
      onSoundless();
      return;
    }
    const headEndMs = headEndFor(RECORDING.audioBudgetBytes, STREAM_AUDIO.bitrate);
    const queue = createEncodedQueue({
      headEndMs,
      lookaheadBytes: RECORDING.audioBudgetBytes / 2,
    });
    audio = queue;
    const failure: { error: unknown } = { error: null };
    await fillQueue<Float32Array<ArrayBuffer>>({
      durationMs,
      fromMs: headEndMs,
      headEndMs,
      hold: null,
      leadInMs: RECORDING.audioLeadInMs,
      onHeadDone: () => {},
      openLane: (push) => {
        const encoder = new AudioEncoder({
          error: (error) => {
            failure.error = error;
          },
          output: (chunk) => {
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            push({ data, key: true, mediaAt: chunk.timestamp / 1000, setup: null });
          },
        });
        encoder.configure({
          bitrate: STREAM_AUDIO.bitrate,
          codec: STREAM_AUDIO.codec,
          numberOfChannels: STREAM_AUDIO.channels,
          opus: { frameDuration: STREAM_AUDIO.chunkMs * 1000 },
          sampleRate: STREAM_AUDIO.sampleRate,
        });
        return {
          busy: () => encoder.encodeQueueSize > RECORDING.audioEncodeQueue,
          close: () => {
            if (encoder.state !== "closed") {
              encoder.close();
            }
          },
          encode: (data, mediaAt) => {
            const sound = new AudioData({
              data,
              format: "f32-planar",
              numberOfChannels: STREAM_AUDIO.channels,
              numberOfFrames: AUDIO_CHUNK_FRAMES,
              sampleRate: STREAM_AUDIO.sampleRate,
              timestamp: mediaAt * 1000,
            });
            encoder.encode(sound);
            sound.close();
          },
          flush: async () => {
            await encoder.flush();
          },
        };
      },
      queue,
      read: audioReader(track, await track.getSampleRate(), durationMs),
      running: () => cleanup.isPending() && failure.error === null,
    });
    if (failure.error !== null) {
      throw new Error("Could not encode the sound as Opus", { cause: failure.error });
    }
  };

  recordAudio().catch((error: unknown) => {
    if (cleanup.isPending()) {
      reportError("Could not encode the sound of the video", error);
      onSoundless();
    }
  });

  return {
    audio: { read: (mediaAt: number) => audio?.read(mediaAt) ?? [] },
    close: cleanup.run,
    video,
  };
};

export type MediaRecording = ReturnType<typeof recordMedia>;
