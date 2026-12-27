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

export type RecordingCommand =
  | { type: "start"; request: RecordingRequest }
  | { type: "busy"; busy: boolean };

export type RecordingEvent =
  | { type: "frame"; frame: EncodedFrame }
  | { type: "progress"; recordedMs: number; waiting: boolean }
  | { type: "end"; complete: boolean; error: string | null };

const live = { busy: false };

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
  const config = await pickEncoderConfig(
    wallEncodings(size, { frameRate, maxSide }, false),
    bitsPerPixel,
  );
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
  const sink = new CanvasSink(track, {
    fit: "fill",
    height: config.height,
    poolSize: 2,
    width: config.width,
  });
  let lastGroup = -1;
  for await (const { canvas, timestamp } of sink.canvases(0, durationMs / 1000)) {
    const capturedAt = Math.max(0, timestamp * 1000);
    if (live.busy) {
      send({ recordedMs: capturedAt, type: "progress", waiting: true });
    }
    while (failure.error === null && (live.busy || encoder.queued() > RECORDING.encodeQueue)) {
      // oxlint-disable-next-line no-await-in-loop -- 生中継の間や、エンコード待ちが溜まっている間は待つ
      await new Promise((resolve) => {
        setTimeout(resolve, RECORDING.waitMs);
      });
    }
    if (failure.error !== null || bytes > RECORDING.maxBytes) {
      break;
    }
    if (encoder.due(capturedAt)) {
      const group = Math.floor(capturedAt / STREAM_TIMING.groupMs);
      encoder.encode(canvas, capturedAt, group !== lastGroup);
      lastGroup = group;
    }
    send({ recordedMs: capturedAt, type: "progress", waiting: false });
  }
  if (failure.error !== null) {
    throw new Error("Could not encode the video ahead of time", { cause: failure.error });
  }
  await encoder.flush();
  encoder.close();
  input.dispose();
  return bytes <= RECORDING.maxBytes;
};

addEventListener("message", (event: MessageEvent<RecordingCommand>) => {
  const command = event.data;
  if (command.type === "busy") {
    live.busy = command.busy;
    return;
  }
  record(command.request).then(
    (complete) => {
      send({ complete, error: null, type: "end" });
    },
    (error: unknown) => {
      const cause =
        error instanceof Error && error.cause instanceof Error
          ? `: ${error.cause.name}: ${error.cause.message}`
          : "";
      send({ complete: false, error: `${String(error)}${cause}`, type: "end" });
    },
  );
});
