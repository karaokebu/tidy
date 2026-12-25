import { PUZZLE_LIMITS, type TileDevice } from "websocket-contract";

import {
  bodySizeFor,
  displayNameOf,
  type Detection,
} from "#/pages/puzzle-tile/model/device-catalog.ts";
import {
  deviceAngle,
  iosViewSize,
  physicalViewSize,
  type Screen,
} from "#/pages/puzzle-tile/model/render.ts";

export type FullscreenState = "unsupported" | "on" | "off" | "standalone";

const isIosHomeScreenApp = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const currentScreen = ({ platform, size: { mmPerPx } }: Detection): Screen => {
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
    cssWidth: document.documentElement.clientWidth,
    dpr: window.devicePixelRatio,
    mmPerPx,
    visibleHeight: window.innerHeight,
  };
};

export const fullscreenState = (platform: Detection["platform"]): FullscreenState => {
  if (isIosHomeScreenApp()) {
    return "standalone";
  }
  if (platform === "iPad" || !document.fullscreenEnabled) {
    return "unsupported";
  }
  return document.fullscreenElement ? "on" : "off";
};

const clampMm = (mm: number) => Math.min(Math.max(mm, PUZZLE_LIMITS.mm.min), PUZZLE_LIMITS.mm.max);

export const deviceFor = (detection: Detection): TileDevice => {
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
