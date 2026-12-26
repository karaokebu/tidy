import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const { chromium } = createRequire(join(process.cwd(), "/"))("playwright-core");
const { neighborsOf, oppositeEdge, worldEdge } = await import(
  new URL("../../../packages/tiling-puzzle/src/index.ts", import.meta.url).href
);

const BASE_URL = process.env.BASE_URL ?? "http://localhost:5173";
const MODE = process.env.MODE ?? "picture";
const TRANSLATE = process.env.TRANSLATE !== "0";
const OUT = join(process.cwd(), process.env.OUT ?? "out");
const SIZE = { height: 896, width: 414 };
const EDGES = ["top", "right", "bottom", "left"];
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = await chromium.launch({
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
});

const translate = () => {
  if (window.__translated) {
    return;
  }
  window.__translated = true;
  const sources = new Map();
  const run = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (
        node.nodeValue.trim() &&
        !node.parentElement.closest("script,style,font,svg,[translate=no],.notranslate")
      ) {
        nodes.push(node);
      }
    }
    for (const node of nodes) {
      const outer = document.createElement("font");
      outer.style.verticalAlign = "inherit";
      const inner = document.createElement("font");
      inner.style.verticalAlign = "inherit";
      inner.textContent = `訳:${node.nodeValue}`;
      outer.append(inner);
      sources.set(outer, { node, text: node.nodeValue });
      node.parentNode.replaceChild(outer, node);
    }
  };
  window.__stale = () =>
    [...sources]
      .filter(([font, { node, text }]) => font.isConnected && node.nodeValue !== text)
      .map(([, { node, text }]) => `${text} => ${node.nodeValue}`);
  new MutationObserver(run).observe(document.body, {
    characterData: true,
    childList: true,
    subtree: true,
  });
  run();
};

const problems = [];
const open = async (name, options) => {
  const context = await browser.newContext({
    deviceScaleFactor: 2,
    permissions: ["camera", "microphone"],
    screen: SIZE,
    viewport: SIZE,
    ...options,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(`${name}: pageerror ${error.message}`));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /removeChild|insertBefore|NotFoundError/.test(message.text())
    ) {
      problems.push(`${name}: console ${message.text().slice(0, 160)}`);
    }
  });
  if (TRANSLATE) {
    page.on("load", () => {
      setTimeout(() => {
        page.evaluate(translate).catch(() => {});
      }, 1200);
    });
  }
  return { context, name, page };
};

let shot = 0;
const check = async (label, ...clients) => {
  for (const { name, page } of clients) {
    await sleep(700);
    const info = await page.evaluate(() => ({
      error: /Something went wrong|removeChild|insertBefore/.test(document.title),
      stale: window.__stale?.() ?? [],
      text: document.body.innerText.replace(/\s*\n\s*/g, " | ").slice(0, 260),
      translated: document.querySelectorAll("font").length,
    }));
    shot += 1;
    await page.screenshot({
      path: join(OUT, `${String(shot).padStart(2, "0")}-${name}-${label}.png`),
    });
    const flags = [
      info.error && "ERROR PAGE",
      info.stale.length > 0 && `STALE ${JSON.stringify(info.stale)}`,
    ]
      .filter(Boolean)
      .join(" ");
    if (flags) {
      problems.push(`${name}@${label}: ${flags}`);
    }
    console.log(`[${label}] ${name} font=${info.translated} ${flags || "ok"}\n    ${info.text}`);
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

const main = async () => {
  await Promise.all([admin, p1, p2].map(({ page }) => page.goto(BASE_URL)));
  await sleep(2500);
  await check("home", admin, p1);

  await tap(admin.page, admin.page.getByRole("link", { name: /Create a room/ }));
  await admin.page.waitForURL(/\/puzzles\/\d+\/admin/, { timeout: 30_000 });
  const code = /\/puzzles\/(\d+)\/admin/.exec(admin.page.url())[1];
  await sleep(2500);
  await check("after-create", admin);

  if (MODE === "picture") {
    if (
      await admin.page
        .getByRole("link", { name: /Picture/ })
        .isVisible()
        .catch(() => false)
    ) {
      await tap(admin.page, admin.page.getByRole("link", { name: /Picture/ }));
      await sleep(1500);
      await check("picture", admin);
    }
    await tap(admin.page, admin.page.locator('label:has(input[name="image"])').nth(1));
    await sleep(600);
    await tap(admin.page, admin.page.getByRole("button", { name: /Next/ }));
  } else if (MODE === "video") {
    await tap(admin.page, admin.page.getByRole("link", { name: /Video/ }));
    await sleep(1500);
    await check("video-choose", admin);
    await tap(admin.page, admin.page.getByRole("button", { name: /Big Buck Bunny/ }));
    await sleep(3000);
    await check("video-loading", admin);
    await tap(admin.page, admin.page.getByRole("link", { name: /Next/ }));
  } else {
    await tap(admin.page, admin.page.getByRole("link", { name: /Camera/ }));
  }
  await admin.page.waitForURL(/gather/, { timeout: 60_000 });
  await sleep(1500);
  await check("gather-0", admin);

  await tap(p1.page, p1.page.getByRole("link", { name: /Join a room/ }));
  await sleep(2000);
  await check("join-form", p1);
  const input = p1.page.getByRole("textbox").first();
  await tap(p1.page, input);
  await sleep(800);
  await check("join-numpad", p1);
  const numpad = p1.page.getByRole("button", { name: new RegExp(`^(訳:)?${code[0]}$`) });
  if (await numpad.isVisible().catch(() => false)) {
    for (const digit of code) {
      await tap(p1.page, p1.page.getByRole("button", { name: new RegExp(`^(訳:)?${digit}$`) }));
      await sleep(300);
    }
  } else {
    await p1.page.keyboard.type(code, { delay: 200 });
  }
  await sleep(800);
  await check("join-typed", p1);
  const joinButton = p1.page.getByRole("button", { name: /Join/ });
  if (await joinButton.isVisible().catch(() => false)) {
    await tap(p1.page, joinButton);
  }
  await p1.page.waitForURL(new RegExp(`/puzzles/${code}`), { timeout: 20_000 });
  await p2.page.goto(`${BASE_URL}/puzzles/${code}`);
  await sleep(2500);

  const ready = async (client) => {
    const { page } = client;
    await check("fullscreen", client);
    await tap(page, page.getByRole("button", { name: /Go full screen/ }));
    await sleep(1500);
    const done = page.getByRole("button", { name: /Done/ });
    if (await done.isVisible().catch(() => false)) {
      await check("calibrate", client);
      await tap(page, done);
    }
    const gotIt = page.getByRole("button", { name: /Got it!/ });
    await gotIt.waitFor({ timeout: 20_000 });
    await sleep(1500);
    await check("guide", client, admin);
    await tap(page, gotIt);
    await page.getByText(/You're ready/).waitFor({ timeout: 20_000 });
    await check("ready", client, admin);
  };
  await ready(p1);
  await ready(p2);

  await tap(admin.page, admin.page.getByRole("button", { name: /Show signs/ }).first());
  await sleep(1200);
  await check("signs-shown", admin, p1);
  await tap(admin.page, admin.page.getByRole("button", { name: /Hide signs/ }).first());
  await sleep(1200);
  await check("signs-hidden", admin, p1);
  await tap(admin.page, admin.page.getByRole("button", { name: /How to play/ }));
  await sleep(1200);
  await check("help", admin);
  await admin.page.keyboard.press("Escape");
  await sleep(600);

  if (MODE === "camera") {
    await tap(admin.page, admin.page.getByRole("link", { name: /Use the camera/ }));
    await sleep(1500);
    await check("camera", admin);
    await tap(admin.page, admin.page.getByRole("button", { name: /Turn on the camera/ }));
    await sleep(5000);
    await check("camera-live", admin);
  }
  await tap(admin.page, admin.page.getByRole("button", { name: /Let's play!/ }));
  await sleep(600);
  await check("starting", admin);
  await admin.page.getByRole("heading", { name: /Line up & connect/ }).waitFor({ timeout: 30_000 });
  await sleep(6000);
  await check("playing", admin, p1, p2);

  await tap(admin.page, admin.page.getByRole("button", { name: /Add a phone/ }));
  await sleep(1000);
  await check("add-phone", admin);
  await admin.page.keyboard.press("Escape");
  await sleep(600);
  const signs = admin.page.getByRole("button", { name: /Show signs/ }).first();
  if (await signs.isVisible().catch(() => false)) {
    await tap(admin.page, signs);
    await sleep(1000);
    await check("playing-signs", admin, p1);
  }

  if (MODE !== "picture") {
    await tap(admin.page, admin.page.getByRole("button", { name: /settings/ }).first());
    await sleep(1500);
    await check("settings", admin);
    for (const name of [/^(Pause|Turn off the camera)$/, /^(Play|Turn on the camera)$/]) {
      await tap(admin.page, admin.page.getByRole("button", { name }).first());
      await sleep(1500);
      await check("settings-changed", admin);
    }
    await tap(admin.page, admin.page.getByRole("button", { name: /Close/ }).first());
    await sleep(1000);
  }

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
    const [a, b] = ["iPhone", "Android"].map(
      (label) => state.tiles.find((t) => t.label === label).id,
    );
    const rotationOf = (id) => state.puzzle.placements.find((p) => p.id === id).rotation;
    const specs = new Map(state.tiles.map((tile) => [tile.id, tile.spec]));
    const contact = neighborsOf(a, state.puzzle.placements, specs).find((n) => n.id === b);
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
  };

  await pinch(p1, "top");
  await sleep(2500);
  await check("pinch-alone", p1, admin);

  const dialog = admin.page.locator("dialog[open]");
  if (MODE !== "camera") {
    await tap(admin.page, admin.page.getByRole("button", { name: /^(訳:)?Shuffle$/ }));
    if (MODE === "video") {
      await sleep(1500);
      await check("shuffle-dialog", admin);
      await tap(admin.page, dialog.getByRole("button", { name: /^(訳:)?Shuffle$/ }));
    }
    await sleep(6000);
    await check("reshuffled", admin, p1, p2);
  }

  await solve();
  await sleep(4000);
  await check("solved", admin, p1, p2);

  const replay = admin.page.getByRole("button", { name: /Shuffle and replay!/ });
  if (await replay.isVisible().catch(() => false)) {
    await tap(admin.page, replay);
    if (MODE !== "camera") {
      await sleep(1500);
      await check("replay-dialog", admin);
      await tap(
        admin.page,
        dialog.getByRole("button", { name: MODE === "picture" ? /Aurora/ : /Big Buck Bunny/ }),
      );
    }
    await sleep(6000);
    await check("replay", admin, p1, p2);
    await solve();
    await sleep(4000);
    await check("solved-again", admin, p1, p2);
  }

  const remove = admin.page.getByRole("button", { name: /^Remove / }).first();
  await tap(admin.page, remove);
  await sleep(1000);
  await check("remove-confirm", admin);
  await tap(admin.page, admin.page.getByRole("button", { name: /^(訳:)?Remove$/ }));
  await sleep(2500);
  await check("removed", admin, p1, p2);

  await admin.page.goBack();
  await sleep(2500);
  await check("history-back", admin);
  await tap(admin.page, admin.page.getByRole("link", { name: /home/ }));
  await sleep(2500);
  await check("home-again", admin, p1, p2);
};

try {
  await main();
} catch (error) {
  problems.push(`script: ${error.message.split("\n")[0]}`);
  await check("failure", admin, p1, p2).catch(() => {});
}
await browser.close();
console.log(
  problems.length === 0
    ? "\nRESULT: no problems"
    : `\nRESULT: ${problems.length} problems\n${problems.join("\n")}`,
);
