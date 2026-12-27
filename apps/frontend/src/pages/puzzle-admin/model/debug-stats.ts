import { lineSpeed, type LineSpeedSnapshot } from "#/pages/puzzle-admin/model/line-speed.ts";
import { carries2K, speedFor2K } from "#/pages/puzzle-admin/model/video-quality.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { AdminClient } from "#/pages/puzzle-admin/model/admin-client.ts";
import type {
  PublishController,
  PublishSnapshot,
} from "#/pages/puzzle-admin/model/publish-controller.ts";

type DebugSample = {
  speed: LineSpeedSnapshot;
  phones: number;
  quality: Pick<PublishSnapshot, "quality" | "qualityFrom">;
};

const mbps = (measured: LineSpeedSnapshot["up"]) =>
  measured ? `${measured.timedOut ? "<" : ""}${measured.mbps.toFixed(1)}` : "–";

export const debugRows = ({ speed, phones, quality }: DebugSample) => {
  const { down, message, step, up } = speed;
  const needed = speedFor2K(phones);
  const verdict =
    step === "done" && up && down
      ? carries2K({ down: down.mbps, up: up.mbps }, phones)
        ? "ok · "
        : "too slow · "
      : "";
  const measured = `↑${mbps(up)} ↓${mbps(down)}Mbps`;
  return [
    {
      label: "speed",
      value: {
        done: measured,
        down: `${measured} · testing`,
        failed: `failed · ${message}`,
        idle: "not tested",
        up: up ? `↑${mbps(up)}Mbps · testing` : "testing ↑…",
      }[step],
    },
    {
      label: "2K",
      value: `${verdict}needs ↑${needed.up.toFixed(1)} ↓${needed.down.toFixed(1)}`,
    },
    { label: "quality", value: `${quality.quality.label} · by ${quality.qualityFrom}` },
  ];
};

type PlaybackSample = {
  at: number;
  drawn: number;
  recording: ReturnType<PublishController["inspect"]>["recording"];
  video: { frames: number; dropped: number } | null;
};

const perSecond = (current: number, previous: number, elapsedMs: number) =>
  Math.round((Math.max(0, current - previous) * 1000) / elapsedMs);

export const playbackRows = (current: PlaybackSample, previous: PlaybackSample | null) => {
  const elapsed = previous ? current.at - previous.at : 0;
  const { recording, video } = current;
  return [
    {
      label: "draw",
      value:
        previous && elapsed > 0 ? `${perSecond(current.drawn, previous.drawn, elapsed)}fps` : "–",
    },
    {
      label: "video",
      value:
        video && previous?.video && elapsed > 0
          ? `${perSecond(video.frames, previous.video.frames, elapsed)}fps · ${perSecond(video.dropped, previous.video.dropped, elapsed)} dropped/s`
          : "–",
    },
    {
      label: "record",
      value: recording
        ? [`${Math.floor(recording.ratio * 100)}%`, recording.status, recording.failure]
            .filter(Boolean)
            .join(" · ")
        : "–",
    },
  ];
};

export const createDebugMonitor = (client: AdminClient, publisher: PublishController) => {
  let playback: ReturnType<typeof playbackRows> = [];
  const read = () => ({
    rows: [
      ...debugRows({
        phones: client.getSnapshot().state?.tiles.filter((tile) => tile.connected).length ?? 0,
        quality: publisher.getSnapshot(),
        speed: lineSpeed.getSnapshot(),
      }),
      ...playback,
    ],
  });
  const store = createStore(read());
  const refresh = () => {
    store.update(read());
  };
  const subscribe = store.subscribeWith(() => {
    const unsubscribes = [client, publisher, lineSpeed].map((source) => source.subscribe(refresh));
    let drawn = 0;
    let frame = requestAnimationFrame(function count() {
      drawn++;
      frame = requestAnimationFrame(count);
    });
    let previous: PlaybackSample | null = null;
    const sample = () => {
      const { image, recording } = publisher.inspect();
      const quality = image instanceof HTMLVideoElement ? image.getVideoPlaybackQuality() : null;
      const current = {
        at: performance.now(),
        drawn,
        recording,
        video: quality && { dropped: quality.droppedVideoFrames, frames: quality.totalVideoFrames },
      };
      playback = playbackRows(current, previous);
      previous = current;
      refresh();
    };
    sample();
    const timer = setInterval(sample, 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      for (const unsubscribe of unsubscribes) {
        unsubscribe();
      }
    };
  });
  return { getSnapshot: store.getSnapshot, subscribe };
};

export type DebugMonitor = ReturnType<typeof createDebugMonitor>;
