import type { FrameDecoderStats } from "#/shared/lib/moq/index.ts";

export type NetworkInfo = {
  type?: string;
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
};

export const networkInfo = (): NetworkInfo | null =>
  (navigator as Navigator & { connection?: NetworkInfo }).connection ?? null;

export const perSecond = (current: number, previous: number, elapsedMs: number) =>
  elapsedMs > 0 ? (Math.max(0, current - previous) * 1000) / elapsedMs : 0;

export const streamHealth = ({
  current,
  previous,
  elapsedMs,
  network,
  wsRttMs,
}: {
  current: FrameDecoderStats | null;
  previous: FrameDecoderStats | null;
  elapsedMs: number;
  network: NetworkInfo | null;
  wsRttMs: number | null;
}) => ({
  codec: current?.codec ?? null,
  downlinkMbps: network?.downlink ?? null,
  droppedFrames: current ? Math.max(0, current.dropped - (previous?.dropped ?? 0)) : null,
  effectiveType: network?.effectiveType ?? null,
  lagMaxMs: current?.lagMaxMs ?? null,
  lagMs: current?.lagMs ?? null,
  networkRttMs: network?.rtt ?? null,
  networkType: network?.type ?? null,
  pending: current?.pending ?? null,
  queued: current?.queued ?? null,
  receivedMbps: current
    ? Math.round((perSecond(current.bytes, previous?.bytes ?? 0, elapsedMs) * 8) / 10_000) / 100
    : null,
  shownDelayMs: current?.shownDelayMs ?? null,
  videoFps: current
    ? Math.round(perSecond(current.shown, previous?.shown ?? 0, elapsedMs) * 10) / 10
    : null,
  wsRttMs,
});
