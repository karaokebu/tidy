import { spawnSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const { chromium } = createRequire(join(process.cwd(), "/"))("playwright-core");
const { neighborsOf, oppositeEdge, worldEdge } = await import(
  new URL("../../../packages/tiling-puzzle/src/index.ts", import.meta.url).href
);

const BASE_URL = process.env.BASE_URL ?? "http://localhost:5173";
const OUT = join(process.cwd(), "out");
const SIZE = { height: 896, width: 414 };
const EDGES = ["top", "right", "bottom", "left"];
const COLUMNS = [
  { name: "admin", sub: "部屋を作って開始する", title: "管理者 (ホスト)", x: 90 },
  { name: "p1", sub: "iPhone", title: "参加者 1", x: 593 },
  { name: "p2", sub: "Android (カードでサイズ合わせ)", title: "参加者 2", x: 1096 },
];

rmSync(OUT, { force: true, recursive: true });
mkdirSync(OUT, { recursive: true });

const sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
});

const showTouches = () => {
  const dot = document.createElement("div");
  dot.style.cssText =
    "position:fixed;z-index:2147483647;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid rgba(0,0,0,.35);pointer-events:none;opacity:0;transition:opacity .25s;left:0;top:0";
  const place = (event) => {
    dot.style.left = `${event.clientX}px`;
    dot.style.top = `${event.clientY}px`;
  };
  addEventListener(
    "pointerdown",
    (event) => {
      (document.fullscreenElement ?? document.documentElement).append(dot);
      place(event);
      dot.style.opacity = "1";
    },
    true,
  );
  addEventListener("pointermove", place, true);
  addEventListener(
    "pointerup",
    () => {
      setTimeout(() => {
        dot.style.opacity = "0";
      }, 250);
    },
    true,
  );
};

const open = async (name, options) => {
  const context = await browser.newContext({
    deviceScaleFactor: 2,
    recordVideo: { dir: OUT, size: SIZE },
    screen: SIZE,
    viewport: SIZE,
    ...options,
  });
  await context.addInitScript(showTouches);
  return { context, name, page: await context.newPage() };
};

const tap = async (page, locator) => {
  await locator.waitFor({ state: "visible", timeout: 20_000 });
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await sleep(120);
  await page.mouse.up();
};

const admin = await open("admin", {});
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

await Promise.all([admin, p1, p2].map(({ page }) => page.goto(BASE_URL)));
await sleep(1500);

await tap(admin.page, admin.page.getByRole("link", { name: "Create a room" }));
await admin.page.waitForURL(/\/puzzles\/\d+\/admin/, { timeout: 30_000 });
const code = /\/puzzles\/(\d+)\/admin/.exec(admin.page.url())[1];
await admin.page.getByRole("heading", { name: /joined/ }).waitFor();
await sleep(2000);

const joinRoom = async ({ page }) => {
  await tap(page, page.getByRole("link", { name: "Join a room" }));
  const input = page.getByRole("textbox", { name: /Room Code/i });
  await input.waitFor();
  await sleep(1000);
  await tap(page, input);
  await sleep(600);
  if (await page.getByRole("heading", { name: "Enter Room Code" }).isVisible()) {
    for (const digit of code) {
      await tap(page, page.getByRole("button", { exact: true, name: digit }));
      await sleep(350);
    }
  } else {
    await page.keyboard.type(code, { delay: 350 });
  }
  await sleep(700);
  await tap(page, page.getByRole("button", { name: "Join" }));
  await tap(page, page.getByRole("button", { name: "Go full screen" }));
  await sleep(1200);
  const startAdjusting = page.getByRole("button", { name: "Start adjusting" });
  if (await startAdjusting.isVisible().catch(() => false)) {
    await sleep(1500);
    await tap(page, startAdjusting);
    await sleep(1200);
  }
  const done = page.getByRole("button", { name: "Done" });
  if (await done.isVisible().catch(() => false)) {
    await sleep(1500);
    await tap(page, done);
  }
  const imReady = page.getByRole("button", { name: "I'm ready" });
  await imReady.waitFor({ timeout: 20_000 });
  await sleep(4000);
  await tap(page, imReady);
  await page.getByText("You're ready").waitFor({ timeout: 20_000 });
  await sleep(1200);
};

await joinRoom(p1);
await joinRoom(p2);
await sleep(1000);

await tap(admin.page, admin.page.getByRole("link", { name: "Choose what to show" }));
await admin.page.getByRole("heading", { name: "Choose what to show" }).waitFor();
await sleep(1500);
await tap(admin.page, admin.page.getByRole("link", { name: /^Picture/ }));
await admin.page.getByRole("heading", { name: "Choose a picture" }).waitFor();
await sleep(1500);
await tap(admin.page, admin.page.locator('label:has(input[name="image"])').nth(1));
await sleep(1200);
await tap(admin.page, admin.page.getByRole("button", { name: /Start with/ }));
await admin.page.getByRole("heading", { name: "Line up & connect" }).waitFor({ timeout: 30_000 });
await sleep(3000);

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

const idOf = (label) => state.tiles.find((tile) => tile.label === label).id;
const rotationOf = (id) => state.puzzle.placements.find((p) => p.id === id).rotation;
const specs = new Map(state.tiles.map((tile) => [tile.id, tile.spec]));
const contact = neighborsOf(idOf("iPhone"), state.puzzle.placements, specs).find(
  (neighbor) => neighbor.id === idOf("Android"),
);
await Promise.all([
  pinch(
    p1,
    EDGES.find((edge) => worldEdge(edge, rotationOf(idOf("iPhone"))) === contact.edge),
  ),
  pinch(
    p2,
    EDGES.find(
      (edge) => worldEdge(edge, rotationOf(idOf("Android"))) === oppositeEdge(contact.edge),
    ),
  ),
]);
await admin.page.getByRole("heading", { name: "Solved!" }).waitFor({ timeout: 10_000 });
await sleep(5000);

for (const { context, name, page } of [admin, p1, p2]) {
  const video = page.video();
  await context.close();
  renameSync(await video.path(), join(OUT, `${name}.webm`));
}

const frame = await browser.newPage({ viewport: { height: 1040, width: 1600 } });
await frame.setContent(
  `<body style="margin:0;background:#0b1430;font-family:'Hiragino Sans','Noto Sans JP',sans-serif;color:#fff">${COLUMNS.map(
    ({ sub, title, x }) =>
      `<div style="position:absolute;left:${x}px;top:22px;width:414px;text-align:center"><div style="font-size:30px;font-weight:700">${title}</div><div style="font-size:18px;opacity:.7;margin-top:4px">${sub}</div></div><div style="position:absolute;left:${x - 6}px;top:104px;width:426px;height:908px;border-radius:28px;background:#000"></div>`,
  ).join("")}</body>`,
);
await frame.screenshot({ path: join(OUT, "frame.png") });
await browser.close();

const encode = (codec) =>
  spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-loop",
      "1",
      "-framerate",
      "25",
      "-i",
      "frame.png",
      ...COLUMNS.flatMap(({ name }) => ["-i", `${name}.webm`]),
      "-filter_complex",
      `${COLUMNS.map((_, i) => `[${i + 1}:v]fps=25[v${i}]`).join(";")};[0:v][v0]overlay=${COLUMNS[0].x}:110:shortest=1[a];[a][v1]overlay=${COLUMNS[1].x}:110[b];[b][v2]overlay=${COLUMNS[2].x}:110,scale=1280:-2,format=yuv420p[out]`,
      "-map",
      "[out]",
      "-c:v",
      codec,
      "-b:v",
      "1500k",
      "-maxrate",
      "1800k",
      "-bufsize",
      "3600k",
      "-movflags",
      "+faststart",
      "flow.mp4",
    ],
    { cwd: OUT, stdio: "inherit" },
  ).status === 0;

if (!encode("libx264") && !encode("h264_videotoolbox")) {
  throw new Error("ffmpeg で H.264 に書き出せなかった");
}
console.log(join(OUT, "flow.mp4"));
