import {
  type Edge,
  EDGES,
  fitImage,
  type Link,
  neighborsOf,
  type PinchOutcome,
  type Placement,
  type Rect,
  type TileSpec,
  unionBounds,
  viewRect,
  worldEdge,
} from "tiling-puzzle";

import type { Detection } from "#/pages/puzzle-tile/model/device-catalog.ts";
import type { MediaFrame } from "#/pages/puzzle-tile/model/media.ts";

export type Screen = {
  cssWidth: number;
  cssHeight: number;
  visibleHeight: number;
  dpr: number;
  angle: number;
  mmPerPx: number;
};

export type EdgeInsets = Record<Edge, number>;

export type Scene = {
  self: Placement;
  placements: readonly Placement[];
  links: readonly Link[];
  specs: ReadonlyMap<string, TileSpec>;
  media: { frame: MediaFrame; region: Rect } | null;
  sinceSolvedMs: number | null;
  pinch: {
    outcome: PinchOutcome;
    strokes: readonly { edge: Edge; outcome: PinchOutcome }[];
    sinceMs: number;
  } | null;
  reducedMotion: boolean;
  trail: readonly (readonly TrailPoint[])[];
};

type TrailPoint = { x: number; y: number; ageMs: number };

export const TRAIL_LIFE_MS = 450;

const TRAIL_WIDTH_PX = 14;

const TRAIL_SMOOTHING = 6;

const EFFECT = { confetti: 160, durationMs: 5000 } as const;

const PINCH_EFFECT = { blinks: 3, durationMs: 800, iconPx: 44 } as const;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

const PORTRAIT_BASED_ANGLE = {
  "landscape-primary": 90,
  "landscape-secondary": 270,
  "portrait-primary": 0,
  "portrait-secondary": 180,
} as const satisfies Record<OrientationType, number>;

export const deviceAngle = (
  platform: Detection["platform"],
  { angle, type }: Pick<ScreenOrientation, "angle" | "type">,
) => (platform === "iPad" ? PORTRAIT_BASED_ANGLE[type] : angle);

export const hiddenTop = ({ cssHeight, visibleHeight }: Screen) => cssHeight - visibleHeight;

export const physicalViewSize = ({ cssWidth, cssHeight, angle }: Screen) =>
  angle % 180 === 0
    ? { height: cssHeight, width: cssWidth }
    : { height: cssWidth, width: cssHeight };

export const iosViewSize = (screen: Screen, display: { width: number; height: number }) =>
  screen.cssWidth === display.width || screen.cssWidth === display.height
    ? {
        height: Math.max(display.width, display.height),
        width: Math.min(display.width, display.height),
      }
    : physicalViewSize(screen);

export const cssToPhysicalMm = (screen: Screen, x: number, y: number) => {
  const size = physicalViewSize(screen);
  const dx = x - screen.cssWidth / 2;
  const dy = y - screen.cssHeight / 2;
  const r = radians(screen.angle);
  return {
    x: (dx * Math.cos(r) - dy * Math.sin(r) + size.width / 2) * screen.mmPerPx,
    y: (dx * Math.sin(r) + dy * Math.cos(r) + size.height / 2) * screen.mmPerPx,
  };
};

export const physicalInsets = (insets: EdgeInsets, angle: number): EdgeInsets => {
  const physical: EdgeInsets = { bottom: 0, left: 0, right: 0, top: 0 };
  for (const edge of EDGES) {
    physical[worldEdge(edge, angle)] = insets[edge];
  }
  return physical;
};

const LINK_BAND_MM = 3;

const drawLinkedEdges = (ctx: CanvasRenderingContext2D, scene: Scene, view: Rect) => {
  const linked = new Set(
    scene.links.flatMap(({ a, b }) => (a === scene.self.id ? [b] : b === scene.self.id ? [a] : [])),
  );
  ctx.fillStyle = "rgb(34 197 94 / 0.85)";
  for (const { id, edge, from, to } of neighborsOf(scene.self.id, scene.placements, scene.specs)) {
    if (linked.has(id)) {
      const vertical = edge === "left" || edge === "right";
      const start = Math.max(from, vertical ? view.y : view.x);
      const end = Math.min(to, vertical ? view.y + view.height : view.x + view.width);
      const band = {
        bottom: {
          height: LINK_BAND_MM,
          width: end - start,
          x: start,
          y: view.y + view.height - LINK_BAND_MM,
        },
        left: { height: end - start, width: LINK_BAND_MM, x: view.x, y: start },
        right: {
          height: end - start,
          width: LINK_BAND_MM,
          x: view.x + view.width - LINK_BAND_MM,
          y: start,
        },
        top: { height: LINK_BAND_MM, width: end - start, x: start, y: view.y },
      }[edge];
      if (end > start) {
        ctx.fillRect(band.x, band.y, band.width, band.height);
      }
    }
  }
};

const ease = (t: number) => 1 - (1 - Math.min(Math.max(t, 0), 1)) ** 3;

const drawPinchWave = (
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  { t, pinched, view }: { t: number; pinched: { edge: Edge; outcome: PinchOutcome }; view: Rect },
) => {
  const linked = pinched.outcome === "linked";
  const edge = worldEdge(pinched.edge, scene.self.rotation);
  const depth = edge === "left" || edge === "right" ? view.width : view.height;
  const reach = depth * (linked && !scene.reducedMotion ? 0.15 + 0.7 * ease(t) : 0.4);
  const blink =
    linked || scene.reducedMotion ? 1 : 0.5 + 0.5 * Math.cos(t * PINCH_EFFECT.blinks * 2 * Math.PI);
  const right = view.x + view.width;
  const bottom = view.y + view.height;
  const { band, from, to } = {
    bottom: {
      band: { height: reach, width: view.width, x: view.x, y: bottom - reach },
      from: { x: view.x, y: bottom },
      to: { x: view.x, y: bottom - reach },
    },
    left: {
      band: { height: view.height, width: reach, x: view.x, y: view.y },
      from: { x: view.x, y: view.y },
      to: { x: view.x + reach, y: view.y },
    },
    right: {
      band: { height: view.height, width: reach, x: right - reach, y: view.y },
      from: { x: right, y: view.y },
      to: { x: right - reach, y: view.y },
    },
    top: {
      band: { height: reach, width: view.width, x: view.x, y: view.y },
      from: { x: view.x, y: view.y },
      to: { x: view.x, y: view.y + reach },
    },
  }[edge];
  const color = linked ? "34 197 94" : "239 68 68";
  const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
  gradient.addColorStop(0, `rgb(${color} / ${0.85 * (1 - t) * blink})`);
  gradient.addColorStop(1, `rgb(${color} / 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(band.x, band.y, band.width, band.height);
};

const drawPinchIcon = (
  ctx: CanvasRenderingContext2D,
  screen: Screen,
  { t, linked, reducedMotion }: { t: number; linked: boolean; reducedMotion: boolean },
) => {
  const scale = reducedMotion ? 1 : ease(t * 4);
  const r = PINCH_EFFECT.iconPx * scale;
  const fade = Math.min(1, (1 - t) * 3);
  ctx.save();
  ctx.translate(screen.cssWidth / 2, hiddenTop(screen) + screen.visibleHeight / 2);
  ctx.globalAlpha = fade;
  ctx.fillStyle = linked ? "rgb(22 163 74)" : "rgb(220 38 38)";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = r * 0.18;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (linked) {
    ctx.moveTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.1, r * 0.35);
    ctx.lineTo(r * 0.5, -r * 0.35);
  } else {
    ctx.moveTo(-r * 0.35, -r * 0.35);
    ctx.lineTo(r * 0.35, r * 0.35);
    ctx.moveTo(r * 0.35, -r * 0.35);
    ctx.lineTo(-r * 0.35, r * 0.35);
  }
  ctx.stroke();
  ctx.restore();
};

const between = (a: TrailPoint, b: TrailPoint, t: number): TrailPoint => ({
  ageMs: a.ageMs + (b.ageMs - a.ageMs) * t,
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

const smoothTrail = (points: readonly TrailPoint[]) =>
  points.flatMap((point, i) => {
    if (i === 0 || i === points.length - 1) {
      return [point];
    }
    const previous = points[i - 1];
    const next = points[i + 1];
    const from = between(previous, point, 0.5);
    const to = between(point, next, 0.5);
    return Array.from({ length: TRAIL_SMOOTHING }, (_, step) => {
      const t = (step + 0.5) / TRAIL_SMOOTHING;
      return between(between(from, point, t), between(point, to, t), t);
    });
  });

const drawTrail = (ctx: CanvasRenderingContext2D, trail: Scene["trail"]) => {
  ctx.save();
  ctx.fillStyle = "rgb(255 255 255 / 0.9)";
  ctx.shadowColor = "rgb(0 0 0 / 0.35)";
  ctx.shadowBlur = 8;
  for (const stroke of trail) {
    const points = smoothTrail(stroke);
    const outline = points.map((point, i) => {
      const before = points[Math.max(i - 1, 0)];
      const after = points[Math.min(i + 1, points.length - 1)];
      return {
        heading: Math.atan2(after.y - before.y, after.x - before.x),
        radius: (TRAIL_WIDTH_PX / 2) * (1 - point.ageMs / TRAIL_LIFE_MS) ** 1.5,
        x: point.x,
        y: point.y,
      };
    });
    const [tail] = outline;
    const head = outline.at(-1);
    if (head) {
      ctx.beginPath();
      for (const { x, y, heading, radius } of outline) {
        ctx.lineTo(x - Math.sin(heading) * radius, y + Math.cos(heading) * radius);
      }
      ctx.arc(
        head.x,
        head.y,
        head.radius,
        head.heading + Math.PI / 2,
        head.heading - Math.PI / 2,
        true,
      );
      for (const { x, y, heading, radius } of outline.toReversed()) {
        ctx.lineTo(x + Math.sin(heading) * radius, y - Math.cos(heading) * radius);
      }
      ctx.arc(
        tail.x,
        tail.y,
        tail.radius,
        tail.heading - Math.PI / 2,
        tail.heading - (Math.PI * 3) / 2,
        true,
      );
      ctx.fill();
    }
  }
  ctx.restore();
};

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return s - Math.floor(s);
};

const drawConfetti = (ctx: CanvasRenderingContext2D, bounds: Rect, ms: number) => {
  const seconds = ms / 1000;
  for (let i = 0; i < EFFECT.confetti; i++) {
    const delay = hash(i) * 1.6;
    const t = seconds - delay;
    if (t > 0) {
      const size = 4 + hash(i + 0.3) * 5;
      const fall = 60 + hash(i + 0.5) * 90;
      const sway = Math.sin(t * (2 + hash(i + 0.7) * 3) + i) * 12;
      const x = bounds.x + hash(i + 0.1) * bounds.width + sway;
      const y = bounds.y - 20 + fall * t + 20 * t * t;
      if (y < bounds.y + bounds.height + 20) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * (3 + hash(i + 0.9) * 6));
        ctx.fillStyle = `hsl(${Math.floor(hash(i + 0.2) * 360)} 90% 60%)`;
        ctx.fillRect(-size / 2, -size / 4, size, size / 2);
        ctx.restore();
      }
    }
  }
};

export const wallRect = (view: Rect, region: Rect): Rect => {
  const width = view.width / region.width;
  const height = view.height / region.height;
  return { height, width, x: view.x - region.x * width, y: view.y - region.y * height };
};

export const videoPxPerMm = (view: Rect, region: Rect, frame: { width: number; height: number }) =>
  frame.width / fitImage(wallRect(view, region), frame, "cover").width;

export const drawScene = (ctx: CanvasRenderingContext2D, screen: Screen, scene: Scene) => {
  const { cssWidth, cssHeight, dpr, angle, mmPerPx } = screen;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, cssWidth, cssHeight);
  ctx.translate(cssWidth / 2, cssHeight / 2);
  ctx.rotate(radians(-angle));
  ctx.scale(1 / mmPerPx, 1 / mmPerPx);
  ctx.rotate(radians(-scene.self.rotation));
  ctx.translate(-scene.self.x, -scene.self.y);
  const bounds = unionBounds(
    scene.placements.flatMap((p) => {
      const spec = scene.specs.get(p.id);
      return spec ? [viewRect(p, spec)] : [];
    }),
  );
  const selfSpec = scene.specs.get(scene.self.id);
  const mediaRect = selfSpec && viewRect(scene.self, selfSpec);
  const shown = physicalViewSize(screen);
  const height = shown.height * mmPerPx;
  const width = shown.width * mmPerPx;
  const shownRect = viewRect(scene.self, {
    bodyHeightMm: height,
    bodyWidthMm: width,
    viewHeightMm: height,
    viewWidthMm: width,
  });
  if (scene.media && mediaRect) {
    const { frame, region } = scene.media;
    const shownFrame = fitImage(wallRect(mediaRect, region), frame, "cover");
    ctx.save();
    ctx.beginPath();
    ctx.rect(mediaRect.x, mediaRect.y, mediaRect.width, mediaRect.height);
    ctx.clip();
    ctx.drawImage(frame.source, shownFrame.x, shownFrame.y, shownFrame.width, shownFrame.height);
    ctx.restore();
  }
  if (scene.sinceSolvedMs === null || scene.sinceSolvedMs < 0) {
    drawLinkedEdges(ctx, scene, shownRect);
  }
  const pinchT = scene.pinch ? scene.pinch.sinceMs / PINCH_EFFECT.durationMs : -1;
  const showPinch =
    pinchT >= 0 && pinchT < 1 && (scene.sinceSolvedMs === null || scene.sinceSolvedMs < 0);
  for (const pinched of showPinch ? (scene.pinch?.strokes ?? []) : []) {
    drawPinchWave(ctx, scene, { pinched, t: pinchT, view: shownRect });
  }
  if (
    scene.sinceSolvedMs !== null &&
    scene.sinceSolvedMs >= 0 &&
    scene.sinceSolvedMs < EFFECT.durationMs
  ) {
    drawConfetti(ctx, bounds, scene.sinceSolvedMs);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawTrail(ctx, scene.trail);
  if (showPinch) {
    drawPinchIcon(ctx, screen, {
      linked: scene.pinch?.outcome === "linked",
      reducedMotion: scene.reducedMotion,
      t: pinchT,
    });
  }
};
