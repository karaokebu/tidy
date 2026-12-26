import { hc } from "hono/client";

import { SAMPLE_VIDEO_URL } from "#/pages/puzzle-admin/model/video-capture.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { AppType } from "backend";

const UPLOAD = { bytes: 1_000_000, maxMs: 1500 } as const;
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

const measureUpload = async (): Promise<Measured> => {
  const startedAt = performance.now();
  let timedOut = false;
  try {
    const response = await fetch(hc<AppType>(window.location.origin).api["speed-test"].$url(), {
      body: new Uint8Array(UPLOAD.bytes),
      method: "POST",
      signal: AbortSignal.timeout(UPLOAD.maxMs),
    });
    if (!response.ok) {
      throw new Error(`The speed test responded with ${response.status}`);
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "TimeoutError")) {
      throw error;
    }
    timedOut = true;
  }
  return { mbps: mbps(UPLOAD.bytes, performance.now() - startedAt), timedOut };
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
