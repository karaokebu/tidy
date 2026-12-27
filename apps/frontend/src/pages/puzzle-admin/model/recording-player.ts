import type { EncodedFrame } from "#/pages/puzzle-admin/model/video-encoder.ts";

type Recording = {
  durationMs: number;
  frames: () => readonly EncodedFrame[];
  complete: () => boolean;
};

type TakeRequest = {
  capturedAt: number;
  mediaAt: number;
  after: number;
  continuing: boolean;
};

const SYNC = { joinMs: 40, lostMs: 500, resyncMs: 40 } as const;

export const createRecordingPlayer = ({ durationMs, frames, complete }: Recording) => {
  let cursor: { base: number; index: number } | null = null;

  const leadOver = (base: number, { capturedAt, mediaAt }: TakeRequest) => {
    const lead = (capturedAt - base - mediaAt) % durationMs;
    return lead - Math.round(lead / durationMs) * durationMs;
  };

  return {
    take: (request: TakeRequest): EncodedFrame[] | null => {
      const { capturedAt, mediaAt, after, continuing } = request;
      const recorded = frames();
      if (!continuing || (cursor && Math.abs(leadOver(cursor.base, request)) > SYNC.lostMs)) {
        cursor = null;
      }
      if (!cursor) {
        const index = recorded.findIndex(
          (frame) =>
            frame.key && frame.capturedAt <= mediaAt && frame.capturedAt > mediaAt - SYNC.joinMs,
        );
        if (index === -1) {
          return null;
        }
        const base = Math.max(capturedAt - mediaAt, after + 1 - recorded[index].capturedAt);
        cursor = { base, index };
      }
      const taken: EncodedFrame[] = [];
      let last = after;
      for (;;) {
        if (cursor.index === recorded.length) {
          if (!complete()) {
            cursor = null;
            return taken.length > 0 ? taken : null;
          }
          cursor = { base: cursor.base + durationMs, index: 0 };
        }
        const frame: EncodedFrame = recorded[cursor.index];
        if (frame.key) {
          const lead = leadOver(cursor.base, request);
          const base: number = cursor.base + (Math.abs(lead) > SYNC.resyncMs ? lead : 0);
          cursor = { ...cursor, base: Math.max(base, last + 1 - frame.capturedAt) };
        }
        const at = cursor.base + frame.capturedAt;
        if (at > capturedAt) {
          return taken;
        }
        taken.push({ ...frame, capturedAt: at });
        last = at;
        cursor = { ...cursor, index: cursor.index + 1 };
      }
    },
  };
};

export type RecordingPlayer = ReturnType<typeof createRecordingPlayer>;
