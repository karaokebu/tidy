import { ms, perSecond, type DebugRow } from "#/shared/lib/debug-rows.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { EncoderCounters } from "#/pages/puzzle-admin/model/tile-encoders.ts";

export type PublishSample = {
  at: number;
  kind: "camera" | "file" | "still";
  source: { width: number; height: number };
  frameRate: number;
  tick: { ticks: number; gapMaxMs: number; workMs: number; workMaxMs: number };
  tracks: EncoderCounters[];
  transport: {
    bytesSent: number | null;
    estimatedSendRate: number | null;
    rttMs: number | null;
  } | null;
};

const kbps = (current: number, previous: number, elapsedMs: number) =>
  `${((perSecond(current, previous, elapsedMs) * 8) / 1000).toFixed(0)}kbps`;

const total = (pick: (counters: EncoderCounters) => number, from: readonly EncoderCounters[]) =>
  from.reduce((sum, counters) => sum + pick(counters), 0);

export const publishRows = (
  sample: PublishSample | null,
  previous: PublishSample | null,
): DebugRow[] => {
  if (!sample) {
    return [{ label: "pub", value: "idle" }];
  }
  const { tick, tracks, transport, source } = sample;
  const elapsed = previous ? sample.at - previous.at : 0;
  const ticks = Math.max(0, tick.ticks - (previous?.tick.ticks ?? tick.ticks));
  const before = (track: string) => previous?.tracks.find((t) => t.track === track);
  const known = tracks.flatMap((t) => (before(t.track) ? [t] : []));
  const knownBefore = known.flatMap((t) => before(t.track) ?? []);
  return [
    {
      label: "src",
      value: `${sample.kind} · ${source.width}×${source.height} · target ${sample.frameRate}fps`,
    },
    {
      label: "tick",
      value:
        ticks > 0
          ? `${perSecond(ticks, 0, elapsed).toFixed(0)}/s · avg ${ms(elapsed / ticks)} (max ${ms(tick.gapMaxMs)})`
          : "–",
    },
    {
      label: "work",
      value:
        ticks > 0
          ? `avg ${(Math.max(0, tick.workMs - (previous?.tick.workMs ?? 0)) / ticks).toFixed(1)}ms (max ${tick.workMaxMs.toFixed(1)}ms)`
          : "–",
    },
    {
      label: "enc",
      value: `${tracks.length} tracks · ${kbps(
        total((t) => t.bytes, known),
        total((t) => t.bytes, knownBefore),
        elapsed,
      )} · skip ${total((t) => t.skipped, tracks)} (${perSecond(
        total((t) => t.skipped, known),
        total((t) => t.skipped, knownBefore),
        elapsed,
      ).toFixed(0)}/s)`,
    },
    {
      label: "net",
      value: transport
        ? [
            transport.bytesSent === null || !previous?.transport
              ? undefined
              : `sent ${kbps(transport.bytesSent, previous.transport.bytesSent ?? transport.bytesSent, elapsed)}`,
            transport.estimatedSendRate === null
              ? undefined
              : `est ${(transport.estimatedSendRate / 1000).toFixed(0)}kbps`,
            transport.rttMs === null ? undefined : `rtt ${ms(transport.rttMs)}`,
          ]
            .filter((part) => part !== undefined)
            .join(" · ") || "no stats"
        : "relay offline",
    },
    ...tracks.map((t) => {
      const old = before(t.track);
      return {
        label: t.track.replace(/^tile\//, "").slice(0, 6),
        value: old
          ? `${t.width}×${t.height} · ${perSecond(t.frames, old.frames, elapsed).toFixed(0)}fps · ${kbps(t.bytes, old.bytes, elapsed)} · skip ${t.skipped}`
          : `${t.width}×${t.height} · skip ${t.skipped}`,
      };
    }),
  ];
};

export const createPublishMonitor = (inspect: () => Promise<PublishSample | null>) => {
  const store = createStore<{ rows: DebugRow[] }>({ rows: publishRows(null, null) });
  const subscribe = store.subscribeWith(() => {
    let previous: PublishSample | null = null;
    let stopped = false;
    const timer = setInterval(() => {
      inspect()
        .then((sample) => {
          if (!stopped) {
            store.update({ rows: publishRows(sample, previous) });
            previous = sample;
          }
        })
        .catch((error: unknown) => {
          console.warn("Could not read the publishing stats", error);
        });
    }, 500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  });
  return { getSnapshot: store.getSnapshot, subscribe };
};

export type PublishMonitor = ReturnType<typeof createPublishMonitor>;
