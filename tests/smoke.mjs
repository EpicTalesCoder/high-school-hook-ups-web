import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import {
  FL_BUILDING_TILES,
  FL_BUILDING_SPRITE,
  FL_DOOR_SPAWN,
  CAMPUS_GATE_GUARD,
  OUTSIDE_GATE_PROPS,
} from "../js/world.js";
import { CUSTOM_BGM_CHINESE_CLASSROOM } from "../js/audio.js";
import { ForeignLanguageQuiz, CHINESE_QUESTIONS } from "../js/chinese_class.js";

function assertChineseQuizEdgeCases() {
  const empty = new ForeignLanguageQuiz({ questions: [] });
  const emptyGc = { save: {}, setSubState() {}, world: {}, audio: {} };
  if (empty.start(emptyGc) || empty.isActive()) {
    throw new Error("empty language course should not start a stuck quiz");
  }

  const timed = new ForeignLanguageQuiz({ questions: CHINESE_QUESTIONS });
  const timedGc = {
    input: { aP: true },
    save: {},
    setSubState() {},
    world: { getRoomBgmTrack: () => -1 },
    audio: { play() {} },
  };
  if (!timed.start(timedGc)) throw new Error("valid language course did not start");
  timed.phase = "quiz";
  timed.update(timedGc, 60_000);
  if (timed.phase !== "done" || timed.score !== 0) {
    throw new Error(`quiz accepted an answer after timeout: phase=${timed.phase} score=${timed.score}`);
  }

  let xpAwarded = 0;
  const noXp = new ForeignLanguageQuiz({
    questions: CHINESE_QUESTIONS,
    xpPerCorrect: 0,
  });
  noXp.questions = CHINESE_QUESTIONS;
  noXp.score = 1;
  noXp._finish({
    save: {},
    audio: { play() {} },
    saveGame() {},
    showToast() {},
    world: { reputation: { addXp: (amount) => { xpAwarded += amount; } } },
  });
  if (xpAwarded !== 0) throw new Error(`xpPerCorrect=0 awarded ${xpAwarded} XP`);
}

assertChineseQuizEdgeCases();

const PORT = Number(process.env.SMOKE_PORT || 8765);
const BASE = `http://127.0.0.1:${PORT}/`;
const artifactDir = process.env.SMOKE_ARTIFACT_DIR || `/tmp/high-school-hook-ups-smoke-${process.pid}`;
await import("node:fs/promises").then(({ mkdir }) => mkdir(artifactDir, { recursive: true }));
const screenshotPath = (name) => `${artifactDir}/${name}`;
if (!process.env.SMOKE_ARTIFACT_DIR && artifactDir.startsWith("docs/audit")) {
  throw new Error("Default smoke artifact directory must not write into tracked docs/audit");
}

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
  return page.evaluate((cnBgmId) => {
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
      cn: gc?.chineseClass ? {
        active: gc.chineseClass.isActive(),
        phase: gc.chineseClass.phase,
        score: gc.chineseClass.score,
        qIndex: gc.chineseClass.qIndex,
        correct: gc.chineseClass.getCorrectIndex?.() ?? -1,
        progress: gc.save?.chineseProgress || null,
        xpTarget: gc.world?.reputation?.xpTarget ?? 0,
      } : null,
      inChineseClass: !!gc?.world?.isInChineseClassroom?.(),
      audio: gc?.audio ? {
        enabled: gc.audio.isEnabled(),
        bgmTrack: gc.audio.bgmTrack,
        bgmLoop: gc.audio.bgmLoop,
        hasBgmSource: !!gc.audio.bgmSource,
        bgmGain: gc.audio.bgmGainNode ? gc.audio.bgmGainNode.gain.value : 1,
        cnBufferDur: gc.audio.getTrackBuffer?.(cnBgmId)?.duration ?? 0,
        cnBufferCh: gc.audio.getTrackBuffer?.(cnBgmId)?.numberOfChannels ?? 0,
      } : null,
    };
  }, CUSTOM_BGM_CHINESE_CLASSROOM);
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

  // Decode every shipped track in Chromium and verify the selected format/gain.
  const trackChecks = await page.evaluate(async () => {
    const audio = window.gc.audio;
    const upgraded = new Set([0, 1, 2, 3, 4, 8, 14, 15, 16]);
    const minDurations = new Map([[1, 10], [14, 18], [15, 14], [16, 18]]);
    const tracks = [];
    for (let id = 0; id < 17; id++) {
      const buffer = await audio._loadBuffer(id);
      tracks.push({
        id,
        ok: !!buffer && buffer.duration > 0 && buffer.numberOfChannels >= 1,
        duration: buffer?.duration ?? 0,
        channels: buffer?.numberOfChannels ?? 0,
        url: audio.getLoadedUrl(id),
        gain: audio.loadedGains[id],
        upgraded: upgraded.has(id),
        minDuration: minDurations.get(id) ?? 40,
      });
    }
    return tracks;
  });
  for (const track of trackChecks) {
    if (!track.ok) fail(`track ${track.id} did not decode to a valid Web Audio buffer: ${JSON.stringify(track)}`);
    if (track.upgraded) {
      if (!track.url?.endsWith(`track_${String(track.id).padStart(2, "0")}.mp3`)) {
        fail(`upgraded track ${track.id} did not load its MP3: ${JSON.stringify(track)}`);
      }
      if (track.channels !== 2 || track.duration <= track.minDuration || Math.abs(track.gain - 0.42) > 0.001) {
        fail(`upgraded track ${track.id} metadata/gain mismatch: ${JSON.stringify(track)}`);
      }
    } else if (!track.url?.endsWith(`track_${String(track.id).padStart(2, "0")}.wav`) || track.gain !== 1) {
      fail(`fallback track ${track.id} did not retain WAV/gain 1: ${JSON.stringify(track)}`);
    }
  }

  // Sound OFF stops BGM; Sound ON permits playback, and duplicate pending play
  // requests for the same looping track must create only one live source.
  const bgmRace = await page.evaluate(async () => {
    const audio = window.gc.audio;
    audio.setEnabled(false);
    const stoppedWhenDisabled = !audio.bgmSource && audio.bgmTrack === -1;
    audio.setEnabled(true);
    const ctx = audio.ctx;
    const targetBuffer = audio.getTrackBuffer(2);
    let starts = 0;
    let live = 0;
    let maxLive = 0;
    const createBufferSource = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = () => {
      const source = createBufferSource();
      const start = source.start.bind(source);
      source.start = (...args) => {
        if (source.buffer === targetBuffer && source.loop) {
          starts++;
          live++;
          maxLive = Math.max(maxLive, live);
          const ended = source.onended;
          source.onended = (event) => {
            live--;
            ended?.call(source, event);
          };
        }
        return start(...args);
      };
      return source;
    };
    audio.play(2, true);
    audio.play(2, true);
    await new Promise((resolve) => setTimeout(resolve, 250));
    ctx.createBufferSource = createBufferSource;
    const result = { stoppedWhenDisabled, enabledAfterToggle: audio.isEnabled(), starts, live, maxLive };
    audio.stopBgm();
    return result;
  });
  if (!bgmRace.stoppedWhenDisabled || !bgmRace.enabledAfterToggle || bgmRace.starts !== 1 || bgmRace.maxLive > 1) {
    fail(`BGM duplicate-start/toggle check failed: ${JSON.stringify(bgmRace)}`);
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

  // --- Custom feature: Toà Ngoại Ngữ (inside campus west courtyard) + Outside main arch gate ---
  await page.evaluate(({ spawnX, spawnY }) => {
    window.gc.save.chineseProgress = { bestScore: 0, stars: 0, plays: 0 };
    window.gc.loadChapterRoom(11, 5, { spawnX, spawnY, skipEntryController: true });
  }, { spawnX: FL_DOOR_SPAWN.x, spawnY: FL_DOOR_SPAWN.y });
  await page.waitForTimeout(400);
  await page.waitForFunction(() => {
    const s = window.gc?.sprites;
    return ["gateGuard", "flBuilding", "busStop", "foodStall1", "foodStall2"]
      .every((k) => s?.[k]?.complete && s[k].naturalWidth > 0);
  }, { timeout: 15000 });
  st = await state();
  if (st.roomQ !== 5) fail(`chinese flow: expected campus room 5, got ${st.roomQ}`);

  // Instrument ctx.drawImage to verify exact screen placement of custom Room 5 PNGs.
  await page.evaluate(() => {
    const w = window.gc.world;
    const ctx = document.querySelector("#screen").getContext("2d");
    const original = ctx.drawImage.bind(ctx);
    w._origDrawImage = ctx.drawImage;
    w._customDrawRecords = {};
    ctx.drawImage = (...args) => {
      const img = args[0];
      if (img?.src) {
        const match = img.src.match(/\/assets\/custom\/([^/?#]+\.png)$/);
        if (match) {
          w._customDrawRecords[match[1]] = { x: args[1], y: args[2], w: args[3], h: args[4] };
        }
      }
      return original(...args);
    };
  });

  // 1) Frame inside-campus FL building (camX = 168, camY = 690, player at FL_DOOR_SPAWN).
  await page.evaluate(({ spawnX, spawnY }) => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = spawnX << 8; pl.yQ8 = spawnY << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.camera.locked = true;
    w.camera.xQ8 = 168 << 8; w.camera.yQ8 = 690 << 8;
    w._customDrawRecords = {};
  }, { spawnX: FL_DOOR_SPAWN.x, spawnY: FL_DOOR_SPAWN.y });
  await page.waitForTimeout(250);
  const flDraw = await page.evaluate((spr) => ({
    rec: window.gc.world._customDrawRecords["fl-building.png"] || null,
    expectedX: spr.x - window.gc.world.camera.camX,
    expectedY: spr.y - window.gc.world.camera.camY,
    expectedW: spr.w,
    expectedH: spr.h,
  }), FL_BUILDING_SPRITE);
  if (!flDraw.rec || flDraw.rec.x !== flDraw.expectedX || flDraw.rec.y !== flDraw.expectedY ||
      flDraw.rec.x < 0 || flDraw.rec.y < 0 || flDraw.rec.x + flDraw.rec.w > 400 || flDraw.rec.y + flDraw.rec.h > 240 ||
      flDraw.rec.w !== flDraw.expectedW || flDraw.rec.h !== flDraw.expectedH) {
    fail(`FL building rendered wrong: ${JSON.stringify(flDraw)}`);
  }
  await page.screenshot({ path: screenshotPath("chinese_01_campus_building.png") });

  const flCollision = await page.evaluate((b) => {
    const w = window.gc.world, gc = window.gc;
    return {
      wallSolid: w._isSolidTile(20, 50, gc),
      doorWalkable: !w._isSolidTile(b.doorTx, b.doorTy, gc),
      oldStreet1Walkable: !w._isSolidTile(10, 76, gc),
      oldStreet2Walkable: !w._isSolidTile(24, 80, gc),
      westFenceSolid: w._isSolidTile(3, 71, gc),
      doorFound: !!w.triggerList.find((t) => t.id === 92001),
      flInsideCampus: b.y1 < 69,
    };
  }, FL_BUILDING_TILES);
  for (const [k, v] of Object.entries(flCollision)) {
    if (!v) fail(`FL campus constraint failed (${k}): ${JSON.stringify(flCollision)}`);
  }

  // 2) Frame outside main arch gate west (bus stop + guard, camX = 920, camY = 1040).
  await page.evaluate(() => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = 1184 << 8; pl.yQ8 = 1200 << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.camera.locked = true;
    w.camera.xQ8 = 920 << 8; w.camera.yQ8 = 1040 << 8;
    w._customDrawRecords = {};
  });
  await page.waitForTimeout(250);
  const westDraws = await page.evaluate(({ busProp, guardSpec }) => {
    const w = window.gc.world;
    const guard = w.campusGateGuard;
    return {
      guardMatchesSpec: guard?.x === guardSpec.x && guard?.y === guardSpec.y,
      guardLoadedFlag: !!w._guardImageLoaded,
      busStop: w._customDrawRecords["bus-stop.png"] || null,
      expectedBus: { x: busProp.x - w.camera.camX, y: busProp.y - w.camera.camY, w: busProp.w, h: busProp.h },
      gateGuard: w._customDrawRecords["gate-guard.png"] || null,
      expectedGuard: { x: guard.x - w.camera.camX, y: guard.y - w.camera.camY, w: guard.w, h: guard.h },
    };
  }, { busProp: OUTSIDE_GATE_PROPS.find((p) => p.id === "busStop"), guardSpec: CAMPUS_GATE_GUARD });
  if (!westDraws.guardMatchesSpec) fail(`campusGateGuard mismatch: ${JSON.stringify(westDraws)}`);
  for (const [label, got, exp] of [
    ["bus-stop.png", westDraws.busStop, westDraws.expectedBus],
    ["gate-guard.png", westDraws.gateGuard, westDraws.expectedGuard],
  ]) {
    if (!got || got.x !== exp.x || got.y !== exp.y || got.w !== exp.w || got.h !== exp.h ||
        got.x < 0 || got.y < 0 || got.x + got.w > 400 || got.y + got.h > 240) {
      fail(`${label} rendered wrong on west gate view: ${JSON.stringify({ got, exp })}`);
    }
  }
  if (!westDraws.guardLoadedFlag) fail("world._guardImageLoaded was not set when gate guard drew");
  await page.locator("#screen").screenshot({ path: screenshotPath("campus_gate_west.png") });

  // 3) Frame outside main arch gate east (food stalls 1 & 2, camX = 1140, camY = 1040).
  await page.evaluate(() => {
    const w = window.gc.world;
    w.camera.locked = true;
    w.camera.xQ8 = 1140 << 8; w.camera.yQ8 = 1040 << 8;
    w._customDrawRecords = {};
  });
  await page.waitForTimeout(250);
  const eastDraws = await page.evaluate((props) => {
    const w = window.gc.world;
    const stall1 = props.find((p) => p.id === "foodStall1");
    const stall2 = props.find((p) => p.id === "foodStall2");
    return {
      stall1: w._customDrawRecords["food-stall-1.png"] || null,
      expectedStall1: { x: stall1.x - w.camera.camX, y: stall1.y - w.camera.camY, w: stall1.w, h: stall1.h },
      stall2: w._customDrawRecords["food-stall-2.png"] || null,
      expectedStall2: { x: stall2.x - w.camera.camX, y: stall2.y - w.camera.camY, w: stall2.w, h: stall2.h },
    };
  }, OUTSIDE_GATE_PROPS);
  for (const [label, got, exp] of [
    ["food-stall-1.png", eastDraws.stall1, eastDraws.expectedStall1],
    ["food-stall-2.png", eastDraws.stall2, eastDraws.expectedStall2],
  ]) {
    if (!got || got.x !== exp.x || got.y !== exp.y || got.w !== exp.w || got.h !== exp.h ||
        got.x < 0 || got.y < 0 || got.x + got.w > 400 || got.y + got.h > 240) {
      fail(`${label} rendered wrong on east gate view: ${JSON.stringify({ got, exp })}`);
    }
  }
  await page.locator("#screen").screenshot({ path: screenshotPath("campus_gate_east.png") });

  await page.evaluate(() => {
    const w = window.gc.world;
    const ctx = document.querySelector("#screen").getContext("2d");
    if (w._origDrawImage) ctx.drawImage = w._origDrawImage;
    delete w._origDrawImage;
    w.camera.locked = false;
  });

  const gateWalk = await page.evaluate(() => {
    const w = window.gc.world, gc = window.gc;
    const g = w.campusGateGuard;
    const guardFeetTy = Math.floor((g.y + g.h - 1) / 16);
    const guardLeftTx = Math.floor(g.x / 16);
    const guardCenterTx = Math.floor((g.x + g.w / 2) / 16);
    return {
      mainArchWalkable: !w._isSolidTile(74, 71, gc),
      sidewalkBusWalkable: !w._isSolidTile(64, 75, gc),
      sidewalkArchWalkable: !w._isSolidTile(74, 75, gc),
      sidewalkStall1Walkable: !w._isSolidTile(88, 75, gc),
      sidewalkStall2Walkable: !w._isSolidTile(92, 75, gc),
      busStopSolid: w._isSolidTile(64, 74, gc),
      stall1Solid: w._isSolidTile(87, 74, gc),
      stall2Solid: w._isSolidTile(92, 74, gc),
      guardOutsideMainGate: g.x >= 68 * 16 && g.x <= 79 * 16 && guardFeetTy >= 73,
      guardStandWalkable: !w._isSolidTile(guardLeftTx, guardFeetTy, gc) && !w._isSolidTile(guardCenterTx, guardFeetTy, gc),
    };
  });
  for (const [k, v] of Object.entries(gateWalk)) {
    if (!v) fail(`outside-gate walkability/collision failed (${k}): ${JSON.stringify(gateWalk)}`);
  }

  // Step into the FL door trigger (360, 872) -> warp to Chinese classroom (roomQ 2).
  await page.evaluate(() => {
    const pl = window.gc.world.player;
    pl.xQ8 = 360 << 8; pl.yQ8 = 872 << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
  });
  st = await waitForState((x) => x.roomQ === 2, "FL door did not warp to room 2 classroom");
  await page.waitForTimeout(300);
  st = await state();
  if (!st.inChineseClass) fail(`expected player inside Chinese classroom, player=${JSON.stringify(st.player)} roomQ=${st.roomQ}`);
  // Verify custom instrumental Chinese classroom BGM fetches, decodes, and loops cleanly.
  st = await waitForState(
    (x) =>
      x.audio?.bgmTrack === CUSTOM_BGM_CHINESE_CLASSROOM &&
      x.audio?.bgmLoop &&
      x.audio?.hasBgmSource &&
      Math.abs((x.audio?.bgmGain ?? 0) - 0.4) < 0.01 &&
      x.audio?.cnBufferDur > 30 &&
      x.audio?.cnBufferCh === 2,
    "custom Chinese classroom BGM did not decode and start looping",
  );
  // Pause/resume and Sound OFF/ON toggle inside Chinese classroom must preserve custom BGM.
  await page.evaluate(() => {
    window.gc.transitionTo(12);
    window.gc.transitionTo(15);
  });
  st = await state();
  if (st.audio?.bgmTrack !== CUSTOM_BGM_CHINESE_CLASSROOM || !st.audio?.hasBgmSource) {
    fail(`pause/resume broke Chinese classroom BGM: ${JSON.stringify(st.audio)}`);
  }
  await page.click("#btnAudio");
  st = await waitForState((x) => x.audio && !x.audio.enabled && x.audio.bgmTrack === -1 && !x.audio.hasBgmSource, "Sound OFF did not stop Chinese classroom BGM");
  await page.click("#btnAudio");
  st = await waitForState(
    (x) => x.audio?.enabled && x.audio?.bgmTrack === CUSTOM_BGM_CHINESE_CLASSROOM && x.audio?.hasBgmSource,
    "Sound ON did not resume Chinese classroom BGM",
  );
  const teacherInfo = await page.evaluate(() => {
    const w = window.gc.world;
    const t = w.actorList.find((e) => e && e.customChineseTeacher);
    return t ? { id: t.id, hidden: t.hidden, spriteIdx: t.spriteIdx, portraitIdx: t.portraitIdx, c5: t.c[5], x: t.xQ8 >> 8, y: t.yQ8 >> 8 } : null;
  });
  if (!teacherInfo || teacherInfo.hidden || teacherInfo.spriteIdx < 0) {
    fail(`chinese teacher missing/invalid: ${JSON.stringify(teacherInfo)}`);
  }
  await page.screenshot({ path: screenshotPath("chinese_02_classroom.png") });
  // Dismiss any entry dialog, stand south of the teacher in the aisle, interact (A).
  for (let i = 0; i < 20; i++) {
    st = await state();
    if (st.dialogMode === 0 && !st.scriptRunning && !st.cutscene) break;
    await press("Enter", 140);
  }
  await page.evaluate((t) => {
    const pl = window.gc.world.player;
    pl.xQ8 = t.x << 8; pl.yQ8 = (t.y + 25) << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
  }, teacherInfo);
  await page.waitForTimeout(450);
  await press("Enter", 250);
  st = await waitForState((x) => x.cn?.active, "talking to Chinese teacher did not start the lesson");
  await page.locator("#screen").screenshot({ path: screenshotPath("chinese_03_lesson_intro.png") });
  // Advance to vocab page (page 2 of 3) inside native NPC dialog UI and capture.
  await press("Enter", 200);
  await page.locator("#screen").screenshot({ path: screenshotPath("chinese_03b_vocab_dialog.png") });
  // Advance past remaining 2 intro pages into native QuizMinigame UI.
  await press("Enter", 200);
  await press("Enter", 200);
  st = await waitForState((x) => x.cn?.phase === "quiz", "lesson did not reach quiz phase");
  await page.waitForTimeout(120);
  await page.locator("#screen").screenshot({ path: screenshotPath("chinese_04_quiz.png") });

  // Verify all 4 answer hitboxes fit strictly inside 400x240 without overlapping each other or footer.
  const quizLayout = await page.evaluate(() => {
    const c = window.gc.chineseClass;
    const rects = (c.optionRects || []).map((r) => ({ ...r }));
    const sprites = window.gc.sprites || {};
    return {
      rects,
      hasMg34: !!sprites.mg34,
      hasUi9: !!sprites.ui9,
      hasTouch36: !!sprites.touch36,
      hasTeacherPortrait: !!sprites.portrait?.(3),
      hasPlayerPortrait: !!sprites.portrait?.((window.gc.state.playerGender || 0) === 0 ? 7 : 0),
    };
  });
  if (!quizLayout.hasMg34 || !quizLayout.hasUi9 || !quizLayout.hasTouch36 || !quizLayout.hasTeacherPortrait || !quizLayout.hasPlayerPortrait) {
    fail(`native quiz/dialog sprites missing: ${JSON.stringify(quizLayout)}`);
  }
  if (quizLayout.rects.length !== 4) {
    fail(`expected 4 answer optionRects, got ${JSON.stringify(quizLayout.rects)}`);
  }
  for (let i = 0; i < quizLayout.rects.length; i++) {
    const r = quizLayout.rects[i];
    if (r.x < 0 || r.y < 0 || r.x + r.w > 400 || r.y + r.h > 212) {
      fail(`optionRect[${i}] out of safe bounds (footer clearance y<=212): ${JSON.stringify(r)}`);
    }
    if (i > 0 && r.y < quizLayout.rects[i - 1].y + quizLayout.rects[i - 1].h) {
      fail(`optionRect[${i}] overlaps previous option: ${JSON.stringify(quizLayout.rects)}`);
    }
  }

  const xpBefore = st.cn.xpTarget;
  for (let qi = 0; qi < 5; qi++) {
    const pick = await page.evaluate(() => {
      const c = window.gc.chineseClass;
      const idx = c.getCorrectIndex();
      return { idx, rect: c.optionRects?.[idx] || null };
    });
    if (pick.idx < 0 || !pick.rect) fail(`quiz question ${qi} has no valid correct option`);
    if (qi === 0) {
      // Verify mouse/touch click directly on the correct option hitbox.
      const cx = box.x + ((pick.rect.x + pick.rect.w / 2) / 400) * box.width;
      const cy = box.y + ((pick.rect.y + pick.rect.h / 2) / 240) * box.height;
      await page.mouse.click(cx, cy);
      await page.waitForTimeout(220);
      await page.locator("#screen").screenshot({ path: screenshotPath("chinese_04b_feedback.png") });
      await page.waitForTimeout(1050);
    } else {
      // Verify keyboard ArrowDown navigation to the correct option + Enter confirm.
      for (let step = 0; step < pick.idx; step++) await press("ArrowDown", 90);
      await press("Enter", 200);
      await page.waitForTimeout(1250); // feedback (1000ms) -> next question / done
    }
    st = await state();
  }
  st = await waitForState((x) => x.cn?.phase === "done", "lesson did not reach done phase");
  if (st.cn.score !== 5) fail(`expected perfect score 5, got ${st.cn.score}`);
  await page.waitForTimeout(120);
  await page.locator("#screen").screenshot({ path: screenshotPath("chinese_05_report.png") });
  await press("Enter", 350);
  st = await waitForState((x) => x.cn && !x.cn.active, "lesson did not close after results");
  st = await state();
  if (!st.cn.progress || st.cn.progress.bestScore !== 5 || st.cn.progress.stars !== 3 || st.cn.progress.plays < 1) {
    fail(`chineseProgress not saved correctly: ${JSON.stringify(st.cn.progress)}`);
  }
  if (!(st.cn.xpTarget > xpBefore)) fail(`lesson XP not awarded: before=${xpBefore} after=${st.cn.xpTarget}`);
  if (st.cn.active) fail("lesson restarted immediately after finishing (stale A press)");
  if (st.audio?.bgmTrack !== CUSTOM_BGM_CHINESE_CLASSROOM || !st.audio?.hasBgmSource) {
    fail(`Chinese lesson completion stopped classroom BGM: ${JSON.stringify(st.audio)}`);
  }
  // Exit classroom via south exit trigger -> back to campus door spawn.
  await page.evaluate(() => {
    const pl = window.gc.world.player;
    pl.xQ8 = 144 << 8; pl.yQ8 = 264 << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
  });
  st = await waitForState((x) => x.roomQ === 5, "classroom exit did not warp back to campus");
  await page.waitForTimeout(300);
  st = await state();
  if (!st.player || st.player.x !== FL_DOOR_SPAWN.x || st.player.y !== FL_DOOR_SPAWN.y) {
    fail(`exit spawn wrong: ${JSON.stringify(st.player)}`);
  }
  st = await waitForState(
    (x) => x.audio?.bgmTrack === 3 && x.audio?.bgmLoop && Math.abs((x.audio?.bgmGain ?? 1) - 0.42) < 0.001,
    "exiting Chinese classroom did not restore campus BGM (track 3)",
  );
  // Standard room 2 outside the Chinese classroom must keep original ROOM_BGM[2] (track 2).
  await page.evaluate(() => {
    window.gc.loadChapterRoom(11, 2, { spawnX: 535, spawnY: 215, skipEntryController: true });
  });
  st = await waitForState(
    (x) => x.roomQ === 2 && !x.inChineseClass && x.audio?.bgmTrack === 2 && x.audio?.bgmLoop && Math.abs((x.audio?.bgmGain ?? 1) - 0.42) < 0.001,
    "standard room 2 outside Chinese classroom did not play original track 2",
  );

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
  console.log("smoke artifacts:", artifactDir);
  console.log("smoke ok");
} finally {
  await browser.close();
  if (server) server.kill();
}
