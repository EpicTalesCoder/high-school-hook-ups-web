import test from "node:test";
import assert from "node:assert/strict";
import { SaveManager, WorldEngine } from "../js/world.js";
import { UiMenus } from "../js/ui_menus.js";

function withLocalStorage(run) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
  });
  try {
    return run(values);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
}

function recordingContext() {
  const calls = [];
  return {
    calls,
    fillStyle: "",
    save() {},
    restore() {},
    beginPath() {},
    clip() { calls.push({ kind: "clip-applied" }); },
    rect(...args) { calls.push({ kind: "clip-rect", rect: args }); },
    fillRect(...args) { calls.push({ kind: "fill", color: this.fillStyle, rect: args }); },
    strokeRect(...args) { calls.push({ kind: "stroke", rect: args }); },
    drawImage() {},
    fillText(text, x, y) { calls.push({ kind: "text", text: String(text), x, y }); },
  };
}

function makeNpc() {
  const c = new Int32Array(27);
  c[0] = 2;
  c[9] = 0;
  c[12] = 0;
  c[13] = 1;
  c[15] = -1;
  c[21] = -1;
  c[23] = 0;
  c[25] = -1;
  return {
    type: 4, id: 327, xQ8: 0, yQ8: 0, c,
    bodyAnim: 7, bodyFrame: 3, bodyLoops: 1, bodyTimerMs: 94, bodyFinished: true,
  };
}

test("NPC resumes a visible idle animation after leaving a conversation", () => {
  const world = new WorldEngine();
  const npc = makeNpc();
  world.player = { xQ8: 20_000, yQ8: 0 };
  world._updateNpc(npc, 16, { save: { collectibles: [], achievementsMask: 0 } }, 0, false);
  assert.equal(npc.bodyAnim, npc.c[0]);
  assert.equal(npc.bodyFinished, false);
  world._tickAnim(npc, 10, {
    getAnimFrameDurationMs: (anim, frame) => anim === npc.c[0] && frame === 0 ? 10 : 0,
  });
  assert.equal(npc.bodyFrame, 0, "the resumed animation should restart at its first visible frame");
  assert.equal(npc.bodyTimerMs, 0);
});

test("NPC animation changes restart playback for idle, POI wait, and temporary state", () => {
  const world = new WorldEngine();
  const npc = makeNpc();
  npc.bodyFrame = 4;
  npc.bodyTimerMs = 77;
  npc.bodyFinished = true;
  world.setNpcAiState(npc, 4);
  assert.deepEqual(
    [npc.bodyFrame, npc.bodyTimerMs, npc.bodyFinished],
    [0, 0, false],
    "entering a POI-wait state must restart the NPC animation",
  );

  for (const state of [0, 6]) {
    npc.c[9] = state === 0 ? 5 : 0;
    npc.bodyAnim = 0;
    npc.bodyFrame = 3;
    npc.bodyTimerMs = 94;
    npc.bodyFinished = true;
    world.setNpcAiState(npc, state);
    assert.deepEqual(
      [npc.bodyFrame, npc.bodyTimerMs, npc.bodyFinished],
      [0, 0, false],
      `entering NPC state ${state} must restart even the same animation`,
    );
  }

  world.collectibleCaps = [[0, 0, 0, 0, 0, 0, 0, 0, 1]];
  const collectible = {
    type: 26, c: Int32Array.from([0, 1, 0, 4, 0, 0, 0]),
    bodyAnim: 1, bodyFrame: 3, bodyTimerMs: 71, bodyFinished: true,
  };
  world.collectEntity(collectible, {
    save: { collectibles: [0] },
    audio: { play() {} },
    reputation: { addXp() {} },
    saveGame() {},
  });
  assert.deepEqual(
    [collectible.bodyAnim, collectible.bodyFrame, collectible.bodyTimerMs, collectible.bodyFinished],
    [4, 0, 0, false],
    "a persistent collectible's changed animation must start on its first frame",
  );
});

test("a finished scripted prop animation starts at frame zero", () => {
  const world = new WorldEngine();
  const prop = {
    type: 201, c: Int32Array.from([0, 0, 3, 4, 0, 0, 0, 500, 0, 0, 1]),
    bodyAnim: 1, bodyFrame: 3, bodyTimerMs: 71, bodyFinished: true,
  };
  world._updateEntity(prop, 500, {}, 0, false);
  assert.deepEqual(
    [prop.bodyAnim, prop.bodyFrame, prop.bodyTimerMs, prop.bodyFinished],
    [2, 0, 0, false],
  );
});

test("quick-play unlocks persist and saved playtime never moves backward", () => {
  withLocalStorage(() => {
    const stored = SaveManager.load();
    stored.playTimeMs = 12_000;
    stored.minigamesMask = 0x41;
    stored.achievementsMask = 0x20;
    SaveManager.persist(stored, true);

    const staleTabSnapshot = { ...stored, playTimeMs: 2_000, minigamesMask: 0x41, achievementsMask: 0x20 };
    const quickPlaySave = { ...stored, playTimeMs: 2_000, minigamesMask: 0x7f, achievementsMask: 0x28 };
    assert.equal(SaveManager.persist(quickPlaySave, false), true);
    assert.equal(SaveManager.persist(staleTabSnapshot, false), true, "an older tab may still save changed options");
    const loaded = SaveManager.load();
    assert.equal(loaded.minigamesMask, 0x7f, "new QuickPlay unlock bits should survive reload");
    assert.equal(loaded.achievementsMask, 0x28, "new achievement bits should survive reload");
    assert.equal(loaded.playTimeMs, 12_000, "an older tab snapshot must not reduce lifetime playtime");

    assert.equal(SaveManager.persist({ ...stored, minigamesMask: 0, achievementsMask: 0 }, false), true);
    const staleOptionsReload = SaveManager.load();
    assert.equal(staleOptionsReload.minigamesMask, 0x7f, "a stale options save must not erase newer minigame unlocks");
    assert.equal(staleOptionsReload.achievementsMask, 0x28, "a stale options save must not erase newer achievements");

    quickPlaySave.playTimeMs = 1_000;
    SaveManager.persist(staleTabSnapshot, true);
    const staleFullReload = SaveManager.load();
    assert.equal(staleFullReload.playTimeMs, 12_000, "full save must preserve newer stored playtime");
    assert.equal(staleFullReload.minigamesMask, 0x7f, "a stale full save must not erase minigame unlocks");
    assert.equal(staleFullReload.achievementsMask, 0x28, "a stale full save must not erase achievements");

    const reset = SaveManager.reset(staleFullReload);
    assert.equal(reset.minigamesMask, 0, "reset should clear minigame progress");
    assert.equal(reset.achievementsMask, 0, "reset should clear achievements");
    const resetReload = SaveManager.load();
    assert.equal(resetReload.minigamesMask, 0, "reset must clear stored minigame progress");
    assert.equal(resetReload.achievementsMask, 0, "reset must clear stored achievements");
    assert.equal(resetReload.playTimeMs, 12_000, "reset must preserve lifetime playtime");
  });
});

function tileContext() {
  const calls = [];
  return {
    calls,
    fillStyle: "",
    save() {}, restore() {}, beginPath() {}, clip() {}, rect() {}, drawImage() {},
    fillRect(x, y, w, h) { calls.push({ color: this.fillStyle, x, y, w, h }); },
    fillText() {},
  };
}

test("minimap pan and zoom change the map the player sees", () => {
  const ui = new UiMenus();
  const gc = {
    tilemap: {
      width: 160,
      height: 100,
      getTileColor: (x, y) => `tile-${x}-${y}`,
      isSolidTile: () => false,
    },
    world: {
      entities: [],
      getPlayerTileX: () => 10,
      getPlayerTileY: () => 8,
    },
    state: { roomQ: 5 },
  };
  const sampleTile = (ctx) => ctx.calls.find((call) => call.color === "tile-10-8");
  const initial = tileContext();
  ui.minimapZoom = 3;
  ui.minimapCamX = 0;
  ui.minimapCamY = 0;
  ui.drawMinimap(gc, initial);

  const panned = tileContext();
  ui.minimapCamX = 4;
  ui.drawMinimap(gc, panned);
  assert.notDeepEqual(sampleTile(initial), sampleTile(panned), "panning should move map tiles within the viewport");

  const zoomed = tileContext();
  ui.minimapZoom = 2;
  ui.minimapCamX = 4;
  ui.drawMinimap(gc, zoomed);
  assert.notDeepEqual(sampleTile(panned), sampleTile(zoomed), "zoom should change tile scale/placement");

  const clamped = tileContext();
  ui.minimapCamX = 10_000;
  ui.minimapCamY = 10_000;
  ui.drawMinimap(gc, clamped);
  assert.equal(clamped.calls.filter((call) => call.color?.startsWith("tile-")).length, 160 * 100, "clamped camera should still draw the real map");
  const drawnTiles = clamped.calls.filter((call) => call.color?.startsWith("tile-"));
  assert.equal(Math.min(...drawnTiles.map((call) => call.x)), 27, "right edge camera should clamp to the map's right edge");
  assert.equal(Math.min(...drawnTiles.map((call) => call.y)), -16, "bottom edge camera should clamp to the map's bottom edge");
  assert.equal(Math.max(...drawnTiles.map((call) => call.x)), 345);
  assert.equal(Math.max(...drawnTiles.map((call) => call.y)), 182);
});

function menuGc() {
  const strings = new Map();
  const drawCalls = [];
  const font = {
    lineStep: () => 12,
    wrapText: (text) => String(text).split("\n").map((line) => ({ text: line })),
    drawString: (ctx, text, x, y) => drawCalls.push({ text: String(text), x, y, clip: ctx.currentClip }),
  };
  const gc = {
    state: { gameState: 12, playerGender: 0, playerName: "Lena", roomQ: 5 },
    save: { friendProfilesMask: 0x1fff, collectibles: [1] },
    sprites: { font1: font, font2: font, font3: font },
    packs: { getString: (id) => strings.get(id) ?? "" },
  };
  return { gc, strings, drawCalls };
}

function menuContext() {
  const ctx = recordingContext();
  const stack = [];
  let activeClip = null;
  let nextClip = null;
  Object.defineProperty(ctx, "currentClip", { get: () => activeClip });
  ctx.save = () => stack.push(activeClip);
  ctx.restore = () => { activeClip = stack.pop() ?? null; };
  ctx.rect = (...rect) => { nextClip = rect; };
  ctx.clip = () => { activeClip = nextClip; };
  return ctx;
}

test("Friends and Diary expand localized text without drawing into the playtime footer", () => {
  const ui = new UiMenus();
  const { gc, strings, drawCalls } = menuGc();
  ui.pauseTab = 3;
  ui.pauseCursor = 8;
  strings.set(567, "%b met {girl|boy}");
  ui.drawPauseMenu(gc, menuContext());
  const friendRow = drawCalls.find((call) => call.text === "Ben met girl");
  assert.ok(friendRow, "Friends should resolve localized gender/name tokens");
  assert.deepEqual(friendRow.clip, [42, 61, 316, 102], "Friends rows should use the visible list region");
  assert.ok(drawCalls.every((call) => !call.clip || call.y <= 163), "Friends rows should stop before the list footer");

  ui.pauseInspectFriend = true;
  ui.pauseFriendIdx = 0;
  ui.pauseFriendPage = 0;
  strings.set(1129, "%b found {her|him} notebook");
  drawCalls.length = 0;
  ui.drawPauseMenu(gc, menuContext());
  const friendBio = drawCalls.find((call) => call.text === "Ben found her notebook");
  assert.ok(friendBio, "Friends biography should resolve localized tokens");
  assert.deepEqual(friendBio.clip, [118, 92, 188, 82], "Friends biography should clip long text to the profile panel");
  ui.pauseInspectFriend = false;

  drawCalls.length = 0;
  const diaryCtx = menuContext();
  ui.pauseTab = 4;
  ui.pauseCursor = 0;
  strings.set(933, "%b's diary: {she|he} wrote this\nsecond line");
  ui.drawPauseMenu(gc, diaryCtx);
  const diaryBody = drawCalls.filter((call) => call.clip?.[1] === 174 && call.clip?.[3] === 32);
  assert.equal(diaryBody.length, 2, "Diary body should render both lines inside its clip");
  assert.ok(diaryBody.some((call) => call.text === "Ben's diary: she wrote this"), "Diary should resolve localized tokens");
  assert.ok(diaryBody.every((call) => call.y < 210), "Diary body must leave a clear gap before the playtime footer");
});
