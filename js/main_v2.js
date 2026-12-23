import { PackStore } from './pack_loader.js';
import { BSprite } from './bsprite.js';
import { TilemapEngine } from './tilemap.js';
import { WorldEngine } from './world.js';

const logEl = document.getElementById('log');
const log = (m) => { logEl.textContent += m + '\n'; };
window.addEventListener('error', (e) => log('ERR ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
window.addEventListener('unhandledrejection', (e) => log('REJ ' + (e.reason && e.reason.stack || e.reason)));

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const keys = new Set();
const pressed = new Set();
addEventListener('keydown', (e) => { if (!keys.has(e.code)) pressed.add(e.code); keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code));

const packs = new PackStore();
ctx.fillStyle = '#fff'; ctx.font = '12px monospace'; ctx.fillText('Loading...', 10, 20);
await packs.load('assets/bin/manifest.json', (d, t) => {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 240);
  ctx.fillStyle = '#fff'; ctx.fillText(`Loading ${d}/${t}`, 10, 20);
});

const tilemap = new TilemapEngine(packs);
tilemap.init();
const world = new WorldEngine();
const input = { up: 0, down: 0, left: 0, right: 0, upP: 0, downP: 0, leftP: 0, rightP: 0, a: 0, aP: 0, b: 0, bP: 0, startP: 0, selectP: 0, lP: 0, rP: 0, shift: 0, pointerX: -1, pointerY: -1, pointerDown: 0, pointerJustDown: 0, pointerJustUp: 0, typedChar: '', backspaceP: 0 };
const gc = {
  width: 400, height: 240, packs, tilemap, world, input,
  audio: null, sprites: { BSprite }, narrative: null, ui: null,
  save: { gender: 0 },
  state: { gameState: 6, subState: 0, chapterP: 11, roomQ: 5, variantR: 0, storyO: 0, playerGender: 0, playerName: 'Lena', nowMs: 0 },
  transitionTo() {}, setSubState() {}, startMinigame() {}, finishMinigame() {}, saveGame() {}, loadGame() {}, resetGame() {},
  showToast(m) { log('toast: ' + m); },
  loadChapterRoom(p, q, opts = {}) {
    gc.state.chapterP = p; gc.state.roomQ = q;
    gc.save.gender = gc.state.playerGender;
    world.loadRoom(gc, p, q, opts);
    const t = world.spawnWarpId >= 0 ? world.findById(10000 + world.spawnWarpId) : null;
    let t2 = t;
    if (!t2 && world.player) { const d = world.getDoors()[0]; if (d) t2 = { xQ8: d.xQ8, yQ8: d.yQ8 + (44 << 8) }; }
    if (t2 && world.player) { const t = t2; world.player.xQ8 = t.xQ8; world.player.yQ8 = t.yQ8; world.player.prevXQ8 = t.xQ8; world.player.prevYQ8 = t.yQ8; }
  },
};

function load(p, q) {
  try { gc.loadChapterRoom(p, q); log(`room Q=${q} chapter P=${p} OK`); } catch (e) { log('LOAD ' + (e.stack || e)); }
}
window.gc = gc;
load(11, 5);

let last = performance.now();
let errCount = 0;
function frame(now) {
  const dt = Math.min(100, now - last); last = now;
  gc.state.nowMs += dt;
  const k = (c) => keys.has(c) ? 1 : 0;
  Object.assign(input, { up: k('ArrowUp'), down: k('ArrowDown'), left: k('ArrowLeft'), right: k('ArrowRight'), a: k('KeyZ') | k('Enter'), shift: k('ShiftLeft') | k('ShiftRight') });
  input.aP = (pressed.has('KeyZ') || pressed.has('Enter')) ? 1 : 0;
  for (let i = 1; i <= 9; i++) if (pressed.has('Digit' + i)) load(gc.state.chapterP, i);
  if (pressed.has('KeyQ') && gc.state.chapterP > 11) load(gc.state.chapterP - 1, gc.state.roomQ);
  if (pressed.has('KeyE') && gc.state.chapterP < 16) load(gc.state.chapterP + 1, gc.state.roomQ);
  if (pressed.has('KeyG')) { gc.state.playerGender ^= 1; gc.state.playerName = gc.state.playerGender ? 'Ben' : 'Lena'; load(gc.state.chapterP, gc.state.roomQ); }
  pressed.clear();
  try {
    world.update(gc, dt);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 400, 240);
    world.render(ctx, gc);
  } catch (e) { if (errCount++ < 5) log('FRAME ' + (e.stack || e)); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
