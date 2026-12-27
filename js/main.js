// High School Hook Ups — 1:1 HTML5 Web Port Entry & Master Controller
// Wires PackStore, GameAudio, BSprite/BitmapFont, TilemapEngine, WorldEngine,
// NarrativeEngine (DiaVm + ScriptVm + DialogUi), UiMenus, and all 7 Minigames.

import { PackStore } from "./pack_loader.js?v=__BUILD_VERSION__";
import { BSprite, BitmapFont, ANCHOR_HCENTER, ANCHOR_TOP } from "./bsprite.js?v=__BUILD_VERSION__";
import { GameAudio } from "./audio.js?v=__BUILD_VERSION__";
import { TilemapEngine } from "./tilemap.js?v=__BUILD_VERSION__";
import {
  WorldEngine,
  SaveManager,
  CHAPTER_PACKS,
  ROOM_PACKS,
  ROOM_BGM,
  MINIGAME_SPAWNS,
  charPaletteForOutfit,
  remapCharOutfit,
} from "./world.js?v=__BUILD_VERSION__";
import { NarrativeEngine } from "./narrative.js?v=__BUILD_VERSION__";
import { UiMenus, PAUSE_MENU_IDS } from "./ui_menus.js?v=__BUILD_VERSION__";
import { MinigamesA } from "./minigames_a.js?v=__BUILD_VERSION__";
import { MinigamesB } from "./minigames_b.js?v=__BUILD_VERSION__";
import { ChineseClass } from "./chinese_class.js?v=__BUILD_VERSION__";
import { shouldCountPlayTime } from "./playtime.js?v=__BUILD_VERSION__";
import { versionedAssetUrl } from "./asset_url.js?v=__BUILD_VERSION__";

const W = 400;
const H = 240;
const STATE_MINIGAME = 30;
const MG_SUBSTATES = [20, 21, 22, 23, 24, 25, 26];

const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const hudRoomEl = document.getElementById("hudRoom");
const hudRepEl = document.getElementById("hudRep");
const btnAudioEl = document.getElementById("btnAudio");
const btnMapEl = document.getElementById("btnMap");
const btnPauseEl = document.getElementById("btnPause");
const loadingBannerEl = document.getElementById("loadingBanner");

// ---------------------------------------------------------------------------
// Input Manager (Keyboard + Canvas Pointer + On-screen D-Pad / A / B)
// ---------------------------------------------------------------------------
const heldCodes = new Set();
const justPressedCodes = new Set();
const keyQueue = [];

const input = {
  up: 0, down: 0, left: 0, right: 0,
  upP: 0, downP: 0, leftP: 0, rightP: 0,
  a: 0, aP: 0,
  b: 0, bP: 0,
  lP: 0, rP: 0,
  startP: 0, selectP: 0,
  shift: 0,
  pointerX: -1, pointerY: -1,
  pointerDown: 0, pointerJustDown: 0, pointerJustUp: 0,
  typedChar: "", backspaceP: 0,
};

let pendingPointerDown = false;
let pendingPointerUp = false;

function mapCanvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: -1, y: -1 };
  const x = ((ev.clientX - rect.left) * W) / rect.width;
  const y = ((ev.clientY - rect.top) * H) / rect.height;
  return { x: Math.max(0, Math.min(W - 1, Math.round(x))), y: Math.max(0, Math.min(H - 1, Math.round(y))) };
}

function pushCodeDown(code, keyStr = "") {
  if (!heldCodes.has(code)) {
    justPressedCodes.add(code);
  }
  heldCodes.add(code);
  if (keyStr) keyQueue.push(keyStr);
}

function pushCodeUp(code) {
  heldCodes.delete(code);
}

function clearInputs() {
  justPressedCodes.clear();
  keyQueue.length = 0;
  pendingPointerDown = false;
  pendingPointerUp = false;
  input.upP = input.downP = input.leftP = input.rightP = 0;
  input.aP = input.bP = input.lP = input.rP = input.startP = input.selectP = 0;
  input.pointerJustDown = input.pointerJustUp = 0;
  input.typedChar = "";
  input.backspaceP = 0;
}

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(e.code)) {
    e.preventDefault();
  }
  audio.unlock();
  if (e.repeat) {
    // Re-assert held state in case blur/focus cleared heldCodes while key stayed down
    heldCodes.add(e.code);
    // Allow repeating navigation keys in menus
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Backspace"].includes(e.code)) {
      justPressedCodes.add(e.code);
    }
    return;
  }
  pushCodeDown(e.code, e.key);
});

window.addEventListener("keyup", (e) => {
  pushCodeUp(e.code);
});

window.addEventListener("blur", () => {
  heldCodes.clear();
  input.pointerDown = 0;
  clearInputs();
});

canvas.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary) return;
  e.preventDefault();
  audio.unlock();
  canvas.focus();
  const pt = mapCanvasPoint(e);
  input.pointerX = pt.x;
  input.pointerY = pt.y;
  input.pointerDown = 1;
  pendingPointerDown = true;
});

window.addEventListener("pointermove", (e) => {
  if (!e.isPrimary || !input.pointerDown) return;
  const pt = mapCanvasPoint(e);
  input.pointerX = pt.x;
  input.pointerY = pt.y;
});

function releaseCanvasPointer(e) {
  if (e && !e.isPrimary) return;
  if (input.pointerDown) {
    input.pointerDown = 0;
    pendingPointerUp = true;
  }
}

window.addEventListener("pointerup", releaseCanvasPointer);
window.addEventListener("pointercancel", releaseCanvasPointer);

// Wire on-screen mobile buttons
for (const btn of document.querySelectorAll("[data-key]")) {
  const code = btn.getAttribute("data-key");
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    pushCodeDown(code);
  });
  const release = (e) => {
    e.preventDefault();
    pushCodeUp(code);
  };
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("pointerleave", () => pushCodeUp(code));
}

function sampleInput() {
  const has = (c) => heldCodes.has(c) ? 1 : 0;
  const jp = (c) => justPressedCodes.has(c) ? 1 : 0;

  input.up = has("ArrowUp") | has("KeyW");
  input.down = has("ArrowDown") | has("KeyS");
  input.left = has("ArrowLeft") | has("KeyA");
  input.right = has("ArrowRight") | has("KeyD");

  input.upP = jp("ArrowUp") | jp("KeyW");
  input.downP = jp("ArrowDown") | jp("KeyS");
  input.leftP = jp("ArrowLeft") | jp("KeyA");
  input.rightP = jp("ArrowRight") | jp("KeyD");

  input.a = has("Enter") | has("Space") | has("KeyZ");
  input.aP = jp("Enter") | jp("Space") | jp("KeyZ");
  input.b = has("KeyX");
  input.bP = jp("KeyX");
  input.lP = jp("KeyQ") | jp("BracketLeft");
  input.rP = jp("KeyE") | jp("BracketRight");
  input.startP = jp("Escape") | jp("KeyP");
  input.selectP = jp("KeyM") | jp("Tab");
  input.shift = has("ShiftLeft") | has("ShiftRight");

  input.pointerJustDown = pendingPointerDown ? 1 : 0;
  input.pointerJustUp = pendingPointerUp ? 1 : 0;
  pendingPointerDown = false;
  pendingPointerUp = false;

  input.backspaceP = jp("Backspace");
  input.typedChar = "";
  for (const k of keyQueue) {
    if (k.length === 1 && /^[a-zA-Z]$/.test(k)) {
      input.typedChar = k;
      break;
    }
  }
  justPressedCodes.clear();
  keyQueue.length = 0;
}

// ---------------------------------------------------------------------------
// Core Engines
// ---------------------------------------------------------------------------
const packs = new PackStore();
const audio = new GameAudio("assets/audio");
const tilemap = new TilemapEngine(packs);
const world = new WorldEngine();
const narrative = new NarrativeEngine();
const ui = new UiMenus();
const minigamesA = new MinigamesA();
const minigamesB = new MinigamesB();
const chineseClass = new ChineseClass();
const save = SaveManager.load();

const runtimeOverlays = {
  fadeAlpha: 0,
  fadeTarget: 0,
  transitionKind: -1,
  transitionTimerMs: 0,
  shakeMs: 0,
  shakeFrames: 0,
  shakeAmp: 0,
  flashFrames: 0,
  flashOn: false,
  popupStrId: -1,
  giveItemId: -1,
  giveItemMs: 0,
  profileCardMs: 0,
  profileCardIdx: -1,
  chapterBannerMs: 0,
  mapTutorialActive: false,
  walkWaitEntityId: null,
  walkWaitMode: 0,
  activeMinigameReturnState: 15,
  activeMinigameId: -1,
  lastMinigameWon: false,
  lastMinigameScore: 0,
  toastText: "",
  toastMs: 0,
};

const gc = {
  width: W,
  height: H,
  packs,
  audio,
  tilemap,
  world,
  narrative,
  chineseClass,
  ui,
  save,
  sprites: null,
  input,
  state: {
    gameState: 2, // 2=Splash, 3=Title, 4=Loading, 6=MainMenu, 7=CharSelect, 15=World, 30=Minigame
    subState: 0,
    chapterP: save.chapterP || 11,
    roomQ: save.roomQ || 5,
    variantR: save.variantR || 0,
    storyO: save.storyO || 0,
    playerGender: save.gender || 0,
    playerName: save.playerName || (save.gender === 1 ? "Ben" : "Lena"),
    nowMs: 0,
  },

  setSubState(sub) {
    gc.state.subState = sub | 0;
  },

  showToast(textOrId, durMs = 2000) {
    const txt = typeof textOrId === "number" ? (packs.getString(textOrId) || `MSG ${textOrId}`) : String(textOrId || "");
    if (!txt) return;
    runtimeOverlays.toastText = txt;
    runtimeOverlays.toastMs = durMs;
  },

  saveGame(full = true) {
    gc.save.gender = gc.state.playerGender | 0;
    gc.save.playerName = gc.state.playerName || (gc.save.gender === 0 ? "Lena" : "Ben");
    gc.save.chapterP = gc.state.chapterP | 0;
    gc.save.roomQ = gc.state.roomQ | 0;
    gc.save.variantR = gc.state.variantR | 0;
    gc.save.storyO = gc.state.storyO | 0;
    gc.save.repLevel = world.reputation?.level | 0;
    gc.save.repXpTarget = world.reputation?.xpTarget | 0;
    gc.save.repXpChapterStart = world.reputation?.xpChapterStart | 0;
    if (full && world.backpack) {
      gc.save.invGlobalMask = world.backpack.packMask(true, gc.state.chapterP);
      gc.save.invChapterMask = world.backpack.packMask(false, gc.state.chapterP);
      gc.save.storyProgress = narrative.script?.storyProgress | 0;
      if (narrative.script?.vars) {
        gc.save.scriptVars = Array.from(narrative.script.vars);
      }
      if (narrative.script?.quests) {
        gc.save.quests = narrative.script.quests.map((q) => Array.from(q));
      }
      if (world.player) {
        gc.save.playerPxX = world.player.xQ8 >> 8;
        gc.save.playerPxY = world.player.yQ8 >> 8;
        gc.save.playerOutfit = world.player.c?.[1] ?? -1;
      }
      gc.save.huhsod = SaveManager.encodeHuhsod(world);
      gc.save.preservePos = true;
    }
    if (full) gc.save.hasSavedGame = true;
    SaveManager.persist(gc.save, full);
  },

  loadGame() {
    const loaded = SaveManager.load();
    Object.assign(gc.save, loaded);
    if (!gc.save.hasSavedGame) return false;
    gc.state.playerGender = gc.save.gender | 0;
    gc.state.playerName = gc.save.playerName || (gc.state.playerGender === 0 ? "Lena" : "Ben");
    gc.state.chapterP = gc.save.chapterP || 11;
    gc.state.roomQ = gc.save.roomQ || 5;
    gc.state.variantR = gc.save.variantR || 0;
    gc.state.storyO = gc.save.storyO || 0;
    if (gc.save.scriptVars && narrative.script?.vars) {
      for (let i = 0; i < Math.min(17, gc.save.scriptVars.length); i++) {
        narrative.script.vars[i] = gc.save.scriptVars[i] | 0;
      }
    }
    if (narrative.script) narrative.script.storyProgress = gc.save.storyProgress | 0;
    if (gc.save.quests && narrative.script?.quests) {
      for (let i = 0; i < Math.min(3, gc.save.quests.length); i++) {
        const src = gc.save.quests[i];
        if (src) for (let k = 0; k < Math.min(28, src.length); k++) narrative.script.quests[i][k] = src[k] | 0;
      }
      narrative.script.resolveQuestDoors();
    }
    gc.loadChapterRoom(gc.state.chapterP, gc.state.roomQ, {
      restoreSaveState: true,
      skipEntryController: true,
      variantR: gc.state.variantR,
    });
    if (gc.save.scriptVars && narrative.script?.vars) {
      for (let i = 0; i < Math.min(17, gc.save.scriptVars.length); i++) {
        narrative.script.vars[i] = gc.save.scriptVars[i] | 0;
      }
    }
    if (narrative.script) narrative.script.storyProgress = gc.save.storyProgress | 0;
    if (world.player && gc.save.playerOutfit >= 0) world.player.c[1] = gc.save.playerOutfit;
    return true;
  },

  resetGame() {
    Object.assign(gc.save, SaveManager.reset(gc.save));
    gc.state.playerGender = gc.save.gender;
    gc.state.playerName = gc.save.playerName;
    gc.state.chapterP = gc.save.chapterP;
    gc.state.roomQ = gc.save.roomQ;
    gc.state.variantR = gc.save.variantR;
    gc.state.storyO = gc.save.storyO;
    runtimeOverlays.toastMs = 0;
    runtimeOverlays.toastText = "";
    world.backpack.reset();
    world.reputation.reset();
    narrative.script.clear();
    chineseClass.close();
    gc.save.chineseProgress = { bestScore: 0, stars: 0, plays: 0 };
    gc.state.chapterP = 11;
    gc.state.roomQ = 5;
    gc.state.variantR = 0;
    gc.state.storyO = 0;
    syncStatusUi();
  },

  transitionTo(nextState, opts = {}) {
    clearInputs();
    gc.state.gameState = nextState | 0;
    if (nextState !== STATE_MINIGAME) {
      gc.state.subState = 0;
    }
    ui.onEnterState(gc, nextState, opts);

    if ([2, 3, 6, 7, 8, 9, 11, 16, 23, 24, 25].includes(nextState)) {
      if (nextState >= 6) audio.play(0, true);
    } else if (nextState === 15) {
      world._lastInChineseClassroom = world.isInChineseClassroom?.() ?? false;
      const bgm = world.getRoomBgmTrack?.() ?? ROOM_BGM[gc.state.roomQ] ?? 2;
      if (bgm >= 0) audio.play(bgm, true);
    } else if (nextState === 12 || nextState === 13 || nextState === 14) {
      // Keep room BGM softly or leave running
    }
    syncStatusUi();
  },

  loadChapterRoom(chapterP, roomQ, opts = {}) {
    gc.state.chapterP = chapterP | 0;
    if (opts.newChapter || opts.newGame) {
      const side = !!opts.side;
      let ff = gc.save.chapterUnlockFf | 0;
      if (chapterP === 11) ff = Math.max(ff, 1);
      else if (chapterP === 12) ff = Math.max(ff, side ? 4 : 3);
      else if (chapterP === 13) ff = Math.max(ff, side ? 6 : 5);
      else if (chapterP === 14) ff = Math.max(ff, side ? 8 : 7);
      else if (chapterP === 15) ff = Math.max(ff, side ? 10 : 9);
      else if (chapterP === 16) ff = Math.max(ff, 11);
      else if (chapterP === 17) ff = Math.max(ff, 2);
      gc.save.chapterUnlockFf = ff;
    }
    gc.state.playerGender = gc.save.gender ?? gc.state.playerGender;
    gc.state.playerName = gc.save.playerName || gc.state.playerName;
    narrative.closeDialog?.();
    if (opts.newGame) {
      gc.save.chapterUnlockFf = 1;
      world.backpack.reset();
      world.reputation.reset();
      narrative.script.clear();
      gc.save.repXpTarget = 0;
      gc.save.repLevel = 0;
      gc.save.repXpChapterStart = 0;
      gc.save.friendProfilesMask = 0;
      gc.save.invGlobalMask = 1;
      gc.save.invChapterMask = 0;
      gc.save.chineseProgress = { bestScore: 0, stars: 0, plays: 0 };
      world.backpack.addItem(0);
    }

    // loadRoom returns { actorIds, trigEntityIds } (f.java:3983-4003, 4060-4083); they are not stored on world
    const loadMeta = world.loadRoom(gc, chapterP, roomQ, opts);
    const resolvedQ = world.roomQ;
    gc.state.roomQ = resolvedQ;

    const chapPack = CHAPTER_PACKS[chapterP];
    const roomPack = ROOM_PACKS[resolvedQ];
    const roomBytes = packs.hasPack(roomPack) ? packs.openPackEntry(roomPack, 0) : null;
    const chapBytes = packs.hasPack(chapPack) ? packs.openPackEntry(chapPack, 0) : null;
    const chapCineBytes = packs.hasPack(chapPack) && packs.getPackCount(chapPack) > 1
      ? packs.openPackEntry(chapPack, 1)
      : null;

    narrative.loadChapterRoom(
      roomBytes,
      chapBytes,
      chapCineBytes,
      chapterP,
      resolvedQ,
      loadMeta?.actorIds || [],
      loadMeta?.trigEntityIds || []
    );
    narrative.script?.resolveQuestDoors();

    // Exact spawn resolution + f.fd entry script trigger (f.java:1943-1945, 3819-3824, 17050-17058)
    const pl = world.player;
    const hasDoorSpawn = !!(pl && opts.spawnX > 0 && opts.spawnY > 0);
    if (hasDoorSpawn) {
      pl.xQ8 = opts.spawnX << 8;
      pl.yQ8 = opts.spawnY << 8;
      pl.prevXQ8 = pl.xQ8;
      pl.prevYQ8 = pl.yQ8;
      if (opts.dir >= 0) pl.dir = opts.dir;
    }
    if (!opts.skipEntryController && world.spawnWarpId >= 0) {
      if (!hasDoorSpawn) {
        const warpEnt = world.findById(world.spawnWarpId) || world.findById(10000 + world.spawnWarpId);
        if (pl && warpEnt && warpEnt.type !== 3 && warpEnt.type !== 5 && warpEnt.xQ8 > 0 && warpEnt.yQ8 > 0) {
          pl.xQ8 = warpEnt.xQ8;
          pl.yQ8 = warpEnt.yQ8;
          pl.prevXQ8 = pl.xQ8;
          pl.prevYQ8 = pl.yQ8;
        }
      }
      narrative.script?.dispatchAction(116, world.spawnWarpId);
      narrative.update(gc, 0);
    }

    // Recover a spawn that landed outside the loaded map.
    if (pl) {
      const mapW = (gc.tilemap?.width || 0) * 16;
      const mapH = (gc.tilemap?.height || 0) * 16;
      const px = pl.xQ8 >> 8;
      const py = pl.yQ8 >> 8;
      const offMap = px < -128 || py < -128 || (mapW > 0 && px >= mapW + 128) || (mapH > 0 && py >= mapH + 128);
      if (offMap) {
        const warpEnt = world.spawnWarpId >= 0
          ? (world.findById(world.spawnWarpId) || world.findById(10000 + world.spawnWarpId))
          : null;
        if (warpEnt && warpEnt.xQ8 > 0 && warpEnt.yQ8 > 0) {
          pl.xQ8 = warpEnt.xQ8;
          pl.yQ8 = warpEnt.yQ8;
        } else {
          const doors = world.getDoors();
          const firstDoor = doors.find((d) => d.c?.[8] === 1) || doors[0];
          if (firstDoor) {
            pl.xQ8 = firstDoor.xQ8 + ((firstDoor.c?.[1] ?? 16) << 7);
            pl.yQ8 = firstDoor.yQ8 + ((firstDoor.c?.[2] ?? 16) << 8) + (28 << 8);
          }
        }
        pl.prevXQ8 = pl.xQ8;
        pl.prevYQ8 = pl.yQ8;
      }
      const zones = world.getCameraZones?.() || [];
      world.camera?.snapTo?.(pl.xQ8, pl.yQ8, true, mapW, mapH, zones);
    }

    world.updateAllScreenPos?.();
    if (!opts.stayInMinigame) {
      gc.transitionTo(15);
    }
    syncStatusUi();
  },

  startMinigame(mgIdOrSub, opts = {}) {
    const isSub = mgIdOrSub >= 20 && mgIdOrSub <= 26;
    const mgId = isSub ? MG_SUBSTATES.indexOf(mgIdOrSub) : (mgIdOrSub | 0);
    const subState = MG_SUBSTATES[mgId] ?? 20;
    const quickPlay = !!opts.quickPlay;
    runtimeOverlays.activeMinigameReturnState = opts.returnState ?? (quickPlay ? 23 : 15);
    runtimeOverlays.activeMinigameId = mgId;
    runtimeOverlays.lastMinigameWon = false;

    // Live-room minigames (22 Basketball, 23 Dance, 24 Balloon) load their court/hall/courtyard first
    if (quickPlay || subState === 22 || subState === 23 || subState === 24) {
      const sp = MINIGAME_SPAWNS[mgId] || [11, 5, 200, 200, 0];
      if (quickPlay || gc.state.roomQ !== sp[1]) {
        gc.loadChapterRoom(sp[0], sp[1], {
          spawnX: sp[2],
          spawnY: sp[3],
          skipEntryController: true,
          stayInMinigame: true,
        });
      }
    }

    clearInputs();
    runtimeOverlays.minigamePaused = false;
    runtimeOverlays.minigamePauseCursor = 0;
    if (world.questArrow) world.questArrow.hidden = true;
    gc.state.gameState = STATE_MINIGAME;
    gc.state.subState = subState;
    if (subState === 20 || subState === 21 || subState === 22 || subState === 26) {
      minigamesA.start(gc, subState, { ...opts, mgId, quickPlay });
    } else {
      minigamesB.start(gc, subState, { ...opts, mgId, quickPlay });
    }
    syncStatusUi();
  },

  finishMinigame(res) {
    runtimeOverlays.minigamePaused = false;
    runtimeOverlays.minigamePauseCursor = 0;
    runtimeOverlays.lastMinigameWon = !!res?.won;
    runtimeOverlays.lastMinigameScore = res?.score | 0;
    if (res?.quickPlay && runtimeOverlays.activeMinigameId >= 0) {
      gc.save.minigamesMask = (gc.save.minigamesMask | (1 << runtimeOverlays.activeMinigameId)) >>> 0;
    }
    if (res?.unlockAchievementId >= 0) {
      gc.save.achievementsMask = (gc.save.achievementsMask | (1 << res.unlockAchievementId)) >>> 0;
      gc.showToast(packs.getString(1224 + (res.unlockAchievementId << 1)) || "Achievement Unlocked!", 2500);
    }
    if (!res?.quickPlay && res?.rewardXp > 0 && world.reputation) {
      world.reputation.addXp(res.rewardXp);
      gc.saveGame(true);
    } else if (res?.quickPlay) {
      gc.saveGame(false);
    }
    // Story minigames fire the success or fail trigger from opcode 156 (f.java:17683-17685).
    if (!res?.quickPlay) {
      const score = res?.score | 0;
      const trig = score >= (runtimeOverlays.mgScoreNeed | 0)
        ? runtimeOverlays.mgWinTrigger | 0
        : runtimeOverlays.mgFailTrigger | 0;
      if (trig > 0) narrative.script?.dispatchAction?.(116, trig);
    }
    gc.transitionTo(runtimeOverlays.activeMinigameReturnState || 15);
  },
};

// Expose globally for QA/debugging
window.gc = gc;

// ---------------------------------------------------------------------------
// DiaHost & ScriptHost Wiring for NarrativeEngine
// ---------------------------------------------------------------------------
function installNarrativeHosts() {
  const dui = narrative.dialogUi;

  const diaHost = {
    getGender: () => gc.state.playerGender | 0,
    getMood: () => dui.convMood | 0,
    setMood: (v) => {
      dui.convMood = v | 0;
      if (world.convMeter) world.convMeter.mood = dui.convMood;
    },
    setMoodDisplay: (v) => {
      dui.convMoodDisplay = v | 0;
      if (world.convMeter) world.convMeter.display = dui.convMoodDisplay;
    },
    getMoodMax: () => dui.convMoodMax || 100,
    setMoodMax: (v) => {
      dui.convMoodMax = Math.max(1, v | 0);
      if (world.convMeter) world.convMeter.max = dui.convMoodMax;
    },
    getMoodTarget: () => dui.convMoodTarget | 0,
    setMoodTarget: (v) => {
      dui.convMoodTarget = v | 0;
      if (world.convMeter) world.convMeter.target = dui.convMoodTarget;
    },
    setDialogParam: (v) => {
      gc.state.dialogParam = v | 0;
    },
    getScriptVar: (idx) => narrative.script?.vars?.[idx] ?? 0,
    cameraShake: (amp, dur) => {
      runtimeOverlays.shakeAmp = amp | 0;
      runtimeOverlays.shakeFrames = dur > 0 ? dur : 8;
      runtimeOverlays.shakeMs = (runtimeOverlays.shakeFrames * 40);
    },
    setFade: (alpha) => {
      runtimeOverlays.fadeAlpha = Math.max(0, Math.min(255, alpha | 0));
    },
    vibrate: () => {
      if (gc.save.vibrationOn) {
        runtimeOverlays.shakeAmp = 2;
        runtimeOverlays.shakeMs = 120;
      }
    },
    playSfx: (id) => audio.play(id, false),
  };

  const scriptHost = {
    getPlayerId: () => world.player?.id ?? -2,
    getGender: () => gc.state.playerGender | 0,
    getCurrentRoomQ: () => gc.state.roomQ | 0,
    getRoomDoors: () => world.getDoors(),
    onQuestChanged: () => narrative.script?.resolveQuestDoors(),
    setSubState: (sub) => {
      gc.setSubState(sub);
      if ((sub | 0) === 27) ui.enterCredits();
    },
    getSubState: () => gc.state.subState | 0,
    saveGame: () => gc.saveGame(true),
    returnToMainMenu: () => gc.transitionTo(6),
    randomRange: (lo, hi) => packs.rng.nextRange(lo, hi),
    playSound: (id, loop) => audio.play(id, !!loop),
    cameraShake: (amp, dur) => {
      runtimeOverlays.shakeAmp = amp | 0;
      runtimeOverlays.shakeFrames = dur > 0 ? dur : 8;
      runtimeOverlays.shakeMs = (runtimeOverlays.shakeFrames * 40);
    },
    setFade: (alpha) => {
      runtimeOverlays.fadeAlpha = Math.max(0, Math.min(255, alpha | 0));
    },
    getCameraPosPx: () => ({ x: world.camera.camX | 0, y: world.camera.camY | 0 }),
    setCameraPosPx: (x, y) => {
      world.camera.locked = true;
      world.camera.cineOverride = true;
      world.camera.xQ8 = (x | 0) << 8;
      world.camera.yQ8 = (y | 0) << 8;
    },
    lockCameraToEntity: (id) => {
      if (id === -2 || id === world.player?.id) {
        world.camera.locked = false;
        world.camera.cineOverride = false;
        world.camera.setTarget(-2);
      } else {
        world.camera.locked = false;
        world.camera.cineOverride = false;
        world.camera.setTarget(id);
      }
    },
    setCameraLock: (locked, xQ8, yQ8) => {
      world.camera.locked = !!locked;
      if (locked) {
        world.camera.xQ8 = Math.max(0, ((xQ8 >> 8) - (W >> 1)) << 8);
        world.camera.yQ8 = Math.max(0, ((yQ8 >> 8) - (H >> 1)) << 8);
      }
    },
    setEntityAnim: (id, anim, loops = -1) => world.setEntityAnim(id, anim, loops),
    isEntityAnimFinished: (id) => {
      const e = world.findById(id);
      return !e || e.bodyFinished !== false;
    },
    setEntityHidden: (id, hidden) => world.setEntityHidden(id, !!hidden),
    setEntityFlagsBits: (id, mask, add) => {
      const e = world.findById(id);
      if (!e) return;
      if (add) e.flags = (e.flags | mask) | 0;
      else e.flags = (e.flags & ~mask) | 0;
    },
    setEntityParam0BySlot: (slot, val) => {
      const e = world.actorList?.[slot];
      if (e && e.c) e.c[0] = val | 0;
    },
    setTriggerParamBySlot: (slot, idx, val, active) => {
      const e = world.triggerList?.[slot];
      if (!e || !e.c) return;
      e.c[idx] = val | 0;
      if (idx === 0) e.hidden = !active;
    },
    dispatchTrigger: (id, callerId = -1) => {
      if (world.triggerEntityController?.(id, narrative.script, gc)) return true;
      return narrative.script?.startCinematic?.(id, false) || false;
    },
    teleportEntity: (id, tx, ty, snapCam) => {
      world.teleportEntity(id, tx, ty);
      if (snapCam && (id === -2 || id === world.player?.id)) {
        world.camera.xQ8 = Math.max(0, (tx - (W >> 1)) << 8);
        world.camera.yQ8 = Math.max(0, (ty - (H >> 1)) << 8);
      }
    },
    snapEntityForCine: (id, x, y) => {
      const e = world.findById(id);
      if (e) {
        e.xQ8 = x << 8;
        e.yQ8 = y << 8;
        e.prevXQ8 = e.xQ8;
        e.prevYQ8 = e.yQ8;
      }
    },
    clearCineActorRef: () => {},
    setAuxEntityPosPx: () => {},
    setAuxEntityAnim: () => {},
    setAuxEntityFlags: () => {},
    setNpcForced: (npcId, on) => {
      const e = world.findById(npcId);
      if (e) e.forcedScript = !!on;
    },
    setNpcFlag137: (npcId) => {
      const e = world.findById(npcId);
      if (e && e.c) e.c[17] = 1;
    },
    setDoorState: (doorId, st) => {
      const d = world.findById(doorId);
      if (d && d.c) d.c[8] = st | 0;
    },
    applyOutfit: (entityId, outfit, portrait, pal) => {
      const ent = (entityId | 0) === -2 ? world.player : world.findById(entityId);
      if (!ent?.c) return;
      const spriteIdx = ent.spriteIdx ?? ent.s ?? (ent === world.player ? (gc.state.playerGender === 0 ? 3 : 2) : 2);
      ent.c[1] = remapCharOutfit(spriteIdx, outfit | 0);
      if ((portrait | 0) >= 0) {
        ent.portraitIdx = portrait | 0;
        ent.c[2] = portrait | 0;
        ent.u = portrait | 0;
      }
      if ((pal | 0) >= 0) ent.c[4] = pal | 0;
    },
    setOutfitGlobalLock: () => {},
    setRoomVariantR: (r) => {
      gc.state.variantR = r | 0;
      tilemap.setVariant?.(r | 0);
    },
    getActiveSpeakerId: () => dui.speakerId ?? -1,
    isActiveSpeakerNpc: () => dui.speakerSide === 0 && dui.speakerId >= 0,
    startDialog: (strId, speakerId, anim = 0, genderFlag = 0) => {
      const ent = world.findById(speakerId);
      const isPl = speakerId === -2 || (world.player && speakerId === world.player.id);
      const rawIdx = isPl ? (gc.state.playerGender === 0 ? 7 : 0) : (ent?.portraitIdx >= 0 ? ent.portraitIdx : (ent?.c?.[4] >= 0 ? ent.c[4] : speakerId));
      const pIdx = rawIdx >= 0 && rawIdx < 14 ? rawIdx : -1;
      narrative.openDialog(strId, pIdx, anim, isPl ? 1 : genderFlag, gc);
    },
    pollDialog: () => dui.mode === 0,
    giveItem: (itemId) => {
      world.backpack?.addItem(itemId);
      gc.saveGame(true);
    },
    removeItem: (itemId) => {
      world.backpack?.removeItem(itemId);
      gc.saveGame(true);
    },
    walkEntityTo: (id, tx, ty, mode) => world.walkEntityTo(id, tx, ty, mode),
    npcWalkToObj: (npcId, objId) => world.npcWalkToObj(npcId, objId),
    setNpcFlag134: (npcId) => world.setNpcFlag134(npcId),
    setPropOcclusion: (propId, mode) => world.setPropOcclusion(propId, mode),
    addReputation: (delta) => world.reputation?.addXp(delta | 0),
    isReputationSettled: () => !!world.reputation?.isSettled?.(),
    flashWhite: (frames) => {
      runtimeOverlays.flashFrames = Math.max(0, frames | 0);
      runtimeOverlays.flashOn = false;
    },
    startGiveItemPopup: (itemId) => {
      runtimeOverlays.giveItemId = itemId;
      runtimeOverlays.giveItemMs = 1500;
      gc.showToast(packs.getString(1700 + (itemId % 100)) || `Got item #${itemId}`, 1500);
    },
    pollGiveItemPopup: (dt) => {
      runtimeOverlays.giveItemMs -= dt;
      return runtimeOverlays.giveItemMs <= 0;
    },
    startConversation: (entryId, arg) => {
      narrative.startConversation(entryId, arg, {}, gc);
    },
    isConversationDone: () => dui.mode !== 7 && dui.mode !== 8,
    startPopup: (strId) => {
      runtimeOverlays.popupStrId = strId;
      if ((strId | 0) > 0) narrative.openPopup(strId, gc);
    },
    pollPopup: () => dui.mode === 0,
    startMinigame: (a0, a1, a2, a3, a4) => {
      const mgId = (a0 | 0) >= 20 ? MG_SUBSTATES.indexOf(a0 | 0) : Math.max(0, Math.min(6, a0 | 0));
      runtimeOverlays.mgScoreNeed = a1 | 0;
      runtimeOverlays.mgWinTrigger = a2 | 0;
      runtimeOverlays.mgFailTrigger = a3 | 0;
      const tutorial = (a4 | 0) === 1 || (a4 | 0) < 0;
      gc.startMinigame(mgId, { tutorial, returnState: 15, quickPlay: false });
    },
    pollMinigame: () => gc.state.gameState !== STATE_MINIGAME,
    startWaitWalkTo: (id, tx, ty, mode) => {
      runtimeOverlays.walkWaitEntityId = id;
      runtimeOverlays.walkWaitMode = mode;
      world.walkEntityTo(id, tx, ty, mode);
    },
    pollWaitWalkTo: (id) => {
      if (id === -2 || id === world.player?.id) return !world.playerWalk;
      const e = world.findById(id);
      if (!e) return true;
      const state = e.c?.[9] ?? 0;
      return state !== 1 && state !== 2;
    },
    stepSmoothMove: (id, dx, dy, ms, dt) => {
      const e = id === -2 ? world.player : world.findById(id);
      if (!e || ms <= 0) return true;
      const frac = Math.min(1, dt / ms);
      e.xQ8 += Math.round((dx << 8) * frac);
      e.yQ8 += Math.round((dy << 8) * frac);
      return true;
    },
    pollChoiceQuiz: (s1, s2, s3, s4) => {
      // Opcode 160/164: arg1/arg2 are the two lines, arg3/arg4 are the result triggers (f.java:2268-2344).
      if (dui.mode === 0 && !runtimeOverlays._choiceOpen) {
        runtimeOverlays._choiceOpen = true;
        runtimeOverlays._choiceTriggers = [s3 | 0, s4 | 0];
        narrative.openChoicePrompt(s1 | 0, s2 | 0, -1, gc);
        return false;
      }
      if (dui.mode === 0 && runtimeOverlays._choiceOpen) {
        runtimeOverlays._choiceOpen = false;
        const pick = dui.choiceCursor === 1 ? 1 : 0;
        narrative.script.vars[0] = pick;
        const trig = runtimeOverlays._choiceTriggers?.[pick] | 0;
        if (trig > 0) narrative.script?.dispatchAction?.(116, trig);
        return true;
      }
      return false;
    },
    pollBranchChoice: (s1, s2, s3, s4) => scriptHost.pollChoiceQuiz(s1, s2, s3, s4),
    startMapTutorial: () => {
      runtimeOverlays.mapTutorialActive = false;
      gc.transitionTo(21);
    },
    pollMapTutorial: () => gc.state.gameState !== 21,
    startProfileCard: (id) => {
      if (id >= 0 && id < 14) gc.save.friendProfilesMask = (gc.save.friendProfilesMask | (1 << id)) >>> 0;
      runtimeOverlays.profileCardIdx = id;
      runtimeOverlays.profileCardMs = 1500;
    },
    pollProfileCard: (dt) => {
      runtimeOverlays.profileCardMs -= dt;
      return runtimeOverlays.profileCardMs <= 0;
    },
    startChapterBanner: () => {
      runtimeOverlays.chapterBannerMs = 2200;
    },
    pollChapterBanner: (dt) => {
      runtimeOverlays.chapterBannerMs -= dt;
      return runtimeOverlays.chapterBannerMs <= 0;
    },
    startTransition: (kind) => {
      runtimeOverlays.transitionKind = kind;
      runtimeOverlays.transitionTimerMs = 500;
    },
    isTransitionDone: () => runtimeOverlays.transitionTimerMs <= 0,
    unlockAchievement: (id) => {
      if (id >= 0) {
        gc.save.achievementsMask = (gc.save.achievementsMask | (1 << id)) >>> 0;
        gc.saveGame(false);
        const title = packs.getString(1224 + (id << 1)) || "Achievement Unlocked!";
        const desc = packs.getString(1225 + (id << 1)) || "";
        gc.showToast(desc ? title + "\n" + desc : title, 3200);
      }
    },
    collectPickup: (id) => {
      const e = world.findById(id);
      if (e) world.collectEntity(e, gc);
    },
    // op 128 args are (q, x, y, p, m, m2) (f.java:16403-16404, 16986-17000; c.java:5045)
    roomWarp: (q, x, y, p, m, m2) => {
      const np = p > 0 ? p : gc.state.chapterP;
      const nq = q > 0 ? q : gc.state.roomQ;
      const chapterChange = np !== gc.state.chapterP;
      ui.pendingLoad = {
        chapterP: np,
        roomQ: nq,
        opts: { spawnX: x, spawnY: y },
      };
      gc.transitionTo(4, {
        loadMode: chapterChange ? 1 : 2,
        loadTarget: 15,
        loadTotal: chapterChange ? 107 : 13,
      });
    },
    onCineAction: () => {},
  };

  narrative.attachHosts(diaHost, scriptHost);
}

// ---------------------------------------------------------------------------
// SpriteBank Loader
// ---------------------------------------------------------------------------
function loadSpritePackEntry(packPath, idx) {
  const bytes = packs.openPackEntry(packPath, idx);
  if (!bytes) return null;
  const spr = new BSprite(bytes, `${packPath}[${idx}]`);
  if (!spr || (!spr.frames?.length && !spr.anims?.length)) return null;
  if (packPath === "/7" && packs.hasPack("/8")) {
    const mmCount = packs.getPackCount("/8");
    const i0 = idx << 1;
    const i1 = i0 + 1;
    if (i0 < mmCount) {
      const m0 = packs.openPackEntry("/8", i0);
      if (m0 && m0.length > 0) spr.setModuleMapping(0, m0);
    }
    if (i1 < mmCount) {
      const m1 = packs.openPackEntry("/8", i1);
      if (m1 && m1.length > 0) spr.setModuleMapping(1, m1);
    }
  }
  return spr;
}

function buildSprites() {
  const fontCharmap = packs.openPackEntry("/3", 0);
  const fx21 = loadSpritePackEntry("/7", 44);
  // Dialog icons are \[sprite|pal|anim] and draw from a[15] = /7[31] (f.java:2739, f.java:89).
  const fx15 = loadSpritePackEntry("/7", 31);
  const font1 = new BitmapFont(loadSpritePackEntry("/3", 1), fontCharmap, fx15);
  const font2 = new BitmapFont(loadSpritePackEntry("/3", 2), fontCharmap, fx15);
  const font3 = new BitmapFont(loadSpritePackEntry("/3", 3), fontCharmap, fx15);
  const mg36 = loadSpritePackEntry("/7", 36);
  const fontMath = mg36 ? new BitmapFont(mg36, packs.openPackEntry("/7", 35), null) : font3;

  const itemChapterSprites = [];
  for (let i = 0; i < 6; i++) itemChapterSprites.push(loadSpritePackEntry("/7", 24 + i));

  const loadCustomImage = (file) => {
    const img = new Image();
    img.src = versionedAssetUrl(`assets/custom/${file}`);
    return img;
  };

  return {
    BSprite,
    gateGuard: loadCustomImage("gate-guard.png"),
    flBuilding: loadCustomImage("fl-building.png"),
    busStop: loadCustomImage("bus-stop.png"),
    foodStall1: loadCustomImage("food-stall-1.png"),
    foodStall2: loadCustomImage("food-stall-2.png"),
    campusSign: loadCustomImage("campus-sign.png"),
    cnClassroomBoard: loadCustomImage("cn-classroom-board.png"),
    logo6: loadSpritePackEntry("/6", 0),
    ui9: loadSpritePackEntry("/7", 21),
    ui10: loadSpritePackEntry("/7", 22),
    itemGlobal7: loadSpritePackEntry("/7", 23),
    itemChapterSprites,
    itemChapter: (chapterP) => {
      const idx = chapterP >= 11 && chapterP <= 16 ? chapterP - 11 : 0;
      return itemChapterSprites[idx] || itemChapterSprites[0];
    },
    fx14: loadSpritePackEntry("/7", 30),
    fx15,
    ui11: loadSpritePackEntry("/7", 32),
    props17: loadSpritePackEntry("/7", 33),
    mg34: loadSpritePackEntry("/7", 34),
    mg36,
    mg37: loadSpritePackEntry("/7", 37),
    mg38: loadSpritePackEntry("/7", 38),
    mg39: loadSpritePackEntry("/7", 39),
    mg40: loadSpritePackEntry("/7", 40),
    burst18: loadSpritePackEntry("/7", 41),
    ticker20: loadSpritePackEntry("/7", 43),
    fx21,
    spark23: loadSpritePackEntry("/7", 45),
    touch36: loadSpritePackEntry("/7", 46),
    kb37: loadSpritePackEntry("/7", 47),
    font1,
    font2,
    font3,
    fontMath,
    font: (id) => (id === 1 ? font1 : id === 3 ? font3 : id === 33 ? fontMath : font2),
    charBody: (idx) => world.charSprites?.[idx] || null,
    portrait: (idx) => world.portraitSprites?.[idx] || null,
    prop: (idx) => world.propSprites?.[idx] || null,
  };
}

function syncStatusUi() {
  if (hudRoomEl) {
    const st = gc.state.gameState;
    let label = "Splash";
    if (st === 3) label = "Title";
    else if (st === 4) label = "Loading";
    else if (st === 6) label = "Main Menu";
    else if (st === 7) label = "Character Select";
    else if (st === 9) label = "Chapters";
    else if (st === 12) label = "Paused";
    else if (st === 21) label = "Map";
    else if (st === 23) label = "Mini-Games";
    else if (st === STATE_MINIGAME) {
      const mNames = { 20: "Math", 21: "Arcade", 22: "Basketball", 23: "Dance", 24: "Water Balloon", 25: "Queens", 26: "History" };
      label = mNames[gc.state.subState] || "Minigame";
    } else if (st === 15) {
      label = (gc.state.roomQ === 2 && world.player && world.isInChineseClassroom?.())
        ? "Toà Ngoại Ngữ · Lớp Tiếng Trung (2F)"
        : `Ch.${gc.state.chapterP - 10} · ${packs.getString(1108 + gc.state.roomQ) || ("Room " + gc.state.roomQ)}`;
    }
    hudRoomEl.textContent = label;
  }
  if (hudRepEl) {
    hudRepEl.textContent = `Lv ${(world.reputation?.level ?? 0) + 1}`;
  }
  if (btnAudioEl) {
    btnAudioEl.textContent = audio.isEnabled() ? "Sound: ON" : "Sound: OFF";
  }
}

// Header controls
btnAudioEl?.addEventListener("click", () => {
  audio.unlock();
  const next = !audio.isEnabled();
  audio.setEnabled(next);
  gc.save.soundOn = next;
  gc.saveGame(false);
  if (next) {
    const bgm = gc.state.gameState === 15
      ? (world.getRoomBgmTrack?.() ?? ROOM_BGM[gc.state.roomQ] ?? 2)
      : 0;
    if (bgm >= 0) audio.play(bgm, true);
  }
  syncStatusUi();
  canvas.focus();
});

btnMapEl?.addEventListener("click", () => {
  audio.unlock();
  if (gc.state.gameState === 15 && !narrative.isScriptRunning() && !narrative.isCutsceneActive()) {
    gc.transitionTo(21);
  } else if (gc.state.gameState === 21) {
    gc.transitionTo(15);
  }
  canvas.focus();
});

btnPauseEl?.addEventListener("click", () => {
  audio.unlock();
  if (gc.state.gameState === 15) gc.transitionTo(12);
  else if (gc.state.gameState === 12) gc.transitionTo(15);
  canvas.focus();
});

// ---------------------------------------------------------------------------
// Main Update / Render Loop
// ---------------------------------------------------------------------------
let playTimePersistMs = 0;
const PLAYTIME_PERSIST_INTERVAL_MS = 10_000;

function updateFrame(dtMs) {
  gc.state.nowMs += dtMs;
  if (shouldCountPlayTime({
    gameState: gc.state.gameState,
    subState: gc.state.subState,
    minigamePaused: runtimeOverlays.minigamePaused || (gc.state.subState === 21 && minigamesA.arcade.paused),
    hidden: document.hidden,
  })) {
    gc.save.playTimeMs = Math.max(0, Number(gc.save.playTimeMs) || 0) + dtMs;
    playTimePersistMs += dtMs;
    if (playTimePersistMs >= PLAYTIME_PERSIST_INTERVAL_MS) {
      SaveManager.persistPlayTime(gc.save);
      playTimePersistMs %= PLAYTIME_PERSIST_INTERVAL_MS;
    }
  }
  sampleInput();

  if (runtimeOverlays.toastMs > 0) runtimeOverlays.toastMs = Math.max(0, runtimeOverlays.toastMs - dtMs);
  if (runtimeOverlays.shakeFrames > 0) {
    runtimeOverlays.shakeFrames--;
    runtimeOverlays.shakeMs = runtimeOverlays.shakeFrames * 40;
  }
  if (runtimeOverlays.transitionTimerMs > 0) runtimeOverlays.transitionTimerMs = Math.max(0, runtimeOverlays.transitionTimerMs - dtMs);

  const st = gc.state.gameState;
  if (st === STATE_MINIGAME) {
    // Arcade (subState 21) draws i==12 itself. Other minigames use this overlay (f.java:19289-19306).
    if (gc.state.subState !== 21) {
      if (runtimeOverlays.minigamePaused) {
        const n = PAUSE_MENU_IDS.length;
        const row = 33;
        const startY = 125 - (n - 1) * (row >> 1);
        const cur = runtimeOverlays.minigamePauseCursor | 0;
        if (input.startP || input.bP) {
          runtimeOverlays.minigamePaused = false;
          audio.play(10, false);
          return;
        }
        if (input.upP) { runtimeOverlays.minigamePauseCursor = (cur + n - 1) % n; audio.play(10, false); }
        if (input.downP) { runtimeOverlays.minigamePauseCursor = (cur + 1) % n; audio.play(10, false); }
        let confirm = false;
        if (input.pointerJustDown) {
          for (let i = 0; i < n; i++) {
            if (hitRect(input.pointerX, input.pointerY, 86, startY + i * row - 16, 228, row)) {
              runtimeOverlays.minigamePauseCursor = i;
              confirm = true;
              break;
            }
          }
        } else if (input.aP) {
          confirm = true;
        }
        if (confirm) {
          runtimeOverlays.minigamePaused = false;
          if (PAUSE_MENU_IDS[runtimeOverlays.minigamePauseCursor | 0] === 74) {
            gc.finishMinigame({ won: false, score: 0, rewardXp: 0, quickPlay: runtimeOverlays.activeMinigameReturnState === 23 });
          } else {
            audio.play(10, false);
          }
        }
        return;
      }
      if (input.startP) {
        runtimeOverlays.minigamePaused = true;
        runtimeOverlays.minigamePauseCursor = 0;
        audio.play(10, false);
        return;
      }
    }
    if (gc.state.subState === 20 || gc.state.subState === 21 || gc.state.subState === 22 || gc.state.subState === 26) {
      minigamesA.update(gc, dtMs);
    } else {
      minigamesB.update(gc, dtMs);
    }
    return;
  }

  if (st === 15 && gc.state.subState === 27) {
    if (ui.updateCredits(gc, dtMs)) {
      gc.saveGame(true);
      gc.transitionTo(6);
    }
    return;
  }

  if (st === 15 && (gc.state.subState === 9 || narrative.dialogUi?.mode === 9)) {
    narrative.update(gc, dtMs);
    world.update(gc, dtMs);
    return;
  }

  if (st === 15 && chineseClass.isActive()) {
    chineseClass.update(gc, dtMs);
    // If the lesson just finished/closed on this same Enter press, do not let
    // world.update() re-trigger the teacher interact with the stale aP flag.
    if (chineseClass.isActive()) world.update(gc, dtMs);
    return;
  }

  if (st === 15) {
    // World Exploration, Narrative, Cutscenes & HUD shortcuts
    if ((narrative.dialogUi?.mode ?? 0) !== 0 || narrative.isCutsceneActive() || narrative.isScriptRunning()) {
      if (narrative.isCutsceneActive() && (input.lP || (input.pointerJustDown && hitRect(input.pointerX, input.pointerY, 4, 202, 58, 34)))) {
        narrative.script?.endForegroundCinematic?.(true);
      } else if (narrative.isCutsceneActive() && input.pointerJustDown && hitRect(input.pointerX, input.pointerY, 360, 200, 36, 36)) {
        gc.transitionTo(12);
        return;
      } else if ((narrative.dialogUi?.mode ?? 0) === 1 && (input.startP || (input.pointerJustDown && hitRect(input.pointerX, input.pointerY, 360, 2, 40, 40)))) {
        audio.play(10, false);
        gc.transitionTo(12);
        return;
      }
      narrative.update(gc, dtMs);
      world.update(gc, dtMs);
      return;
    }
    const dialogOpen = (narrative.dialogUi?.mode ?? 0) === 1;
    const pauseHit = dialogOpen
      ? hitRect(input.pointerX, input.pointerY, 360, 2, 40, 40)
      : hitRect(input.pointerX, input.pointerY, 360, 200, 36, 36);
    if (input.startP || (input.pointerJustDown && pauseHit)) {
      audio.play(10, false);
      gc.transitionTo(12);
      return;
    }
    if (input.selectP) {
      audio.play(10, false);
      gc.transitionTo(21);
      return;
    }
    world.update(gc, dtMs);
    narrative.update(gc, dtMs);
    syncStatusUi();
    return;
  }

  ui.update(gc, dtMs);
}

function renderFrame() {
  ctx.save();
  if (runtimeOverlays.shakeFrames > 0 && runtimeOverlays.shakeAmp > 0) {
    // c.java:3356-3362 offsets the camera by a random value in [-K, K] each tick.
    const k = runtimeOverlays.shakeAmp | 0;
    const sx = Math.floor(Math.random() * (k * 2 + 1)) - k;
    const sy = Math.floor(Math.random() * (k * 2 + 1)) - k;
    ctx.translate(sx, sy);
  }

  const st = gc.state.gameState;
  if (st === STATE_MINIGAME) {
    if (gc.state.subState === 20 || gc.state.subState === 21 || gc.state.subState === 22 || gc.state.subState === 26) {
      minigamesA.render(ctx, gc);
    } else {
      minigamesB.render(ctx, gc);
    }
    if (gc.state.subState !== 21 && runtimeOverlays.minigamePaused) {
      // f.java:19289-19306 i==12: black fill + a[9] frame 215+(bj<<1). Frame 19 is o==5 only.
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);
      const ui9 = gc.sprites?.ui9;
      const ui11 = gc.sprites?.ui11;
      const f2 = gc.sprites?.font2;
      const bj = 0;
      ui9?.drawFrame?.(ctx, 215 + (bj << 1), 200, 120, 0, 0, null);
      const n = PAUSE_MENU_IDS.length;
      const row = 33;
      let y = 125 - (n - 1) * (row >> 1);
      const cur = runtimeOverlays.minigamePauseCursor | 0;
      for (let i = 0; i < n; i++) {
        ui11?.drawFrame?.(ctx, 8, 200, y, 0, 0, null);
        if (i === cur) ui11?.drawFrame?.(ctx, 9, 200, y, 0, 0, null);
        const label = (packs.getString(PAUSE_MENU_IDS[i]) || `M ${PAUSE_MENU_IDS[i]}`).toUpperCase();
        f2?.drawString?.(ctx, label, 200, y, 6, 3);
        y += row;
      }
    }
  } else if (st === 15 && gc.state.subState === 27) {
    ui.drawCredits(gc, ctx);
  } else if (st === 15) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);
    world.render(ctx, gc);
    if (!narrative.isCutsceneActive() && !narrative.isConversationActive?.()) {
      ui.drawHud(gc, ctx);
    }
    narrative.draw(ctx, gc);
    chineseClass.render(ctx, gc);
    if (narrative.isCutsceneActive()) {
      // Capture: cyan SKIP at bottom-left, round green pause at bottom-right. /7[46] frames 78 and 67.
      const touch36 = gc.sprites?.touch36;
      touch36?.drawFrame?.(ctx, 78, 0, 239, 0, 0, null);
      touch36?.drawFrame?.(ctx, 67, 400, 240, 0, 0, null);
    }

    if (runtimeOverlays.chapterBannerMs > 0) {
      // f.java:12435-12449 draws a[9] (ui9 / pack_7[21]) frame 228 with the label,
      // not an invented fillRect panel.
      const ui9 = gc.sprites?.ui9;
      ui9?.drawFrame?.(ctx, 228, 200, 116, 0, 0, null);
      const chTitle = packs.getString(75 + gc.state.chapterP - 11) || `Chapter ${gc.state.chapterP - 10}`;
      gc.sprites?.font3?.drawString?.(ctx, chTitle.toUpperCase(), 200, 116, 0, 3);
    }
  } else {
    ui.render(gc, ctx);
  }

  if (st === 15 && chineseClass.isActive()) {
    // A quiz prompt must stay readable; discard older wayfinding and achievement toasts during class.
    runtimeOverlays.toastMs = 0;
    runtimeOverlays.toastText = "";
  }
  if (runtimeOverlays.toastMs > 0 && runtimeOverlays.toastText) {
    // f.java:6742-6753 H() — black then 1052784 bar at y=49/50, font a[1] pal 4 at y=60.
    // Wrap long ASCII campus labels within the 400px canvas while keeping the original short-toast layout.
    const font = gc.sprites?.font1;
    const lines = String(runtimeOverlays.toastText).split("\n").flatMap((line) => {
      if (!font?.wrapText) return [line];
      return font.wrapText(line, 380).map((wrapped) => wrapped.text);
    });
    const lineStep = 14;
    // Reserve one full line-step below the last top-anchored line so multi-line toasts stay inside the bar.
    const eW = 18 + (lines.length + 1) * lineStep;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 49, 400, eW + 2);
    ctx.fillStyle = "#101070";
    ctx.fillRect(0, 50, 400, eW);
    lines.forEach((line, i) => {
      font?.drawString?.(ctx, line, 200, 60 + i * lineStep, 4, ANCHOR_HCENTER | ANCHOR_TOP);
    });
  }

  if (runtimeOverlays.fadeAlpha > 0) {
    ctx.fillStyle = `rgba(0,0,0,${(runtimeOverlays.fadeAlpha / 255).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (runtimeOverlays.flashFrames > 0) {
    runtimeOverlays.flashOn = !runtimeOverlays.flashOn;
    if (runtimeOverlays.flashOn) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
    }
    runtimeOverlays.flashFrames--;
  }
  ctx.restore();
}

function hitRect(px, py, x, y, w, h) {
  return px >= x && px < x + w && py >= y && py < y + h;
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
async function bootstrap() {
  if (loadingBannerEl) loadingBannerEl.textContent = "Loading binary packs...";
  await packs.load("assets/bin/manifest.json", (done, total) => {
    ui.loadStep = done;
    ui.loadTotal = total;
    if (loadingBannerEl) loadingBannerEl.textContent = `Loading assets (${done}/${total})...`;
  });

  tilemap.init();
  world.bindAssets(gc, BSprite);
  gc.sprites = buildSprites();
  installNarrativeHosts();

  audio.setEnabled(save.soundOn !== false);

  gc.transitionTo(2); // Original Gameloft Splash -> Loading -> Confirm -> Title -> Main Menu
  if (loadingBannerEl) {
    loadingBannerEl.textContent = "Game ready.";
    loadingBannerEl.className = "sr-only";
  }

  let last = performance.now();
  let tickAcc = 0;
  document.addEventListener("visibilitychange", () => {
    last = performance.now();
    tickAcc = 0;
    if (document.hidden) SaveManager.persistPlayTime(gc.save);
  });
  window.addEventListener("pagehide", () => SaveManager.persistPlayTime(gc.save));
  function loop(now) {
    tickAcc += Math.max(0, now - last);
    last = now;
    if (tickAcc > 200) tickAcc = 200;
    // Original GLLib tick is 40 ms (q.java:25).
    while (tickAcc >= 40) {
      updateFrame(40);
      tickAcc -= 40;
    }
    renderFrame();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

bootstrap().catch((err) => {
  console.error("Bootstrap error:", err);
  if (loadingBannerEl) {
    loadingBannerEl.style.display = "block";
    loadingBannerEl.textContent = "Failed to load game assets: " + (err?.message || err);
  }
});

