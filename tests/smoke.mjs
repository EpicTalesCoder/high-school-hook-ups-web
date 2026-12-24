import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const PORT = Number(process.env.SMOKE_PORT || 8765);
const BASE = `http://127.0.0.1:${PORT}/`;

async function portOpen() {
  try {
    const res = await fetch(BASE, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServer() {
  if (await portOpen()) return null;
  const child = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], {
    cwd: new URL("..", import.meta.url).pathname,
    stdio: "ignore",
  });
  for (let i = 0; i < 40; i++) {
    if (await portOpen()) return child;
    await delay(100);
  }
  child.kill();
  throw new Error(`HTTP server did not start on ${PORT}`);
}

function fail(msg) {
  throw new Error(msg);
}

const server = await ensureServer();
const errors = [];
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(`PAGEERROR: ${err.message}`));

async function state() {
  return page.evaluate(() => {
    const gc = window.gc;
    const n = gc?.narrative;
    const d = n?.dialogUi;
    return {
      gameState: gc?.state?.gameState,
      subState: gc?.state?.subState,
      chapterP: gc?.state?.chapterP,
      roomQ: gc?.state?.roomQ,
      dialogMode: d?.mode ?? 0,
      dialogText: d?.textExpanded || "",
      scriptRunning: !!n?.isScriptRunning?.(),
      cutscene: !!n?.isCutsceneActive?.(),
      player: gc?.world?.player
        ? { x: gc.world.player.xQ8 >> 8, y: gc.world.player.yQ8 >> 8 }
        : null,
      bp: gc?.world?.backpack ? {
        focused: !!gc.world.backpack.focused,
        count: gc.world.backpack.count(),
        selected: gc.world.backpack.selectedItem(),
        cursor: gc.world.backpack.cursor,
        rotating: !!(gc.world.backpack.rotatingLeft || gc.world.backpack.rotatingRight),
        items: Array.from(gc.world.backpack.items).filter((v) => v > -1),
      } : null,
      mapW: (gc?.tilemap?.width || 0) * 16,
      mapH: (gc?.tilemap?.height || 0) * 16,
    };
  });
}

async function press(key, wait = 160) {
  await page.keyboard.press(key);
  await page.waitForTimeout(wait);
}

async function waitForState(pred, msg, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const s = await state();
    if (pred(s)) return s;
    await delay(120);
  }
  fail(msg);
}

try {
  await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => window.gc && window.gc.sprites, { timeout: 30000 });

  // Splash -> loading -> sound prompt -> title
  for (let i = 0; i < 40; i++) {
    const st = await state();
    if (st.gameState === 3) break;
    if (st.gameState === 25) await press("ArrowDown", 80);
    await press("Enter", 120);
  }
  let st = await state();
  if (st.gameState !== 3) fail(`expected title, got state ${st.gameState}`);

  await press("Enter");
  st = await state();
  if (st.gameState !== 6) fail(`expected main menu, got state ${st.gameState}`);

  // Menus open with no row highlighted. First key selects, second activates.
  await press("ArrowDown");
  await press("Enter");
  st = await state();
  if (st.gameState === 25) {
    await press("ArrowUp"); // overwrite confirm defaults to NO
    await press("Enter");
  }
  st = await state();
  if (st.gameState !== 7) fail(`expected character select, got state ${st.gameState}`);

  await press("Enter"); // open keyboard for Lena
  await press("Enter"); // confirm default name
  for (let i = 0; i < 40; i++) {
    st = await state();
    if (st.gameState === 15) break;
    await page.waitForTimeout(80);
  }
  st = await state();
  if (st.gameState !== 15) fail(`expected chapter 1 world, got state ${st.gameState}`);
  if (st.chapterP !== 11) fail(`expected chapter 11, got ${st.chapterP}`);

  // Advance intro dialog. The old poll bug reopened EN:209 "Thanks for Playing!".
  let sawStoryLine = false;
  for (let i = 0; i < 80; i++) {
    st = await state();
    if (st.dialogText.includes("Thanks for Playing")) {
      fail(`chapter 1 dialog reopened the wrong string: ${st.dialogText}`);
    }
    if (st.dialogMode === 1 && st.dialogText.trim()) sawStoryLine = true;
    if (st.gameState === 15 && st.dialogMode === 0 && !st.scriptRunning && !st.cutscene && sawStoryLine) break;
    await press("Enter", 140);
  }
  st = await state();
  if (!sawStoryLine) fail("chapter 1 never showed a dialog line");
  if (st.player && st.mapW > 0 && (st.player.x < 0 || st.player.y < 0 || st.player.x >= st.mapW || st.player.y >= st.mapH)) {
    fail(`player spawned off-map at ${st.player.x},${st.player.y} map ${st.mapW}x${st.mapH}`);
  }

  // Backpack carousel f.r (c.java:1409-1483): E enters focus, E/Q cycle the
  // wheel (85*dt>>10 slide), A uses b[0] (item 0 = MAP -> state 21), B exits
  // focus / closes the map, and canvas taps hit the f.a() button / f.c() panel.
  await page.evaluate(() => {
    const bp = window.gc.world.backpack;
    bp.reset();
    bp.addItem(0);
    bp.addItem(4);
    bp.cursor = 0;
    bp.rebuildWheel();
    bp.exitFocus();
  });
  let cst = await state();
  if (!cst.bp || cst.bp.count !== 2 || cst.bp.focused || cst.bp.selected !== 0) {
    fail(`carousel setup wrong: ${JSON.stringify(cst.bp)}`);
  }
  await press("e", 250);
  cst = await waitForState((x) => x.bp?.focused && x.gameState === 15, "carousel did not enter focus with E (R)");
  await press("e", 200);
  cst = await waitForState(
    (x) => x.bp?.focused && !x.bp.rotating && x.bp.selected === 4,
    "carousel did not cycle right to the sprint item",
  );
  await press("q", 200);
  cst = await waitForState(
    (x) => x.bp?.focused && !x.bp.rotating && x.bp.selected === 0,
    "carousel did not cycle left back to MAP",
  );
  await press("Enter", 400);
  cst = await waitForState((x) => x.gameState === 21, "using MAP item 0 did not open state 21");
  if (cst.bp?.focused) fail("carousel focus was not cleared after using MAP");
  await press("x", 300);
  cst = await waitForState((x) => x.gameState === 15, "B did not close MAP back to state 15");
  const box = await page.locator("#screen").boundingBox();
  if (!box) fail("canvas bounding box not found for backpack tap test");
  await page.mouse.click(box.x + (16 / 400) * box.width, box.y + (220 / 240) * box.height);
  cst = await waitForState((x) => x.bp?.focused, "canvas tap on backpack button did not enter focus");
  await page.mouse.click(box.x + (200 / 400) * box.width, box.y + (189 / 240) * box.height);
  cst = await waitForState((x) => x.gameState === 21, "tapping carousel panel did not open MAP");
  await press("x", 300);
  cst = await waitForState((x) => x.gameState === 15, "B did not close MAP after panel tap");

  // Launch each minigame from the live controller and confirm it stays up without console errors.
  for (let mg = 0; mg < 7; mg++) {
    await page.evaluate((id) => window.gc.startMinigame(id, { quickPlay: true, returnState: 15 }), mg);
    await page.waitForTimeout(350);
    st = await state();
    if (st.gameState !== 30) fail(`minigame ${mg} did not start`);
    await page.evaluate(() => window.gc.finishMinigame({ won: false, score: 0, rewardXp: 0, quickPlay: true }));
    await page.waitForTimeout(200);
  }

  if (errors.length) fail(`console errors:\n${errors.join("\n")}`);
  console.log("smoke ok");
} finally {
  await browser.close();
  if (server) server.kill();
}
