import { ownPinches, pinchEdge, type Rect, type TimedVec } from "tiling-puzzle";
import {
  PUZZLE_LIMITS,
  type PuzzleClientMessage,
  type PuzzleServerMessage,
  type PuzzleState,
  type TileDevice,
} from "websocket-contract";
import { z } from "zod";

import { createLetterTimer, openPuzzleSocket } from "#/entities/puzzle/index.ts";
import { createCountdown } from "#/pages/puzzle-tile/model/countdown.ts";
import {
  bodySizeFor,
  CARD_SHORT_SIDE_MM,
  detectDevice,
  displayNameOf,
  sizeFromMmPerPx,
  type Detection,
} from "#/pages/puzzle-tile/model/device-catalog.ts";
import { playFeedback, unlockFeedback } from "#/pages/puzzle-tile/model/feedback.ts";
import { openLiveMedia, type PuzzleMedia } from "#/pages/puzzle-tile/model/media.ts";
import {
  cssToPhysicalMm,
  deviceAngle,
  drawScene,
  iosViewSize,
  physicalInsets,
  physicalViewSize,
  TRAIL_LIFE_MS,
  type Screen,
} from "#/pages/puzzle-tile/model/render.ts";
import { canDecodeHevc } from "#/shared/lib/moq/index.ts";
import {
  createServerClock,
  type ConnectionStatus,
  type RealtimeSocket,
} from "#/shared/lib/realtime.ts";
import { createStore } from "#/shared/lib/store.ts";

type TileStream = Omit<Extract<PuzzleServerMessage, { type: "track" }>, "type">;

export type TileSnapshot = {
  status: ConnectionStatus;
  state: PuzzleState | null;
  stream: TileStream | null;
  detection: Detection;
  device: TileDevice;
  mediaStatus: "none" | "loading" | "ready" | "error";
  countdown: number | null;
  lettersShown: boolean;
  fullscreen: "unsupported" | "on" | "off" | "standalone";
  screenAngle: number;
  guided: boolean;
};

const modelHintSchema = z.object({ model: z.string().max(100).optional() });

const identitySchema = z.object({ id: z.uuid(), secret: z.string().min(16).max(128) });
const cardSchema = z.object({ mmPerPx: z.number().positive().max(2) });

const IDENTITY_KEY = "karaokebu:puzzle-device";
const CARD_KEY = "karaokebu:puzzle-card";
const GUIDED_KEY = "karaokebu:puzzle-guided";

const readStored = <T>(storage: Storage, key: string, schema: z.ZodType<T>) => {
  try {
    return schema.safeParse(JSON.parse(storage.getItem(key) ?? "null")).data;
  } catch {
    return null;
  }
};

const isIosHomeScreenApp = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const currentScreen = ({ platform, size: { mmPerPx } }: Detection): Screen => {
  const angle = "orientation" in screen ? deviceAngle(platform, screen.orientation) : 0;
  const screenHeight =
    angle % 180 === 0
      ? Math.max(screen.width, screen.height)
      : Math.min(screen.width, screen.height);
  return {
    angle,
    cssHeight: isIosHomeScreenApp()
      ? Math.max(window.innerHeight, screenHeight)
      : window.innerHeight,
    cssWidth: window.innerWidth,
    dpr: window.devicePixelRatio,
    mmPerPx,
    visibleHeight: window.innerHeight,
  };
};

const fullscreenState = (platform: Detection["platform"]): TileSnapshot["fullscreen"] => {
  if (isIosHomeScreenApp()) {
    return "standalone";
  }
  if (platform === "iPad" || !document.fullscreenEnabled) {
    return "unsupported";
  }
  return document.fullscreenElement ? "on" : "off";
};

const clampMm = (mm: number) => Math.min(Math.max(mm, PUZZLE_LIMITS.mm.min), PUZZLE_LIMITS.mm.max);

const deviceFor = (detection: Detection): TileDevice => {
  const screenNow = currentScreen(detection);
  const isIos = detection.platform === "iPhone" || detection.platform === "iPad";
  const view = isIos ? iosViewSize(screenNow, screen) : physicalViewSize(screenNow);
  const body = isIos
    ? { height: detection.size.bodyHeightMm, width: detection.size.bodyWidthMm }
    : bodySizeFor(
        detection.size,
        physicalViewSize({ ...screenNow, cssHeight: screen.height, cssWidth: screen.width }),
      );
  const viewWidthMm = clampMm(view.width * detection.size.mmPerPx);
  const viewHeightMm = clampMm(view.height * detection.size.mmPerPx);
  return {
    label: displayNameOf(detection.size.label).slice(0, PUZZLE_LIMITS.labelLength),
    resolution: {
      height: Math.round(screen.height * window.devicePixelRatio),
      width: Math.round(screen.width * window.devicePixelRatio),
    },
    sizeSource: detection.size.sizeSource,
    spec: {
      bodyHeightMm: clampMm(Math.max(body.height, viewHeightMm)),
      bodyWidthMm: clampMm(Math.max(body.width, viewWidthMm)),
      viewHeightMm,
      viewWidthMm,
    },
  };
};

export const createTileClient = (roomId: string) => {
  const identity = readStored(localStorage, IDENTITY_KEY, identitySchema) ?? {
    id: crypto.randomUUID(),
    secret: crypto.randomUUID(),
  };
  localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  let model = "";
  let socket: RealtimeSocket<PuzzleClientMessage> | null = null;
  const clock = createServerClock();
  let media: { key: string; current: PuzzleMedia | null } | null = null;
  let regions: ReadonlyMap<number, Rect | null> = new Map();
  const strokes = new Map<number, { points: TimedVec[]; trailId: number; x: number; y: number }>();
  let trail: { trailId: number; x: number; y: number; at: number }[] = [];
  let lastTrailId = 0;
  let enterTimer: ReturnType<typeof setTimeout> | null = null;

  const resolveDetection = () => {
    const info = {
      dpr: window.devicePixelRatio,
      maxTouchPoints: navigator.maxTouchPoints,
      model,
      screenHeight: screen.height,
      screenWidth: screen.width,
      userAgent: navigator.userAgent,
    };
    const detection = detectDevice(info);
    const card = readStored(localStorage, CARD_KEY, cardSchema);
    return detection.size.sizeSource === "catalog" || !card
      ? detection
      : {
          ...detection,
          size: sizeFromMmPerPx(info, {
            label: detection.size.label,
            mmPerPx: card.mmPerPx,
            sizeSource: "card",
          }),
        };
  };

  const initialDetection = resolveDetection();
  const store = createStore<TileSnapshot>({
    countdown: null,
    detection: initialDetection,
    device: deviceFor(initialDetection),
    fullscreen: fullscreenState(initialDetection.platform),
    guided: sessionStorage.getItem(GUIDED_KEY) === "1",
    lettersShown: false,
    mediaStatus: "none",
    screenAngle: currentScreen(initialDetection).angle,
    state: null,
    status: "connecting",
    stream: null,
  });

  const canEnter = (snapshot: TileSnapshot) =>
    snapshot.status === "open" &&
    snapshot.fullscreen !== "off" &&
    snapshot.detection.size.sizeSource !== "estimate" &&
    snapshot.guided &&
    snapshot.state !== null &&
    snapshot.state.puzzle !== null &&
    !snapshot.state.puzzle.placements.some((p) => p.id === identity.id);

  const scheduleEnter = () => {
    if (enterTimer !== null) {
      clearTimeout(enterTimer);
    }
    if (!canEnter(store.getSnapshot())) {
      return;
    }
    enterTimer = setTimeout(() => {
      const snapshot = store.getSnapshot();
      if (canEnter(snapshot)) {
        socket?.send({ device: snapshot.device, type: "device" });
        socket?.send({ type: "enter" });
      }
    }, 400);
  };

  const update = (patch: Partial<TileSnapshot>) => {
    store.update(patch);
    scheduleEnter();
  };

  const refreshDevice = () => {
    const detection = resolveDetection();
    const device = { ...deviceFor(detection), hevc: store.getSnapshot().device.hevc };
    // oxlint-disable-next-line no-console -- 参加者に見せない端末情報は開発者ツールで確かめる
    console.log("puzzle device", { detection, device, id: identity.id, roomId });
    update({
      detection,
      device,
      fullscreen: fullscreenState(detection.platform),
      screenAngle: currentScreen(detection).angle,
    });
    socket?.send({ device, type: "device" });
  };

  canDecodeHevc().then((hevc) => {
    store.update({ device: { ...store.getSnapshot().device, hevc } });
    refreshDevice();
  }, console.warn);

  const refreshAngle = () => {
    update({ screenAngle: currentScreen(store.getSnapshot().detection).angle });
  };

  const syncMedia = () => {
    const { state: roomState, stream } = store.getSnapshot();
    const choice = roomState?.puzzle?.image ?? null;
    const track = stream?.track?.name ?? null;
    const relayUrl = stream?.relayUrl ?? null;
    const live =
      choice && track && relayUrl
        ? { relayCat: stream?.relayCat ?? null, relayUrl, streamId: roomId, track }
        : null;
    const key = live ? JSON.stringify({ relayUrl, streamId: roomId, track }) : null;
    if (key === (media?.key ?? null)) {
      return;
    }
    media?.current?.dispose();
    media = null;
    update({ mediaStatus: choice ? "loading" : "none" });
    if (live && key) {
      media = {
        current: openLiveMedia(live, {
          now: clock.now,
          onStatus: (status) => {
            update({ mediaStatus: status });
          },
          position: () => {
            const region = store.getSnapshot().stream?.track?.region;
            return region ? region.x + region.width / 2 : null;
          },
        }),
        key,
      };
    }
  };

  const countdown = createCountdown(clock.now, (seconds) => {
    update({ countdown: seconds });
    if (seconds !== null) {
      playFeedback("touch");
    }
  });

  const letters = createLetterTimer(update);

  const handleMessage = (message: PuzzleServerMessage) => {
    if (message.type === "pong") {
      clock.receive(message);
      return;
    }
    if (message.type === "track") {
      const { type: _type, ...stream } = message;
      regions = new Map(
        [...regions, [stream.layoutVersion, stream.track?.region ?? null] as const].slice(-4),
      );
      update({ stream });
      syncMedia();
      return;
    }
    if (message.type === "state") {
      const { type: _type, ...state } = message;
      const previous = store.getSnapshot().state;
      update({ state });
      letters.sync(state.lettersMs);
      countdown.sync(state.puzzle?.startedAt ?? 0);
      if (previous && state.solvedAt !== null && previous.solvedAt === null) {
        playFeedback("solved");
      } else if (previous && state.judgement && state.judgement.at !== previous.judgement?.at) {
        const own = ownPinches(state.judgement.results, identity.id);
        if (own) {
          playFeedback(own.outcome === "linked" ? "linked" : "missed");
        }
      }
      syncMedia();
    }
  };

  const subscribe = store.subscribeWith(() => {
    let wakeLock: WakeLockSentinel | null = null;
    const acquireWakeLock = () => {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") {
        return;
      }
      navigator.wakeLock.request("screen").then(
        (lock) => {
          wakeLock = lock;
        },
        (error: unknown) => {
          console.warn("Screen Wake Lock request failed", error);
        },
      );
    };
    const puzzleSocket = openPuzzleSocket(roomId, {
      onMessage: handleMessage,
      onOpen: () => {
        const { device, guided } = store.getSnapshot();
        puzzleSocket.send({
          device,
          id: identity.id,
          role: "tile",
          secret: identity.secret,
          type: "hello",
        });
        if (guided) {
          puzzleSocket.send({ type: "ready" });
        }
        clock.burst();
        acquireWakeLock();
      },
      onStatus: (status) => {
        if (status === "connecting" || status === "open" || status === "reconnecting") {
          update({ status });
        } else {
          update({ state: null, status, stream: null });
          syncMedia();
        }
        countdown.sync(store.getSnapshot().state?.puzzle?.startedAt ?? 0);
      },
      onlyActiveTab: true,
    });
    const stopClock = clock.start((t0) => {
      puzzleSocket.send({ t0, type: "ping" });
    });
    socket = puzzleSocket;
    window.addEventListener("resize", refreshDevice);
    const orientation = "orientation" in screen ? screen.orientation : null;
    orientation?.addEventListener("change", refreshAngle);
    document.addEventListener("fullscreenchange", refreshDevice);
    document.addEventListener("visibilitychange", acquireWakeLock);
    navigator.userAgentData?.getHighEntropyValues(["model"]).then(
      (values) => {
        model = modelHintSchema.safeParse(values).data?.model ?? "";
        refreshDevice();
      },
      (error: unknown) => {
        console.warn("Client Hints are not available", error);
      },
    );
    return () => {
      socket = null;
      puzzleSocket.dispose();
      stopClock();
      media?.current?.dispose();
      media = null;
      window.removeEventListener("resize", refreshDevice);
      orientation?.removeEventListener("change", refreshAngle);
      document.removeEventListener("fullscreenchange", refreshDevice);
      if (enterTimer !== null) {
        clearTimeout(enterTimer);
      }
      countdown.stop();
      letters.stop();
      document.removeEventListener("visibilitychange", acquireWakeLock);
      wakeLock?.release().catch(() => {});
    };
  });

  const finishStroke = (points: TimedVec[]) => {
    const { detection, fullscreen } = store.getSnapshot();
    const { mmPerPx } = detection.size;
    const screenNow = currentScreen(detection);
    const view = physicalViewSize(screenNow);
    const hidden = physicalInsets(
      {
        bottom:
          fullscreen === "standalone"
            ? (screenNow.cssHeight - screenNow.visibleHeight) * mmPerPx
            : 0,
        left: 0,
        right: 0,
        top: 0,
      },
      screenNow.angle,
    );
    const pinch = pinchEdge(
      points,
      { height: view.height * mmPerPx, width: view.width * mmPerPx },
      hidden,
    );
    if (pinch) {
      playFeedback("pinch");
      socket?.send({
        stroke: { ...pinch, endAt: clock.now() },
        type: "pinch",
      });
    }
  };

  return {
    attachCanvas: (canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext("2d");
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      let frame = 0;
      const loop = () => {
        frame = requestAnimationFrame(loop);
        const { detection, state } = store.getSnapshot();
        const self = state?.puzzle?.placements.find((p) => p.id === identity.id);
        if (!ctx || !state?.puzzle || !self) {
          return;
        }
        const view = currentScreen(detection);
        const width = Math.round(view.cssWidth * view.dpr);
        const height = Math.round(view.cssHeight * view.dpr);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const mediaFrame = media?.current?.frame(clock.now() - state.puzzle.startedAt) ?? null;
        if (clock.now() < state.puzzle.startedAt) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, width, height);
          return;
        }
        const region =
          mediaFrame?.layoutVersion === null || mediaFrame?.layoutVersion === undefined
            ? null
            : (regions.get(mediaFrame.layoutVersion) ?? null);
        const { judgement } = state;
        const now = performance.now();
        trail = trail.filter((point) => now - point.at < TRAIL_LIFE_MS);
        const own = judgement && ownPinches(judgement.results, identity.id);
        drawScene(ctx, view, {
          links: state.links,
          media: mediaFrame && region ? { frame: mediaFrame, region } : null,
          pinch: judgement && own ? { ...own, sinceMs: clock.now() - judgement.at } : null,
          placements: state.puzzle.placements,
          reducedMotion: reducedMotion.matches,
          self,
          sinceSolvedMs: state.phase === "solved" ? clock.now() - state.solvedAt : null,
          specs: new Map(state.tiles.map((t) => [t.id, t.spec])),
          trail: [...new Set(trail.map((point) => point.trailId))].map((trailId) =>
            trail
              .filter((point) => point.trailId === trailId)
              .map(({ x, y, at }) => ({ ageMs: now - at, x, y })),
          ),
        });
      };
      frame = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(frame);
      };
    },
    calibrateWithCard: (cardWidthPx: number) => {
      localStorage.setItem(CARD_KEY, JSON.stringify({ mmPerPx: CARD_SHORT_SIDE_MM / cardWidthPx }));
      refreshDevice();
    },
    deviceId: identity.id,
    enterFullscreen: () => {
      document.documentElement
        .requestFullscreen({ navigationUI: "hide" })
        .catch((error: unknown) => {
          console.warn("Fullscreen request failed", error);
        });
    },
    finishGuide: () => {
      sessionStorage.setItem(GUIDED_KEY, "1");
      unlockFeedback();
      socket?.send({ type: "ready" });
      update({ guided: true });
    },
    getSnapshot: store.getSnapshot,
    inspect: () => ({ clock: clock.stats(), media: media?.current?.stats() ?? null }),
    subscribe,
    trackPointer: (
      phase: "down" | "move" | "up" | "cancel",
      { pointerId, clientX, clientY }: { pointerId: number; clientX: number; clientY: number },
    ) => {
      const point = cssToPhysicalMm(currentScreen(store.getSnapshot().detection), clientX, clientY);
      const stroke =
        phase === "down"
          ? { points: [], trailId: ++lastTrailId, x: clientX, y: clientY }
          : strokes.get(pointerId);
      if (!stroke) {
        return;
      }
      if (phase === "down" || clientX !== stroke.x || clientY !== stroke.y) {
        trail.push({ at: performance.now(), trailId: stroke.trailId, x: clientX, y: clientY });
      }
      const kept =
        stroke.points.length >= 1500
          ? [...stroke.points.slice(0, 50), ...stroke.points.slice(-1000)]
          : stroke.points;
      const timedPoint = { ...point, at: clock.now() };
      strokes.set(pointerId, { ...stroke, points: [...kept, timedPoint], x: clientX, y: clientY });
      if (phase === "down") {
        playFeedback("touch");
      } else if (phase !== "move") {
        strokes.delete(pointerId);
        unlockFeedback();
        finishStroke([...kept, timedPoint]);
      }
    },
  };
};

export type TileClient = ReturnType<typeof createTileClient>;
