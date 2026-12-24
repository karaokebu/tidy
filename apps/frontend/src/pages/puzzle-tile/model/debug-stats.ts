import { networkInfo, type NetworkInfo } from "#/pages/puzzle-tile/model/stream-health.ts";
import { perSecond } from "#/shared/lib/monitoring.ts";
import { createStore } from "#/shared/lib/store.ts";

import type { TileClient } from "#/pages/puzzle-tile/model/tile-client.ts";
import type { FrameDecoderStats } from "#/shared/lib/moq/index.ts";

export type DebugSample = {
  at: number;
  serverNow: number;
  frames: number;
  clock: { offsetMs: number; rttMs: number | null };
  media: FrameDecoderStats | null;
  network: NetworkInfo | null;
  tile: {
    id: string;
    status: string;
    phase: string;
    mediaStatus: string;
    device: string;
    dpr: number;
    resolution: string;
    angle: number;
  };
};

export type DebugRow = { label: string; value: string };

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  fractionalSecondDigits: 3,
  hour: "2-digit",
  hour12: false,
  minute: "2-digit",
  second: "2-digit",
});

const ms = (value: number | null) => (value === null ? "–" : `${Math.round(value)}ms`);

export const debugRows = (sample: DebugSample, previous: DebugSample | null): DebugRow[] => {
  const elapsed = previous ? sample.at - previous.at : 0;
  const { media, network, tile, clock } = sample;
  const previousMedia = previous?.media ?? null;
  const renderFps = previous ? perSecond(sample.frames, previous.frames, elapsed) : 0;
  const videoFps =
    media && previousMedia ? perSecond(media.shown, previousMedia.shown, elapsed) : null;
  const kbps =
    media && previousMedia ? (perSecond(media.bytes, previousMedia.bytes, elapsed) * 8) / 1000 : 0;
  return [
    { label: "time", value: timeFormat.format(sample.serverNow) },
    {
      label: "fps",
      value: `draw ${renderFps.toFixed(0)} · video ${videoFps === null ? "–" : videoFps.toFixed(0)}`,
    },
    {
      label: "moq",
      value: media
        ? `recv ${ms(media.lagMs)} (max ${ms(media.lagMaxMs)}) · shown ${ms(media.shownDelayMs)}`
        : "–",
    },
    {
      label: "buf",
      value: media
        ? `pend ${media.pending} · dec ${media.decoded} · queue ${media.queued} · drop ${media.dropped}`
        : "–",
    },
    {
      label: "video",
      value: media ? `${media.codec ?? "–"} · ${kbps.toFixed(0)}kbps` : "–",
    },
    {
      label: "ws",
      value: `${tile.status} · rtt ${ms(clock.rttMs)} · offset ${clock.offsetMs >= 0 ? "+" : ""}${ms(clock.offsetMs)}`,
    },
    {
      label: "net",
      value: network
        ? [
            network.type,
            network.effectiveType,
            network.downlink === undefined ? undefined : `↓${network.downlink}Mbps`,
            network.rtt === undefined ? undefined : `rtt ${network.rtt}ms`,
          ]
            .filter((part) => part !== undefined)
            .join(" · ")
        : "unsupported",
    },
    {
      label: "dev",
      value: `${tile.device} · ${tile.resolution} @${tile.dpr} · ${tile.angle}°`,
    },
    { label: "room", value: `${tile.id.slice(0, 8)} · ${tile.phase} · ${tile.mediaStatus}` },
  ];
};

export const createDebugMonitor = (client: TileClient) => {
  const store = createStore<{ rows: DebugRow[] }>({ rows: [] });
  const subscribe = store.subscribeWith(() => {
    let frames = 0;
    let frame = requestAnimationFrame(function count() {
      frames++;
      frame = requestAnimationFrame(count);
    });
    let previous: DebugSample | null = null;
    const sample = () => {
      const { clock, media } = client.inspect();
      const { status, state, mediaStatus, device, screenAngle } = client.getSnapshot();
      const current: DebugSample = {
        at: performance.now(),
        clock,
        frames,
        media,
        network: networkInfo(),
        serverNow: clock.now,
        tile: {
          angle: screenAngle,
          device: `${device.label} (${device.sizeSource})`,
          dpr: window.devicePixelRatio,
          id: client.deviceId,
          mediaStatus,
          phase: state?.phase ?? "–",
          resolution: `${device.resolution.width}×${device.resolution.height}`,
          status,
        },
      };
      store.update({ rows: debugRows(current, previous) });
      previous = current;
    };
    sample();
    const timer = setInterval(sample, 500);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  });
  return { getSnapshot: store.getSnapshot, subscribe };
};

export type DebugMonitor = ReturnType<typeof createDebugMonitor>;
