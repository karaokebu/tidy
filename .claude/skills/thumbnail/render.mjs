import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(join(process.cwd(), "package.json"));
const { chromium } = require("playwright-core");

const skillDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(skillDir, "../../..");
const fluidSource = readFileSync(join(repoRoot, "apps/frontend/src/shared/lib/fluid.ts"), "utf8");
const fragmentShader = fluidSource.match(/const FRAGMENT_SHADER = `([\s\S]*?)`;/)?.[1];
if (!fragmentShader) {
  throw new Error("fluid.ts から FRAGMENT_SHADER を読めませんでした");
}

const fontCss = ["@fontsource/space-grotesk/700.css", "@fontsource/noto-sans-jp/700.css"].map(
  (path) => pathToFileURL(require.resolve(path)).href,
);

const params = new URLSearchParams();
for (const key of ["img", "t", "align", "layout", "brand", "k", "ox", "oy"]) {
  const value = process.env[key.toUpperCase()];
  if (value) {
    params.set(key, value);
  }
}
if (process.env.PHOTO) {
  params.set("photo", pathToFileURL(resolve(process.env.PHOTO)).href);
}
if (process.env.PHOTO_Y) {
  params.set("photoy", process.env.PHOTO_Y);
}
const out = resolve(process.env.OUT ?? "out/thumbnail.png");
const scale = Number(process.env.SCALE ?? 1);

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--allow-file-access-from-files",
  ],
});
const page = await browser.newPage({
  viewport: { width: 1600, height: 1000 },
  deviceScaleFactor: scale,
});
page.on("pageerror", (error) => console.error(error.message));
await page.addInitScript((source) => {
  window.FRAG = source;
}, fragmentShader);
await page.goto(`${pathToFileURL(join(skillDir, "thumbnail.html")).href}?${params}`);
for (const url of fontCss) {
  await page.addStyleTag({ url });
}
await page.evaluate(() => document.fonts.ready);
await page.waitForSelector("body[data-ready]");
await page.waitForTimeout(300);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
