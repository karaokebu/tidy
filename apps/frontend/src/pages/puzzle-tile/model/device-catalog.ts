type Match =
  | { platform: "iPhone" | "iPad"; cssShort: number; cssLong: number; dpr: number }
  | { platform: "Android"; models: RegExp };

type CatalogEntry = {
  name: string;
  match: Match;
  pixelShort: number;
  pixelLong: number;
  ppi: number;
  bodyWidthMm: number;
  bodyHeightMm: number;
};

type Physical = [
  pixelShort: number,
  pixelLong: number,
  ppi: number,
  bodyWidthMm: number,
  bodyHeightMm: number,
];

const apple = (
  name: string,
  [platform, cssShort, cssLong, dpr]: ["iPhone" | "iPad", number, number, number],
  [pixelShort, pixelLong, ppi, bodyWidthMm, bodyHeightMm]: Physical,
): CatalogEntry => ({
  bodyHeightMm,
  bodyWidthMm,
  match: { cssLong, cssShort, dpr, platform },
  name,
  pixelLong,
  pixelShort,
  ppi,
});

const android = (
  name: string,
  models: RegExp,
  [pixelShort, pixelLong, ppi, bodyWidthMm, bodyHeightMm]: Physical,
): CatalogEntry => ({
  bodyHeightMm,
  bodyWidthMm,
  match: { models, platform: "Android" },
  name,
  pixelLong,
  pixelShort,
  ppi,
});

const CATALOG: CatalogEntry[] = [
  apple("iPhone SE (1st gen)", ["iPhone", 320, 568, 2], [640, 1136, 326, 58.6, 123.8]),
  apple("iPhone 8 / SE (2nd/3rd gen)", ["iPhone", 375, 667, 2], [750, 1334, 326, 67.3, 138.4]),
  apple("iPhone 8 Plus", ["iPhone", 414, 736, 3], [1080, 1920, 401, 78.1, 158.4]),
  apple("iPhone X / XS / 11 Pro", ["iPhone", 375, 812, 3], [1125, 2436, 458, 70.9, 143.6]),
  apple("iPhone 12 mini / 13 mini", ["iPhone", 375, 812, 3], [1080, 2340, 476, 64.2, 131.5]),
  apple("iPhone XR / 11", ["iPhone", 414, 896, 2], [828, 1792, 326, 75.7, 150.9]),
  apple("iPhone XS Max / 11 Pro Max", ["iPhone", 414, 896, 3], [1242, 2688, 458, 77.8, 158]),
  apple("iPhone 12 / 13 / 14 / 16e", ["iPhone", 390, 844, 3], [1170, 2532, 460, 71.5, 146.7]),
  apple(
    "iPhone 12 Pro Max / 13 Pro Max / 14 Plus",
    ["iPhone", 428, 926, 3],
    [1284, 2778, 458, 78.1, 160.8],
  ),
  apple(
    "iPhone 14 Pro / 15 / 15 Pro / 16",
    ["iPhone", 393, 852, 3],
    [1179, 2556, 460, 71.6, 147.6],
  ),
  apple(
    "iPhone 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus",
    ["iPhone", 430, 932, 3],
    [1290, 2796, 460, 77.6, 160.7],
  ),
  apple("iPhone 16 Pro / 17 / 17 Pro", ["iPhone", 402, 874, 3], [1206, 2622, 460, 71.7, 149.8]),
  apple("iPhone Air", ["iPhone", 420, 912, 3], [1260, 2736, 460, 74.7, 156.2]),
  apple("iPhone 16 Pro Max / 17 Pro Max", ["iPhone", 440, 956, 3], [1320, 2868, 460, 77.8, 163.2]),
  apple("iPad 9.7-inch", ["iPad", 768, 1024, 2], [1536, 2048, 264, 169.5, 240]),
  apple("iPad mini (5th gen)", ["iPad", 768, 1024, 2], [1536, 2048, 326, 134.8, 203.2]),
  apple("iPad 10.2-inch (7th–9th gen)", ["iPad", 810, 1080, 2], [1620, 2160, 264, 174.1, 250.6]),
  apple("iPad Air (3rd gen)", ["iPad", 834, 1112, 2], [1668, 2224, 264, 174.1, 250.6]),
  apple(
    "iPad (10th gen or later) / iPad Air 11-inch",
    ["iPad", 820, 1180, 2],
    [1640, 2360, 264, 179.5, 248.6],
  ),
  apple("iPad Pro 11 (1st–4th gen)", ["iPad", 834, 1194, 2], [1668, 2388, 264, 178.5, 247.6]),
  apple("iPad Pro 11 (M4 or later)", ["iPad", 834, 1210, 2], [1668, 2420, 264, 177.5, 249.7]),
  apple("iPad mini (6th gen or later)", ["iPad", 744, 1133, 2], [1488, 2266, 326, 134.8, 195.4]),
  apple("iPad Pro 12.9 / iPad Air 13", ["iPad", 1024, 1366, 2], [2048, 2732, 264, 214.9, 280.6]),
  apple("iPad Pro 13 (M4 or later)", ["iPad", 1032, 1376, 2], [2064, 2752, 264, 215.5, 281.6]),
  android("Pixel 7", /^Pixel 7$/i, [1080, 2400, 416, 73.2, 155.6]),
  android("Pixel 7a", /^Pixel 7a$/i, [1080, 2400, 429, 72.9, 152]),
  android("Pixel 7 Pro", /^Pixel 7 Pro$/i, [1440, 3120, 512, 76.6, 162.9]),
  android("Pixel 8", /^Pixel 8$/i, [1080, 2400, 428, 70.8, 150.5]),
  android("Pixel 8a", /^Pixel 8a$/i, [1080, 2400, 430, 72.7, 152.1]),
  android("Pixel 8 Pro", /^Pixel 8 Pro$/i, [1344, 2992, 489, 76.5, 162.6]),
  android("Pixel 9 / 10", /^Pixel (?:9|10)$/i, [1080, 2424, 422, 72, 152.8]),
  android("Pixel 9 Pro / 10 Pro", /^Pixel (?:9|10) Pro$/i, [1280, 2856, 495, 72, 152.8]),
  android("Pixel 9 Pro XL / 10 Pro XL", /^Pixel (?:9|10) Pro XL$/i, [1344, 2992, 486, 76.6, 162.8]),
  android("Pixel 9a", /^Pixel 9a$/i, [1080, 2424, 422, 73.3, 154.7]),
  android("Galaxy S23", /^(?:SM-S911|SC-51D|SCG19)/i, [1080, 2340, 425, 70.9, 146.3]),
  android("Galaxy S24", /^(?:SM-S921|SC-51E|SCG25)/i, [1080, 2340, 416, 70.6, 147]),
  android("Galaxy S24 Ultra", /^(?:SM-S928|SC-52E|SCG26)/i, [1440, 3120, 505, 79, 162.3]),
  android("Galaxy S25", /^(?:SM-S931|SC-51F|SCG31)/i, [1080, 2340, 416, 70.5, 146.9]),
  android("Galaxy A54", /^(?:SM-A546|SC-53D|SCG21)/i, [1080, 2340, 403, 76.7, 158.2]),
  android("Galaxy A55", /^(?:SM-A556|SCG27)/i, [1080, 2340, 390, 77.4, 161.1]),
  android(
    "Xperia 10 V / 10 VI",
    /^(?:XQ-DC|XQ-ES|SO-52D|SO-52E|SOG11|SOG14|A302SO)/i,
    [1080, 2520, 449, 68, 155],
  ),
  android("Xperia 1 V", /^(?:XQ-DQ|SO-51D|SOG10)/i, [1644, 3840, 643, 71, 165]),
  android("AQUOS sense8", /^(?:SH-54D|SHG11|SH-M26)/i, [1080, 2432, 436, 71, 153]),
  android("AQUOS sense9", /^(?:SH-53E|SHG14|SH-M29)/i, [1080, 2340, 422, 73, 149]),
  android("AQUOS wish4", /^(?:SH-52E|A402SH)/i, [720, 1612, 264, 76, 167]),
];

export type ScreenInfo = {
  screenWidth: number;
  screenHeight: number;
  dpr: number;
  userAgent: string;
  maxTouchPoints: number;
  model: string;
};

export type DeviceSize = {
  label: string;
  sizeSource: "catalog" | "card" | "estimate";
  mmPerPx: number;
  bodyWidthMm: number;
  bodyHeightMm: number;
};

export type Detection = {
  platform: "iPhone" | "iPad" | "Android" | "PC";
  size: DeviceSize;
  candidates: string[];
};

const MM_PER_INCH = 25.4;

export const displayNameOf = (label: string) =>
  label.includes(" / ") ? label.split(" ")[0] : label;

const modelNamesOf = (label: string) => {
  const parts = label.split(" / ");
  const [brand] = label.split(" ");
  return parts.map((part) => (part.startsWith(brand) ? part : `${brand} ${part}`));
};

const screenShortMm = (entry: CatalogEntry) => (entry.pixelShort / entry.ppi) * MM_PER_INCH;

const platformOf = ({ userAgent, maxTouchPoints }: ScreenInfo): Detection["platform"] => {
  if (/iPhone|iPod/.test(userAgent)) {
    return "iPhone";
  }
  if (userAgent.includes("iPad") || (userAgent.includes("Macintosh") && maxTouchPoints > 1)) {
    return "iPad";
  }
  return userAgent.includes("Android") ? "Android" : "PC";
};

const bezelEstimate = (screenWidthMm: number, screenHeightMm: number) =>
  screenWidthMm < 100
    ? { bodyHeightMm: screenHeightMm + 12, bodyWidthMm: screenWidthMm + 7 }
    : { bodyHeightMm: screenHeightMm + 20, bodyWidthMm: screenWidthMm + 20 };

export const sizeFromMmPerPx = (
  info: ScreenInfo,
  {
    mmPerPx,
    sizeSource,
    label,
  }: { mmPerPx: number; sizeSource: "card" | "estimate"; label: string },
): DeviceSize => {
  const shortPx = Math.min(info.screenWidth, info.screenHeight);
  const longPx = Math.max(info.screenWidth, info.screenHeight);
  const screenWidthMm = shortPx * mmPerPx;
  const platform = platformOf(info);
  const candidates = CATALOG.filter(
    (entry) =>
      entry.match.platform !== "Android" &&
      entry.match.platform === platform &&
      entry.match.cssShort === shortPx &&
      entry.match.cssLong === longPx,
  ).toSorted(
    (a, b) =>
      Math.abs(screenShortMm(a) - screenWidthMm) - Math.abs(screenShortMm(b) - screenWidthMm),
  );
  const nearest = candidates.at(0);
  const body =
    nearest && Math.abs(screenShortMm(nearest) - screenWidthMm) / screenWidthMm < 0.04
      ? { bodyHeightMm: nearest.bodyHeightMm, bodyWidthMm: nearest.bodyWidthMm }
      : bezelEstimate(screenWidthMm, longPx * mmPerPx);
  return { label: nearest?.name ?? label, mmPerPx, sizeSource, ...body };
};

export const detectDevice = (info: ScreenInfo): Detection => {
  const platform = platformOf(info);
  const shortPx = Math.min(info.screenWidth, info.screenHeight);
  const longPx = Math.max(info.screenWidth, info.screenHeight);
  const matches = CATALOG.filter(({ match }) =>
    match.platform === "Android"
      ? platform === "Android" && match.models.test(info.model.trim())
      : match.platform === platform &&
        match.cssShort === shortPx &&
        match.cssLong === longPx &&
        match.dpr === info.dpr,
  );
  const [only] = matches;
  if (matches.length === 1) {
    const reported = modelNamesOf(only.name).find(
      (name) => name.toLowerCase() === info.model.trim().toLowerCase(),
    );
    return {
      candidates: [only.name],
      platform,
      size: {
        bodyHeightMm: only.bodyHeightMm,
        bodyWidthMm: only.bodyWidthMm,
        label: reported ?? only.name,
        mmPerPx: screenShortMm(only) / shortPx,
        sizeSource: "catalog",
      },
    };
  }
  const guess = platform === "iPad" ? 0.1924 : platform === "PC" ? MM_PER_INCH / 96 : 0.1657;
  return {
    candidates: matches.map((m) => m.name),
    platform,
    size: sizeFromMmPerPx(info, {
      label: info.model.trim() || platform,
      mmPerPx: guess,
      sizeSource: "estimate",
    }),
  };
};

export const CARD_SHORT_SIDE_MM = 53.98;

export const CARD_WIDTH_MIN_PX = 120;

export const RULER_PX_PER_CARD_PX = 5;

export const clampCardWidth = (widthPx: number, maxPx: number) =>
  Math.min(Math.max(widthPx, CARD_WIDTH_MIN_PX), Math.max(maxPx, CARD_WIDTH_MIN_PX));

export const cardWidthForKey = (key: string, widthPx: number, maxPx: number) => {
  const step = {
    ArrowDown: -1,
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: 1,
    PageDown: -10,
    PageUp: 10,
  }[key];
  return step === undefined ? null : clampCardWidth(widthPx + step, maxPx);
};
