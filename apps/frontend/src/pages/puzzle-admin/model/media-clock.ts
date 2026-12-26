export type PlaybackTime = { capturedAt: number; mediaAt: number };

export const createMediaClock = () => {
  let offset: number | null = null;
  return {
    capturedAt: ({ capturedAt, mediaAt }: PlaybackTime, frameAt: number, toleranceMs: number) => {
      const now = capturedAt - mediaAt;
      if (offset === null || Math.abs(now - offset) > toleranceMs) {
        offset = now;
      }
      return offset + frameAt;
    },
  };
};

export type MediaClock = ReturnType<typeof createMediaClock>;
