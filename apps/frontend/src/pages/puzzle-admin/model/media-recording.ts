import {
  ALL_FORMATS,
  AudioBufferSink,
  BlobSource,
  CanvasSink,
  Input,
  type InputAudioTrack,
} from "mediabunny";
import { STREAM_TIMING, wallEncodings, type WallEncoding } from "tiling-puzzle";

import {
  createEncodedQueue,
  type EncodedQueue,
  type QueuedFrame,
} from "#/pages/puzzle-admin/model/encoded-queue.ts";
import { openVideoEncoder, pickEncoderConfig } from "#/pages/puzzle-admin/model/video-encoder.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";
import { reportError } from "#/shared/lib/monitoring.ts";
import { STREAM_AUDIO } from "#/shared/lib/moq/index.ts";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

const RECORDING = {
  audioBudgetBytes: 4 * 1024 * 1024,
  audioEncodeQueue: 200,
  audioLeadInMs: 120,
  videoBudgetBytes: 256 * 1024 * 1024,
  videoEncodeQueue: 4,
  waitMs: 20,
} as const;

const AUDIO_CHUNK_FRAMES = (STREAM_AUDIO.sampleRate * STREAM_AUDIO.chunkMs) / 1000;

type Visit<Sample> = (sample: Sample, mediaAt: number) => Promise<boolean>;

type Lap<Sample> = {
  encode: (sample: Sample, mediaAt: number) => void;
  busy: () => boolean;
  flush: () => Promise<void>;
  close: () => void;
};

type LapEnd = "end" | "restart" | "slow" | "stop";

const headEndFor = (budgetBytes: number, bitsPerSecond: number) =>
  Math.max(
    STREAM_TIMING.groupMs,
    Math.floor(budgetBytes / 2 / (bitsPerSecond / 8 / 1000) / STREAM_TIMING.groupMs) *
      STREAM_TIMING.groupMs,
  );

const fillByLaps = async <Sample>({
  queue,
  headEndMs,
  durationMs,
  leadInMs,
  running,
  read,
  openLap,
  tooSlow,
}: {
  queue: EncodedQueue;
  headEndMs: number;
  durationMs: number;
  leadInMs: number;
  running: () => boolean;
  read: (fromMs: number, visit: Visit<Sample>) => Promise<void>;
  openLap: (generation: number) => Lap<Sample>;
  tooSlow: () => boolean;
}) => {
  let from = 0;
  const head = { measured: false };
  while (running()) {
    const generation = queue.generation();
    const lap = openLap(generation);
    const ending: { reason: LapEnd } = { reason: "end" };
    // oxlint-disable-next-line no-await-in-loop -- 1 周ずつ、頭の終わりから読み直す
    await read(Math.max(0, from - leadInMs), async (sample, mediaAt) => {
      while (running() && (!queue.enqueueable() || lap.busy())) {
        // oxlint-disable-next-line no-await-in-loop -- キューに入れられるようになるまで待つ
        await new Promise((resolve) => {
          setTimeout(resolve, RECORDING.waitMs);
        });
      }
      if (!running()) {
        ending.reason = "stop";
      } else if (queue.generation() !== generation) {
        ending.reason = "restart";
      } else if (!head.measured && mediaAt >= headEndMs) {
        head.measured = true;
        ending.reason = tooSlow() ? "slow" : "end";
      }
      if (ending.reason !== "end") {
        return false;
      }
      lap.encode(sample, mediaAt);
      return true;
    });
    if (ending.reason === "end" && running()) {
      // oxlint-disable-next-line no-await-in-loop -- 周の終わりで、エンコード待ちを出し切る
      await lap.flush();
    }
    lap.close();
    if (ending.reason === "slow") {
      return "slow";
    }
    if (ending.reason === "end" && headEndMs >= durationMs) {
      return "done";
    }
    from = queue.lapStart();
  }
  return "stopped";
};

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
  const queues: { video: EncodedQueue | null; audio: EncodedQueue | null } = {
    audio: null,
    video: null,
  };
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  cleanup.add(() => {
    input.dispose();
  });

  let videoRun = new AbortController();
  let recordedSide = maxSide;

  const recordVideo = async (side: number, { signal }: AbortController) => {
    const running = () => cleanup.isPending() && !signal.aborted;
    if (!(durationMs > 0)) {
      throw new Error("The video has no length");
    }
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new Error("Cannot read the frames of this video");
    }
    const { averagePacketRate } = await track.computePacketStats(120);
    let tiers: WallEncoding[] = wallEncodings(size, { frameRate, maxSide: side }, false);
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- 段を 1 つずつ試す
      const config = await pickEncoderConfig(tiers, bitsPerPixel);
      if (!running()) {
        return;
      }
      const headEndMs = headEndFor(RECORDING.videoBudgetBytes, config.bitrate ?? 1);
      if (queues.video) {
        queues.video.clear(headEndMs);
      } else {
        queues.video = createEncodedQueue({
          headEndMs,
          lookaheadBytes: RECORDING.videoBudgetBytes / 2,
        });
      }
      const queue = queues.video;
      const failure: { error: unknown } = { error: null };
      const smaller = tiers.filter(
        (tier) => tier.size.width * tier.size.height < config.width * config.height,
      );
      const sink = new CanvasSink(track, {
        fit: "fill",
        height: config.height,
        poolSize: 2,
        width: config.width,
      });
      const startedAt = performance.now();
      // oxlint-disable-next-line no-await-in-loop -- 遅すぎたときだけ、次の段で作り直す
      const outcome = await fillByLaps<HTMLCanvasElement | OffscreenCanvas>({
        durationMs,
        headEndMs,
        leadInMs: 0,
        openLap: (generation) => {
          const encoder = openVideoEncoder(
            { ...config, framerate: Math.min(config.framerate ?? frameRate, averagePacketRate) },
            {
              onError: (error) => {
                failure.error = error;
              },
              onFrame: ({ capturedAt, ...frame }) => {
                queue.enqueue({ ...frame, mediaAt: capturedAt } satisfies QueuedFrame, generation);
              },
            },
          );
          let lastGroup = -1;
          return {
            busy: () => encoder.queued() > RECORDING.videoEncodeQueue,
            close: encoder.close,
            encode: (canvas, mediaAt) => {
              if (encoder.due(mediaAt)) {
                const group = Math.floor(mediaAt / STREAM_TIMING.groupMs);
                encoder.encode(canvas, mediaAt, group !== lastGroup);
                lastGroup = group;
              }
            },
            flush: encoder.flush,
          };
        },
        queue,
        read: async (fromMs, visit) => {
          for await (const { canvas, timestamp } of sink.canvases(
            fromMs / 1000,
            durationMs / 1000,
          )) {
            // oxlint-disable-next-line no-await-in-loop -- 1 コマずつ、キューに入れられるようになってから渡す
            if (!(await visit(canvas, Math.max(0, timestamp * 1000)))) {
              return;
            }
          }
        },
        running: () => running() && failure.error === null,
        tooSlow: () => performance.now() - startedAt > headEndMs && smaller.length > 0,
      });
      if (failure.error !== null) {
        throw new Error("Could not encode the video ahead of time", { cause: failure.error });
      }
      if (outcome !== "slow") {
        return;
      }
      tiers = smaller;
    }
  };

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
    queues.audio = queue;
    const failure: { error: unknown } = { error: null };
    await fillByLaps<Float32Array<ArrayBuffer>>({
      durationMs,
      headEndMs,
      leadInMs: RECORDING.audioLeadInMs,
      openLap: (generation) => {
        const encoder = new AudioEncoder({
          error: (error) => {
            failure.error = error;
          },
          output: (chunk) => {
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            queue.enqueue(
              { data, key: true, mediaAt: chunk.timestamp / 1000, setup: null },
              generation,
            );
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
            const audio = new AudioData({
              data,
              format: "f32-planar",
              numberOfChannels: STREAM_AUDIO.channels,
              numberOfFrames: AUDIO_CHUNK_FRAMES,
              sampleRate: STREAM_AUDIO.sampleRate,
              timestamp: mediaAt * 1000,
            });
            encoder.encode(audio);
            audio.close();
          },
          flush: async () => {
            await encoder.flush();
          },
        };
      },
      queue,
      read: audioReader(track, await track.getSampleRate(), durationMs),
      running: () => cleanup.isPending() && failure.error === null,
      tooSlow: () => false,
    });
    if (failure.error !== null) {
      throw new Error("Could not encode the sound as Opus", { cause: failure.error });
    }
  };

  const startVideo = () => {
    videoRun = new AbortController();
    const run = videoRun;
    recordVideo(recordedSide, run).catch((error: unknown) => {
      if (cleanup.isPending() && !run.signal.aborted) {
        onError(error);
      }
    });
  };

  startVideo();
  recordAudio().catch((error: unknown) => {
    if (cleanup.isPending()) {
      reportError("Could not encode the sound of the video", error);
      onSoundless();
    }
  });

  return {
    audio: { read: (mediaAt: number) => queues.audio?.read(mediaAt) ?? [] },
    close: cleanup.run,
    select: (side: number) => {
      if (side !== recordedSide) {
        videoRun.abort();
        recordedSide = side;
        startVideo();
      }
    },
    video: {
      maxSide: () => recordedSide,
      read: (mediaAt: number) => queues.video?.read(mediaAt) ?? [],
      replay: () => queues.video?.replay() ?? [],
    },
  };
};

export type MediaRecording = ReturnType<typeof recordMedia>;
