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
  apple("iPhone 12 / 13 / 14 / 16e / 17e", ["iPhone", 390, 844, 3], [1170, 2532, 460, 71.5, 146.7]),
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
  apple(
    "iPhone 16 Pro / 17 / 17 Pro / 18 Pro",
    ["iPhone", 402, 874, 3],
    [1206, 2622, 460, 71.7, 149.8],
  ),
  apple("iPhone Air", ["iPhone", 420, 912, 3], [1260, 2736, 460, 74.7, 156.2]),
  apple("iPhone Duo", ["iPhone", 466, 678, 3], [1398, 2034, 460, 84.1, 117.8]),
  apple("iPhone Duo", ["iPhone", 669, 951, 3], [1878, 2670, 430, 117.8, 164.6]),
  apple(
    "iPhone 16 Pro Max / 17 Pro Max / 18 Pro Max",
    ["iPhone", 440, 956, 3],
    [1320, 2868, 460, 77.8, 163.2],
  ),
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
  android("Pixel 4a", /^Pixel 4a$/i, [1080, 2340, 443, 69.4, 144]),
  android("Pixel 4a (5G)", /^Pixel 4a \(5G\)$/i, [1080, 2340, 413, 74, 153.9]),
  android("Pixel 5", /^Pixel 5$/i, [1080, 2340, 432, 70.4, 144.7]),
  android("Pixel 5a", /^Pixel 5a$/i, [1080, 2400, 415, 73.7, 154.9]),
  android("Pixel 6", /^Pixel 6$/i, [1080, 2400, 411, 74.8, 158.6]),
  android("Pixel 6a", /^Pixel 6a$/i, [1080, 2400, 429, 71.8, 152.2]),
  android("Pixel 6 Pro", /^Pixel 6 Pro$/i, [1440, 3120, 512, 75.9, 163.9]),
  android("Pixel 7", /^Pixel 7$/i, [1080, 2400, 416, 73.2, 155.6]),
  android("Pixel 7a", /^Pixel 7a$/i, [1080, 2400, 429, 72.9, 152]),
  android("Pixel 7 Pro", /^Pixel 7 Pro$/i, [1440, 3120, 512, 76.6, 162.9]),
  android("Pixel 8", /^Pixel 8$/i, [1080, 2400, 428, 70.8, 150.5]),
  android("Pixel 8a", /^Pixel 8a$/i, [1080, 2400, 430, 72.7, 152.1]),
  android("Pixel 8 Pro", /^Pixel 8 Pro$/i, [1344, 2992, 489, 76.5, 162.6]),
  android("Pixel 9 / 10 / 11", /^Pixel (?:9|10|11)$/i, [1080, 2424, 422, 72, 152.8]),
  android(
    "Pixel 9 Pro / 10 Pro / 11 Pro",
    /^Pixel (?:9|10|11) Pro$/i,
    [1280, 2856, 495, 72, 152.8],
  ),
  android(
    "Pixel 9 Pro XL / 10 Pro XL / 11 Pro XL",
    /^Pixel (?:9|10|11) Pro XL$/i,
    [1344, 2992, 486, 76.6, 162.8],
  ),
  android("Pixel 9a", /^Pixel 9a$/i, [1080, 2424, 422, 73.3, 154.7]),
  android("Pixel 10a", /^Pixel 10a$/i, [1080, 2424, 422, 73, 153.9]),
  android("Pixel Fold", /^Pixel Fold$/i, [1080, 2092, 408, 79.5, 139.7]),
  android("Pixel Fold", /^Pixel Fold$/i, [1840, 2208, 380, 139.7, 158.7]),
  android("Pixel 9 Pro Fold", /^Pixel 9 Pro Fold$/i, [1080, 2424, 422, 77.1, 155.2]),
  android("Pixel 9 Pro Fold", /^Pixel 9 Pro Fold$/i, [2076, 2152, 373, 150.2, 155.2]),
  android("Pixel 10 Pro Fold", /^Pixel 10 Pro Fold$/i, [1080, 2364, 408, 76.3, 155.2]),
  android("Pixel 10 Pro Fold", /^Pixel 10 Pro Fold$/i, [2076, 2152, 373, 150.4, 155.2]),
  android("Pixel 11 Pro Fold", /^Pixel 11 Pro Fold$/i, [1080, 2342, 399, 76, 155.2]),
  android("Pixel 11 Pro Fold", /^Pixel 11 Pro Fold$/i, [2076, 2152, 372, 150.4, 155.2]),
  android("Pixel Tablet", /^Pixel Tablet$/i, [1600, 2560, 276, 169, 258]),
  android("Galaxy S20", /^(?:SM-G98[01]|SC-51A|SCG01)/i, [1440, 3200, 563, 69.1, 151.7]),
  android("Galaxy S20+", /^(?:SM-G98[56]|SC-52A|SCG02)/i, [1440, 3200, 525, 73.7, 161.9]),
  android("Galaxy S20 Ultra", /^(?:SM-G988|SCG03)/i, [1440, 3200, 511, 76, 166.9]),
  android("Galaxy S20 FE", /^SM-G78[01]/i, [1080, 2400, 407, 74.5, 159.8]),
  android("Galaxy S21", /^(?:SM-G991|SC-51B|SCG09)/i, [1080, 2400, 421, 71.2, 151.7]),
  android("Galaxy S21+", /^(?:SM-G996|SCG10)/i, [1080, 2400, 394, 75.6, 161.5]),
  android("Galaxy S21 Ultra", /^(?:SM-G998|SC-52B)/i, [1440, 3200, 515, 75.6, 165.1]),
  android("Galaxy S21 FE", /^SM-G990/i, [1080, 2340, 411, 74.5, 155.7]),
  android("Galaxy S22", /^(?:SM-S901|SC-51C|SCG13)/i, [1080, 2340, 425, 70.6, 146]),
  android("Galaxy S22+", /^SM-S906/i, [1080, 2340, 393, 75.8, 157.4]),
  android("Galaxy S22 Ultra", /^(?:SM-S908|SC-52C|SCG14)/i, [1440, 3088, 500, 77.9, 163.3]),
  android("Galaxy S23", /^(?:SM-S911|SC-51D|SCG19)/i, [1080, 2340, 425, 70.9, 146.3]),
  android("Galaxy S23+", /^SM-S916/i, [1080, 2340, 393, 76.2, 157.8]),
  android("Galaxy S23 Ultra", /^(?:SM-S918|SC-52D|SCG20)/i, [1440, 3088, 500, 78.1, 163.4]),
  android("Galaxy S23 FE", /^(?:SM-S711|SCG24)/i, [1080, 2340, 403, 76.5, 158]),
  android("Galaxy S24", /^(?:SM-S921|SC-51E|SCG25)/i, [1080, 2340, 416, 70.6, 147]),
  android("Galaxy S24+", /^SM-S926/i, [1440, 3120, 513, 75.9, 158.5]),
  android("Galaxy S24 Ultra", /^(?:SM-S928|SC-52E|SCG26)/i, [1440, 3120, 505, 79, 162.3]),
  android("Galaxy S24 FE", /^(?:SM-S721|SCG30)/i, [1080, 2340, 385, 77.3, 162]),
  android("Galaxy S25", /^(?:SM-S931|SC-51F|SCG31)/i, [1080, 2340, 416, 70.5, 146.9]),
  android("Galaxy S25+", /^SM-S936/i, [1440, 3120, 513, 75.8, 158.4]),
  android("Galaxy S25 Edge", /^SM-S937/i, [1440, 3120, 513, 75.6, 158.2]),
  android("Galaxy S25 Ultra", /^(?:SM-S938|SC-52F|SCG32)/i, [1440, 3120, 498, 77.6, 162.8]),
  android("Galaxy S25 FE", /^SM-S731/i, [1080, 2340, 385, 76.6, 161.3]),
  android("Galaxy S26", /^(?:SM-S942|SC-51G|SCG36)/i, [1080, 2340, 411, 71.7, 149.6]),
  android("Galaxy S26+", /^(?:SM-S947|SC-52G|SCG38)/i, [1440, 3120, 516, 75.8, 158.4]),
  android("Galaxy S26 Ultra", /^(?:SM-S948|SC-53G|SCG37)/i, [1440, 3120, 500, 78.1, 163.6]),
  android("Galaxy S26 FE", /^SM-S741/i, [1080, 2340, 385, 76.9, 161.6]),
  android("Galaxy Z Flip3", /^(?:SM-F711|SC-54B|SCG12)/i, [1080, 2640, 426, 72.2, 166]),
  android("Galaxy Z Flip4", /^(?:SM-F721|SC-54C|SCG17)/i, [1080, 2640, 426, 71.9, 165.2]),
  android("Galaxy Z Flip5", /^(?:SM-F731|SC-54D|SCG23)/i, [1080, 2640, 426, 71.9, 165.1]),
  android("Galaxy Z Flip6", /^(?:SM-F741|SC-54E|SCG29)/i, [1080, 2640, 426, 71.9, 165.1]),
  android("Galaxy Z Flip7", /^(?:SM-F766|SC-55F|SCG35)/i, [1080, 2520, 397, 75.2, 166.7]),
  android("Galaxy Z Flip7 FE", /^SM-F761/i, [1080, 2640, 426, 71.9, 165.1]),
  android("Galaxy Z Flip8", /^(?:SM-F776|SC-55G|SCG40)/i, [1080, 2520, 397, 75.4, 166.9]),
  android("Galaxy Z Fold3", /^(?:SM-F926|SC-55B|SCG11)/i, [832, 2268, 389, 67.1, 158.2]),
  android("Galaxy Z Fold3", /^(?:SM-F926|SC-55B|SCG11)/i, [1768, 2208, 374, 128.1, 158.2]),
  android("Galaxy Z Fold4", /^(?:SM-F936|SC-55C|SCG16)/i, [904, 2316, 401, 67.1, 155.1]),
  android("Galaxy Z Fold4", /^(?:SM-F936|SC-55C|SCG16)/i, [1812, 2176, 373, 130.1, 155.1]),
  android("Galaxy Z Fold5", /^(?:SM-F946|SC-55D|SCG22)/i, [904, 2316, 401, 67.1, 154.9]),
  android("Galaxy Z Fold5", /^(?:SM-F946|SC-55D|SCG22)/i, [1812, 2176, 373, 130.1, 154.9]),
  android("Galaxy Z Fold6", /^(?:SM-F956|SC-55E|SCG28)/i, [968, 2376, 410, 68.1, 153.5]),
  android("Galaxy Z Fold6", /^(?:SM-F956|SC-55E|SCG28)/i, [1856, 2160, 374, 132.6, 153.5]),
  android("Galaxy Z Fold7", /^(?:SM-F966|SC-56F|SCG34)/i, [1080, 2520, 422, 72.8, 158.4]),
  android("Galaxy Z Fold7", /^(?:SM-F966|SC-56F|SCG34)/i, [1968, 2184, 368, 143.2, 158.4]),
  android("Galaxy Z Fold8", /^(?:SM-F971|SC-57G|SCG41)/i, [1248, 1972, 428, 81.9, 123.9]),
  android("Galaxy Z Fold8", /^(?:SM-F971|SC-57G|SCG41)/i, [1848, 2448, 403, 123.9, 161.4]),
  android("Galaxy Z Fold8 Ultra", /^(?:SM-F976|SC-56G|SCG39)/i, [1080, 2520, 422, 72.8, 158.4]),
  android("Galaxy Z Fold8 Ultra", /^(?:SM-F976|SC-56G|SCG39)/i, [2256, 2504, 422, 143.2, 158.4]),
  android("Galaxy A21", /^SC-42A/i, [720, 1560, 296, 71, 150]),
  android("Galaxy A22 5G", /^SC-56B/i, [720, 1560, 296, 71, 150]),
  android("Galaxy A22 5G", /^SM-A226/i, [1080, 2400, 399, 76.4, 167.2]),
  android("Galaxy A23 5G", /^(?:SM-A233|SC-56C|SCG18)/i, [720, 1560, 296, 71, 150]),
  android("Galaxy A23", /^SM-A23[56]/i, [1080, 2408, 400, 76.9, 165.4]),
  android("Galaxy A25 5G", /^(?:SM-A253|SC-53F|SCG33)/i, [720, 1600, 262, 78, 168]),
  android("Galaxy A25 5G", /^SM-A256/i, [1080, 2340, 396, 76.5, 161]),
  android("Galaxy A32 5G", /^(?:SM-A326|SCG08)/i, [720, 1600, 270, 76.1, 164.2]),
  android("Galaxy A36 5G", /^(?:SM-A366|SC-54F)/i, [1080, 2340, 385, 78.2, 162.9]),
  android("Galaxy A41", /^SC-41A/i, [1080, 2400, 431, 70.4, 152.9]),
  android("Galaxy A51 5G", /^(?:SM-A516|SC-54A|SCG07)/i, [1080, 2400, 405, 73.6, 158.9]),
  android("Galaxy A52", /^(?:SM-A52[568]|SC-53B)/i, [1080, 2400, 405, 75.1, 159.9]),
  android("Galaxy A53 5G", /^(?:SM-A536|SC-53C|SCG15)/i, [1080, 2400, 405, 74.8, 159.6]),
  android("Galaxy A54 5G", /^(?:SM-A546|SC-53D|SCG21)/i, [1080, 2340, 403, 76.7, 158.2]),
  android("Galaxy A55 5G", /^(?:SM-A556|SC-53E|SCG27)/i, [1080, 2340, 390, 77.4, 161.1]),
  android("Galaxy A56 5G", /^SM-A566/i, [1080, 2340, 385, 77.5, 162.2]),
  android("Galaxy A57 5G", /^(?:SM-A576|SC-54G)/i, [1080, 2340, 385, 76.8, 161.5]),
  android("Galaxy Tab S6", /^SM-T86/i, [1600, 2560, 287, 159.5, 244.5]),
  android("Galaxy Tab S6 Lite", /^SM-P6[12]/i, [1200, 2000, 224, 154.3, 244.5]),
  android("Galaxy Tab S7", /^SM-T87/i, [1600, 2560, 274, 165.3, 253.8]),
  android("Galaxy Tab S7+", /^SM-T97/i, [1752, 2800, 266, 185, 285]),
  android("Galaxy Tab S7 FE", /^SM-T73/i, [1600, 2560, 243, 185, 284.8]),
  android("Galaxy Tab S8", /^SM-X70/i, [1600, 2560, 274, 165.3, 253.8]),
  android("Galaxy Tab S8+", /^SM-X80/i, [1752, 2800, 266, 185, 285]),
  android("Galaxy Tab S8 Ultra", /^SM-X90/i, [1848, 2960, 240, 208.6, 326.4]),
  android("Galaxy Tab S9", /^SM-X71/i, [1600, 2560, 274, 165.8, 254.3]),
  android("Galaxy Tab S9+", /^SM-X81/i, [1752, 2800, 266, 185.4, 285.4]),
  android("Galaxy Tab S9 Ultra", /^SM-X91/i, [1848, 2960, 240, 208.6, 326.4]),
  android("Galaxy Tab S9 FE", /^SM-X51/i, [1440, 2304, 249, 165.8, 254.3]),
  android("Galaxy Tab S9 FE+", /^(?:SM-X61|SCT22)/i, [1600, 2560, 243, 185.4, 285.4]),
  android("Galaxy Tab S10+", /^SM-X82/i, [1752, 2800, 266, 185.4, 285.4]),
  android("Galaxy Tab S10 Ultra", /^SM-X92/i, [1848, 2960, 240, 208.6, 326.4]),
  android("Galaxy Tab S10 FE", /^SM-X52/i, [1440, 2304, 249, 165.8, 254.3]),
  android("Galaxy Tab S10 FE+", /^SM-X62/i, [1800, 2880, 259, 194.7, 300.6]),
  android("Galaxy Tab S10 Lite", /^SM-X40/i, [1320, 2112, 228, 165.8, 254.3]),
  android("Galaxy Tab S11", /^SM-X73/i, [1600, 2560, 274, 165.3, 253.8]),
  android("Galaxy Tab S11 Ultra", /^SM-X93/i, [1848, 2960, 240, 208.5, 326.3]),
  android("Galaxy Tab S12+", /^SM-X84/i, [1752, 2800, 262, 187.8, 289.5]),
  android("Galaxy Tab S12 Ultra", /^SM-X94/i, [1848, 2960, 240, 208.5, 326.3]),
  android("Galaxy Tab A7", /^SM-T50/i, [1200, 2000, 224, 157.4, 247.6]),
  android("Galaxy Tab A7 Lite", /^SM-T22/i, [800, 1340, 179, 124.7, 212.5]),
  android("Galaxy Tab A8", /^SM-X20/i, [1200, 1920, 216, 161.9, 246.8]),
  android("Galaxy Tab A9", /^SM-X11/i, [800, 1340, 179, 124.7, 211]),
  android("Galaxy Tab A9+", /^SM-X21/i, [1200, 1920, 206, 168.7, 257.1]),
  android("Galaxy Tab A11", /^SM-X13/i, [800, 1340, 179, 124.7, 211]),
  android("Galaxy Tab A11+", /^SM-X23/i, [1200, 1920, 206, 168.7, 257.1]),
  android("Xperia 1 II", /^(?:XQ-AT|SO-51A|SOG01)/i, [1644, 3840, 643, 72, 166]),
  android("Xperia 1 III", /^(?:XQ-BC|SO-51B|SOG03|A101SO)/i, [1644, 3840, 643, 71, 165]),
  android("Xperia 1 IV", /^(?:XQ-CT|SO-51C|SOG06|A201SO)/i, [1644, 3840, 643, 71, 165]),
  android("Xperia 1 V", /^(?:XQ-DQ|SO-51D|SOG10|A301SO)/i, [1644, 3840, 643, 71, 165]),
  android("Xperia 1 VI", /^(?:XQ-EC|SO-51E|SOG13|A401SO)/i, [1080, 2340, 396, 74, 162]),
  android("Xperia 1 VII", /^(?:XQ-FS|SO-51F|SOG15|A501SO)/i, [1080, 2340, 396, 74, 162]),
  android("Xperia 1 VIII", /^(?:XQ-GE|SO-51G|SOG17|A601SO)/i, [1080, 2340, 396, 74, 162]),
  android("Xperia 5 II", /^(?:XQ-AS|SO-52A|SOG02|A002SO)/i, [1080, 2520, 449, 68, 158]),
  android("Xperia 5 III", /^(?:XQ-BQ|SO-53B|SOG05|A103SO)/i, [1080, 2520, 449, 68, 157]),
  android("Xperia 5 IV", /^(?:XQ-CQ|SO-54C|SOG09|A204SO)/i, [1080, 2520, 449, 67, 156]),
  android("Xperia 5 V", /^(?:XQ-DE|SO-53D|SOG12)/i, [1080, 2520, 449, 68, 154]),
  android("Xperia 10 II", /^(?:XQ-AU|SO-41A|SOV43|A001SO)/i, [1080, 2520, 457, 69, 157]),
  android("Xperia 10 III", /^(?:XQ-BT|SO-52B|SOG04|A102SO)/i, [1080, 2520, 457, 68, 154]),
  android("Xperia 10 IV", /^(?:XQ-CC|SO-52C|SOG07|A202SO)/i, [1080, 2520, 457, 67, 153]),
  android("Xperia 10 V", /^(?:XQ-DC|SO-52D|SOG11|A302SO)/i, [1080, 2520, 449, 68, 155]),
  android("Xperia 10 VI", /^(?:XQ-ES|SO-52E|SOG14|A402SO)/i, [1080, 2520, 449, 68, 155]),
  android("Xperia 10 VII", /^(?:XQ-FE|SO-52F|SOG16|A502SO)/i, [1080, 2340, 422, 72, 153]),
  android("Xperia 10 VIII", /^(?:XQ-GH|SO-52G|SOG18|A602SO)/i, [1080, 2340, 422, 72, 153]),
  android("AQUOS sense4", /^(?:SH-41A|SH-M15)/i, [1080, 2280, 435, 71, 148]),
  android("AQUOS sense5G", /^(?:SH-53A|SHG03|SH-M17|A004SH)/i, [1080, 2280, 435, 71, 148]),
  android("AQUOS sense6", /^(?:SH-54B|SHG05|SHG07|SH-M19|SH-RM19)/i, [1080, 2432, 436, 70, 152]),
  android("AQUOS sense7", /^(?:SH-53C|SHG10|SH-M24)/i, [1080, 2432, 436, 70, 152]),
  android("AQUOS sense8", /^(?:SH-54D|SHG11|SH-M26)/i, [1080, 2432, 436, 71, 153]),
  android("AQUOS sense9", /^(?:SH-53E|SHG14|SH-M29|A405SH)/i, [1080, 2340, 422, 73, 149]),
  android("AQUOS sense10", /^(?:SH-53F|SH-M33|A505SH)/i, [1080, 2340, 422, 73, 149]),
  android("AQUOS sense11", /^(?:SH-53G|SH-M37|A605SH)/i, [1080, 2340, 416, 73, 151]),
  android("AQUOS wish", /^(?:SHG06|SH-M20)/i, [720, 1520, 295, 71, 147]),
  android("AQUOS wish2", /^(?:SH-51C|SHG08|A204SH)/i, [720, 1520, 295, 71, 147]),
  android("AQUOS wish3", /^(?:SH-53D|SH-M25|A30[23]SH)/i, [720, 1520, 295, 70, 147]),
  android("AQUOS wish4", /^(?:SH-52E|SHG13|SH-M27|A40[23]SH)/i, [720, 1612, 264, 76, 167]),
  android("AQUOS wish5", /^(?:SH-52F|SH-M32|A502SH)/i, [720, 1612, 267, 76, 166]),
  android("AQUOS wish6", /^(?:SH-M36|A60[34]SH)/i, [720, 1612, 267, 76, 165]),
  android("AQUOS R6", /^(?:SH-51B|SH-M22|A101SH)/i, [1260, 2730, 456, 74, 162]),
  android("AQUOS R7", /^(?:SH-52C|A202SH)/i, [1260, 2730, 456, 77, 161]),
  android("AQUOS R8", /^SH-52D/i, [1080, 2340, 403, 74, 159]),
  android("AQUOS R8 pro", /^(?:SH-51D|SH-R80P|A301SH)/i, [1260, 2730, 456, 77, 161]),
  android("AQUOS R9", /^(?:SH-51E|SH-M28|A401SH)/i, [1080, 2340, 396, 75, 156]),
  android("AQUOS R9 pro", /^(?:SH-54E|SH-M30|A504SH)/i, [1440, 3120, 513, 78, 162]),
  android("AQUOS R10", /^(?:SH-51F|SH-M31|A501SH)/i, [1080, 2340, 396, 75, 156]),
  android("AQUOS R11", /^(?:SH-51G|SH-M35|A602SH)/i, [1080, 2340, 396, 74, 156]),
  android("Xiaomi Pad 5", /^21051182/i, [1600, 2560, 274, 166.3, 254.7]),
  android("Xiaomi Pad 6", /^23043RP34/i, [1800, 2880, 309, 165.2, 254]),
  android("Xiaomi Pad 6S Pro 12.4", /^24018RPACG/i, [2032, 3048, 294, 191.6, 278.7]),
  android("Xiaomi Pad 7", /^2410CRP4C/i, [2136, 3200, 345, 173.4, 251.2]),
  android("Xiaomi Pad 7 Pro", /^24091RPAD/i, [2136, 3200, 345, 173.4, 251.2]),
  android("Xiaomi Pad 8", /^25097RP43/i, [2136, 3200, 345, 173.4, 251.2]),
  android("Xiaomi Pad 8 Pro", /^25091RP04/i, [2136, 3200, 345, 173.4, 251.2]),
  android("Xiaomi Pad Mini", /^25079RPDCG/i, [1880, 3008, 403, 132, 205.1]),
  android("Redmi Pad", /^22081283G/i, [1200, 2000, 220, 158.1, 250.5]),
  android("Redmi Pad SE", /^23073RPBF/i, [1200, 1920, 207, 167.1, 255.5]),
  android("Redmi Pad SE 8.7", /^(?:24075RP89G|24076RP19)/i, [800, 1340, 179, 125.5, 211.6]),
  android("Redmi Pad Pro", /^(?:2405CRPFD|24074RPD2)/i, [1600, 2560, 249, 181.9, 280]),
  android("Redmi Pad 2", /^(?:25040RP0A|2505DRP06)/i, [1600, 2560, 274, 166, 254.6]),
  android("Redmi Pad 2 Pro", /^(?:25099RP13|2509BRP2D)/i, [1600, 2560, 249, 181.7, 279.8]),
  android("Lenovo Tab M11", /^TB330/i, [1200, 1920, 207, 166.3, 255.3]),
  android("Lenovo Tab P11 (2nd Gen)", /^TB350/i, [1200, 2000, 204, 169.4, 269.1]),
  android("Lenovo Tab P12", /^TB370/i, [1840, 2944, 273, 190.8, 293.4]),
  android("Lenovo Idea Tab", /^TB336/i, [1600, 2560, 274, 166.2, 254.6]),
  android("LAVIE Tab T9", /^LAVIE Tab 9QHD1/i, [1600, 2560, 343, 129.5, 208.5]),
  android("dtab d-41A", /^d-41A/i, [1200, 1920, 224, 170, 246]),
  android("dtab d-51C", /^d-51C/i, [1200, 1920, 224, 170, 246]),
  android("dtab d-52C", /^d-52C/i, [1200, 1920, 270, 129, 201]),
  android("dtab d-51F", /^d-51F/i, [1600, 2560, 274, 166, 255]),
  android("Fire HD 8 (12th Gen)", /^KFRA[PS]?WI/i, [800, 1280, 189, 137.4, 201.9]),
  android("Fire HD 10 (2021)", /^KFTRP?WI/i, [1200, 1920, 224, 166, 247]),
  android("Fire HD 10 (2023)", /^KFTUWI/i, [1200, 1920, 224, 165, 246]),
  android("Fire Max 11", /^KFSNWI/i, [1200, 2000, 213, 163.7, 259.1]),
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

export const platformOf = ({
  userAgent,
  maxTouchPoints,
}: Pick<ScreenInfo, "userAgent" | "maxTouchPoints">): Detection["platform"] => {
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
  const matches = CATALOG.filter(({ match, pixelShort, pixelLong }) =>
    match.platform === "Android"
      ? platform === "Android" &&
        match.models.test(info.model.trim()) &&
        Math.abs(pixelShort / pixelLong - shortPx / longPx) < 0.1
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

export const bodySizeFor = (
  { bodyWidthMm, bodyHeightMm }: DeviceSize,
  display: { width: number; height: number },
) =>
  display.width > display.height
    ? { height: bodyWidthMm, width: bodyHeightMm }
    : { height: bodyHeightMm, width: bodyWidthMm };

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
