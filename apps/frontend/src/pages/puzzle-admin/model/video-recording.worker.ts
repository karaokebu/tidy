import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import { STREAM_TIMING, wallEncodings } from "tiling-puzzle";

import {
  openVideoEncoder,
  pickEncoderConfig,
  type EncodedFrame,
} from "#/pages/puzzle-admin/model/video-encoder.ts";

import type { SourceSize } from "#/pages/puzzle-admin/model/video-capture.ts";

const RECORDING = { encodeQueue: 4, maxBytes: 256 * 1024 * 1024, waitMs: 20 } as const;

export type RecordingRequest = {
  file: File;
  size: SourceSize;
  durationMs: number;
  frameRate: number;
  bitsPerPixel: number;
  maxSide: number;
};

export type RecordingEvent =
  | { type: "started" }
  | { type: "frame"; frame: EncodedFrame }
  | { type: "end"; complete: boolean; error: string | null };

const send = (event: RecordingEvent, transfer: Transferable[] = []) => {
  postMessage(event, { transfer });
};

const record = async ({
  file,
  size,
  durationMs,
  frameRate,
  bitsPerPixel,
  maxSide,
}: RecordingRequest) => {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return false;
  }
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) {
    throw new Error("Cannot read the frames of this video");
  }
  const { averagePacketRate } = await track.computePacketStats(120);
  const config = await pickEncoderConfig(wallEncodings(size, { frameRate, maxSide }), bitsPerPixel);
  const failure: { error: unknown } = { error: null };
  let bytes = 0;
  const encoder = openVideoEncoder(
    { ...config, framerate: Math.min(config.framerate ?? frameRate, averagePacketRate) },
    {
      onError: (error) => {
        failure.error = error;
      },
      onFrame: (frame) => {
        bytes += frame.data.byteLength;
        send({ frame, type: "frame" }, [frame.data.buffer]);
      },
    },
  );
  send({ type: "started" });
  const sink = new CanvasSink(track, {
    fit: "fill",
    height: config.height,
    poolSize: 2,
    width: config.width,
  });
  let lastGroup = -1;
  for await (const { canvas, timestamp } of sink.canvases(0, durationMs / 1000)) {
    while (failure.error === null && encoder.queued() > RECORDING.encodeQueue) {
      // oxlint-disable-next-line no-await-in-loop -- エンコード待ちが溜まっている間は待つ
      await new Promise((resolve) => {
        setTimeout(resolve, RECORDING.waitMs);
      });
    }
    if (failure.error !== null || bytes > RECORDING.maxBytes) {
      break;
    }
    const capturedAt = Math.max(0, timestamp * 1000);
    if (encoder.due(capturedAt)) {
      const group = Math.floor(capturedAt / STREAM_TIMING.groupMs);
      encoder.encode(canvas, capturedAt, group !== lastGroup);
      lastGroup = group;
    }
  }
  if (failure.error !== null) {
    throw new Error("Could not encode the video ahead of time", { cause: failure.error });
  }
  await encoder.flush();
  encoder.close();
  input.dispose();
  return bytes <= RECORDING.maxBytes;
};

addEventListener("message", ({ data }: MessageEvent<RecordingRequest>) => {
  record(data).then(
    (complete) => {
      send({ complete, error: null, type: "end" });
    },
    (error: unknown) => {
      const cause =
        error instanceof Error && error.cause instanceof Error ? `: ${String(error.cause)}` : "";
      send({ complete: false, error: `${String(error)}${cause}`, type: "end" });
    },
  );
});
