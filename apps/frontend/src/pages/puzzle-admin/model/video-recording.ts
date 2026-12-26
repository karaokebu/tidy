import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import { STREAM_TIMING, wallEncodings, type WallEncoding } from "tiling-puzzle";

import {
  createEncodedQueue,
  type EncodedQueue,
  type QueuedFrame,
} from "#/pages/puzzle-admin/model/encoded-queue.ts";
import { openVideoEncoder, pickEncoderConfig } from "#/pages/puzzle-admin/model/video-encoder.ts";
import { createCleanup } from "#/shared/lib/cleanup.ts";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

const RECORDING = { budgetBytes: 256 * 1024 * 1024, encodeQueue: 4, waitMs: 20 } as const;

export const recordVideo = ({
  file,
  size,
  durationMs,
  frameRate,
  bitsPerPixel,
  onError,
}: {
  file: File;
  size: SourceSize;
  durationMs: number;
  frameRate: number;
  bitsPerPixel: number;
  onError: (error: unknown) => void;
}) => {
  const cleanup = createCleanup("the video recording");
  let queue: EncodedQueue | null = null;

  const waitForRoom = async (current: EncodedQueue, queued: () => number) => {
    while (cleanup.isPending() && (!current.enqueueable() || queued() > RECORDING.encodeQueue)) {
      // oxlint-disable-next-line no-await-in-loop -- キューに入れられるようになるまで待つ
      await new Promise((resolve) => {
        setTimeout(resolve, RECORDING.waitMs);
      });
    }
  };

  const record = async () => {
    if (!(durationMs > 0)) {
      throw new Error("The video has no length");
    }
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
    cleanup.add(() => {
      input.dispose();
    });
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new Error("Cannot read the frames of this video");
    }
    const { averagePacketRate } = await track.computePacketStats(120);
    let tiers: WallEncoding[] = wallEncodings(size, frameRate, false);
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- 段を 1 つずつ試す
      const config = await pickEncoderConfig(tiers, bitsPerPixel);
      if (!cleanup.isPending()) {
        return;
      }
      const bytesPerMs = (config.bitrate ?? 1) / 8 / 1000;
      const headEndMs = Math.max(
        STREAM_TIMING.groupMs,
        Math.floor(RECORDING.budgetBytes / 2 / bytesPerMs / STREAM_TIMING.groupMs) *
          STREAM_TIMING.groupMs,
      );
      const current = createEncodedQueue({
        headEndMs,
        lookaheadBytes: RECORDING.budgetBytes / 2,
      });
      queue = current;
      const generations: number[] = [];
      const failure: { error: unknown } = { error: null };
      const failed = () => failure.error !== null;
      const smaller = tiers.filter(
        (tier) => tier.size.width * tier.size.height < config.width * config.height,
      );
      const encoder = openVideoEncoder(
        { ...config, framerate: Math.min(config.framerate ?? frameRate, averagePacketRate) },
        {
          onError: (error) => {
            failure.error = error;
          },
          onFrame: ({ capturedAt, ...frame }) => {
            const generation = generations.shift() ?? -1;
            current.enqueue({ ...frame, mediaAt: capturedAt } satisfies QueuedFrame, generation);
          },
        },
      );
      const sink = new CanvasSink(track, {
        fit: "fill",
        height: config.height,
        poolSize: 2,
        width: config.width,
      });
      cleanup.add(encoder.close);
      const startedAt = performance.now();
      let measured = false;
      let tooSlow = false;
      let from = 0;
      while (cleanup.isPending() && !failed() && !tooSlow) {
        const generation = current.generation();
        let lastGroup = -1;
        let restarted = false;
        // oxlint-disable-next-line no-await-in-loop -- 1 周ずつ、頭の終わりから読み直す
        for await (const { canvas, timestamp } of sink.canvases(from / 1000, durationMs / 1000)) {
          // oxlint-disable-next-line no-await-in-loop -- 1 コマずつ、キューに入れられるようになってからエンコードする
          await waitForRoom(current, encoder.queued);
          if (!cleanup.isPending() || failed()) {
            break;
          }
          if (current.generation() !== generation) {
            restarted = true;
            break;
          }
          const mediaAt = Math.max(0, timestamp * 1000);
          if (!measured && mediaAt >= headEndMs) {
            measured = true;
            tooSlow = performance.now() - startedAt > headEndMs && smaller.length > 0;
          }
          if (tooSlow) {
            break;
          }
          if (encoder.due(mediaAt)) {
            const group = Math.floor(mediaAt / STREAM_TIMING.groupMs);
            generations.push(generation);
            encoder.encode(canvas, mediaAt, group !== lastGroup);
            lastGroup = group;
          }
        }
        if (!restarted && cleanup.isPending() && !failed() && headEndMs >= durationMs) {
          // oxlint-disable-next-line no-await-in-loop -- 頭だけで動画の全体を覆うときは、残りを出し切って終える
          await encoder.flush();
          break;
        }
        from = headEndMs;
      }
      encoder.close();
      if (failed()) {
        throw new Error("Could not encode the video ahead of time", { cause: failure.error });
      }
      if (!tooSlow) {
        return;
      }
      tiers = smaller;
    }
  };

  record().catch((error: unknown) => {
    if (cleanup.isPending()) {
      onError(error);
    }
  });

  return {
    close: cleanup.run,
    read: (mediaAt: number) => queue?.read(mediaAt) ?? [],
    replay: () => queue?.replay() ?? [],
  };
};

export type VideoRecording = ReturnType<typeof recordVideo>;
