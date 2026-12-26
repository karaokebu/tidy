import { ALL_FORMATS, BlobSource, CanvasSink, Input, type InputVideoTrack } from "mediabunny";
import { STREAM_TIMING } from "tiling-puzzle";
import { z } from "zod";

import {
  createEncodedQueue,
  fillQueue,
  headEndFor,
  type EncodedQueue,
} from "#/pages/puzzle-admin/model/encoded-queue.ts";
import { openVideoEncoder, pickEncoderConfig } from "#/pages/puzzle-admin/model/video-encoder.ts";

const ENCODE_QUEUE = 4;

const size = z.object({ height: z.number().positive(), width: z.number().positive() });

const tier = z.object({
  bitrateScale: z.number().positive(),
  codec: z.string().max(64),
  frameRate: z.number().positive(),
  size,
});

const setup = z.object({
  codec: z.string().max(64),
  codedHeight: z.number().positive(),
  codedWidth: z.number().positive(),
});

const queuedFrame = z.object({
  data: z.instanceof(Uint8Array),
  key: z.boolean(),
  mediaAt: z.number(),
  setup: setup.nullable(),
});

const openRequest = z.object({
  bitsPerPixel: z.number().positive(),
  budgetBytes: z.number().positive(),
  durationMs: z.number().positive(),
  file: z.instanceof(File),
  hold: z.boolean(),
  startAtMs: z.number().min(0),
  tiers: z.array(tier).min(1).max(32),
  type: z.literal("open"),
});

export const pipelineRequest = z.discriminatedUnion("type", [
  openRequest,
  z.object({ mediaAt: z.number(), type: z.literal("read") }),
  z.object({ type: z.literal("release") }),
]);

export type PipelineRequest = z.infer<typeof pipelineRequest>;

export type OpenRequest = z.infer<typeof openRequest>;

export const pipelineResponse = z.discriminatedUnion("type", [
  z.object({ size, type: z.literal("opened") }),
  z.object({ frames: z.array(queuedFrame).max(600), type: z.literal("frames") }),
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("slow") }),
  z.object({ message: z.string().max(2000), type: z.literal("error") }),
]);

export type PipelineResponse = z.infer<typeof pipelineResponse>;

export const runVideoPipeline = (post: (response: PipelineResponse) => void) => {
  const state: { queue: EncodedQueue | null; released: boolean; delivered: boolean } = {
    delivered: false,
    queue: null,
    released: false,
  };

  const fill = async ({
    track,
    config,
    request: { durationMs, budgetBytes, startAtMs, hold },
    canDrop,
  }: {
    track: InputVideoTrack;
    config: VideoEncoderConfig;
    request: OpenRequest;
    canDrop: boolean;
  }) => {
    const { averagePacketRate } = await track.computePacketStats(120);
    const headEndMs = headEndFor(budgetBytes, config.bitrate ?? 1);
    const queue = createEncodedQueue({ headEndMs, lookaheadBytes: budgetBytes / 2, startAtMs });
    state.queue = queue;
    state.delivered = false;
    const outcome: { error: unknown; slow: boolean } = { error: null, slow: false };
    const pace: { from: { at: number; mediaAt: number } | null; checked: boolean } = {
      checked: hold || !canDrop,
      from: null,
    };
    const checkPace = (mediaAt: number) => {
      if (pace.checked || mediaAt >= headEndMs) {
        return;
      }
      const now = performance.now();
      pace.from ??= { at: now, mediaAt };
      const span = mediaAt - pace.from.mediaAt;
      if (span < Math.min(STREAM_TIMING.groupMs, durationMs / 2)) {
        return;
      }
      pace.checked = true;
      if (now - pace.from.at <= span) {
        return;
      }
      outcome.slow = !state.delivered;
      if (state.delivered) {
        post({ type: "slow" });
      }
    };
    await fillQueue<HTMLCanvasElement | OffscreenCanvas>({
      durationMs,
      fromMs: hold ? startAtMs : headEndMs,
      headEndMs,
      hold: hold
        ? {
            atMs: startAtMs + STREAM_TIMING.groupMs,
            onHeld: () => {
              post({ type: "ready" });
            },
            released: () => state.released,
          }
        : null,
      leadInMs: 0,
      openLane: (push) => {
        const encoder = openVideoEncoder(
          {
            ...config,
            framerate: Math.min(config.framerate ?? averagePacketRate, averagePacketRate),
          },
          {
            onError: (error) => {
              outcome.error = error;
            },
            onFrame: ({ capturedAt, ...frame }) => {
              push({ ...frame, mediaAt: capturedAt });
              checkPace(capturedAt);
            },
          },
        );
        let lastGroup = -1;
        return {
          busy: () => encoder.queued() > ENCODE_QUEUE,
          close: encoder.close,
          encode: (canvas, mediaAt) => {
            if (!encoder.due(mediaAt)) {
              return;
            }
            const group = Math.floor(mediaAt / STREAM_TIMING.groupMs);
            encoder.encode(canvas, mediaAt, group !== lastGroup);
            lastGroup = group;
          },
          flush: encoder.flush,
        };
      },
      queue,
      read: async (fromMs, visit) => {
        const sink = new CanvasSink(track, {
          fit: "fill",
          height: config.height,
          poolSize: 2,
          width: config.width,
        });
        for await (const { canvas, timestamp } of sink.canvases(fromMs / 1000, durationMs / 1000)) {
          // oxlint-disable-next-line no-await-in-loop -- 1 コマずつ、溜められるようになってから渡す
          if (!(await visit(canvas, Math.max(0, timestamp * 1000)))) {
            return;
          }
        }
      },
      running: () => outcome.error === null && !outcome.slow,
    });
    if (outcome.error !== null) {
      throw new Error("Could not encode the video ahead of time", { cause: outcome.error });
    }
    return outcome.slow;
  };

  const open = async (request: OpenRequest) => {
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(request.file) });
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new Error("Cannot read the frames of this video");
    }
    let { tiers } = request;
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- 段を 1 つずつ試す
      const config = await pickEncoderConfig(tiers, request.bitsPerPixel);
      post({ size: { height: config.height, width: config.width }, type: "opened" });
      const smaller = tiers.filter(
        (candidate) => candidate.size.width * candidate.size.height < config.width * config.height,
      );
      // oxlint-disable-next-line no-await-in-loop -- 配信前に遅すぎたときだけ、次の段で作り直す
      if (!(await fill({ canDrop: smaller.length > 0, config, request, track }))) {
        return;
      }
      tiers = smaller;
    }
  };

  return (request: PipelineRequest) => {
    switch (request.type) {
      case "open": {
        open(request).catch((error: unknown) => {
          post({ message: error instanceof Error ? error.message : String(error), type: "error" });
        });
        break;
      }
      case "read": {
        const frames = state.queue?.read(request.mediaAt) ?? [];
        state.delivered ||= frames.length > 0;
        post({ frames, type: "frames" });
        break;
      }
      case "release": {
        state.released = true;
        break;
      }
      default: {
        break;
      }
    }
  };
};
