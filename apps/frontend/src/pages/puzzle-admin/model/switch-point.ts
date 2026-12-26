import { STREAM_TIMING } from "tiling-puzzle";

export type Playback = { mediaAt: number; paused: boolean };

type SwitchPoint = { startAtMs: number; nextLap: boolean };

export const switchPointFor = (
  { mediaAt, paused }: Playback,
  { durationMs, leadMs }: { durationMs: number; leadMs: number },
): SwitchPoint => {
  const { groupMs } = STREAM_TIMING;
  const startAtMs = paused
    ? Math.floor(mediaAt / groupMs) * groupMs
    : Math.ceil((mediaAt + leadMs) / groupMs) * groupMs;
  return startAtMs + groupMs <= durationMs
    ? { nextLap: false, startAtMs }
    : { nextLap: true, startAtMs: 0 };
};
