import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import {
  FL_BUILDING_TILES,
  FL_BUILDING_SPRITE,
  FL_DOOR_SPAWN,
  CN_CLASS_SPAWN,
  CN_CLASS_BOARD,
  CAMPUS_GATE_GUARD,
  OUTSIDE_GATE_PROPS,
  CAMPUS_SIGNS,
  SaveManager,
  SAVE_STORAGE_KEY,
  SAVE_RECOVERY_STORAGE_KEY,
} from "../js/world.js";
import { formatPlayTime, shouldCountPlayTime } from "../js/playtime.js";
import { CUSTOM_BGM_CHINESE_CLASSROOM } from "../js/audio.js";
import { ForeignLanguageQuiz, CHINESE_QUESTIONS } from "../js/chinese_class.js";
import { versionedAssetUrl } from "../js/asset_url.js";

function assertCacheUrlVersioning() {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const baseURI = "https://example.test/game/";
  const setEntrySrc = (src) => {
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        baseURI,
        querySelector: () => ({ getAttribute: () => src }),
      },
    });
  };
  try {
    setEntrySrc("js/main.js?v=release%201");
    const relative = new URL(versionedAssetUrl("assets/bin/pack.bin?lang=en#part"), baseURI);
    const absolute = new URL(versionedAssetUrl("https://cdn.example.test/a.png?x=1&v=old#view"));
    if (relative.searchParams.get("v") !== "release 1" || relative.searchParams.get("lang") !== "en" || relative.hash !== "#part") {
      throw new Error(`relative asset URL did not preserve query/hash or encode the deploy version: ${relative}`);
    }
    if (absolute.searchParams.get("v") !== "release 1" || absolute.searchParams.get("x") !== "1" || absolute.hash !== "#view") {
      throw new Error(`absolute asset URL did not replace its prior version safely: ${absolute}`);
    }

    const sourceUrl = "assets/bin/manifest.json?mode=source#manifest";
    setEntrySrc("js/main.js?v=__BUILD_VERSION__");
    if (versionedAssetUrl(sourceUrl) !== sourceUrl) {
      throw new Error("source checkout should not append the unresolved build placeholder to runtime assets");
    }
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else delete globalThis.document;
  }
}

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

function assertPlayTimePersistence() {
  const counted = (gameState, subState = 0, minigamePaused = false, hidden = false) =>
    shouldCountPlayTime({ gameState, subState, minigamePaused, hidden });
  if (!counted(15) || !counted(30) || counted(12) || counted(15, 27) || counted(30, 0, true) || counted(15, 0, false, true)) {
    throw new Error("playtime counted a menu, paused minigame, credits, or hidden tab");
  }
  if (counted(30, 21, true)) throw new Error("playtime counted a paused arcade minigame");
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
    },
  });
  try {
    const defaults = SaveManager.load();
    if (defaults.playTimeMs !== 0) throw new Error(`default playtime should be 0, got ${defaults.playTimeMs}`);
    values.set(SAVE_STORAGE_KEY, "");
    const blankDefaults = SaveManager.load();
    if (blankDefaults.version !== defaults.version || values.get(SAVE_RECOVERY_STORAGE_KEY) !== "") {
      throw new Error("empty malformed save was not preserved before loading defaults");
    }
    values.delete(SAVE_RECOVERY_STORAGE_KEY);
    const corruptSave = '{"version":21,"playerName":';
    values.set(SAVE_STORAGE_KEY, corruptSave);
    const recoveredDefaults = SaveManager.load();
    if (recoveredDefaults.version !== defaults.version || recoveredDefaults.playTimeMs !== 0 ||
        values.get(SAVE_RECOVERY_STORAGE_KEY) !== corruptSave) {
      throw new Error("malformed save was not preserved byte-for-byte before loading defaults");
    }
    values.set(SAVE_STORAGE_KEY, '{"version":21,"playerName":"later corrupt payload"');
    SaveManager.load();
    if (values.get(SAVE_RECOVERY_STORAGE_KEY) !== corruptSave) {
      throw new Error("later malformed save overwrote the first recovery copy");
    }
    values.set(SAVE_STORAGE_KEY, "");
    const laterBlankDefaults = SaveManager.load();
    if (laterBlankDefaults.version !== defaults.version || values.get(SAVE_RECOVERY_STORAGE_KEY) !== corruptSave) {
      throw new Error("empty save should load defaults without overwriting the first recovery copy");
    }
    values.delete(SAVE_STORAGE_KEY);
    const tracked = { ...defaults, playTimeMs: 3_661_000 };
    if (!SaveManager.persistPlayTime(tracked) || SaveManager.load().playTimeMs !== 3_661_000) {
      throw new Error("playtime did not persist to local save");
    }
    if (!SaveManager.persist({ ...tracked, soundOn: false }, false) || SaveManager.load().playTimeMs !== 3_661_000) {
      throw new Error("options-only save discarded playtime");
    }
    const reset = SaveManager.reset(SaveManager.load());
    if (reset.playTimeMs !== 3_661_000) throw new Error("new-game reset discarded lifetime playtime");
    if (formatPlayTime(0) !== "PLAYED 0H 00M" || formatPlayTime(3_661_000) !== "PLAYED 1H 01M") {
      throw new Error(`playtime display formatting wrong: ${formatPlayTime(3_661_000)}`);
    }
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else delete globalThis.localStorage;
  }
}

assertCacheUrlVersioning();
assertChineseQuizEdgeCases();
assertPlayTimePersistence();

const PORT = Number(process.env.SMOKE_PORT || 8765);
const BASE = `http://127.0.0.1:${PORT}/`;
const siteRoot = process.env.SMOKE_ROOT || new URL("..", import.meta.url).pathname;
const expectDeployVersion = process.env.SMOKE_EXPECT_DEPLOY_VERSION === "1";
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
    cwd: siteRoot,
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
const assetRequests = [];
const assetResponses = [];
const failedAssetRequests = [];
const pendingAssetRequests = new Map();
let assetRequestGeneration = 0;
const isSiteAsset = (url) => url.origin === BASE.slice(0, -1) &&
  (url.pathname === "/style.css" || url.pathname.startsWith("/js/") || url.pathname.startsWith("/assets/"));
page.on("request", (request) => {
  const url = new URL(request.url());
  if (isSiteAsset(url)) {
    assetRequests.push(url);
    pendingAssetRequests.set(request, { url, generation: ++assetRequestGeneration });
  }
});
page.on("response", (response) => {
  const url = new URL(response.url());
  if (isSiteAsset(url)) assetResponses.push({ url, status: response.status() });
});
page.on("requestfinished", (request) => {
  pendingAssetRequests.delete(request);
});
page.on("requestfailed", (request) => {
  const url = new URL(request.url());
  if (isSiteAsset(url)) {
    failedAssetRequests.push(`${url}: ${request.failure()?.errorText || "request failed"}`);
    pendingAssetRequests.delete(request);
  }
});

function getFailedAssetResponseDetails(responses = assetResponses) {
  return responses
    .filter(({ status }) => status < 200 || status >= 400)
    .map(({ url, status }) => `${status} ${url}`);
}

async function assertDelayedAssetResponsesRejectedByDrain() {
  const probes = [
    { path: "/assets/__smoke_probe__/late-404.png", status: 404 },
    { path: "/assets/__smoke_probe__/late-503.png", status: 503 },
  ].map((probe) => ({ ...probe, url: new URL(probe.path, BASE) }));
  const probePaths = new Set(probes.map(({ path }) => path));
  const responseStart = assetResponses.length;
  const originalWaitForTimeout = page.waitForTimeout.bind(page);
  let delayedRequestsStarted = false;
  let delayedFetchResults = [];
  let drainError = "";
  try {
    for (const probe of probes) {
      await page.route(probe.url.toString(), async (route) => {
        await delay(75);
        await route.fulfill({ status: probe.status, contentType: "image/png", body: "probe" });
      });
    }

    // Start requests only after the drain's full 500 ms stability wait has completed.
    page.waitForTimeout = async (...args) => {
      const result = await originalWaitForTimeout(...args);
      if (!delayedRequestsStarted && args[0] === 500) {
        delayedRequestsStarted = true;
        delayedFetchResults = await page.evaluate(async (urls) => Promise.all(urls.map(async (url) => {
          try {
            const response = await fetch(url, { cache: "no-store" });
            await response.text();
            return { url, status: response.status };
          } catch (error) {
            return { url, error: String(error?.message || error) };
          }
        })), probes.map(({ url }) => url.toString()));
      }
      return result;
    };

    try {
      await drainSiteAssetRequests();
    } catch (error) {
      drainError = String(error?.message || error);
    }

    const probeResponses = assetResponses.slice(responseStart).filter(({ url }) => probePaths.has(url.pathname));
    if (
      !delayedRequestsStarted || delayedFetchResults.length !== probes.length ||
      delayedFetchResults.some(({ status }) => !probes.some((probe) => probe.status === status)) ||
      probeResponses.length !== probes.length ||
      probes.some(({ path, status }) => !probeResponses.some((response) => response.status === status && response.url.pathname === path)) ||
      !drainError.includes("asset responses failed during smoke:") ||
      probes.some(({ path, status }) => !drainError.includes(`${status} ${new URL(path, BASE)}`))
    ) {
      fail(`late asset response was not rejected by final drain: ${JSON.stringify({ delayedRequestsStarted, delayedFetchResults, probeResponses, drainError })}`);
    }
  } finally {
    page.waitForTimeout = originalWaitForTimeout;
    for (let i = assetResponses.length - 1; i >= 0; i--) {
      if (probePaths.has(assetResponses[i].url.pathname)) assetResponses.splice(i, 1);
    }
    for (let i = assetRequests.length - 1; i >= 0; i--) {
      if (probePaths.has(assetRequests[i].pathname)) assetRequests.splice(i, 1);
    }
    for (const [request, { url }] of pendingAssetRequests) {
      if (probePaths.has(url.pathname)) pendingAssetRequests.delete(request);
    }
    for (let i = failedAssetRequests.length - 1; i >= 0; i--) {
      if (probes.some(({ path }) => failedAssetRequests[i].includes(path))) failedAssetRequests.splice(i, 1);
    }
    await Promise.all(probes.map(({ url }) => page.unroute(url.toString()).catch(() => {})));
  }
}

async function drainSiteAssetRequests() {
  let drained = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
    const generationAfterIdle = assetRequestGeneration;
    await page.waitForTimeout(500);
    if (pendingAssetRequests.size === 0 && generationAfterIdle === assetRequestGeneration) {
      drained = true;
      break;
    }
  }
  if (!drained) {
    const pendingUrls = [...pendingAssetRequests.values()].map(({ url }) => String(url));
    fail(`site asset requests did not reach terminal states: ${JSON.stringify(pendingUrls)}`);
  }
  if (failedAssetRequests.length) {
    fail(`asset requests failed during smoke: ${failedAssetRequests.join("\n")}`);
  }
  const failedAssetResponses = getFailedAssetResponseDetails();
  if (failedAssetResponses.length) {
    fail(`asset responses failed during smoke: ${failedAssetResponses.join("\n")}`);
  }
}
page.on("console", (msg) => {
  if (msg.type() === "error" && !msg.location().url.includes("/assets/__smoke_probe__/")) errors.push(msg.text());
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
      playTimeMs: gc?.save?.playTimeMs ?? 0,
      chapterP: gc?.state?.chapterP,
      roomQ: gc?.state?.roomQ,
      playerName: gc?.state?.playerName,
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
      save: gc?.save ? {
        hasSavedGame: gc.save.hasSavedGame,
        gender: gc.save.gender,
        playerName: gc.save.playerName,
        minigamesMask: gc.save.minigamesMask,
        achievementsMask: gc.save.achievementsMask,
        playTimeMs: gc.save.playTimeMs,
        chineseProgress: gc.save.chineseProgress,
      } : null,
      storyO: gc?.state?.storyO,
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
  const statusPage = await browser.newPage();
  let releaseManifest;
  let releaseRemainingPacks;
  const manifestGate = new Promise((resolve) => { releaseManifest = resolve; });
  const packGate = new Promise((resolve) => { releaseRemainingPacks = resolve; });
  await statusPage.route((url) => url.pathname === "/assets/bin/manifest.json", async (route) => {
    await manifestGate;
    await route.continue();
  });
  await statusPage.route((url) => /^\/assets\/bin\/pack_.*\.bin$/.test(url.pathname) &&
    !url.pathname.endsWith("pack_01.bin"), async (route) => {
    await packGate;
    await route.continue();
  });
  await statusPage.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const banner = document.getElementById("loadingBanner");
      if (banner && banner.textContent.startsWith("Loading binary packs")) {
        window.__initialLoadingStatus = {
          role: banner.getAttribute("role"),
          live: banner.getAttribute("aria-live"),
          atomic: banner.getAttribute("aria-atomic"),
          text: banner.textContent,
          visible: getComputedStyle(banner).display !== "none",
        };
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await statusPage.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
  await statusPage.waitForFunction(() => window.__initialLoadingStatus, { timeout: 5000 });
  const initialLoadingStatus = await statusPage.evaluate(() => window.__initialLoadingStatus);
  if (initialLoadingStatus.role !== "status" || initialLoadingStatus.live !== "polite" ||
      initialLoadingStatus.atomic !== "true" || !initialLoadingStatus.visible ||
      !initialLoadingStatus.text.startsWith("Loading binary packs")) {
    fail(`loading status semantics wrong at startup: ${JSON.stringify(initialLoadingStatus)}`);
  }

  releaseManifest();
  await statusPage.waitForFunction(() => {
    const banner = document.getElementById("loadingBanner");
    return banner?.textContent.startsWith("Loading assets (") && getComputedStyle(banner).display !== "none";
  }, { timeout: 30000 });
  const progressStatus = await statusPage.locator("#loadingBanner").evaluate((banner) => ({
    role: banner.getAttribute("role"),
    live: banner.getAttribute("aria-live"),
    text: banner.textContent,
  }));
  if (progressStatus.role !== "status" || progressStatus.live !== "polite" ||
      !/^Loading assets \(\d+\/\d+\)\.\.\.$/.test(progressStatus.text)) {
    fail(`loading progress status wrong: ${JSON.stringify(progressStatus)}`);
  }
  releaseRemainingPacks();
  await statusPage.waitForFunction(() => {
    const banner = document.getElementById("loadingBanner");
    return banner?.textContent === "Game ready." && banner.classList.contains("sr-only") &&
      getComputedStyle(banner).display !== "none" && getComputedStyle(banner).width === "1px";
  }, { timeout: 30000 });
  await statusPage.close();

  const failurePage = await browser.newPage();
  await failurePage.route((url) => url.pathname === "/assets/bin/manifest.json", (route) =>
    route.fulfill({ status: 503, contentType: "text/plain", body: "Unavailable" })
  );
  await failurePage.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
  await failurePage.waitForFunction(() => {
    const banner = document.getElementById("loadingBanner");
    return banner?.textContent.startsWith("Failed to load game assets:") &&
      banner.getAttribute("role") === "status" &&
      banner.getAttribute("aria-live") === "polite" &&
      getComputedStyle(banner).display !== "none";
  }, { timeout: 30000 });
  await failurePage.close();

  await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
  await assertDelayedAssetResponsesRejectedByDrain();
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => window.gc && window.gc.sprites, { timeout: 30000 });

  const entryVersionChecks = await page.evaluate(() => {
    const entry = document.querySelector('script[data-huhs-entry="main"]');
    const stylesheet = document.querySelector('link[rel="stylesheet"]');
    const entryVersion = new URL(entry.src).searchParams.get("v");
    const stylesheetVersion = new URL(stylesheet.href).searchParams.get("v");
    return {
      entryVersion,
      stylesheetVersion,
      sameEntryVersion: !!entryVersion && entryVersion === stylesheetVersion,
      placeholderFree: !document.documentElement.outerHTML.includes("__BUILD_VERSION__"),
    };
  });
  const networkVersions = assetRequests.map((url) => url.searchParams.get("v"));
  const networkVersionChecks = {
    requestCount: networkVersions.length,
    missingVersion: networkVersions.filter((version) => !version).length,
    versions: [...new Set(networkVersions)],
  };
  const sourceCheckoutVersion = entryVersionChecks.entryVersion === "__BUILD_VERSION__";
  const sourceNetworkVersionsOk = sourceCheckoutVersion && networkVersions.every((version) =>
    version === null || version === "__BUILD_VERSION__"
  );
  const deployedNetworkVersionsOk = !sourceCheckoutVersion &&
    networkVersionChecks.missingVersion === 0 &&
    networkVersionChecks.versions.length === 1 &&
    networkVersionChecks.versions[0] === entryVersionChecks.entryVersion;
  const failedAssetResponses = assetResponses.filter(({ status }) => status < 200 || status >= 400);
  const failedAssetResponseDetails = failedAssetResponses.map(({ url, status }) => `${status} ${url}`);
  const responsePaths = new Set(assetResponses.map(({ url }) => url.pathname));
  const customImagePaths = [
    "/assets/custom/gate-guard.png",
    "/assets/custom/fl-building.png",
    "/assets/custom/bus-stop.png",
    "/assets/custom/food-stall-1.png",
    "/assets/custom/food-stall-2.png",
    "/assets/custom/campus-sign.png",
    "/assets/custom/cn-classroom-board.png",
  ];
  const missingCustomImages = customImagePaths.filter((path) => !responsePaths.has(path));
  const manifestText = await (await fetch(new URL("assets/bin/manifest.json", BASE))).text();
  const manifest = JSON.parse(manifestText);
  const manifestLookupChecks = {
    version: manifest.version,
    includesEnemyFontPack: manifest.packs?.["/7"]?.includes("assets/bin/pack_7.bin") ?? false,
    includesSplitPackParts: manifest.packs?.["/7"]?.filter((key) => key.startsWith("assets/bin/pack_7_")).length === 2,
    imageLookupKey: manifest.images?.img_04_0,
    packKeysCanonical: Object.values(manifest.packs || {}).flat().every((key) => !key.includes("?")),
    imageKeysCanonical: Object.values(manifest.images || {}).every((key) => !key.includes("?")),
    fileKeysCanonical: (manifest.files || []).every((key) => !key.includes("?")),
  };
  if (
    !entryVersionChecks.sameEntryVersion ||
    (!sourceCheckoutVersion && !entryVersionChecks.placeholderFree) ||
    (expectDeployVersion && sourceCheckoutVersion) ||
    networkVersionChecks.requestCount === 0 ||
    (!sourceNetworkVersionsOk && !deployedNetworkVersionsOk) ||
    failedAssetResponseDetails.length > 0 ||
    missingCustomImages.length > 0 ||
    manifestLookupChecks.version !== 1 ||
    !manifestLookupChecks.includesEnemyFontPack ||
    !manifestLookupChecks.includesSplitPackParts ||
    manifestLookupChecks.imageLookupKey !== "assets/bin/img_04_0.bin" ||
    !manifestLookupChecks.packKeysCanonical ||
    !manifestLookupChecks.imageKeysCanonical ||
    !manifestLookupChecks.fileKeysCanonical
  ) {
    fail(`entry/network cache version wrong: ${JSON.stringify({ entryVersionChecks, networkVersionChecks, failedAssetResponseDetails, failedAssetRequests, missingCustomImages, manifestLookupChecks })}`);
  }

  const canvasTouchChecks = await page.evaluate(() => {
    const canvas = document.getElementById("screen");
    const touchAction = getComputedStyle(canvas).touchAction;
    const initialDown = window.gc.input.pointerDown;
    const pointerDown = new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: 200,
      clientY: 120,
      isPrimary: true,
      pointerId: 1,
      pointerType: "touch",
    });
    canvas.dispatchEvent(pointerDown);
    const tapStarted = window.gc.input.pointerDown === 1;
    window.dispatchEvent(new PointerEvent("pointercancel", {
      bubbles: true,
      cancelable: true,
      isPrimary: true,
      pointerId: 1,
      pointerType: "touch",
    }));
    return {
      touchAction,
      initialDown,
      tapStarted,
      releasedAfterCancel: window.gc.input.pointerDown === 0,
    };
  });
  if (
    canvasTouchChecks.touchAction !== "manipulation" ||
    canvasTouchChecks.initialDown !== 0 ||
    !canvasTouchChecks.tapStarted ||
    !canvasTouchChecks.releasedAfterCancel
  ) {
    fail(`canvas touch handling wrong: ${JSON.stringify(canvasTouchChecks)}`);
  }

  await page.evaluate(() => window.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, code: "ArrowUp", key: "ArrowUp" }),
  ));
  await page.waitForFunction(() => window.gc.input.up === 1, { timeout: 2000 });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForFunction(() => window.gc.input.up === 0, { timeout: 2000 });

  const mobileButtonPointerChecks = [];
  for (const check of [
    { selector: '[data-key="ArrowUp"]', code: "ArrowUp", releaseType: "pointercancel", heldProperty: "up" },
    { selector: '[data-key="Enter"]', code: "Enter", releaseType: "pointerleave", heldProperty: "a" },
  ]) {
    await page.locator(check.selector).dispatchEvent("pointerdown", {
      pointerId: 2,
      pointerType: "touch",
      isPrimary: true,
    });
    await page.waitForFunction((property) => window.gc.input[property] === 1, check.heldProperty, { timeout: 2000 });
    await page.locator(check.selector).dispatchEvent(check.releaseType, {
      pointerId: 2,
      pointerType: "touch",
      isPrimary: true,
    });
    await page.waitForFunction((property) => window.gc.input[property] === 0, check.heldProperty, { timeout: 2000 });
    mobileButtonPointerChecks.push({ code: check.code, releaseType: check.releaseType, released: true });
  }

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

  // Playtime advances in the world and freezes in the pause menu.
  const playtimeBefore = st.playTimeMs;
  await page.waitForTimeout(240);
  let playtimeState = await state();
  if (playtimeState.playTimeMs <= playtimeBefore) {
    fail(`playtime did not advance in world: before=${playtimeBefore}, after=${playtimeState.playTimeMs}`);
  }
  await press("p", 240);
  playtimeState = await waitForState((x) => x.gameState === 12, "P did not open Pause for playtime check");
  const pausedPlaytimeMs = playtimeState.playTimeMs;
  await page.waitForTimeout(280);
  playtimeState = await state();
  if (playtimeState.playTimeMs !== pausedPlaytimeMs) {
    fail(`playtime advanced while paused: before=${pausedPlaytimeMs}, after=${playtimeState.playTimeMs}`);
  }
  await page.locator("#screen").screenshot({ path: screenshotPath("playtime_pause.png") });
  await page.evaluate(() => window.gc.transitionTo(15));
  await waitForState((x) => x.gameState === 15, "Could not resume world after playtime check");

  // Exercise Reset Game through the actual Options and confirmation handlers.
  await page.evaluate(() => {
    const gc = window.gc;
    gc.save.minigamesMask = 0x7f;
    gc.save.achievementsMask = 0x0f;
    gc.saveGame(true);
    gc.state.storyO = 1;
    gc.transitionTo(8);
    gc.ui.cursor = 2;
    gc.input.aP = 1;
    gc.ui.update(gc, 16);
    gc.input.aP = 0;
    if (gc.state.gameState !== 25 || gc.ui.confirmKind !== 5) {
      throw new Error(`Reset menu entry did not open confirmation: state=${gc.state.gameState}, kind=${gc.ui.confirmKind}`);
    }
    gc.ui.confirmCursor = 0;
    gc.input.aP = 1;
    gc.ui.update(gc, 16);
    gc.input.aP = 0;
  });
  st = await waitForState((x) => x.gameState === 8, "Reset Game did not return to character select");
  if (!st.save || st.save.hasSavedGame || st.save.minigamesMask !== 0 || st.save.achievementsMask !== 0 ||
      st.save.chineseProgress?.bestScore !== 0 || st.save.playTimeMs < playtimeBefore) {
    fail(`Reset Game left stale live progress: ${JSON.stringify(st.save)}`);
  }
  if (st.chapterP !== 11 || st.roomQ !== 5 || st.storyO !== 0 || st.playerName !== "Lena") {
    fail(`Reset Game left stale state fields: ${JSON.stringify(st)}`);
  }
  const persistedReset = await page.evaluate(() => JSON.parse(localStorage.getItem("HUHS_WEB_SAVE_V1")));
  if (persistedReset.hasSavedGame || persistedReset.minigamesMask !== 0 || persistedReset.achievementsMask !== 0) {
    fail(`Reset Game did not persist cleared progress: ${JSON.stringify(persistedReset)}`);
  }

  await page.evaluate(() => window.gc.transitionTo(15));
  await waitForState((x) => x.gameState === 15, "Could not return to world after reset check");

  // Tab is a game shortcut. A real key press from the focused canvas must open the minimap.
  await page.locator("#screen").focus();
  const tabFocusBefore = await page.evaluate(() => document.activeElement?.id);
  if (tabFocusBefore !== "screen") fail(`canvas was not focused before Tab: ${tabFocusBefore}`);
  await page.keyboard.press("Tab");
  await waitForState((x) => x.gameState === 21, "Tab did not open the minimap");
  const tabFocus = await page.evaluate(() => document.activeElement?.id);
  if (tabFocus !== "screen") fail(`Tab moved DOM focus away from the canvas: ${tabFocus}`);
  await press("x", 200);
  st = await waitForState((x) => x.gameState === 15, "X did not close the minimap after Tab");

  await page.evaluate(() => window.gc.transitionTo(21));
  await waitForState((x) => x.gameState === 21, "could not open minimap for pan/zoom verification");
  const minimapBefore = await page.evaluate(() => ({
    zoom: window.gc.ui.minimapZoom,
    camX: window.gc.ui.minimapCamX,
    camY: window.gc.ui.minimapCamY,
    tiles: window.gc.tilemap.width * window.gc.tilemap.height,
  }));
  await page.evaluate(() => {
    const gc = window.gc;
    gc.input.rP = 1;
    gc.ui.update(gc, 16);
    gc.input.rP = 0;
    gc.input.right = 1;
    gc.ui.update(gc, 16);
    gc.input.right = 0;
  });
  const minimapAfter = await page.evaluate(() => ({
    zoom: window.gc.ui.minimapZoom,
    camX: window.gc.ui.minimapCamX,
    camY: window.gc.ui.minimapCamY,
  }));
  if (minimapAfter.zoom === minimapBefore.zoom || minimapAfter.camX <= minimapBefore.camX) {
    fail(`minimap input did not change its view: ${JSON.stringify({ minimapBefore, minimapAfter })}`);
  }
  await page.evaluate(() => window.gc.ui.render(window.gc, document.getElementById("screen").getContext("2d")));
  st = await state();
  await page.keyboard.press("x");
  await waitForState((x) => x.gameState === 15, "X did not close minimap after pan/zoom check");

  // Force the first MP3 candidate to fail and confirm the versioned WAV fallback still resolves.
  const audioFallbackCheck = await page.evaluate(async () => {
    const FallbackAudio = window.gc.audio.constructor;
    const fallbackAudio = new FallbackAudio("assets/audio");
    fallbackAudio.ctx = { decodeAudioData: async () => ({ duration: 1, numberOfChannels: 1 }) };
    const originalFetch = globalThis.fetch;
    const requested = [];
    globalThis.fetch = async (url) => {
      requested.push(new URL(url, document.baseURI));
      return requested.length === 1
        ? { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }
        : { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) };
    };
    try {
      const buffer = await fallbackAudio._loadBuffer(0);
      return {
        decoded: !!buffer,
        paths: requested.map((url) => url.pathname),
        versions: requested.map((url) => url.searchParams.get("v")),
        selectedUrl: fallbackAudio.getLoadedUrl(0),
        gain: fallbackAudio.loadedGains[0],
      };
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
  const expectedAudioVersion = entryVersionChecks.entryVersion === "__BUILD_VERSION__"
    ? null
    : entryVersionChecks.entryVersion;
  if (
    !audioFallbackCheck.decoded ||
    JSON.stringify(audioFallbackCheck.paths) !== JSON.stringify([
      "/assets/audio/track_00.mp3",
      "/assets/audio/track_00.wav",
    ]) ||
    audioFallbackCheck.versions.some((version) => version !== expectedAudioVersion) ||
    !audioFallbackCheck.selectedUrl?.endsWith("track_00.wav") ||
    audioFallbackCheck.gain !== 1
  ) {
    fail(`MP3-to-WAV fallback/cache version mismatch: ${JSON.stringify(audioFallbackCheck)}`);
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

  // --- Custom feature: Toà Ngoại Ngữ (campus) -> Lớp Tiếng Trung 2F -> lesson event ---
  if (!Array.isArray(OUTSIDE_GATE_PROPS) || OUTSIDE_GATE_PROPS.length !== 3) {
    fail(`OUTSIDE_GATE_PROPS must remain an Array of 3 props: ${JSON.stringify(OUTSIDE_GATE_PROPS)}`);
  }

  await page.waitForFunction(() => {
    const s = window.gc?.sprites;
    return s && ["gateGuard", "flBuilding", "busStop", "foodStall1", "foodStall2", "campusSign", "cnClassroomBoard"]
      .every((k) => s[k]?.complete && s[k].naturalWidth > 0);
  }, { timeout: 15000 });

  // Every non-space character in CAMPUS_SIGNS[].message must resolve to a real glyph in font1 (never fallback frame 1).
  const glyphCheck = await page.evaluate((signs) => {
    const f1 = window.gc?.sprites?.font1;
    if (!f1) return { missingFont: true, bad: [] };
    const bad = [];
    for (const sign of signs) {
      for (const ch of sign.message) {
        if (ch === " ") continue;
        const code = ch.charCodeAt(0);
        const frame = f1.glyphFrameForCode(code);
        let inHash = !f1.buckets;
        if (f1.buckets) {
          const b = f1.hash[((code % f1.buckets) + f1.buckets) % f1.buckets];
          if (b) {
            if (b[0] === code) inHash = true;
            for (let i = 2; i < b.length; i += 2) {
              if (b[i] === code) { inHash = true; break; }
            }
          }
        }
        if (frame === 1 || !inHash) bad.push({ id: sign.id, ch, code, frame, inHash });
      }
    }
    return { missingFont: false, bad };
  }, CAMPUS_SIGNS);
  if (glyphCheck.missingFont || glyphCheck.bad.length > 0) {
    fail(`CAMPUS_SIGNS message contains unsupported font1 glyphs: ${JSON.stringify(glyphCheck)}`);
  }

  await page.evaluate(({ spawnX, spawnY }) => {
    const gc = window.gc;
    gc.save.chineseProgress = { bestScore: 0, stars: 0, plays: 0 };
    gc.loadChapterRoom(11, 5, { spawnX, spawnY, skipEntryController: true });
    gc.narrative.script.clear();
  }, { spawnX: FL_DOOR_SPAWN.x, spawnY: FL_DOOR_SPAWN.y });
  await page.waitForTimeout(400);
  st = await state();
  if (st.roomQ !== 5) fail(`chinese flow: expected campus room 5, got ${st.roomQ}`);

  // Helper in page context to capture real drawImage positions (including flipX transforms), fillText calls, and bucket-1 Y-sort order.
  await page.evaluate(() => {
    const ctx = document.querySelector("#screen").getContext("2d");
    const origDrawImage = ctx.drawImage.bind(ctx);
    const origFillText = ctx.fillText.bind(ctx);
    const w = window.gc.world;
    const origRenderBucket = w._renderBucket.bind(w);
    const origDrawCustom = w._drawCustomCampusItem.bind(w);
    window._smokeSpy = { draws: [], fillTextCalls: [], order: [], active: false, _inBucket1: false, _recordOrder: false, captureOrderOnce: false };
    w._renderBucket = (c, g, b, fg = null) => {
      const spy = window._smokeSpy;
      const was = spy._inBucket1;
      const capture = spy?.active && b === 1 && spy.captureOrderOnce;
      if (capture) {
        spy.order = [];
        spy._recordOrder = true;
      }
      if (spy?.active && b === 1) spy._inBucket1 = true;
      try {
        return origRenderBucket(c, g, b, fg);
      } finally {
        spy._inBucket1 = was;
        if (capture) {
          spy._recordOrder = false;
          spy.captureOrderOnce = false;
        }
      }
    };
    w._drawCustomCampusItem = (c, g, item) => {
      const spy = window._smokeSpy;
      if (spy?._recordOrder && spy._inBucket1) {
        const img = g?.sprites?.[item.spriteKey];
        const dx = item.x - w.camera.camX;
        const dy = item.y - w.camera.camY;
        if (img?.complete && img.naturalWidth === (item.sourceW ?? item.w) &&
            img.naturalHeight === (item.sourceH ?? item.h) &&
            dx + item.w > 0 && dx < 400 && dy + item.h > 0 && dy < 240) {
          spy.order.push(item.id);
        }
      }
      return origDrawCustom(c, g, item);
    };
    for (const sprite of new Set(w.charSprites.filter(Boolean))) {
      const origDrawAnimFrame = sprite.drawAnimFrame?.bind(sprite);
      if (!origDrawAnimFrame) continue;
      sprite.drawAnimFrame = (...args) => {
        const spy = window._smokeSpy;
        const playerArch = w.disguiseToggle ? 2 : w.player?.spriteIdx;
        if (spy?._recordOrder && spy._inBucket1 && args[0] === ctx &&
            sprite === w.charSprites[playerArch] && w.player && !w.player.hidden && w.player.type !== -1) {
          spy.order.push("player");
        }
        return origDrawAnimFrame(...args);
      };
    }
    ctx.drawImage = (...args) => {
      const spy = window._smokeSpy;
      if (spy?.active) {
        const img = args[0];
        const src = typeof img?.src === "string" ? img.src : "";
        if (src.includes("/assets/custom/")) {
          const m = ctx.getTransform();
          const dx = Number(args[1] ?? 0);
          const dy = Number(args[2] ?? 0);
          const dw = Number(args[3] ?? img.naturalWidth ?? 0);
          const dh = Number(args[4] ?? img.naturalHeight ?? 0);
          const x0 = m.a * dx + m.c * dy + m.e;
          const y0 = m.b * dx + m.d * dy + m.f;
          const x1 = m.a * (dx + dw) + m.c * (dy + dh) + m.e;
          const y1 = m.b * (dx + dw) + m.d * (dy + dh) + m.f;
          spy.draws.push({
            file: new URL(src).pathname.split("/assets/custom/")[1],
            x: Math.round(Math.min(x0, x1)),
            y: Math.round(Math.min(y0, y1)),
            w: Math.round(Math.abs(x1 - x0)),
            h: Math.round(Math.abs(y1 - y0)),
            camX: w.camera.camX,
            camY: w.camera.camY,
          });
        }
      }
      return origDrawImage(...args);
    };
    ctx.fillText = (...args) => {
      if (window._smokeSpy?.active) {
        window._smokeSpy.fillTextCalls.push(String(args[0] ?? ""));
      }
      return origFillText(...args);
    };
  });

  // 1) Room 5 inside campus: Toà Ngoại Ngữ + flSign placement, zero fillText, collisions.
  await page.evaluate(({ spawnX, spawnY, cameraX, cameraY }) => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = spawnX << 8; pl.yQ8 = spawnY << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.camera.locked = true;
    w.camera.xQ8 = cameraX << 8; w.camera.yQ8 = cameraY << 8;
    window._smokeSpy.draws = [];
    window._smokeSpy.fillTextCalls = [];
    window._smokeSpy.order = [];
    window._smokeSpy.active = true;
  }, {
    spawnX: FL_DOOR_SPAWN.x,
    spawnY: FL_DOOR_SPAWN.y,
    cameraX: FL_BUILDING_SPRITE.x - 120,
    cameraY: FL_BUILDING_SPRITE.y - 24,
  });
  await page.waitForTimeout(250);
  await page.locator("#screen").screenshot({ path: screenshotPath("campus_01_fl_inside.png") });
  await page.screenshot({ path: screenshotPath("chinese_01_campus_building.png") });
  const insideCapture = await page.evaluate(() => {
    const spy = window._smokeSpy;
    spy.active = false;
    return { draws: spy.draws, fillTextCalls: spy.fillTextCalls };
  });
  if (insideCapture.fillTextCalls.length !== 0) {
    fail(`Room 5 FreeRoam called ctx.fillText: ${JSON.stringify(insideCapture.fillTextCalls)}`);
  }
  const flDraw = insideCapture.draws.find((d) => d.file === "fl-building.png");
  if (!flDraw || flDraw.x !== FL_BUILDING_SPRITE.x - flDraw.camX || flDraw.y !== FL_BUILDING_SPRITE.y - flDraw.camY ||
      flDraw.w !== FL_BUILDING_SPRITE.w || flDraw.h !== FL_BUILDING_SPRITE.h) {
    fail(`fl-building.png draw mismatch: ${JSON.stringify(flDraw)}`);
  }
  const flSignSpec = CAMPUS_SIGNS.find((s) => s.id === "flSign");
  const flSignDraw = insideCapture.draws.find((d) => d.file === "campus-sign.png");
  if (!flSignDraw || flSignDraw.x !== flSignSpec.x - flSignDraw.camX || flSignDraw.y !== flSignSpec.y - flSignDraw.camY ||
      flSignDraw.w !== flSignSpec.w || flSignDraw.h !== flSignSpec.h) {
    fail(`campus-sign.png (flSign) draw mismatch: ${JSON.stringify(flSignDraw)}`);
  }

  const campusChecks = await page.evaluate(({ b, signTiles }) => {
    const w = window.gc.world;
    const gc = window.gc;
    return {
      flWall: w._isSolidTile(b.x0 + 1, b.y0 + 1, gc),
      flWallSouth: w._isSolidTile(b.doorTx - 1, b.y1, gc),
      flDoorLeft: w._isSolidTile(b.doorTx, b.doorTy, gc),
      flDoorRight: w._isSolidTile(b.doorTx + 1, b.doorTy, gc),
      flBehindRoof: w._isSolidTile(b.doorTx, b.y0 - 1, gc),
      oldWestPathClear: !w._isSolidTile(10, 76, gc),
      leftPassageClear: !w._isSolidTile(10, 40, gc) && !w._isSolidTile(10, 41, gc) && !w._isSolidTile(10, 42, gc),
      southApproachClear: !w._isSolidTile(b.doorTx, b.y1 + 1, gc) && !w._isSolidTile(b.doorTx + 1, b.y1 + 1, gc),
      flSignSolid: signTiles.every(([tx, ty]) => w._isSolidTile(tx, ty, gc)),
      flSignApproachClear: !w._isSolidTile(signTiles[0][0], signTiles[0][1] + 2, gc),
      gateInsideSignSolid: w._isSolidTile(65, 66, gc) && w._isSolidTile(66, 66, gc),
      gateInsidePathClear: !w._isSolidTile(65, 65, gc) && !w._isSolidTile(66, 65, gc) && !w._isSolidTile(67, 65, gc),
      doorTrigger: w.triggerList.find((t) => t.id === 92001)
        ? { x: w.triggerList.find((t) => t.id === 92001).xQ8 >> 8, y: w.triggerList.find((t) => t.id === 92001).yQ8 >> 8 }
        : null,
    };
  }, { b: FL_BUILDING_TILES, signTiles: flSignSpec.solidTiles });
  if (!campusChecks.flWall || !campusChecks.flWallSouth || campusChecks.flDoorLeft || campusChecks.flDoorRight || campusChecks.flBehindRoof) {
    fail(`FL inside-campus collision/door wrong: ${JSON.stringify(campusChecks)}`);
  }
  if (!campusChecks.oldWestPathClear) {
    fail(`Old west-passage tile (10,76) became solid: ${JSON.stringify(campusChecks)}`);
  }
  if (!campusChecks.leftPassageClear || !campusChecks.southApproachClear || !campusChecks.flSignSolid || !campusChecks.flSignApproachClear || !campusChecks.gateInsideSignSolid || !campusChecks.gateInsidePathClear) {
    fail(`Campus sign/building path tiles wrong: ${JSON.stringify(campusChecks)}`);
  }
  if (!campusChecks.doorTrigger || campusChecks.doorTrigger.x !== FL_BUILDING_TILES.doorTx * 16 ||
      campusChecks.doorTrigger.y !== FL_BUILDING_TILES.doorTy * 16) {
    fail(`FL door trigger wrong: ${JSON.stringify(campusChecks.doorTrigger)}`);
  }
  const flDoorApproaches = await page.evaluate(async ({ b, version }) => {
    const { Pathfinder } = await import(`/js/world.js?v=${encodeURIComponent(version)}`);
    const w = window.gc.world;
    const gc = window.gc;
    const approaches = [
      ["north", b.doorTx, b.y0 - 2],
      ["west", b.x0 - 5, b.doorTy - 2],
      ["east", b.x1 + 3, b.doorTy - 2],
      ["south", b.doorTx, b.y1 + 2],
    ];
    const routeChecks = [];
    const mapW = w._mapWidthTiles(gc);
    const mapH = w._mapHeightTiles(gc);
    for (let i = 0; i < approaches.length; i++) {
      const [name, x, y] = approaches[i];
      for (let doorOffset = 0; doorOffset < 2; doorOffset++) {
        const goalX = b.doorTx + doorOffset;
        const goalY = b.doorTy;
        const pathfinder = new Pathfinder();
        pathfinder.configure(mapW, mapH, (tx, ty) => w._isSolidTile(tx, ty, gc));
        const winX = Math.max(1, Math.min(mapW - 27, Math.min(x, goalX) - 1));
        const winY = Math.max(1, Math.min(mapH - 17, Math.min(y, goalY) - 1));
        const pathLen = pathfinder.findPath(x, y, 0, goalX, goalY, winX, winY);
        const pathWalkable = pathLen > 0 && Array.from(
          { length: pathLen },
          (_, index) => !w._isSolidTile(pathfinder.pathTileX(index), pathfinder.pathTileY(index), gc),
        ).every(Boolean);
        routeChecks.push({
          approach: name,
          tile: [x, y],
          door: [goalX, goalY],
          walkable: !w._isSolidTile(x, y, gc),
          pathLen,
          pathWalkable,
          reachesEndpoints: pathLen > 0 &&
            pathfinder.pathTileX(0) === goalX && pathfinder.pathTileY(0) === goalY &&
            pathfinder.pathTileX(pathLen - 1) === x && pathfinder.pathTileY(pathLen - 1) === y,
        });
      }
    }
    return routeChecks;
  }, { b: FL_BUILDING_TILES, version: entryVersionChecks.entryVersion });
  if (flDoorApproaches.some((route) =>
    !route.walkable || route.pathLen <= 0 || !route.pathWalkable || !route.reachesEndpoints
  )) {
    fail(`FL door approach route blocked: ${JSON.stringify(flDoorApproaches)}`);
  }

  // Y-sort check 1: player behind FL building draws BEFORE flBuilding,
  // even with a freed entity slot (type === -1, depthW: 999) at the front of buckets[1].
  await page.evaluate((buildingSprite) => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = (buildingSprite.x + 80) << 8; pl.yQ8 = (30 * 16 + 8) << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.camera.locked = true;
    w.camera.xQ8 = (buildingSprite.x - 120) << 8; w.camera.yQ8 = (buildingSprite.y - 40) << 8;
    w._sortBuckets();
    w.updateAllScreenPos();
    w._smokeDummyFreed = { type: -1, depthW: 999, xQ8: 0, yQ8: 0, hidden: false, screenX: 0, screenY: 0 };
    w.buckets[1].unshift(w._smokeDummyFreed);
    window._smokeSpy.order = [];
    window._smokeSpy.active = true;
    window._smokeSpy.captureOrderOnce = true;
  }, FL_BUILDING_SPRITE);
  await page.waitForTimeout(200);
  const behindOrder = await page.evaluate(() => {
    const w = window.gc.world;
    window._smokeSpy.active = false;
    const idx = w.buckets[1].indexOf(w._smokeDummyFreed);
    if (idx !== -1) w.buckets[1].splice(idx, 1);
    delete w._smokeDummyFreed;
    w.camera.locked = false;
    return window._smokeSpy.order;
  });
  const idxPlayerBehind = behindOrder.indexOf("player");
  const idxFlBehind = behindOrder.indexOf("flBuilding");
  if (idxPlayerBehind < 0 || idxFlBehind < 0 || idxPlayerBehind >= idxFlBehind) {
    fail(`Y-sort behind FL building wrong (expected player before flBuilding): ${JSON.stringify(behindOrder)}`);
  }

  // Y-sort check 1b: player in front of the FL building draws AFTER it.
  await page.evaluate((buildingSprite) => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = (buildingSprite.x + 80) << 8; pl.yQ8 = (buildingSprite.sortY + 24) << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    pl.flags |= 1;
    w.camera.locked = true;
    w.camera.xQ8 = (buildingSprite.x - 120) << 8;
    w.camera.yQ8 = (buildingSprite.y - 40) << 8;
    window._smokeSpy.order = [];
    window._smokeSpy.active = true;
    window._smokeSpy.captureOrderOnce = true;
  }, FL_BUILDING_SPRITE);
  await page.waitForTimeout(200);
  const frontFlOrder = await page.evaluate(() => {
    window._smokeSpy.active = false;
    window.gc.world.camera.locked = false;
    return window._smokeSpy.order;
  });
  const idxFlFront = frontFlOrder.indexOf("flBuilding");
  const idxPlayerFront = frontFlOrder.indexOf("player");
  if (idxFlFront < 0 || idxPlayerFront < 0 || idxFlFront >= idxPlayerFront) {
    fail(`Y-sort in front of FL building wrong (expected flBuilding before player): ${JSON.stringify(frontFlOrder)}`);
  }

  // 2) Room 5 outside main gate: bus stop, gate guard, gateInsideSign, food stall 1 & 2, collisions & walkways.
  await page.evaluate(() => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = 1184 << 8; pl.yQ8 = 1168 << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.camera.locked = true;
    w.camera.xQ8 = 1008 << 8; w.camera.yQ8 = 992 << 8;
    window._smokeSpy.draws = [];
    window._smokeSpy.fillTextCalls = [];
    window._smokeSpy.order = [];
    window._smokeSpy.active = true;
  });
  await page.waitForTimeout(250);
  await page.locator("#screen").screenshot({ path: screenshotPath("campus_02_outside_gate.png") });
  const gateLeftCapture = await page.evaluate(() => {
    const spy = window._smokeSpy;
    spy.active = false;
    return { draws: spy.draws, fillTextCalls: spy.fillTextCalls, guardLoaded: !!window.gc.world._guardImageLoaded };
  });

  await page.evaluate(() => {
    const w = window.gc.world;
    w.camera.xQ8 = 1140 << 8; w.camera.yQ8 = 992 << 8;
    window._smokeSpy.draws = [];
    window._smokeSpy.fillTextCalls = [];
    window._smokeSpy.order = [];
    window._smokeSpy.active = true;
  });
  await page.waitForTimeout(250);
  await page.locator("#screen").screenshot({ path: screenshotPath("campus_02b_food_stalls.png") });
  const gateRightCapture = await page.evaluate(() => {
    const spy = window._smokeSpy;
    spy.active = false;
    window.gc.world.camera.locked = false;
    return { draws: spy.draws, fillTextCalls: spy.fillTextCalls };
  });

  if (gateLeftCapture.fillTextCalls.length !== 0 || gateRightCapture.fillTextCalls.length !== 0) {
    fail(`Outside gate FreeRoam called ctx.fillText: left=${JSON.stringify(gateLeftCapture.fillTextCalls)} right=${JSON.stringify(gateRightCapture.fillTextCalls)}`);
  }
  if (!gateLeftCapture.guardLoaded) fail("world._guardImageLoaded was not set when gate guard drew");
  const busProp = OUTSIDE_GATE_PROPS.find((p) => p.id === "busStop");
  const stall1Prop = OUTSIDE_GATE_PROPS.find((p) => p.id === "foodStall1");
  const stall2Prop = OUTSIDE_GATE_PROPS.find((p) => p.id === "foodStall2");
  const gateSignSpec = CAMPUS_SIGNS.find((s) => s.id === "gateInsideSign");
  const expectedGateSignMessage = "East Campus: Foreign Language Building (2F Chinese Class)";
  const busStopDraw = gateLeftCapture.draws.find((d) => d.file === "bus-stop.png");
  const guardDraw = gateLeftCapture.draws.find((d) => d.file === "gate-guard.png");
  const gateSignDraw = gateLeftCapture.draws.find((d) => d.file === "campus-sign.png");
  const stall1Draw = gateRightCapture.draws.find((d) => d.file === "food-stall-1.png");
  const stall2Draw = gateRightCapture.draws.find((d) => d.file === "food-stall-2.png");
  if (!busStopDraw || busStopDraw.x !== busProp.x - busStopDraw.camX || busStopDraw.y !== busProp.y - busStopDraw.camY ||
      busStopDraw.w !== busProp.w || busStopDraw.h !== busProp.h) {
    fail(`bus-stop.png draw mismatch: ${JSON.stringify(busStopDraw)}`);
  }
  if (CAMPUS_GATE_GUARD.w !== 24 || CAMPUS_GATE_GUARD.h !== 48 ||
      CAMPUS_GATE_GUARD.sourceW !== 16 || CAMPUS_GATE_GUARD.sourceH !== 32 ||
      CAMPUS_GATE_GUARD.y + CAMPUS_GATE_GUARD.h !== CAMPUS_GATE_GUARD.sortY ||
      CAMPUS_GATE_GUARD.x + CAMPUS_GATE_GUARD.w / 2 !== 1112 ||
      JSON.stringify(CAMPUS_GATE_GUARD.solidTiles) !== JSON.stringify([[69, 73]])) {
    fail(`gate guard scale/placement/collision wrong: ${JSON.stringify(CAMPUS_GATE_GUARD)}`);
  }
  if (!guardDraw || guardDraw.x !== CAMPUS_GATE_GUARD.x - guardDraw.camX || guardDraw.y !== CAMPUS_GATE_GUARD.y - guardDraw.camY ||
      guardDraw.w !== CAMPUS_GATE_GUARD.w || guardDraw.h !== CAMPUS_GATE_GUARD.h) {
    fail(`gate-guard.png draw mismatch: ${JSON.stringify(guardDraw)}`);
  }
  if (!gateSignDraw || gateSignDraw.x !== gateSignSpec.x - gateSignDraw.camX || gateSignDraw.y !== gateSignSpec.y - gateSignDraw.camY ||
      gateSignDraw.w !== gateSignSpec.w || gateSignDraw.h !== gateSignSpec.h) {
    fail(`campus-sign.png (gateInsideSign) draw mismatch: ${JSON.stringify(gateSignDraw)}`);
  }
  if (!stall1Draw || stall1Draw.x !== stall1Prop.x - stall1Draw.camX || stall1Draw.y !== stall1Prop.y - stall1Draw.camY ||
      stall1Draw.w !== stall1Prop.w || stall1Draw.h !== stall1Prop.h) {
    fail(`food-stall-1.png draw mismatch: ${JSON.stringify(stall1Draw)}`);
  }
  if (!stall2Draw || stall2Draw.x !== stall2Prop.x - stall2Draw.camX || stall2Draw.y !== stall2Prop.y - stall2Draw.camY ||
      stall2Draw.w !== stall2Prop.w || stall2Draw.h !== stall2Prop.h) {
    fail(`food-stall-2.png draw mismatch: ${JSON.stringify(stall2Draw)}`);
  }

  // Y-sort check 2: player standing on sidewalk in front of foodStall1 (y=1204 > sortY=1196) draws AFTER foodStall1.
  await page.evaluate(() => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = 1416 << 8; pl.yQ8 = 1204 << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w._sortBuckets();
    w.camera.locked = true;
    w.camera.xQ8 = 1140 << 8; w.camera.yQ8 = 992 << 8;
    window._smokeSpy.order = [];
    window._smokeSpy.active = true;
    window._smokeSpy.captureOrderOnce = true;
  });
  await page.waitForTimeout(200);
  const frontOrder = await page.evaluate(() => {
    window._smokeSpy.active = false;
    window.gc.world.camera.locked = false;
    return window._smokeSpy.order;
  });
  const idxStallFront = frontOrder.indexOf("foodStall1");
  const idxPlayerGateFront = frontOrder.indexOf("player");
  if (idxStallFront < 0 || idxPlayerGateFront < 0 || idxStallFront >= idxPlayerGateFront) {
    fail(`Y-sort in front of foodStall1 wrong (expected foodStall1 before player): ${JSON.stringify(frontOrder)}`);
  }

  const outsideSolidChecks = await page.evaluate(() => {
    const w = window.gc.world, gc = window.gc;
    const gateWalk = [];
    for (let ty = 68; ty <= 75; ty++) gateWalk.push(w._isSolidTile(74, ty, gc));
    return {
      guardSolid: w._isSolidTile(69, 73, gc),
      busStopSolid: w._isSolidTile(64, 74, gc),
      stall1Solid: [87, 88, 89].every((tx) => w._isSolidTile(tx, 73, gc) && w._isSolidTile(tx, 74, gc)),
      stall2Solid: [92, 93, 94].every((tx) => w._isSolidTile(tx, 73, gc) && w._isSolidTile(tx, 74, gc)),
      gateWalkBlocked: gateWalk.some(Boolean),
      sidewalkBusStop: w._isSolidTile(64, 75, gc),
      sidewalkStall1: w._isSolidTile(88, 75, gc),
      sidewalkStall2: w._isSolidTile(93, 75, gc),
    };
  });
  if (!outsideSolidChecks.guardSolid || !outsideSolidChecks.busStopSolid || !outsideSolidChecks.stall1Solid || !outsideSolidChecks.stall2Solid) {
    fail(`Outside-gate props missing solid footprint: ${JSON.stringify(outsideSolidChecks)}`);
  }
  if (outsideSolidChecks.gateWalkBlocked || outsideSolidChecks.sidewalkBusStop || outsideSolidChecks.sidewalkStall1 || outsideSolidChecks.sidewalkStall2) {
    fail(`Outside-gate walkways blocked: ${JSON.stringify(outsideSolidChecks)}`);
  }

  // Interact with flSign (keyboard + click) and gateInsideSign (keyboard from brick path (1056, 1046)),
  // then capture campus_04_sign_toast.png while the bitmap-font toast is visible on screen.
  await page.evaluate(({ signTileX, signTileY }) => {
    const gc = window.gc;
    const origShowToast = gc.showToast;
    window._lastToast = null;
    gc.showToast = (msg, dur) => {
      window._lastToast = { msg, dur };
      return origShowToast(msg, dur);
    };
    const w = gc.world;
    const pl = w.player;
    pl.xQ8 = (signTileX * 16 + 12) << 8;
    pl.yQ8 = ((signTileY + 2) * 16) << 8;
    pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.facingMask = 2304; // facing south initially
  }, { signTileX: flSignSpec.solidTiles[0][0], signTileY: flSignSpec.solidTiles[0][1] });
  await page.waitForTimeout(160);
  await press("Enter", 220);
  const flSignKeyRes = await page.evaluate(() => ({
    toast: window._lastToast,
    facingMask: window.gc.world.facingMask,
  }));
  if (!flSignKeyRes.toast || flSignKeyRes.toast.msg !== flSignSpec.message) {
    fail(`flSign keyboard interact did not show expected toast: ${JSON.stringify(flSignKeyRes)}`);
  }
  if (flSignKeyRes.facingMask !== 1028) {
    fail(`flSign interact did not face player UP toward sign: ${JSON.stringify(flSignKeyRes)}`);
  }

  const flSignClick = { x: flSignSpec.x + flSignSpec.w / 2, y: flSignSpec.y + flSignSpec.h / 2 };
  const flSignCamera = { x: flSignSpec.x - 180, y: flSignSpec.y - 110 };
  await page.evaluate(({ playerX, playerY, cameraX, cameraY }) => {
    window._lastToast = null;
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = playerX << 8; pl.yQ8 = playerY << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.camera.locked = true;
    w.camera.xQ8 = cameraX << 8; w.camera.yQ8 = cameraY << 8;
  }, { playerX: flSignClick.x + 32, playerY: flSignClick.y + 32, cameraX: flSignCamera.x, cameraY: flSignCamera.y });
  await page.waitForTimeout(120);
  await page.mouse.click(
    box.x + ((flSignClick.x - flSignCamera.x) / 400) * box.width,
    box.y + ((flSignClick.y - flSignCamera.y) / 240) * box.height,
  );
  await page.waitForTimeout(200);
  const flSignClickRes = await page.evaluate(() => {
    window.gc.world.camera.locked = false;
    return window._lastToast;
  });
  if (!flSignClickRes || flSignClickRes.msg !== flSignSpec.message) {
    fail(`flSign canvas click did not show expected toast: ${JSON.stringify(flSignClickRes)}`);
  }

  await page.evaluate(() => {
    window._lastToast = null;
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = 1056 << 8; pl.yQ8 = 1046 << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.facingMask = 1028; // facing north initially
    w.camera.locked = true;
    w.camera.xQ8 = 920 << 8; w.camera.yQ8 = 944 << 8;
  });
  await page.waitForTimeout(160);
  await press("Enter", 160);
  await page.locator("#screen").screenshot({ path: screenshotPath("campus_04_sign_toast.png") });
  const gateSignKeyRes = await page.evaluate(() => {
    window.gc.world.camera.locked = false;
    return {
      toast: window._lastToast,
      facingMask: window.gc.world.facingMask,
    };
  });
  if (gateSignSpec.message !== expectedGateSignMessage) {
    fail(`gateInsideSign wayfinding message changed: expected ${JSON.stringify(expectedGateSignMessage)}, got ${JSON.stringify(gateSignSpec.message)}`);
  }
  if (!gateSignKeyRes.toast || gateSignKeyRes.toast.msg !== expectedGateSignMessage) {
    fail(`gateInsideSign keyboard interact did not show expected toast: ${JSON.stringify(gateSignKeyRes)}`);
  }
  if (gateSignKeyRes.facingMask !== 2304) {
    fail(`gateInsideSign interact did not face player DOWN toward sign: ${JSON.stringify(gateSignKeyRes)}`);
  }

  // 3) Real ArrowUp walk from the current FL_DOOR_SPAWN into trigger 92001 -> warp to Room 2 Chinese classroom.
  await page.evaluate(({ x, y }) => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = x << 8; pl.yQ8 = y << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.playerWalk = null;
    w.tapActive = false;
    w.inputDirMask = 0;
  }, FL_DOOR_SPAWN);
  // Confirm the test starts at the exported walk spawn before holding ArrowUp.
  const doorStart = await page.evaluate(() => ({ x: window.gc.world.player.xQ8 >> 8, y: window.gc.world.player.yQ8 >> 8 }));
  if (doorStart.x !== FL_DOOR_SPAWN.x || doorStart.y !== FL_DOOR_SPAWN.y) {
    fail(`door walk start mismatch: ${JSON.stringify(doorStart)}`);
  }
  await page.keyboard.down("ArrowUp");
  try {
    st = await waitForState((x) => x.roomQ === 2, "walking ArrowUp into FL door did not warp to room 2 classroom", 5000);
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  await page.waitForTimeout(300);
  st = await state();
  if (!st.inChineseClass) fail(`expected player inside Chinese classroom, player=${JSON.stringify(st.player)} roomQ=${st.roomQ}`);
  if (!st.player || st.player.x !== CN_CLASS_SPAWN.x || Math.abs(st.player.y - CN_CLASS_SPAWN.y) > 8) {
    fail(`unexpected CN_CLASS_SPAWN after ArrowUp release: ${JSON.stringify(st.player)}`);
  }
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
  const classroomChecks = await page.evaluate(() => {
    const w = window.gc.world, gc = window.gc;
    const t = w.actorList.find((e) => e && e.customChineseTeacher);
    const exitTrig = w.triggerList.find((e) => e && e.id === 92002);
    const extraExit = w.triggerList.find((e) => e && e.id === 92003);
    return {
      teacher: t ? { id: t.id, hidden: t.hidden, spriteIdx: t.spriteIdx, portraitIdx: t.portraitIdx, c5: t.c[5], x: t.xQ8 >> 8, y: t.yQ8 >> 8 } : null,
      exitTrig: exitTrig ? { x: exitTrig.xQ8 >> 8, y: exitTrig.yQ8 >> 8, w: exitTrig.c[1], h: exitTrig.c[2] } : null,
      hasExtraExit: !!extraExit,
      podiumSolid: w._isSolidTile(10, 8, gc),
      leftDesksSolid: [10, 13, 15].every((ty) => w._isSolidTile(3, ty, gc)),
      rightDesksSolid: [10, 13, 15].every((ty) => w._isSolidTile(10, ty, gc)),
      teacherSolid: w._isSolidTile(7, 8, gc),
      aisleClear: [9, 10, 12, 14, 16].every((ty) => !w._isSolidTile(7, ty, gc)),
    };
  });
  const teacherInfo = classroomChecks.teacher;
  if (!teacherInfo || teacherInfo.hidden || teacherInfo.spriteIdx < 0 || teacherInfo.x !== 120 || teacherInfo.y !== 140) {
    fail(`chinese teacher missing/misplaced: ${JSON.stringify(teacherInfo)}`);
  }
  if (!classroomChecks.exitTrig || classroomChecks.exitTrig.x !== 208 || classroomChecks.exitTrig.y !== 288 || classroomChecks.exitTrig.w !== 32 || classroomChecks.exitTrig.h !== 48 || classroomChecks.hasExtraExit) {
    fail(`classroom exit trigger wrong: ${JSON.stringify(classroomChecks)}`);
  }
  if (!classroomChecks.podiumSolid || !classroomChecks.leftDesksSolid || !classroomChecks.rightDesksSolid || !classroomChecks.teacherSolid || !classroomChecks.aisleClear) {
    fail(`classroom furniture collision wrong: ${JSON.stringify(classroomChecks)}`);
  }

  // Dismiss any entry dialog, position player in aisle beside Cô Lan, frame chalkboard + Cô Lan + player.
  for (let i = 0; i < 20; i++) {
    st = await state();
    if (st.dialogMode === 0 && !st.scriptRunning && !st.cutscene) break;
    await press("Enter", 140);
  }
  await page.evaluate((t) => {
    const w = window.gc.world;
    const pl = w.player;
    pl.xQ8 = (t.x + 22) << 8; pl.yQ8 = (t.y + 28) << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    w.facingMask = 1028; // face north toward board & teacher
    w._updatePlayerAnim(pl);
    w.camera.locked = true;
    w.camera.xQ8 = 0; w.camera.yQ8 = 12 << 8;
    window._smokeSpy.draws = [];
    window._smokeSpy.fillTextCalls = [];
    window._smokeSpy.active = true;
  }, teacherInfo);
  await page.waitForTimeout(300);
  await page.locator("#screen").screenshot({ path: screenshotPath("campus_03_classroom_board.png") });
  await page.screenshot({ path: screenshotPath("chinese_02_classroom.png") });
  const room2Capture = await page.evaluate((t) => {
    const spy = window._smokeSpy;
    spy.active = false;
    const w = window.gc.world;
    w.camera.locked = false;
    const pl = w.player;
    pl.xQ8 = t.x << 8; pl.yQ8 = (t.y + 28) << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
    return { draws: spy.draws, fillTextCalls: spy.fillTextCalls };
  }, teacherInfo);
  if (room2Capture.fillTextCalls.length !== 0) {
    fail(`Room 2 FreeRoam called ctx.fillText: ${JSON.stringify(room2Capture.fillTextCalls)}`);
  }
  const boardDraw = room2Capture.draws.find((d) => d.file === "cn-classroom-board.png");
  if (!boardDraw || boardDraw.x !== CN_CLASS_BOARD.x - boardDraw.camX || boardDraw.y !== CN_CLASS_BOARD.y - boardDraw.camY ||
      boardDraw.w !== CN_CLASS_BOARD.w || boardDraw.h !== CN_CLASS_BOARD.h) {
    fail(`cn-classroom-board.png draw mismatch: ${JSON.stringify(boardDraw)}`);
  }

  await page.waitForTimeout(200);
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
  await page.evaluate(async () => {
    const canvas = document.getElementById("screen");
    const ctx = canvas.getContext("2d");
    const originalFillRect = ctx.fillRect;
    let toastBars = 0;
    ctx.fillRect = function (x, y, w, h) {
      if (this.fillStyle === "#101070" && x === 0 && y === 50 && w === 400) toastBars++;
      return originalFillRect.call(this, x, y, w, h);
    };
    window.gc.showToast("Quiz toast regression", 5000);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    ctx.fillRect = originalFillRect;
    if (toastBars !== 0) throw new Error(`toast banner rendered over active Chinese quiz ${toastBars} time(s)`);
  });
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
  // Exit classroom via door 01 trigger -> back to the current campus FL_DOOR_SPAWN.
  await page.evaluate(() => {
    const pl = window.gc.world.player;
    pl.xQ8 = 224 << 8; pl.yQ8 = 296 << 8; pl.prevXQ8 = pl.xQ8; pl.prevYQ8 = pl.yQ8;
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

  await drainSiteAssetRequests();
  if (errors.length) fail(`console errors:\n${errors.join("\n")}`);
  console.log(`smoke artifacts: ${artifactDir}`);
  console.log("smoke ok");
} finally {
  await browser.close();
  if (server) server.kill();
}
