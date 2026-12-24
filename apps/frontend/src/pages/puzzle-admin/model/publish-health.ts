import { perSecond } from "#/shared/lib/monitoring.ts";

import type { WallEncoderStats } from "#/pages/puzzle-admin/model/wall-encoder.ts";

export type PublishCounters = {
  ticks: number;
  encoder: WallEncoderStats;
  transport: {
    bytesSent: number | null;
    estimatedSendRate: number | null;
    rttMs: number | null;
  } | null;
};

const mbps = (bitsPerSecond: number) => Math.round(bitsPerSecond / 10_000) / 100;

export const publishHealth = ({
  current,
  previous,
  elapsedMs,
}: {
  current: PublishCounters;
  previous: PublishCounters | null;
  elapsedMs: number;
}) => {
  const sent = current.transport?.bytesSent ?? null;
  const sentBefore = previous?.transport?.bytesSent ?? null;
  const estimate = current.transport?.estimatedSendRate ?? null;
  return {
    backloggedFrames: Math.max(0, current.encoder.backlogged - (previous?.encoder.backlogged ?? 0)),
    codec: current.encoder.codec,
    encodedFps:
      Math.round(perSecond(current.encoder.frames, previous?.encoder.frames ?? 0, elapsedMs) * 10) /
      10,
    encodedMbps: mbps(
      perSecond(current.encoder.bytes, previous?.encoder.bytes ?? 0, elapsedMs) * 8,
    ),
    estimatedSendMbps: estimate === null ? null : mbps(estimate),
    queued: current.encoder.queued,
    relayConnected: current.transport !== null,
    relayRttMs: current.transport?.rttMs ?? null,
    sentMbps:
      sent === null || sentBefore === null
        ? null
        : mbps(perSecond(sent, sentBefore, elapsedMs) * 8),
    ticksPerSecond: Math.round(perSecond(current.ticks, previous?.ticks ?? 0, elapsedMs) * 10) / 10,
  };
};
