import { hc } from "hono/client";

import { SAMPLE_VIDEO_URL } from "#/pages/puzzle-admin/model/video-capture.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { LineSpeed } from "#/pages/puzzle-admin/model/video-quality.ts";

import type { AppType } from "backend";

const UPLOAD = { bytes: 1_000_000, maxMs: 1500 } as const;
const DOWNLOAD = { bytes: 20_000_000, maxMs: 2500 } as const;

const mbps = (bytes: number, ms: number) => (bytes * 8) / 1000 / ms;

const measureUpload = async () => {
  const startedAt = performance.now();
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
  }
  return mbps(UPLOAD.bytes, performance.now() - startedAt);
};

const measureDownload = async () => {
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
  while (bytes < DOWNLOAD.bytes) {
    // oxlint-disable-next-line no-await-in-loop -- 届いた分を順に数える
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    bytes += value.byteLength;
  }
  clearTimeout(timeout);
  reader.cancel().catch(() => {});
  return mbps(bytes, performance.now() - startedAt);
};

export const lineSpeed = createStore<{ measured: LineSpeed | null }>({ measured: null });

export const measureLineSpeed = async () => {
  lineSpeed.update({ measured: null });
  try {
    const up = await measureUpload();
    const down = await measureDownload();
    lineSpeed.update({ measured: { down, up } });
  } catch (error) {
    console.warn("Could not measure the speed of the line", error);
  }
};
