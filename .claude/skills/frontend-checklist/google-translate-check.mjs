import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const { chromium } = createRequire(join(process.cwd(), "/"))("playwright-core");
const { neighborsOf, oppositeEdge, worldEdge } = await import(
  new URL("../../../packages/tiling-puzzle/src/index.ts", import.meta.url).href
);

const BASE_URL = process.env.BASE_URL ?? "https://dev.tidy.stream";
const OUT = join(process.cwd(), process.env.OUT ?? "out-google");
const PROFILES = join(OUT, "profiles");
const SIZE = { height: 896, width: 414 };
const EDGES = ["top", "right", "bottom", "left"];
rmSync(OUT, { force: true, recursive: true });
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const watch = () => {
  const replaced = [];
  const fonts = new Map();
  window.__replaced = () => replaced.length;
  window.__stale = () =>
    replaced
      .filter(({ font, node, text }) => font.isConnected && node.nodeValue !== text)
      .map(({ font, node, text }) => `${text} => ${node.nodeValue} (shown: ${font.textContent})`);
  const start = () => {
    new MutationObserver((records) => {
      for (const record of records) {
        const font = [...record.addedNodes].find((node) => node.nodeName === "FONT");
        if (font) {
          fonts.set(record.target, font);
        }
        for (const node of record.removedNodes) {
          if (node.nodeType === Node.TEXT_NODE && fonts.get(record.target)?.isConnected) {
            replaced.push({ font: fonts.get(record.target), node, text: node.nodeValue });
          }
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.documentElement) {
    start();
  } else {
    document.addEventListener("readystatechange", start, { once: true });
  }
};

const problems = [];
const open = async (name, options) => {
  const profile = join(PROFILES, name);
  mkdirSync(join(profile, "Default"), { recursive: true });
  writeFileSync(
    join(profile, "Default", "Preferences"),
    JSON.stringify({
      intl: { accept_languages: "ja", selected_languages: "ja" },
      translate: { enabled: true },
      translate_recent_target: "ja",
      translate_whitelists: { en: "ja" },
    }),
  );
  const context = await chromium.launchPersistentContext(profile, {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--lang=ja"],
    channel: "chrome",
    deviceScaleFactor: 2,
    headless: true,
    locale: "ja-JP",
    screen: SIZE,
    viewport: SIZE,
    ...options,
  });
  await context.addInitScript(watch);
  const page = context.pages()[0] ?? (await context.newPage());
  page.on("pageerror", (error) => problems.push(`${name}: pageerror ${error.message}`));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /removeChild|insertBefore|NotFoundError/.test(message.text())
    ) {
      problems.push(`${name}: console ${message.text().slice(0, 160)}`);
    }
  });
  return { context, name, page };
};

let shot = 0;
const check = async (label, ...clients) => {
  for (const { name, page } of clients) {
    await sleep(2500);
    const info = await page.evaluate(() => ({
      error: /Something went wrong|removeChild|insertBefore|問題/.test(document.title),
      replaced: window.__replaced?.() ?? 0,
      stale: window.__stale?.() ?? [],
      text: document.body.innerText.replace(/\s*\n\s*/g, " | ").slice(0, 200),
      translated: document.documentElement.classList.contains("translated-ltr"),
    }));
    shot += 1;
    await page.screenshot({
      path: join(OUT, `${String(shot).padStart(2, "0")}-${name}-${label}.png`),
    });
    const flags = [
      info.error && "ERROR PAGE",
      info.stale.length > 0 && `STALE ${JSON.stringify(info.stale)}`,
      !info.translated && "NOT TRANSLATED",
    ]
      .filter(Boolean)
      .join(" ");
    if (flags) {
      problems.push(`${name}@${label}: ${flags}`);
    }
    console.log(`[${label}] ${name} replaced=${info.replaced} ${flags || "ok"}\n    ${info.text}`);
  }
};

const tap = async (page, locator) => {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await sleep(120);
  await page.mouse.up();
};

const admin = await open("admin", {
  screen: { height: 800, width: 1200 },
  viewport: { height: 800, width: 1200 },
});
const p1 = await open("p1", {
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
});
const p2 = await open("p2", {
  deviceScaleFactor: 2.5,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
});

let state = null;
admin.page.on("websocket", (socket) => {
  socket.on("framereceived", ({ payload }) => {
    if (typeof payload !== "string") {
      return;
    }
    try {
      const message = JSON.parse(payload);
      if (message.type === "state") {
        state = message;
      }
    } catch {
      state ??= null;
    }
  });
});
const until = async (label, test, timeout = 30_000) => {
  const deadline = Date.now() + timeout;
  while (!test()) {
    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for ${label}`);
    }
    await sleep(200);
  }
};
const tileOf = (label) => state?.tiles.find((tile) => tile.label === label);

const main = async () => {
  await Promise.all([admin, p1, p2].map(({ page }) => page.goto(BASE_URL)));
  await sleep(4000);
  await check("home", admin, p1);

  await tap(admin.page, admin.page.locator('a[href="/puzzles/new"]'));
  await admin.page.waitForURL(/\/puzzles\/\d+\/admin/, { timeout: 30_000 });
  const code = /\/puzzles\/(\d+)\/admin/.exec(admin.page.url())[1];
  await sleep(3000);
  await check("after-create", admin);
  const picture = admin.page.locator('a[href$="/admin/picture"]');
  if (await picture.isVisible().catch(() => false)) {
    await tap(admin.page, picture);
    await sleep(2500);
    await check("picture", admin);
  }
  await tap(admin.page, admin.page.locator('label:has(input[name="image"])').nth(1));
  await sleep(600);
  await tap(admin.page, admin.page.locator("main button[type=submit][form]"));
  await admin.page.waitForURL(/gather/, { timeout: 30_000 });
  await check("gather-0", admin);

  await Promise.all([p1, p2].map(({ page }) => page.goto(`${BASE_URL}/puzzles/${code}`)));
  await sleep(4000);
  const ready = async (client, label) => {
    for (let step = 0; step < 4 && !tileOf(label)?.ready; step += 1) {
      await check(`step-${step}`, client);
      await tap(client.page, client.page.locator("main button").last());
      await sleep(2500);
    }
    await until(`${client.name} ready`, () => tileOf(label)?.ready);
    await check("ready", client, admin);
  };
  await ready(p1, "iPhone");
  await ready(p2, "Android");

  const signs = admin.page.locator('button[class*="toggle"]').first();
  await tap(admin.page, signs);
  await check("signs-shown", admin, p1, p2);
  await tap(admin.page, signs);
  await check("signs-hidden", admin, p1, p2);

  await tap(admin.page, admin.page.locator("main button[type=submit][form]"));
  await sleep(500);
  await check("starting", admin);
  await until("playing", () => state?.phase === "playing");
  await sleep(5000);
  await check("playing", admin, p1, p2);

  const pinch = async ({ page }, edge) => {
    const center = [SIZE.width / 2, SIZE.height / 2];
    const target = {
      bottom: [center[0], SIZE.height - 14],
      left: [14, center[1]],
      right: [SIZE.width - 14, center[1]],
      top: [center[0], 14],
    }[edge];
    await page.mouse.move(...center);
    await page.mouse.down();
    await page.mouse.move(...target, { steps: 24 });
    await page.mouse.up();
  };
  const solve = async () => {
    const [a, b] = ["iPhone", "Android"].map((label) => tileOf(label).id);
    const rotationOf = (id) => state.puzzle.placements.find((p) => p.id === id).rotation;
    const specs = new Map(state.tiles.map((tile) => [tile.id, tile.spec]));
    const contact = neighborsOf(a, state.puzzle.placements, specs).find((n) => n.id === b);
    for (let attempt = 0; attempt < 3 && state.phase !== "solved"; attempt += 1) {
      await Promise.all([
        pinch(
          p1,
          EDGES.find((edge) => worldEdge(edge, rotationOf(a)) === contact.edge),
        ),
        pinch(
          p2,
          EDGES.find((edge) => worldEdge(edge, rotationOf(b)) === oppositeEdge(contact.edge)),
        ),
      ]);
      await until("solved", () => state.phase === "solved", 8000).catch(() => {});
    }
    await until("solved", () => state.phase === "solved", 1000);
  };

  await pinch(p1, "top");
  await check("pinch-alone", p1, admin);
  await solve();
  await sleep(3000);
  await check("solved", admin, p1, p2);

  await tap(admin.page, admin.page.locator('button[class*="primary"][aria-haspopup="dialog"]'));
  await sleep(1500);
  await check("replay-dialog", admin);
  await tap(admin.page, admin.page.locator('dialog[open] form[class*="startForm"] button').first());
  await until("replay", () => state?.phase === "playing");
  await sleep(5000);
  await check("replay", admin, p1, p2);
  await solve();
  await sleep(3000);
  await check("solved-again", admin, p1, p2);

  await tap(admin.page, admin.page.locator('button[class*="remove"]').first());
  await sleep(1000);
  await check("remove-confirm", admin);
  await tap(admin.page, admin.page.locator('dialog[open] button[class*="primary"]'));
  await until("removed", () => state?.tiles.length === 1);
  await check("removed", admin, p1, p2);
};

try {
  await main();
} catch (error) {
  problems.push(`script: ${error.message.split("\n")[0]}`);
  await check("failure", admin, p1, p2).catch(() => {});
}
await Promise.all([admin, p1, p2].map(({ context }) => context.close()));
console.log(
  problems.length === 0
    ? "\nRESULT: no problems"
    : `\nRESULT: ${problems.length} problems\n${problems.join("\n")}`,
);
