import { hc } from "hono/client";

import { SAMPLE_VIDEO_URL } from "#/pages/puzzle-admin/model/video-capture.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { AppType } from "backend";

const UPLOAD = {
  bytes: 3_000_000,
  chunkBytes: 250_000,
  lanes: 2,
  maxMs: 1500,
  warmUpBytes: 100_000,
} as const;
const DOWNLOAD = { bytes: 20_000_000, maxMs: 2500 } as const;

const PROGRESS_MS = 200;

type Measured = { mbps: number; timedOut: boolean };

export type LineSpeedSnapshot = {
  step: "idle" | "up" | "down" | "done" | "failed";
  up: Measured | null;
  down: Measured | null;
  message: string;
};

const NOT_MEASURED: LineSpeedSnapshot = { down: null, message: "", step: "idle", up: null };

export const lineSpeed = createStore(NOT_MEASURED);

const mbps = (bytes: number, ms: number) => (bytes * 8) / 1000 / ms;

const upload = async (bytes: number, signal: AbortSignal) => {
  try {
    const response = await fetch(hc<AppType>(window.location.origin).api["speed-test"].$url(), {
      body: new Uint8Array(bytes),
      method: "POST",
      signal,
    });
    if (!response.ok) {
      throw new Error(`The speed test responded with ${response.status}`);
    }
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      return false;
    }
    throw error;
  }
};

const measureUpload = async (): Promise<Measured> => {
  if (!(await upload(UPLOAD.warmUpBytes, AbortSignal.timeout(UPLOAD.maxMs)))) {
    return { mbps: mbps(UPLOAD.warmUpBytes, UPLOAD.maxMs), timedOut: true };
  }
  const signal = AbortSignal.timeout(UPLOAD.maxMs);
  const startedAt = performance.now();
  let queued = 0;
  let sent = 0;
  let sentMs = 0;
  const send = async () => {
    while (queued < UPLOAD.bytes) {
      queued += UPLOAD.chunkBytes;
      // oxlint-disable-next-line no-await-in-loop -- 1 つ送り終えてから次を送る
      if (!(await upload(UPLOAD.chunkBytes, signal))) {
        return;
      }
      sent += UPLOAD.chunkBytes;
      sentMs = performance.now() - startedAt;
      lineSpeed.update({ up: { mbps: mbps(sent, sentMs), timedOut: false } });
    }
  };
  await Promise.all(Array.from({ length: UPLOAD.lanes }, send));
  return sent === 0
    ? { mbps: mbps(UPLOAD.chunkBytes * UPLOAD.lanes, UPLOAD.maxMs), timedOut: true }
    : { mbps: mbps(sent, sentMs), timedOut: false };
};

const measureDownload = async (): Promise<Measured> => {
  const response = await fetch(SAMPLE_VIDEO_URL, { cache: "no-store" });
  if (!response.ok || !response.body) {
    throw new Error(`The sample video responded with ${response.status}`);
  }
  const startedAt = performance.now();
  const reader = response.body.getReader();
  const timeout = setTimeout(() => {
    reader.cancel().catch(() => {});
  }, DOWNLOAD.maxMs);
  let bytes = 0;
  let reportedAt = startedAt;
  const measured = (now: number) => ({
    mbps: mbps(bytes, now - startedAt),
    timedOut: false,
  });
  while (bytes < DOWNLOAD.bytes) {
    // oxlint-disable-next-line no-await-in-loop -- 届いた分を順に数える
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    bytes += value.byteLength;
    const now = performance.now();
    if (now - reportedAt >= PROGRESS_MS) {
      reportedAt = now;
      lineSpeed.update({ down: measured(now) });
    }
  }
  clearTimeout(timeout);
  reader.cancel().catch(() => {});
  return measured(performance.now());
};

export const measureLineSpeed = async () => {
  lineSpeed.update({ ...NOT_MEASURED, step: "up" });
  try {
    lineSpeed.update({ step: "down", up: await measureUpload() });
    lineSpeed.update({ down: await measureDownload(), step: "done" });
  } catch (error) {
    console.warn("Could not measure the speed of the line", error);
    lineSpeed.update({
      message: error instanceof Error ? error.message : String(error),
      step: "failed",
    });
  }
};
