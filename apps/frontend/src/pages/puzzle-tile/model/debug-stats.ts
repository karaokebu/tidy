import { createStore } from "#/shared/lib/store.ts";

import type { TileClient } from "#/pages/puzzle-tile/model/tile-client.ts";
import type { FrameDecoderStats } from "#/shared/lib/moq/index.ts";

type NetworkInfo = { type?: string; effectiveType?: string; downlink?: number; rtt?: number };

export type DebugSample = {
  at: number;
  serverNow: number;
  frames: number;
  clock: { offsetMs: number; rttMs: number | null };
  media: FrameDecoderStats | null;
  picture: {
    frame: Size;
    view: Size;
    videoPxPerMm: number;
    screenPxPerMm: number;
  } | null;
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
  view: {
    layout: Size;
    visual: (Size & { scale: number }) | null;
    screen: Size;
    orientation: string;
  };
};

type Size = { width: number; height: number };

type Picture = NonNullable<DebugSample["picture"]>;

const size = ({ width, height }: Size) => `${Math.round(width)}×${Math.round(height)}`;

const qualityLabel = ({ width, height }: Size) => {
  const side = Math.max(width, height, Math.sqrt((width * height * 16) / 9));
  return side <= 1300 ? "HD" : side <= 2600 ? "2K" : "4K";
};

const pictureValue = ({ frame, view, videoPxPerMm, screenPxPerMm }: Picture) => {
  const own = { height: view.height * videoPxPerMm, width: view.width * videoPxPerMm };
  const detail = Math.round((videoPxPerMm / screenPxPerMm) * 100);
  return `${qualityLabel(frame)} · own part ${size(own)} (${detail}% of screen)`;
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

const perSecond = (current: number, previous: number, elapsedMs: number) =>
  elapsedMs > 0 ? (Math.max(0, current - previous) * 1000) / elapsedMs : 0;

export const debugRows = (sample: DebugSample, previous: DebugSample | null): DebugRow[] => {
  const elapsed = previous ? sample.at - previous.at : 0;
  const { media, network, tile, clock, view } = sample;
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
    { label: "quality", value: sample.picture ? pictureValue(sample.picture) : "–" },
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
    {
      label: "view",
      value: `layout ${size(view.layout)} · visual ${view.visual ? `${size(view.visual)} @${view.visual.scale.toFixed(2)}` : "–"}`,
    },
    { label: "scr", value: `${size(view.screen)} · ${view.orientation}` },
    { label: "room", value: `${tile.id.slice(0, 8)} · ${tile.phase} · ${tile.mediaStatus}` },
  ];
};

export type DebugEvent = { at: number; name: string };

const EVENT_ROWS = 8;
const STALL_MS = 400;

export const eventRows = (events: readonly DebugEvent[]): DebugRow[] =>
  events
    .slice(-EVENT_ROWS)
    .map(({ at, name }, i) => ({ label: `e${i + 1}`, value: `${timeFormat.format(at)} ${name}` }));

const watchEvents = (record: (name: string) => void) => {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  document.addEventListener(
    "visibilitychange",
    () => {
      record(`visibility ${document.visibilityState}`);
    },
    options,
  );
  for (const type of ["blur", "focus"]) {
    window.addEventListener(
      type,
      (event) => {
        if (event.target === window) {
          record(type);
        }
      },
      options,
    );
  }
  for (const type of ["pagehide", "pageshow", "pointercancel", "touchcancel", "resize"]) {
    window.addEventListener(
      type,
      () => {
        record(type);
      },
      options,
    );
  }
  for (const type of ["resize", "scroll"]) {
    window.visualViewport?.addEventListener(
      type,
      () => {
        record(`viewport ${type}`);
      },
      options,
    );
  }
  for (const type of ["freeze", "resume"]) {
    document.addEventListener(
      type,
      () => {
        record(type);
      },
      options,
    );
  }
  const audioSession = "audioSession" in navigator ? navigator.audioSession : null;
  if (audioSession instanceof EventTarget) {
    audioSession.addEventListener(
      "statechange",
      () => {
        record(`audio ${String(Reflect.get(audioSession, "state"))}`);
      },
      options,
    );
  }
  return () => {
    controller.abort();
  };
};

export const createDebugMonitor = (client: TileClient) => {
  const store = createStore<{ rows: DebugRow[] }>({ rows: [] });
  const subscribe = store.subscribeWith(() => {
    let frames = 0;
    let events: DebugEvent[] = [];
    const record = (name: string) => {
      events = [...events, { at: Date.now(), name }].slice(-EVENT_ROWS);
    };
    let drawnAt = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      frames++;
      if (now - drawnAt >= STALL_MS) {
        record(`draw stalled ${Math.round(now - drawnAt)}ms`);
      }
      drawnAt = now;
      frame = requestAnimationFrame(count);
    });
    const unwatchEvents = watchEvents(record);
    let previous: DebugSample | null = null;
    let focused = document.hasFocus();
    const sample = () => {
      if (document.hasFocus() !== focused) {
        focused = !focused;
        record(focused ? "has focus" : "lost focus");
      }
      const { clock, media, picture } = client.inspect();
      const { status, state, mediaStatus, device, screenAngle } = client.getSnapshot();
      const current: DebugSample = {
        at: performance.now(),
        clock,
        frames,
        media,
        network: (navigator as Navigator & { connection?: NetworkInfo }).connection ?? null,
        picture,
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
        view: {
          layout: { height: window.innerHeight, width: document.documentElement.clientWidth },
          orientation: "orientation" in screen ? screen.orientation.type : "–",
          screen: { height: screen.height, width: screen.width },
          visual: window.visualViewport,
        },
      };
      if (previous && previous.tile.status !== status) {
        record(`ws ${status}`);
      }
      store.update({
        rows: [
          ...debugRows(current, previous),
          {
            label: "pong",
            value:
              clock.pongAt === null ? "–" : `${ms(clock.now - clock.offsetMs - clock.pongAt)} ago`,
          },
          ...eventRows(events),
        ],
      });
      previous = current;
    };
    sample();
    const timer = setInterval(sample, 500);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      unwatchEvents();
    };
  });
  return { getSnapshot: store.getSnapshot, subscribe };
};

export type DebugMonitor = ReturnType<typeof createDebugMonitor>;
