import { MINIGAME_META, createMinigame } from "./minigames.js";

const W = 400;
const H = 240;
const TILE = 16;
const SAVE_KEY = "huhs_web_save_v1";

const REP_THRESHOLDS = [
  100, 200, 300, 400, 500, 600, 700, 800, 900, 1000,
  1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 9999,
];

const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const loadingBanner = document.getElementById("loadingBanner");
const hudRoomEl = document.getElementById("hudRoom");
const hudRepEl = document.getElementById("hudRep");
const btnAudio = document.getElementById("btnAudio");
const btnMap = document.getElementById("btnMap");
const btnPause = document.getElementById("btnPause");

// ---------- Audio ----------
class WebAudio {
  constructor() {
    this.enabled = true;
    this.unlocked = false;
    this.bgmAudio = null;
    this.bgmId = -1;
    this.meta = [];
    this.pendingBgm = null;
  }

  setMeta(audioMeta) {
    this.meta = audioMeta || [];
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.pendingBgm !== null && this.enabled) {
      const { id, loop } = this.pendingBgm;
      this.pendingBgm = null;
      this.playTrack(id, loop);
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    btnAudio.textContent = this.enabled ? "Sound: ON" : "Sound: OFF";
    if (!this.enabled) {
      this.stopBgm();
    } else if (this.bgmId >= 0) {
      this.playTrack(this.bgmId, true);
    }
    return this.enabled;
  }

  stopBgm() {
    if (this.bgmAudio) {
      try { this.bgmAudio.pause(); } catch {}
      this.bgmAudio.currentTime = 0;
    }
  }

  playTrack(id, loop = false) {
    const isBgm = id >= 0 && id <= 8 && id !== 5 && id !== 7;
    if (isBgm) this.bgmId = id;
    if (!this.enabled) return;
    if (!this.unlocked) {
      if (isBgm) this.pendingBgm = { id, loop };
      return;
    }
    const entry = this.meta.find((m) => m.id === id);
    const raw = entry ? entry.file : `assets/audio/track_${String(id).padStart(2, "0")}.wav`;
    const src = raw.startsWith("assets/") ? raw : `assets/${raw}`;
    try {
      if (isBgm) {
        if (this.bgmAudio && this.bgmAudio.dataset.src === src && !this.bgmAudio.paused) return;
        this.stopBgm();
        const a = new Audio(src);
        a.dataset.src = src;
        a.loop = loop;
        a.volume = 0.42;
        this.bgmAudio = a;
        a.play().catch(() => {});
      } else {
        const sfx = new Audio(src);
        sfx.volume = 0.55;
        sfx.play().catch(() => {});
      }
    } catch {}
  }
}

const audio = new WebAudio();

// ---------- Asset Loading ----------
let meta = null;
let mapsData = null;
let strings = null;
let diaData = null;
const images = {
  splash: null,
  logoSmall: null,
  tilesets: {},
  portraits: {},
  chars: {},
};

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function loadAllAssets() {
  const [m, mp, st, di] = await Promise.all([
    fetch("assets/data/meta.json").then((r) => r.json()),
    fetch("assets/data/maps.json").then((r) => r.json()),
    fetch("assets/data/strings.json").then((r) => r.json()),
    fetch("assets/data/dia.json").then((r) => r.json()),
  ]);
  meta = m;
  mapsData = mp;
  strings = st;
  diaData = di;
  audio.setMeta(meta.audio);

  const assetUrl = (entry) => {
    const p = typeof entry === "string" ? entry : entry?.file;
    if (!p) return null;
    return p.startsWith("assets/") ? p : `assets/${p}`;
  };

  const tasks = [];
  const splashUrl = assetUrl(meta.splash);
  if (splashUrl) tasks.push(loadImage(splashUrl).then((img) => { images.splash = img; }));
  const logoUrl = assetUrl(meta.logoSmall);
  if (logoUrl) tasks.push(loadImage(logoUrl).then((img) => { images.logoSmall = img; }));
  for (const ts of meta.tilesets || []) {
    const u = assetUrl(ts.file);
    if (u) tasks.push(loadImage(u).then((img) => { images.tilesets[ts.id] = img; }));
  }
  for (const [id, p] of Object.entries(meta.portraits || {})) {
    const u = assetUrl(p.file);
    if (u) tasks.push(loadImage(u).then((img) => { images.portraits[id] = img; }));
  }
  for (const [id, c] of Object.entries(meta.charSprites || {})) {
    const u = assetUrl(c.file);
    if (u) tasks.push(loadImage(u).then((img) => { images.chars[id] = img; }));
  }
  await Promise.all(tasks);
}

// ---------- Rich Text Helpers ----------
function getStr(id, fallback = "") {
  const v = strings?.[String(id)] ?? strings?.[id];
  return v !== undefined ? String(v) : fallback;
}

function expandText(raw, genderId, playerName) {
  if (!raw) return "";
  let s = String(raw);
  // Two-pass gender choice + name tokens
  for (let pass = 0; pass < 2; pass++) {
    s = s.replace(/\\\{([^|{}]+)\|([^|{}]+)\}/g, (_, a, b) => (genderId === 0 ? a : b));
    s = s.replace(/\{([^|{}]+)\|([^|{}]+)\}/g, (_, a, b) => (genderId === 0 ? a : b));
  }
  s = s.replace(/%l/g, genderId === 0 ? playerName : "Lena");
  s = s.replace(/%b/g, genderId === 1 ? playerName : "Ben");
  s = s.replace(/\\n/g, " ");
  s = s.replace(/\\\^/g, "").replace(/\\_/g, "").replace(/\\[0-9]/g, "");
  s = s.replace(/_\[[^\]]*\]/g, "");
  s = s.replace(/\\\[[^\]]*\]/g, "");
  return s.replace(/\s+/g, " ").trim();
}

function wrapText(text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}

// ---------- Game State ----------
const state = {
  screen: "title", // title | menu | charSelect | world | dialog | minimap | pause | minigames | minigame | options | controls
  menuCursor: 0,
  charCursor: 0,   // EXACTLY 0..1 (Lena / Ben)
  nameMode: false,
  playerName: "Lena",
  playerGender: 0,
  repXp: 0,
  repLevel: 0,
  roomId: 5,
  room: null,
  playerX: 160,
  playerY: 160,
  facing: 0, // 0=down, 1=up, 2=left, 3=right
  walkPhase: 0,
  camX: 0,
  camY: 0,
  activeNpcs: [],
  nearNpc: null,
  nearWarp: null,
  roomBannerText: "",
  roomBannerMs: 0,
  toastText: "",
  toastMs: 0,
  warpCooldownMs: 0,
  talkedProfiles: {},
  bestScores: {},
  pauseCursor: 0,
  pauseSub: "main", // main | rooms
  mgCursor: 0,
  activeMg: null,
  activeMgId: -1,
  mgReturnScreen: "menu",
  optCursor: 0,
  // Dialog
  diaTree: null,
  diaNode: null,
  diaMood: 0,
  diaMoodMax: 100,
  diaMoodTarget: 70,
  diaChoiceCursor: 0,
  diaFeedback: "",
  diaFeedbackMs: 0,
  diaSpeakerNpc: null,
  diaDone: false,
  diaWon: false,
  nowMs: 0,
};

// ---------- Save / Load ----------
function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
}

function saveGame() {
  try {
    const payload = {
      playerGender: state.playerGender,
      playerName: state.playerName,
      roomId: state.roomId,
      playerX: Math.round(state.playerX),
      playerY: Math.round(state.playerY),
      repXp: state.repXp,
      repLevel: state.repLevel,
      talkedProfiles: state.talkedProfiles,
      bestScores: state.bestScores,
      soundOn: audio.enabled,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    showToast("Game Saved!");
    return true;
  } catch {
    return false;
  }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const p = JSON.parse(raw);
    state.playerGender = p.playerGender === 1 ? 1 : 0;
    state.playerName = typeof p.playerName === "string" && p.playerName.length >= 2 ? p.playerName.slice(0, 8) : (state.playerGender === 0 ? "Lena" : "Ben");
    state.repXp = Number(p.repXp) || 0;
    state.repLevel = Number(p.repLevel) || 0;
    state.talkedProfiles = p.talkedProfiles || {};
    state.bestScores = p.bestScores || {};
    enterRoom(Number(p.roomId) || mapsData.defaultRoom || 5, p.playerX, p.playerY);
    showToast("Save Loaded!");
    return true;
  } catch {
    return false;
  }
}

function showToast(msg, ms = 1800) {
  state.toastText = msg;
  state.toastMs = ms;
}

function addRep(amount) {
  state.repXp = Math.min(2000, state.repXp + amount);
  while (state.repLevel < 20 && state.repXp >= REP_THRESHOLDS[state.repLevel]) {
    state.repLevel++;
    showToast(`LEVEL UP! Rep Lv ${state.repLevel}!`, 2400);
    audio.playTrack(7, false);
  }
  hudRepEl.textContent = `Lv ${state.repLevel}`;
}

// ---------- Room & Collision ----------
function getRoomById(id) {
  return mapsData.rooms.find((r) => r.id === id) || mapsData.rooms[0];
}

function isSolidTile(room, tx, ty) {
  if (!room || tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return true;
  return !!room.solid[ty * room.w + tx];
}

function isPointWalkable(room, px, py) {
  const r = 5;
  return (
    !isSolidTile(room, Math.floor((px - r) / TILE), Math.floor((py - 2) / TILE)) &&
    !isSolidTile(room, Math.floor((px + r) / TILE), Math.floor((py - 2) / TILE)) &&
    !isSolidTile(room, Math.floor((px - r) / TILE), Math.floor((py + 4) / TILE)) &&
    !isSolidTile(room, Math.floor((px + r) / TILE), Math.floor((py + 4) / TILE))
  );
}

function findNearestWalkable(room, prefX, prefY) {
  const maxX = room.w * TILE;
  const maxY = room.h * TILE;
  if (prefX >= 16 && prefX < maxX - 16 && prefY >= 16 && prefY < maxY - 16 && isPointWalkable(room, prefX, prefY)) {
    return { x: prefX, y: prefY };
  }
  const baseTx = Math.max(2, Math.min(room.w - 3, Math.floor(prefX / TILE)));
  const baseTy = Math.max(2, Math.min(room.h - 3, Math.floor(prefY / TILE)));
  for (let rad = 0; rad < Math.max(room.w, room.h); rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
        const px = (baseTx + dx) * TILE + 8;
        const py = (baseTy + dy) * TILE + 10;
        if (px >= 16 && px < maxX - 16 && py >= 16 && py < maxY - 16 && isPointWalkable(room, px, py)) {
          return { x: px, y: py };
        }
      }
    }
  }
  return { x: Math.floor(maxX / 2), y: Math.floor(maxY / 2) };
}

function enterRoom(roomId, overrideX = null, overrideY = null) {
  const room = getRoomById(roomId);
  state.room = room;
  state.roomId = room.id;

  // Filter out off-map cutscene actors (per decomp-audit note #62)
  const maxX = room.w * TILE;
  const maxY = room.h * TILE;
  state.activeNpcs = (room.spawns || []).filter(
    (s) => s.x >= 0 && s.x < maxX && s.y >= 0 && s.y < maxY
  );

  let spawnX = overrideX;
  let spawnY = overrideY;
  if (spawnX === null || spawnY === null || Number.isNaN(spawnX) || Number.isNaN(spawnY)) {
    if (room.playerSpawn && room.playerSpawn.x >= 16 && room.playerSpawn.x < maxX - 16 &&
        room.playerSpawn.y >= 16 && room.playerSpawn.y < maxY - 16) {
      spawnX = room.playerSpawn.x;
      spawnY = room.playerSpawn.y;
    } else if (state.activeNpcs.length > 0) {
      spawnX = state.activeNpcs[0].x;
      spawnY = state.activeNpcs[0].y + 28;
    } else if (room.warps && room.warps.length > 0) {
      spawnX = room.warps[0].x + 16;
      spawnY = room.warps[0].y + 32;
    } else {
      spawnX = Math.floor(maxX / 2);
      spawnY = Math.floor(maxY / 2);
    }
  }

  const valid = findNearestWalkable(room, spawnX, spawnY);
  state.playerX = valid.x;
  state.playerY = valid.y;
  state.warpCooldownMs = 650;
  state.roomBannerText = room.label || room.name;
  state.roomBannerMs = 2400;
  hudRoomEl.textContent = room.name;
  hudRepEl.textContent = `Lv ${state.repLevel}`;
  updateCamera();
  audio.playTrack(room.id === 5 ? 3 : 2, true);
}

function updateCamera() {
  if (!state.room) return;
  const maxCamX = Math.max(0, state.room.w * TILE - W);
  const maxCamY = Math.max(0, state.room.h * TILE - H);
  state.camX = Math.max(0, Math.min(maxCamX, Math.round(state.playerX - W / 2)));
  state.camY = Math.max(0, Math.min(maxCamY, Math.round(state.playerY - H / 2 - 8)));
}

// ---------- Dialog / DIA Conversation ----------
function openNpcDialog(npc) {
  const keys = Object.keys(diaData || {});
  if (keys.length === 0) return;
  const slotKey = String(npc.diaSlot >= 0 && diaData[String(npc.diaSlot)] ? npc.diaSlot : keys[Math.abs(npc.id || 0) % keys.length]);
  const tree = diaData[slotKey];
  if (!tree || !tree.nodes || tree.nodes.length === 0) return;

  state.diaTree = tree;
  state.diaSpeakerNpc = npc;
  state.diaMood = Number(tree.moodStart ?? 20);
  state.diaMoodMax = Number(tree.moodMax ?? 100);
  state.diaMoodTarget = Number(tree.moodTarget ?? 70);
  state.diaChoiceCursor = 0;
  state.diaFeedback = "";
  state.diaFeedbackMs = 0;
  state.diaDone = false;
  state.diaWon = false;

  let node = tree.nodes.find((n) => n.id === tree.startNode) || tree.nodes[0];
  state.diaNode = node;
  state.screen = "dialog";
  audio.playTrack(1, true);
}

function advanceDialogToNode(nextId) {
  if (!state.diaTree) {
    closeDialog();
    return;
  }
  const next = state.diaTree.nodes.find((n) => n.id === nextId);
  if (!next || next.textId === -1 && (!next.choices || next.choices.length === 0)) {
    finishDialog();
    return;
  }
  state.diaNode = next;
  state.diaChoiceCursor = 0;
  if (next.scoreDelta) {
    state.diaMood = Math.max(0, Math.min(state.diaMoodMax, state.diaMood + next.scoreDelta));
  }
  if (next.textId === -1 && next.choices && next.choices.length === 1 && !next.hasChoice) {
    advanceDialogToNode(next.choices[0].nextNode);
  }
}

function finishDialog() {
  state.diaDone = true;
  state.diaWon = state.diaMood >= state.diaMoodTarget;
  if (state.diaSpeakerNpc) {
    state.talkedProfiles[String(state.diaSpeakerNpc.portraitIdx)] = true;
  }
  if (state.diaWon) {
    addRep(60);
    audio.playTrack(7, false);
  } else {
    addRep(15);
    audio.playTrack(5, false);
  }
}

function closeDialog() {
  state.screen = "world";
  state.diaTree = null;
  state.diaNode = null;
  state.diaDone = false;
  audio.playTrack(state.room?.id === 5 ? 3 : 2, true);
}

function pickDialogChoice(idx) {
  const node = state.diaNode;
  if (!node || !node.choices || idx < 0 || idx >= node.choices.length) return;
  const ch = node.choices[idx];
  const d = Number(ch.scoreDelta || 0);
  if (d !== 0) {
    state.diaMood = Math.max(0, Math.min(state.diaMoodMax, state.diaMood + d));
    state.diaFeedback = d >= 25 ? `BEST! +${d}` : (d > 0 ? `GOOD! +${d}` : `OUCH ${d}`);
    state.diaFeedbackMs = 1100;
    audio.playTrack(d > 0 ? 11 : 12, false);
  } else {
    audio.playTrack(11, false);
  }
  advanceDialogToNode(ch.nextNode);
}

// ---------- Input ----------
const held = new Set();
const pressed = new Set();

function isDirHeld(key) {
  if (key === "up") return held.has("ArrowUp") || held.has("KeyW");
  if (key === "down") return held.has("ArrowDown") || held.has("KeyS");
  if (key === "left") return held.has("ArrowLeft") || held.has("KeyA");
  if (key === "right") return held.has("ArrowRight") || held.has("KeyD");
  return false;
}

function makeInput() {
  return {
    up: isDirHeld("up"),
    down: isDirHeld("down"),
    left: isDirHeld("left"),
    right: isDirHeld("right"),
    upPressed: pressed.has("ArrowUp") || pressed.has("KeyW"),
    downPressed: pressed.has("ArrowDown") || pressed.has("KeyS"),
    leftPressed: pressed.has("ArrowLeft") || pressed.has("KeyA"),
    rightPressed: pressed.has("ArrowRight") || pressed.has("KeyD"),
    aHeld: held.has("Enter") || held.has("Space") || held.has("KeyZ"),
    aPressed: pressed.has("Enter") || pressed.has("Space") || pressed.has("KeyZ"),
    bPressed: pressed.has("KeyX") || pressed.has("Backspace"),
    shift: held.has("ShiftLeft") || held.has("ShiftRight"),
    mapPressed: pressed.has("KeyM"),
    pausePressed: pressed.has("Escape"),
  };
}

function handleKeyDown(e) {
  audio.unlock();
  const gameKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];
  if (gameKeys.includes(e.code)) e.preventDefault();

  // Direct letter typing during Character Select name entry
  if (state.screen === "charSelect" && state.nameMode) {
    if (e.code === "Backspace") {
      e.preventDefault();
      state.playerName = state.playerName.slice(0, -1);
      return;
    }
    if (e.code === "Enter") {
      e.preventDefault();
      if (state.playerName.length >= 2) startNewGame();
      return;
    }
    if (e.code === "Escape") {
      state.nameMode = false;
      return;
    }
    if (/^[a-zA-Z]$/.test(e.key) && state.playerName.length < 8) {
      const ch = state.playerName.length === 0 ? e.key.toUpperCase() : e.key.toLowerCase();
      state.playerName += ch;
      return;
    }
  }

  if (e.key === "Escape" || e.code === "Escape") {
    e.preventDefault();
    if (!held.has("Escape")) pressed.add("Escape");
    held.add("Escape");
    return;
  }

  const code = e.code || e.key;
  if (!held.has(code)) pressed.add(code);
  held.add(code);
}

function handleKeyUp(e) {
  if (e.key === "Escape" || e.code === "Escape") {
    held.delete("Escape");
    return;
  }
  held.delete(e.code || e.key);
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);

// Virtual DOM buttons
for (const btn of document.querySelectorAll("[data-key]")) {
  const code = btn.dataset.key;
  const down = (e) => {
    e.preventDefault();
    audio.unlock();
    btn.classList.add("active");
    if (!held.has(code)) pressed.add(code);
    held.add(code);
  };
  const up = (e) => {
    e.preventDefault();
    btn.classList.remove("active");
    held.delete(code);
  };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointerleave", up);
  btn.addEventListener("pointercancel", up);
}

btnAudio.addEventListener("click", () => { audio.unlock(); audio.toggle(); });
btnMap.addEventListener("click", () => {
  audio.unlock();
  if (state.screen === "world") state.screen = "minimap";
  else if (state.screen === "minimap") state.screen = "world";
});
btnPause.addEventListener("click", () => {
  audio.unlock();
  if (state.screen === "world") { state.screen = "pause"; state.pauseCursor = 0; state.pauseSub = "main"; }
  else if (state.screen === "pause") state.screen = "world";
});

// Canvas pointer mapping
canvas.addEventListener("pointerdown", (e) => {
  audio.unlock();
  canvas.focus();
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * W;
  const y = ((e.clientY - rect.top) / rect.height) * H;
  onCanvasClick(x, y);
});

// ---------- Menu Actions ----------
function getMainMenuItems() {
  const items = [{ id: "new", label: "NEW GAME" }];
  if (hasSave()) items.push({ id: "cont", label: "CONTINUE" });
  items.push(
    { id: "mg", label: "MINI-GAMES" },
    { id: "opt", label: "OPTIONS" },
    { id: "ctrl", label: "CONTROLS" },
  );
  return items;
}

function startNewGame() {
  state.playerGender = state.charCursor;
  state.nameMode = false;
  state.repXp = 0;
  state.repLevel = 0;
  state.talkedProfiles = {};
  enterRoom(mapsData.defaultRoom || 5);
  state.screen = "world";
  audio.playTrack(11, false);
}

function launchMinigame(id, returnScreen) {
  state.activeMgId = id;
  state.mgReturnScreen = returnScreen;
  state.activeMg = createMinigame(id, strings, audio);
  state.screen = "minigame";
}

function onCanvasClick(x, y) {
  if (state.screen === "title") {
    state.screen = "menu";
    state.menuCursor = 0;
    audio.playTrack(0, true);
    audio.playTrack(11, false);
    return;
  }
  if (state.screen === "menu") {
    const items = getMainMenuItems();
    for (let i = 0; i < items.length; i++) {
      const by = 68 + i * 30;
      if (x >= 110 && x <= 290 && y >= by && y <= by + 24) {
        state.menuCursor = i;
        activateMainMenu(items[i].id);
        return;
      }
    }
    return;
  }
  if (state.screen === "charSelect") {
    if (!state.nameMode) {
      if (x >= 20 && x <= 190 && y >= 38 && y <= 196) {
        state.charCursor = 0;
        state.playerName = "Lena";
        state.nameMode = true;
        audio.playTrack(11, false);
      } else if (x >= 210 && x <= 380 && y >= 38 && y <= 196) {
        state.charCursor = 1;
        state.playerName = "Ben";
        state.nameMode = true;
        audio.playTrack(11, false);
      }
    } else {
      if (x >= 120 && x <= 280 && y >= 152 && y <= 184 && state.playerName.length >= 2) {
        startNewGame();
      } else if (x >= 16 && x <= 84 && y >= 204 && y <= 232) {
        state.nameMode = false;
      }
    }
    return;
  }
  if (state.screen === "minigames") {
    for (let i = 0; i < MINIGAME_META.length; i++) {
      const col = i < 4 ? 0 : 1;
      const row = i < 4 ? i : i - 4;
      const bx = 20 + col * 186;
      const by = 42 + row * 40;
      if (x >= bx && x <= bx + 174 && y >= by && y <= by + 32) {
        state.mgCursor = i;
        launchMinigame(MINIGAME_META[i].id, "minigames");
        return;
      }
    }
    if (x >= 206 && x <= 380 && y >= 162 && y <= 194) {
      state.screen = state.mgReturnScreen === "pause" ? "pause" : "menu";
    }
    return;
  }
  if (state.screen === "minigame" && state.activeMg) {
    const res = state.activeMg.onClick(x, y);
    if (res && res.done) finishMinigame(res);
    return;
  }
  if (state.screen === "dialog") {
    if (state.diaDone) {
      closeDialog();
      return;
    }
    const node = state.diaNode;
    if (node?.hasChoice && node.choices?.length) {
      for (let i = 0; i < node.choices.length; i++) {
        const by = 148 + i * 26;
        if (x >= 18 && x <= 382 && y >= by && y <= by + 23) {
          pickDialogChoice(i);
          return;
        }
      }
    } else if (node?.choices?.length) {
      advanceDialogToNode(node.choices[0].nextNode);
    } else {
      finishDialog();
    }
    return;
  }
  if (state.screen === "minimap") {
    state.screen = "world";
    return;
  }
  if (state.screen === "options" || state.screen === "controls") {
    if (state.screen === "options" && y >= 76 && y <= 116) {
      audio.toggle();
    } else {
      state.screen = "menu";
    }
    return;
  }
  if (state.screen === "pause") {
    if (state.pauseSub === "rooms") {
      for (let i = 0; i < mapsData.rooms.length; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const bx = 26 + col * 118;
        const by = 52 + row * 46;
        if (x >= bx && x <= bx + 110 && y >= by && y <= by + 36) {
          enterRoom(mapsData.rooms[i].id);
          state.screen = "world";
          return;
        }
      }
      if (y >= 200) state.pauseSub = "main";
      return;
    }
    const items = getPauseItems();
    for (let i = 0; i < items.length; i++) {
      const by = 44 + i * 26;
      if (x >= 110 && x <= 290 && y >= by && y <= by + 22) {
        state.pauseCursor = i;
        activatePause(items[i].id);
        return;
      }
    }
  }
}

function activateMainMenu(id) {
  audio.playTrack(11, false);
  if (id === "new") {
    state.charCursor = 0;
    state.playerName = "Lena";
    state.nameMode = false;
    state.screen = "charSelect";
  } else if (id === "cont") {
    if (loadGame()) state.screen = "world";
  } else if (id === "mg") {
    state.mgCursor = 0;
    state.mgReturnScreen = "menu";
    state.screen = "minigames";
  } else if (id === "opt") {
    state.optCursor = 0;
    state.screen = "options";
  } else if (id === "ctrl") {
    state.screen = "controls";
  }
}

function getPauseItems() {
  return [
    { id: "resume", label: "RESUME" },
    { id: "save",   label: "SAVE GAME" },
    { id: "load",   label: "LOAD GAME" },
    { id: "rooms",  label: "ROOMS (1-9)" },
    { id: "mg",     label: "MINI-GAMES" },
    { id: "sound",  label: `SOUND: ${audio.enabled ? "ON" : "OFF"}` },
    { id: "title",  label: "MAIN MENU" },
  ];
}

function activatePause(id) {
  audio.playTrack(11, false);
  if (id === "resume") state.screen = "world";
  else if (id === "save") { saveGame(); state.screen = "world"; }
  else if (id === "load") { if (loadGame()) state.screen = "world"; }
  else if (id === "rooms") state.pauseSub = "rooms";
  else if (id === "mg") { state.mgReturnScreen = "pause"; state.mgCursor = 0; state.screen = "minigames"; }
  else if (id === "sound") audio.toggle();
  else if (id === "title") { state.screen = "menu"; hudRoomEl.textContent = "Menu"; audio.playTrack(0, true); }
}

function finishMinigame(res) {
  const prev = state.bestScores[String(state.activeMgId)] || 0;
  if (!res.cancelled && res.score > prev) {
    state.bestScores[String(state.activeMgId)] = res.score;
  }
  if (!res.cancelled && res.won) {
    addRep(50);
  }
  state.activeMg = null;
  state.screen = state.mgReturnScreen === "pause" ? "pause" : "minigames";
  audio.playTrack(0, true);
}

// ---------- Update Loop ----------
function update(dtMs) {
  state.nowMs += dtMs;
  if (state.toastMs > 0) state.toastMs -= dtMs;
  if (state.roomBannerMs > 0) state.roomBannerMs -= dtMs;
  if (state.warpCooldownMs > 0) state.warpCooldownMs -= dtMs;
  if (state.diaFeedbackMs > 0) state.diaFeedbackMs -= dtMs;

  const input = makeInput();

  if (state.screen === "title") {
    if (input.aPressed) {
      state.screen = "menu";
      state.menuCursor = 0;
      audio.playTrack(0, true);
      audio.playTrack(11, false);
    }
  } else if (state.screen === "menu") {
    const items = getMainMenuItems();
    if (input.upPressed) { state.menuCursor = (state.menuCursor + items.length - 1) % items.length; audio.playTrack(10, false); }
    if (input.downPressed) { state.menuCursor = (state.menuCursor + 1) % items.length; audio.playTrack(10, false); }
    if (input.aPressed) activateMainMenu(items[state.menuCursor].id);
  } else if (state.screen === "charSelect") {
    if (!state.nameMode) {
      if (input.leftPressed || input.rightPressed) {
        state.charCursor = state.charCursor === 0 ? 1 : 0; // EXACTLY 2 playable characters
        state.playerName = state.charCursor === 0 ? "Lena" : "Ben";
        audio.playTrack(10, false);
      }
      if (input.aPressed) { state.nameMode = true; audio.playTrack(11, false); }
      if (input.bPressed) { state.screen = "menu"; audio.playTrack(10, false); }
    } else if (input.bPressed && state.playerName.length === 0) {
      state.nameMode = false;
    }
  } else if (state.screen === "options") {
    if (input.aPressed || input.leftPressed || input.rightPressed) audio.toggle();
    if (input.bPressed || input.pausePressed) state.screen = "menu";
  } else if (state.screen === "controls") {
    if (input.aPressed || input.bPressed || input.pausePressed) state.screen = "menu";
  } else if (state.screen === "minigames") {
    if (input.upPressed) { state.mgCursor = (state.mgCursor + 6) % 7; audio.playTrack(10, false); }
    if (input.downPressed) { state.mgCursor = (state.mgCursor + 1) % 7; audio.playTrack(10, false); }
    if (input.leftPressed || input.rightPressed) {
      state.mgCursor = (state.mgCursor + 4) % 7;
      audio.playTrack(10, false);
    }
    if (input.aPressed) launchMinigame(MINIGAME_META[state.mgCursor].id, state.mgReturnScreen);
    if (input.bPressed || input.pausePressed) {
      state.screen = state.mgReturnScreen === "pause" ? "pause" : "menu";
    }
  } else if (state.screen === "minigame" && state.activeMg) {
    const res = state.activeMg.update(dtMs, input);
    if (res && res.done) finishMinigame(res);
  } else if (state.screen === "world" && state.room) {
    if (input.mapPressed) { state.screen = "minimap"; pressed.clear(); return; }
    if (input.pausePressed) { state.screen = "pause"; state.pauseCursor = 0; state.pauseSub = "main"; pressed.clear(); return; }

    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      const speed = input.shift ? 132 : 84;
      const vx = (dx / len) * speed * (dtMs / 1000);
      const vy = (dy / len) * speed * (dtMs / 1000);
      if (isPointWalkable(state.room, state.playerX + vx, state.playerY)) state.playerX += vx;
      if (isPointWalkable(state.room, state.playerX, state.playerY + vy)) state.playerY += vy;
      if (Math.abs(dx) >= Math.abs(dy)) state.facing = dx < 0 ? 2 : 3;
      else state.facing = dy < 0 ? 1 : 0;
      state.walkPhase += dtMs * (input.shift ? 0.015 : 0.01);
    }

    updateCamera();

    // Nearby NPC
    state.nearNpc = null;
    let bestD = 34;
    for (const npc of state.activeNpcs) {
      const d = Math.hypot(npc.x - state.playerX, npc.y - state.playerY);
      if (d < bestD) { bestD = d; state.nearNpc = npc; }
    }

    // Nearby warp
    state.nearWarp = null;
    for (const wp of state.room.warps || []) {
      const cx = wp.x + (wp.w || 16) / 2;
      const cy = wp.y + (wp.h || 16) / 2;
      if (Math.hypot(cx - state.playerX, cy - state.playerY) < 30) {
        state.nearWarp = wp;
        if (state.warpCooldownMs <= 0 &&
            state.playerX >= wp.x - 4 && state.playerX <= wp.x + (wp.w || 16) + 4 &&
            state.playerY >= wp.y - 4 && state.playerY <= wp.y + (wp.h || 16) + 4) {
          enterRoom(wp.targetRoom, wp.destX, wp.destY);
          return;
        }
      }
    }

    if (input.aPressed) {
      if (state.nearNpc) openNpcDialog(state.nearNpc);
      else if (state.nearWarp) enterRoom(state.nearWarp.targetRoom, state.nearWarp.destX, state.nearWarp.destY);
    }
  } else if (state.screen === "dialog") {
    if (state.diaDone) {
      if (input.aPressed || input.bPressed) closeDialog();
      return;
    }
    const node = state.diaNode;
    if (node?.hasChoice && node.choices?.length) {
      if (input.upPressed) { state.diaChoiceCursor = (state.diaChoiceCursor + node.choices.length - 1) % node.choices.length; audio.playTrack(10, false); }
      if (input.downPressed) { state.diaChoiceCursor = (state.diaChoiceCursor + 1) % node.choices.length; audio.playTrack(10, false); }
      if (input.aPressed) pickDialogChoice(state.diaChoiceCursor);
      if (input.bPressed) closeDialog();
    } else {
      if (input.aPressed) {
        if (node?.choices?.length) advanceDialogToNode(node.choices[0].nextNode);
        else finishDialog();
      }
      if (input.bPressed) closeDialog();
    }
  } else if (state.screen === "minimap") {
    if (input.mapPressed || input.bPressed || input.aPressed || input.pausePressed) {
      state.screen = "world";
    }
  } else if (state.screen === "pause") {
    if (state.pauseSub === "rooms") {
      if (input.bPressed || input.pausePressed) state.pauseSub = "main";
      return;
    }
    const items = getPauseItems();
    if (input.upPressed) { state.pauseCursor = (state.pauseCursor + items.length - 1) % items.length; audio.playTrack(10, false); }
    if (input.downPressed) { state.pauseCursor = (state.pauseCursor + 1) % items.length; audio.playTrack(10, false); }
    if (input.aPressed) activatePause(items[state.pauseCursor].id);
    if (input.bPressed || input.pausePressed) state.screen = "world";
  }

  pressed.clear();
}

// ---------- Rendering ----------
function drawTileLayer(tiles, flips, tilesetId) {
  const room = state.room;
  const img = images.tilesets[tilesetId];
  const tsMeta = meta.tilesets.find((t) => t.id === tilesetId);
  if (!room || !tiles || !img || !tsMeta) return;
  const cols = tsMeta.cols || 16;
  const x0 = Math.max(0, Math.floor(state.camX / TILE));
  const y0 = Math.max(0, Math.floor(state.camY / TILE));
  const x1 = Math.min(room.w - 1, Math.ceil((state.camX + W) / TILE));
  const y1 = Math.min(room.h - 1, Math.ceil((state.camY + H) / TILE));

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const idx = ty * room.w + tx;
      const tid = tiles[idx];
      if (tid === 255 || tid === undefined || tid >= tsMeta.frames) continue;
      const attr = flips ? (flips[idx] || 0) : 0;
      const sx = (tid % cols) * TILE;
      const sy = Math.floor(tid / cols) * TILE;
      const dx = tx * TILE - state.camX;
      const dy = ty * TILE - state.camY;
      if (attr === 0) {
        ctx.drawImage(img, sx, sy, TILE, TILE, dx, dy, TILE, TILE);
      } else {
        ctx.save();
        ctx.translate(dx + ((attr & 1) ? TILE : 0), dy + ((attr & 2) ? TILE : 0));
        ctx.scale((attr & 1) ? -1 : 1, (attr & 2) ? -1 : 1);
        ctx.drawImage(img, sx, sy, TILE, TILE, 0, 0, TILE, TILE);
        ctx.restore();
      }
    }
  }
}

function drawCharSprite(bodyIdx, px, py, flipX = false, bobY = 0) {
  const img = images.chars[String(bodyIdx)] || images.chars["3"];
  const info = meta.charSprites?.[String(bodyIdx)] || meta.charSprites?.["3"];
  const sx = Math.round(px - state.camX);
  const sy = Math.round(py - state.camY);
  if (sx < -40 || sx > W + 40 || sy < -64 || sy > H + 40) return;

  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (img && info) {
    const dw = info.w;
    const dh = info.h;
    const ox = -info.anchorX;
    const oy = -info.anchorY - bobY;
    ctx.save();
    ctx.translate(sx, sy);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, ox, oy, dw, dh);
    ctx.restore();
  } else {
    ctx.fillStyle = "#f04da3";
    ctx.fillRect(sx - 8, sy - 28, 16, 28);
  }
}

function renderTitle() {
  if (images.splash) {
    ctx.drawImage(images.splash, 0, 0, W, H);
  } else {
    ctx.fillStyle = "#181332";
    ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = "rgba(10,8,20,0.38)";
  ctx.fillRect(0, 198, W, 42);
  if (Math.floor(state.nowMs / 320) % 2 === 0) {
    ctx.textAlign = "center";
    ctx.font = "bold 13px monospace";
    ctx.fillStyle = "#ffd152";
    ctx.fillText("PRESS ENTER / CLICK TO START", 200, 224);
    ctx.textAlign = "left";
  }
}

function renderMenu() {
  if (images.splash) {
    ctx.globalAlpha = 0.42;
    ctx.drawImage(images.splash, 0, 0, W, H);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = "#130f26";
    ctx.fillRect(0, 0, W, H);
  }
  roundRect(96, 18, 208, 208, 12, "rgba(22,18,46,0.92)", "#f04da3");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("HIGH SCHOOL HOOK UPS", 200, 44);
  ctx.fillStyle = "#b0a6cf";
  ctx.font = "9px monospace";
  ctx.fillText("9 ROOMS  •  7 MINI-GAMES", 200, 58);

  const items = getMainMenuItems();
  for (let i = 0; i < items.length; i++) {
    const y = 68 + i * 30;
    const sel = i === state.menuCursor;
    roundRect(116, y, 168, 24, 6, sel ? "#f04da3" : "#27224a", sel ? "#ffd152" : "#4d4580");
    ctx.fillStyle = sel ? "#fff" : "#eae3ff";
    ctx.font = "bold 12px monospace";
    ctx.fillText(items[i].label, 200, y + 16);
  }
  ctx.textAlign = "left";
}

function renderCharSelect() {
  ctx.fillStyle = "#181236";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("CHARACTER SELECTION", 200, 22);
  ctx.textAlign = "left";

  // EXACTLY 2 playable characters (R2 parity!)
  const chars = meta.characters || [
    { id: 0, name: "Lena Maddox", bodyIdx: 3, portraitIdx: 7, bio: "Transfer student. Best subject: Math." },
    { id: 1, name: "Ben Wright", bodyIdx: 2, portraitIdx: 0, bio: "Transfer student. Best subject: English." },
  ];
  for (let i = 0; i < 2; i++) {
    const ch = chars[i];
    const x = 20 + i * 190;
    const sel = i === state.charCursor;
    roundRect(x, 38, 170, 156, 10, sel ? "#3c2364" : "#211c40", sel ? "#ffd152" : "#514887");
    const pImg = images.portraits[String(ch.portraitIdx)];
    if (pImg) {
      ctx.drawImage(pImg, x + 16, 46, 64, 64);
    }
    const cImg = images.chars[String(ch.bodyIdx)];
    if (cImg) {
      ctx.drawImage(cImg, x + 104, 50, Math.min(48, cImg.width), Math.min(64, cImg.height));
    }
    ctx.fillStyle = sel ? "#ffd152" : "#fff";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(ch.name, x + 12, 130);
    ctx.fillStyle = "#dcd4ff";
    ctx.font = "10px sans-serif";
    const lines = wrapText(expandText(ch.bio, i, ch.shortName), 148);
    lines.slice(0, 3).forEach((ln, li) => ctx.fillText(ln, x + 12, 146 + li * 12));
  }

  if (state.nameMode) {
    ctx.fillStyle = "rgba(10,8,20,0.72)";
    ctx.fillRect(0, 0, W, H);
    roundRect(68, 56, 264, 138, 12, "#241d48", "#ffd152");
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd152";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("ENTER YOUR NAME (2-8 LETTERS)", 200, 82);
    roundRect(108, 98, 184, 34, 6, "#14102a", "#f04da3");
    ctx.fillStyle = "#fff";
    ctx.font = "bold 18px monospace";
    const cur = Math.floor(state.nowMs / 350) % 2 === 0 ? "_" : "";
    ctx.fillText(`${state.playerName}${cur}`, 200, 122);
    roundRect(124, 148, 152, 28, 7, "#f04da3", "#ffd152");
    ctx.font = "bold 12px monospace";
    ctx.fillStyle = "#fff";
    ctx.fillText("START GAME", 200, 166);
    ctx.fillStyle = "#b0a6cf";
    ctx.font = "10px monospace";
    ctx.fillText("Type name, Enter to start, Esc back", 200, 212);
    ctx.textAlign = "left";
  } else {
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff8dc7";
    ctx.font = "10px monospace";
    ctx.fillText("L/R OR CLICK CARD TO SELECT  •  B BACK", 200, 218);
    ctx.textAlign = "left";
  }
}

function renderWorld() {
  ctx.fillStyle = "#0b0918";
  ctx.fillRect(0, 0, W, H);
  if (!state.room) return;

  drawTileLayer(state.room.baseTiles, state.room.baseFlips, state.room.tilesetIdx);

  // Subtle door markers
  for (const wp of state.room.warps || []) {
    const sx = wp.x - state.camX;
    const sy = wp.y - state.camY;
    const pulse = 0.35 + 0.25 * Math.sin(state.nowMs * 0.008);
    ctx.fillStyle = `rgba(255,209,82,${pulse.toFixed(2)})`;
    ctx.fillRect(sx, sy, wp.w || 16, wp.h || 16);
  }

  // Y-sorted player & NPCs
  const drawList = state.activeNpcs.map((n) => ({
    y: n.y,
    draw: () => {
      drawCharSprite(n.bodyIdx, n.x, n.y, false, 0);
      if (state.nearNpc && state.nearNpc.id === n.id) {
        const sx = n.x - state.camX;
        const sy = n.y - state.camY - 46;
        roundRect(sx - 20, sy - 10, 40, 14, 4, "#f04da3", "#ffd152");
        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText("TALK A", sx, sy);
        ctx.textAlign = "left";
      }
    },
  }));
  const bob = isDirHeld("up") || isDirHeld("down") || isDirHeld("left") || isDirHeld("right")
    ? Math.abs(Math.sin(state.walkPhase)) * 2.5
    : 0;
  drawList.push({
    y: state.playerY,
    draw: () => drawCharSprite(state.playerGender === 0 ? 3 : 2, state.playerX, state.playerY, state.facing === 2, bob),
  });
  drawList.sort((a, b) => a.y - b.y);
  for (const item of drawList) item.draw();

  if (state.room.overlayTiles && state.room.overlayTilesetIdx >= 0) {
    drawTileLayer(state.room.overlayTiles, state.room.overlayFlips, state.room.overlayTilesetIdx);
  }

  // Door prompt
  if (state.nearWarp && !state.nearNpc) {
    const dest = getRoomById(state.nearWarp.targetRoom);
    roundRect(110, 208, 180, 22, 6, "rgba(18,14,40,0.88)", "#ffd152");
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd152";
    ctx.font = "bold 10px monospace";
    ctx.fillText(`ENTER -> ${dest.name} (A)`, 200, 223);
    ctx.textAlign = "left";
  }

  // Top minimal HUD bar
  ctx.fillStyle = "rgba(15,12,32,0.78)";
  ctx.fillRect(0, 0, W, 20);
  ctx.font = "bold 10px monospace";
  ctx.fillStyle = "#ffd152";
  ctx.fillText(`${state.playerName}  Lv${state.repLevel}`, 8, 13);
  const prevT = state.repLevel > 0 ? REP_THRESHOLDS[state.repLevel - 1] : 0;
  const span = Math.max(1, REP_THRESHOLDS[state.repLevel] - prevT);
  const pct = Math.max(0, Math.min(1, (state.repXp - prevT) / span));
  ctx.fillStyle = "#2b2450";
  ctx.fillRect(112, 6, 86, 8);
  ctx.fillStyle = "#f04da3";
  ctx.fillRect(112, 6, 86 * pct, 8);
  ctx.fillStyle = "#57d8ff";
  ctx.fillText(`${state.room.name}`, 212, 13);
  ctx.fillStyle = "#d9d2ff";
  ctx.fillText("[M]Map [Esc]", 322, 13);

  if (state.roomBannerMs > 0) {
    const alpha = Math.min(1, state.roomBannerMs / 450);
    ctx.globalAlpha = alpha;
    roundRect(96, 30, 208, 28, 8, "rgba(22,18,46,0.92)", "#ffd152");
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd152";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(state.roomBannerText, 200, 49);
    ctx.textAlign = "left";
    ctx.globalAlpha = 1;
  }
}

function renderDialog() {
  renderWorld();
  ctx.fillStyle = "rgba(10,8,24,0.62)";
  ctx.fillRect(0, 0, W, H);

  const npc = state.diaSpeakerNpc;
  const npcPort = npc ? images.portraits[String(npc.portraitIdx)] : null;
  const plPort = images.portraits[String(state.playerGender === 0 ? 7 : 0)];
  if (npcPort) ctx.drawImage(npcPort, 18, 12, 86, 86);
  if (plPort) {
    ctx.save();
    ctx.translate(382, 12);
    ctx.scale(-1, 1);
    ctx.drawImage(plPort, 0, 0, 86, 86);
    ctx.restore();
  }

  // Mood bar top center
  roundRect(122, 16, 156, 28, 7, "#1a1438", "#ffd152");
  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 9px monospace";
  ctx.textAlign = "center";
  ctx.fillText(`MOOD ${state.diaMood}/${state.diaMoodMax} (GOAL ${state.diaMoodTarget})`, 200, 27);
  ctx.fillStyle = "#2c2454";
  ctx.fillRect(132, 32, 136, 7);
  ctx.fillStyle = state.diaMood >= state.diaMoodTarget ? "#4dff88" : "#f04da3";
  ctx.fillRect(132, 32, 136 * Math.min(1, state.diaMood / Math.max(1, state.diaMoodMax)), 7);
  const gx = 132 + 136 * (state.diaMoodTarget / Math.max(1, state.diaMoodMax));
  ctx.fillStyle = "#ffd152";
  ctx.fillRect(gx - 1, 30, 2, 11);
  ctx.textAlign = "left";

  if (state.diaFeedbackMs > 0) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd152";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(state.diaFeedback, 200, 74);
    ctx.textAlign = "left";
  }

  if (state.diaDone) {
    roundRect(56, 98, 288, 112, 10, "#241b48", state.diaWon ? "#4dff88" : "#ff5c7c");
    ctx.textAlign = "center";
    ctx.fillStyle = state.diaWon ? "#4dff88" : "#ffd152";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(state.diaWon ? "CONVERSATION WON! +60 REP" : "NICE TRY! +15 REP", 200, 140);
    ctx.fillStyle = "#fff";
    ctx.font = "12px monospace";
    ctx.fillText(`FINAL MOOD: ${state.diaMood} / ${state.diaMoodTarget}`, 200, 166);
    ctx.fillStyle = "#ff8dc7";
    ctx.font = "10px monospace";
    ctx.fillText("PRESS A / CLICK TO CLOSE", 200, 194);
    ctx.textAlign = "left";
    return;
  }

  const node = state.diaNode;
  if (!node) return;
  const isPlayerSpk = node.speaker === 99;
  const text = expandText(getStr(node.textId, "..."), state.playerGender, state.playerName);

  roundRect(10, 92, 380, 52, 8, "#1e1840", isPlayerSpk ? "#57d8ff" : "#f04da3");
  ctx.fillStyle = isPlayerSpk ? "#57d8ff" : "#ff8dc7";
  ctx.font = "bold 10px monospace";
  ctx.fillText(isPlayerSpk ? state.playerName.toUpperCase() : "CLASSMATE", 20, 106);
  ctx.fillStyle = "#fff";
  ctx.font = "11px sans-serif";
  wrapText(text, 358).slice(0, 3).forEach((ln, i) => ctx.fillText(ln, 20, 120 + i * 12));

  if (node.hasChoice && node.choices?.length) {
    for (let i = 0; i < node.choices.length; i++) {
      const ch = node.choices[i];
      const by = 148 + i * 26;
      const sel = i === state.diaChoiceCursor;
      roundRect(18, by, 364, 23, 5, sel ? "#f04da3" : "#27204d", sel ? "#ffd152" : "#5a5096");
      ctx.fillStyle = "#fff";
      ctx.font = "10px sans-serif";
      const label = expandText(getStr(ch.textId, `Choice ${i + 1}`), state.playerGender, state.playerName);
      ctx.fillText(label.slice(0, 62), 26, by + 15);
    }
  } else {
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffd152";
    ctx.font = "bold 10px monospace";
    ctx.fillText("PRESS A / CLICK TO CONTINUE >", 384, 224);
    ctx.textAlign = "left";
  }
}

function renderMinimap() {
  ctx.fillStyle = "#120e28";
  ctx.fillRect(0, 0, W, H);
  if (!state.room) return;
  const r = state.room;
  const scale = Math.min(360 / r.w, 190 / r.h);
  const mw = r.w * scale;
  const mh = r.h * scale;
  const ox = (W - mw) / 2;
  const oy = 32 + (192 - mh) / 2;

  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.fillText(`${r.name.toUpperCase()} (${r.w}x${r.h})  •  [M/ESC/CLICK] CLOSE`, 200, 20);
  ctx.textAlign = "left";

  ctx.fillStyle = "#2b4070";
  ctx.fillRect(ox, oy, mw, mh);
  ctx.fillStyle = "#141122";
  for (let ty = 0; ty < r.h; ty++) {
    for (let tx = 0; tx < r.w; tx++) {
      if (r.solid[ty * r.w + tx]) {
        ctx.fillRect(ox + tx * scale, oy + ty * scale, Math.ceil(scale), Math.ceil(scale));
      }
    }
  }
  ctx.fillStyle = "#ffd152";
  for (const wp of r.warps || []) ctx.fillRect(ox + wp.tx * scale - 2, oy + wp.ty * scale - 2, 5, 5);
  ctx.fillStyle = "#57d8ff";
  for (const n of state.activeNpcs) ctx.fillRect(ox + n.tx * scale - 1.5, oy + n.ty * scale - 1.5, 4, 4);
  ctx.fillStyle = "#ff4ca6";
  ctx.fillRect(ox + (state.playerX / TILE) * scale - 2.5, oy + (state.playerY / TILE) * scale - 2.5, 6, 6);
}

function renderMinigamesMenu() {
  ctx.fillStyle = "#14102b";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("MINI-GAMES (ALL 7 UNLOCKED)", 200, 26);
  ctx.textAlign = "left";
  for (let i = 0; i < MINIGAME_META.length; i++) {
    const mg = MINIGAME_META[i];
    const col = i < 4 ? 0 : 1;
    const row = i < 4 ? i : i - 4;
    const bx = 20 + col * 186;
    const by = 42 + row * 40;
    const sel = i === state.mgCursor;
    roundRect(bx, by, 174, 32, 7, sel ? "#f04da3" : "#251f49", sel ? "#ffd152" : "#564c94");
    ctx.fillStyle = "#fff";
    ctx.font = "bold 10px monospace";
    ctx.fillText(mg.name, bx + 10, by + 13);
    ctx.fillStyle = sel ? "#ffeeb3" : "#b0a6cf";
    ctx.font = "9px monospace";
    const best = state.bestScores[String(mg.id)];
    ctx.fillText(best ? `${mg.sub}  HI:${best}` : mg.sub, bx + 10, by + 25);
  }
  roundRect(206, 162, 174, 32, 7, "#282252", "#6258a8");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ddd";
  ctx.font = "bold 11px monospace";
  ctx.fillText("BACK (X)", 293, 182);
  ctx.textAlign = "left";
}

function renderPause() {
  renderWorld();
  ctx.fillStyle = "rgba(10,8,24,0.75)";
  ctx.fillRect(0, 0, W, H);
  if (state.pauseSub === "rooms") {
    roundRect(14, 18, 372, 206, 12, "#1f1940", "#ffd152");
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd152";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("FAST TRAVEL — ALL 9 ROOMS", 200, 38);
    ctx.textAlign = "left";
    for (let i = 0; i < mapsData.rooms.length; i++) {
      const rm = mapsData.rooms[i];
      const col = i % 3;
      const row = Math.floor(i / 3);
      const bx = 26 + col * 118;
      const by = 52 + row * 46;
      roundRect(bx, by, 110, 36, 7, rm.id === state.roomId ? "#f04da3" : "#292252", "#ffd152");
      ctx.fillStyle = "#fff";
      ctx.font = "bold 10px monospace";
      ctx.fillText(`${rm.id}. ${rm.name.slice(0, 12)}`, bx + 7, by + 16);
      ctx.fillStyle = "#cfc6f5";
      ctx.font = "9px monospace";
      ctx.fillText(`${rm.w}x${rm.h}`, bx + 7, by + 29);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff8dc7";
    ctx.font = "10px monospace";
    ctx.fillText("CLICK A ROOM OR PRESS X TO BACK", 200, 212);
    ctx.textAlign = "left";
    return;
  }

  roundRect(96, 16, 208, 212, 12, "#1f1940", "#ffd152");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 13px monospace";
  ctx.fillText("PAUSED", 200, 34);
  const items = getPauseItems();
  for (let i = 0; i < items.length; i++) {
    const by = 44 + i * 26;
    const sel = i === state.pauseCursor;
    roundRect(112, by, 176, 22, 6, sel ? "#f04da3" : "#2a2352", sel ? "#ffd152" : "#564c94");
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px monospace";
    ctx.fillText(items[i].label, 200, by + 15);
  }
  ctx.textAlign = "left";
}

function renderOptions() {
  ctx.fillStyle = "#161130";
  ctx.fillRect(0, 0, W, H);
  roundRect(68, 42, 264, 152, 12, "#241d48", "#ffd152");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("OPTIONS", 200, 68);
  roundRect(104, 82, 192, 34, 8, "#f04da3", "#ffd152");
  ctx.fillStyle = "#fff";
  ctx.font = "bold 13px monospace";
  ctx.fillText(`SOUND: ${audio.enabled ? "ON" : "OFF"}`, 200, 104);
  ctx.fillStyle = "#b0a6cf";
  ctx.font = "10px monospace";
  ctx.fillText("ENTER/CLICK TO TOGGLE  •  X/ESC BACK", 200, 172);
  ctx.textAlign = "left";
}

function renderControls() {
  ctx.fillStyle = "#161130";
  ctx.fillRect(0, 0, W, H);
  roundRect(42, 24, 316, 192, 12, "#241d48", "#ffd152");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd152";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("CONTROLS", 200, 48);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f2edff";
  ctx.font = "11px monospace";
  [
    "Arrows / WASD   : Move / Menu / Minigame",
    "Shift           : Sprint in World",
    "Enter/Space/Z   : A (Confirm / Talk / Fire)",
    "X / Backspace   : B (Back / Cancel)",
    "M               : Toggle Minimap",
    "Esc             : Pause / Save / Rooms",
    "Mouse / Touch   : Click UI, Cards & Games",
  ].forEach((ln, i) => ctx.fillText(ln, 62, 76 + i * 18));
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff8dc7";
  ctx.font = "10px monospace";
  ctx.fillText("PRESS A / X / CLICK TO RETURN", 200, 206);
  ctx.textAlign = "left";
}

function render() {
  if (state.screen === "title") renderTitle();
  else if (state.screen === "menu") renderMenu();
  else if (state.screen === "charSelect") renderCharSelect();
  else if (state.screen === "world") renderWorld();
  else if (state.screen === "dialog") renderDialog();
  else if (state.screen === "minimap") renderMinimap();
  else if (state.screen === "minigames") renderMinigamesMenu();
  else if (state.screen === "minigame" && state.activeMg) state.activeMg.render(ctx);
  else if (state.screen === "pause") renderPause();
  else if (state.screen === "options") renderOptions();
  else if (state.screen === "controls") renderControls();

  if (state.toastMs > 0) {
    roundRect(108, 26, 184, 22, 6, "rgba(24,18,48,0.92)", "#4dff88");
    ctx.textAlign = "center";
    ctx.fillStyle = "#4dff88";
    ctx.font = "bold 10px monospace";
    ctx.fillText(state.toastText, 200, 41);
    ctx.textAlign = "left";
  }
}

// ---------- Main Loop ----------
let lastTs = 0;
function loop(ts) {
  const dt = lastTs ? Math.min(50, ts - lastTs) : 16;
  lastTs = ts;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

loadAllAssets()
  .then(() => {
    loadingBanner.classList.add("hidden");
    requestAnimationFrame(loop);
  })
  .catch((err) => {
    loadingBanner.textContent = `Asset load failed: ${err.message}`;
  });
