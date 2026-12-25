// High School Hook Ups — 1:1 HTML5 Web Port: World, Entities, AI, A*, Camera, Particles & Save.
// Exact port of c.java, n.java, j.java, e.java, g.java, f.java:3748-4131, 5693-6262, 13275-13387.
// Axis naming matches GBA port: xQ8 = horizontal X (Java c.y), yQ8 = vertical Y (Java c.x).

import {
  LeReader,
  floorDivPow2,
  floorDiv16,
  roundQ8,
  mulQ8,
  divQ8,
} from "./pack_loader.js";

// ---------------------------------------------------------------------------
// Constants (n.java, j.java, g.java, c.java, f.java)
// ---------------------------------------------------------------------------
export const SRC_WIDTH = 400;
export const SRC_HEIGHT = 240;
export const TILE_SIZE = 16;
export const SAVE_VERSION = 21;
export const SAVE_STORAGE_KEY = "HUHS_WEB_SAVE_V1";
export const PLAYABLE_CHAR_COUNT = 2; // Lena=0, Ben=1

export const NUDGE_STEP_Q8 = 512;       // n.a = 2 px Q8
export const NUDGE_PROBE_Q8 = 4096;     // n.b = 16 px Q8
export const PARABOLIC_INIT_VY_Q8 = 500 << 8; // j.a
export const PARTICLE_ARRIVE_Q8 = 5120; // g.a = 20 px Q8
export const PARTICLE_STEP_MS = 40;     // g.b

export const PLAYER_HALF_RADIUS = 6;    // c.aa
export const LAYER_COUNT = 5;           // c.a[0..4]
export const BACKPACK_CAP = 15;         // c.a[15]
export const WHEEL_CAP = 7;             // c.b[7]
export const INTERACT_SLOT_CAP = 8;     // player.b[8]
export const RUMOR_POOL_CAP = 50;       // c.g[50]
export const POI_LOCK_CAP = 5;          // c.j[5]
export const MAX_PARTICLES = 50;        // f.G[50][15]

export const DIR_UP = 1028;
export const DIR_DOWN = 2304;
export const DIR_LEFT = 4242;
export const DIR_RIGHT = 8776;
export const DIR_VERT_MASK = 3332;
export const DIR_HORIZ_MASK = 13018;
export const DIR_ALL_MASK = 16350;

export const ENT_FLAG_NEEDS_SORT = 1 << 0;
export const ENT_FLAG_STAMP_BG = 1 << 2;

export const ASTAR_GRID_W = 27;
export const ASTAR_GRID_H = 17;
export const ASTAR_MAX_NODES = ASTAR_GRID_W * ASTAR_GRID_H; // 459

export const REP_THRESHOLDS = [
  100, 200, 300, 400, 500, 600, 700, 800, 900, 1000,
  1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 9999,
];

// c.java:114 outfit remap pairs when sprintToggle or disguiseToggle is active
export const OUTFIT_REMAP_PAIRS = [
  [0, 41], [11, 42], [12, 43], [13, 44], [27, 45],
  [0, 45], [12, 46], [13, 52], [14, 53], [27, 47],
];

// f.java:731-734 archetype & portrait module-map tables
export const CHAR_MM_PACKS = [
  null, null, "/SKINNYGUY_MM", "/SKINNYGIRL_MM", "/CHUBBYGIRL_MM", "/STRONGGUY_MM", "/GIANTGUY_MM",
];
export const CHAR_MM_COUNTS = [0, 0, 51, 55, 9, 34, 3];
export const PORTRAIT_MM_PACKS = [
  "/13", "/14", "/15", "/16", "/17", "/18", "/19", "/20", "/21", "/22", "/23", "/24", "/25", "/26",
];
export const PORTRAIT_MM_COUNTS = [5, 3, 2, 3, 3, 2, 2, 5, 2, 1, 2, 3, 3, 1];

// f.java:735-744 chapter & room pack tables
export const CHAPTER_PACKS = [
  "/44", "/45", "/46", "/47", "/48", "/49", "/50", "/51", "/52", "/53",
  "/54", "/55", "/56", "/57", "/58", "/59", "/60", "/61",
];
export const ROOM_PACKS = [
  "/44", "/45", "/46", "/47", "/48", "/49", "/50", "/51", "/52", "/53",
];
export const ROOM_BGM = [-1, 2, 2, 2, 2, 3, 2, 2, -1, -1, -1, -1, -1];
export const ROOM_LAYER_COUNTS = [1, 1, 1, 1, 1, 2, 1, 1, 1, 2];

// f.java:722-730 quick-play minigame spawn table: [chapterP, mapQ, spawnX, spawnY, arg]
export const MINIGAME_SPAWNS = [
  [11, 2, 535, 215, 0],   // 0 Math
  [11, 4, 159, 405, 0],   // 1 Arcade
  [11, 3, 382, 339, 0],   // 2 Basketball
  [14, 9, 123, 233, 0],   // 3 Dance
  [11, 5, 1070, 230, 10], // 4 Water Balloon
  [11, 2, 705, 175, 0],   // 5 Queens
  [11, 2, 535, 215, 0],   // 6 History
];

// --- Custom feature: Toà Ngoại Ngữ (2 tầng, campus) + Lớp Tiếng Trung (phòng 2F, roomQ=2) ---
// Campus building occupies the open lawn at tiles x8..42, y74..83 (south-west quad);
// its door (tiles 24..25, row 83) warps into the NW classroom of room 2, redecorated
// as the Chinese classroom (tiles x3..16, y7..15, centre aisle cols 8..9).
export const FL_BUILDING_TILES = { x0: 8, y0: 74, x1: 42, y1: 83, doorTx: 24, doorTy: 83 };
export const CN_CLASS_TILES = { x0: 3, y0: 7, x1: 16, y1: 15, aisleX0: 8, aisleX1: 9, aisleY0: 11, teacherTx: 9, teacherTy: 10 };
export const CN_TEACHER_ID = 91001;
export const FL_DOOR_TRIGGER_ID = 92001;
export const CN_EXIT_TRIGGER_ID = 92002;
export const CAMPUS_GATE_GUARD = { x: 7 * 16, y: 67 * 16, w: 16, h: 32 };
const CAMPUS_GUARD_IMAGE_SIZE = { w: 16, h: 32 };
export const CN_CLASS_SPAWN = { x: 144, y: 248 };       // inside classroom, north of exit trigger
export const FL_DOOR_SPAWN = { x: 400, y: 1376 };       // back on campus, south of door trigger

// Collectible counts per group [0..5] (f.c[6][9]; slot [8] = persist prop flag)
const DEFAULT_COLLECTIBLE_CAPS = [
  [15, 0, 0, 0, 0, 0, 0, 0, 0], // 0 Diary Pages
  [10, 0, 0, 0, 0, 0, 0, 0, 0], // 1 Hearts
  [10, 0, 0, 0, 0, 0, 0, 0, 0], // 2 Freshmen
  [12, 0, 0, 0, 0, 0, 0, 0, 0], // 3 Profiles
  [10, 0, 0, 0, 0, 0, 0, 0, 0], // 4 Guests
  [10, 0, 0, 0, 0, 0, 0, 0, 0], // 5 Posters
];

// ---------------------------------------------------------------------------
// Pure math & mapping helpers (c.java)
// ---------------------------------------------------------------------------
export function fastHypotQ8(x1, y1, x2, y2) {
  let dx = (x1 - x2) | 0;
  let dy = (y1 - y2) | 0;
  if (dx < 0) dx = -dx;
  if (dy < 0) dy = -dy;
  if (dy >= dx) {
    if (dy === 0) return 0;
    const term = (BigInt(dx) * BigInt(dx) * 110n) / BigInt(dy);
    return (dy + Number(term >> 8n)) | 0;
  }
  const term = (BigInt(dy) * BigInt(dy) * 110n) / BigInt(dx);
  return (dx + Number(term >> 8n)) | 0;
}

export function q8Hypot(dx, dy) {
  const d2 = (BigInt(dx | 0) * BigInt(dx | 0) + BigInt(dy | 0) * BigInt(dy | 0) + 128n) >> 8n;
  if (d2 <= 0n || d2 === 256n) return Number(d2) | 0;
  let rem = d2;
  let res = 0n;
  if (d2 < 2147483647n) {
    let bit = 1n << 30n;
    while (bit >= 256n) {
      const trial = res + bit;
      if (rem >= trial) {
        rem -= trial;
        res = trial + bit;
      }
      rem <<= 1n;
      bit >>= 1n;
    }
    return Number(res >> 12n) | 0;
  }
  let shift = 22n;
  let bit = 1073741824n;
  do {
    const trial = (res + res + bit) << shift;
    if (rem >= trial) {
      rem -= trial;
      res += bit;
    }
    bit >>= 1n;
  } while (shift-- >= 0n);
  return Number(res) | 0;
}

export function ballisticHeightQ8(gQ8, tMs) {
  const term1 = Math.trunc(((300 << 8) * tMs) / 1000);
  const gHalf = mulQ8(128, gQ8);
  const term2 = Math.trunc((Math.trunc((gHalf * tMs) / 1000) * tMs) / 1000);
  return (term1 + term2) | 0;
}

export function interactPriority(entityType) {
  switch (entityType) {
    case 55: return 0;
    case 22: return 1;
    case 26: return 2;
    case 4:  return 3;
    case 17: return 4;
    case 16: return 5;
    case 56: return 6;
    case 6:  return 7;
    default: return -1;
  }
}

export function interactTypeForSlot(slot) {
  switch (slot) {
    case 0: return 55;
    case 1: return 22;
    case 2: return 26;
    case 3: return 4;
    case 4: return 17;
    case 5: return 16;
    case 6: return 56;
    case 7: return 6;
    default: return -1;
  }
}

export function remapPortraitAnim(portraitIdx, anim) {
  switch (portraitIdx) {
    case 0:
    case 7:
      return anim === 2 ? 0 : anim;
    case 1:
    case 3:
    case 4:
    case 11:
    case 12:
      return anim === 1 || anim === 2 ? 0 : anim;
    case 2:
    case 5:
    case 6:
    case 8:
    case 10:
      return anim === 1 ? 0 : anim;
    default:
      return anim;
  }
}

export function remapCharOutfit(spriteIdx, outfit) {
  switch (spriteIdx) {
    case 2:
      switch (outfit) {
        case 8: return 3;
        case 22: return 17;
        case 23: return 20;
        case 26: return 25;
        case 27: return 0;
        case 28: return 1;
        case 29: return 2;
        case 30: return 3;
        case 31: return 4;
        case 32: return 5;
        case 33: return 6;
        case 34: return 7;
        case 35: return 3;
        case 36: return 9;
        case 37: return 10;
        case 38: return 11;
        case 45: return 41;
        case 46: return 42;
        case 47: return 0;
        case 48: return 0;
        case 49: return 12;
        default: return outfit;
      }
    case 3:
      switch (outfit) {
        case 27: return 0;
        case 28: return 12;
        case 29: return 1;
        case 30: return 2;
        case 31: return 3;
        case 32: return 4;
        case 33: return 5;
        case 34: return 6;
        case 35: return 7;
        case 36: return 8;
        case 37: return 9;
        case 38: return 10;
        case 39: return 11;
        case 47: return 45;
        case 48: return 46;
        case 49: return 45;
        case 50: return 8;
        case 51: return 10;
        case 52: return 13;
        case 53: return 14;
        default: return outfit;
      }
    case 4:
      return outfit === 7 || outfit === 8 ? 1 : outfit;
    case 5:
      if (outfit >= 21 && outfit <= 32) return outfit - 21;
      return outfit === 33 ? 19 : outfit;
    case 6:
      return outfit === 2 ? 0 : outfit;
    default:
      return outfit;
  }
}

export function charPaletteForOutfit(spriteIdx, outfit) {
  switch (spriteIdx) {
    case 2:
      if (outfit >= 3 && outfit <= 10) return outfit - 2;
      if (outfit >= 17 && outfit <= 24) return outfit - 16;
      if (outfit >= 30 && outfit <= 37) return outfit - 29;
      return 0;
    case 3:
      if (outfit >= 5 && outfit <= 11) return outfit - 4;
      if (outfit >= 20 && outfit <= 26) return outfit - 19;
      if (outfit >= 33 && outfit <= 39) return outfit - 32;
      if (outfit === 50) return 4;
      if (outfit === 51) return 6;
      return 0;
    case 4:
      if (outfit === 1 || outfit === 5) return 1;
      if (outfit === 3 || outfit === 6) return 2;
      return 0;
    default:
      return 0;
  }
}

export function paramCountForType(type) {
  switch (type) {
    case 2: return 8;
    case 3: return 13;
    case 4: return 27;
    case 5: return 6;
    case 6: return 7;
    case 7: return 2;
    case 15: return 7;
    case 16: return 7;
    case 17: return 7;
    case 18: return 6;
    case 19: return 2;
    case 20: return 17;
    case 22: return 7;
    case 23: return 1;
    case 24: return 3;
    case 26: return 8;
    case 27: return 5;
    case 51: return 2;
    case 52: return 11;
    case 53: return 5;
    case 54: return 5;
    case 55: return 6;
    case 56: return 10;
    case 100: return 11;
    case 101: return 5;
    case 102: return 2;
    case 201: return 12;
    default: return 0;
  }
}

export function entitySortKey(e) {
  return (e.depthW << 20) + (roundQ8(e.yQ8) << 10) + roundQ8(e.xQ8);
}

// ---------------------------------------------------------------------------
// 8-Way Chebyshev A* Pathfinder (e.java:1-226, 27x17 window = 459 nodes)
// ---------------------------------------------------------------------------
const ASTAR_DIRS = [
  [0, -1], [0, 1], [-1, 0], [1, 0],
  [-1, -1], [1, -1], [-1, 1], [1, 1],
];

export class Pathfinder {
  constructor() {
    this.parent = new Int16Array(ASTAR_MAX_NODES);
    this.openPrev = new Int16Array(ASTAR_MAX_NODES);
    this.openNext = new Int16Array(ASTAR_MAX_NODES);
    this.gScore = new Int16Array(ASTAR_MAX_NODES);
    this.hScore = new Int16Array(ASTAR_MAX_NODES);
    this.path = new Int16Array(ASTAR_MAX_NODES);
    this.mapW = 0;
    this.mapH = 0;
    this.isSolidFn = null;
    this.cardinalCost = 10;
    this.diagonalCost = 10;
    this.turnPenalty = 0;
    this.directions = 8;
    this.openHead = -1;
    this.pathLen = 0;
  }

  configure(mapW, mapH, isSolidFn, cardinalCost = 10, diagonalCost = 10, turnPenalty = 0, directions = 8) {
    this.mapW = mapW;
    this.mapH = mapH;
    this.isSolidFn = isSolidFn;
    this.cardinalCost = cardinalCost;
    this.diagonalCost = diagonalCost;
    this.turnPenalty = turnPenalty;
    this.directions = directions;
    this.clear();
  }

  clear() {
    this.openHead = -1;
    this.pathLen = 0;
  }

  static computeHeuristic(dxAbs, dyAbs, cardinalCost = 10, diagonalCost = 10, directions = 8) {
    if (directions === 4) return cardinalCost * (dxAbs + dyAbs);
    if (dxAbs > dyAbs) return diagonalCost * dyAbs + cardinalCost * (dxAbs - dyAbs);
    return diagonalCost * dxAbs + cardinalCost * (dyAbs - dxAbs);
  }

  _solid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.mapW || ty >= this.mapH) return true;
    return this.isSolidFn ? !!this.isSolidFn(tx, ty) : true;
  }

  _openInsert(node) {
    if (this.openHead === -1) {
      this.openHead = node;
      return;
    }
    const nf = this.gScore[node] + this.hScore[node];
    let it = this.openHead;
    while (it !== -1) {
      const itf = this.gScore[it] + this.hScore[it];
      if (nf < itf) {
        if (this.openPrev[it] === -1) this.openHead = node;
        else this.openNext[this.openPrev[it]] = node;
        this.openPrev[node] = this.openPrev[it];
        this.openNext[node] = it;
        this.openPrev[it] = node;
        return;
      }
      if (this.openNext[it] === -1) {
        this.openNext[it] = node;
        this.openPrev[node] = it;
        return;
      }
      it = this.openNext[it];
    }
  }

  _openRemove(node) {
    if (this.openNext[node] !== -1) this.openPrev[this.openNext[node]] = this.openPrev[node];
    if (this.openHead === node) this.openHead = this.openNext[node];
    else if (this.openPrev[node] !== -1) this.openNext[this.openPrev[node]] = this.openNext[node];
    this.openPrev[node] = -1;
    this.openNext[node] = -1;
  }

  findPath(startX, startY, initialDir, goalX, goalY, winX, winY) {
    this.pathLen = 0;
    this.openHead = -1;
    if (!this.isSolidFn || this.mapW <= 0 || this.mapH <= 0) return 0;

    const slx = startX - winX;
    const sly = startY - winY;
    const glx = goalX - winX;
    const gly = goalY - winY;
    if (slx < 0 || slx >= ASTAR_GRID_W || sly < 0 || sly >= ASTAR_GRID_H ||
        glx < 0 || glx >= ASTAR_GRID_W || gly < 0 || gly >= ASTAR_GRID_H) {
      return 0;
    }

    this.parent.fill(-1);
    this.openPrev.fill(-1);
    this.openNext.fill(-1);
    this.gScore.fill(0);
    this.hScore.fill(0);
    this.path.fill(0);

    let dir = initialDir;
    let cur = sly * ASTAR_GRID_W + slx;

    while (cur !== -1) {
      this._openRemove(cur);
      const curG = this.gScore[cur];
      this.gScore[cur] = -1;
      this.hScore[cur] = -1;
      const cx = cur % ASTAR_GRID_W;
      const cy = Math.trunc(cur / ASTAR_GRID_W);
      if (cx === glx && cy === gly) break;

      const maxD = this.directions <= 8 && this.directions >= 0 ? this.directions : 8;
      for (let d = 0; d < maxD; d++) {
        const ox = ASTAR_DIRS[d][0];
        const oy = ASTAR_DIRS[d][1];
        const step = ox !== 0 && oy !== 0 ? this.diagonalCost : this.cardinalCost;
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || nx >= ASTAR_GRID_W || ny < 0 || ny >= ASTAR_GRID_H) continue;

        // Exact diagonal corner-cut block (e.java:83-105)
        if (d >= 4) {
          let blocked = false;
          if (d === 4) blocked = this._solid(cx - 1 + winX, cy + winY) || this._solid(cx + winX, cy - 1 + winY);
          else if (d === 5) blocked = this._solid(cx + 1 + winX, cy + winY) || this._solid(cx + winX, cy - 1 + winY);
          else if (d === 6) blocked = this._solid(cx - 1 + winX, cy + winY) || this._solid(cx + winX, cy + 1 + winY);
          else if (d === 7) blocked = this._solid(cx + 1 + winX, cy + winY) || this._solid(cx + winX, cy + 1 + winY);
          if (blocked) continue;
        }

        const nb = ny * ASTAR_GRID_W + nx;
        if (this._solid(nx + winX, ny + winY) || this.gScore[nb] === -1) continue;

        const turn = dir === d ? 0 : this.turnPenalty;
        const newG = curG + step + turn;
        const newH = Pathfinder.computeHeuristic(
          Math.abs(nx - glx), Math.abs(ny - gly),
          this.cardinalCost, this.diagonalCost, this.directions,
        );
        const inOpen = this.openPrev[nb] !== -1 || this.openNext[nb] !== -1 || this.openHead === nb;
        if (!inOpen) {
          this.parent[nb] = cur;
          this.gScore[nb] = newG;
          this.hScore[nb] = newH;
          this._openInsert(nb);
        } else if (this.gScore[nb] > newG) {
          this.parent[nb] = cur;
          this.gScore[nb] = newG;
          this._openRemove(nb);
          this._openInsert(nb);
        }
      }

      cur = this.openHead;
      if (cur !== -1 && this.parent[cur] !== -1) {
        const p = this.parent[cur];
        const cc = cur % ASTAR_GRID_W;
        const pc = p % ASTAR_GRID_W;
        if (cc !== pc) dir = cc > pc ? 3 : 2;
        else if (Math.trunc(cur / ASTAR_GRID_W) !== Math.trunc(p / ASTAR_GRID_W)) dir = 1;
        else dir = 0;
      }
    }

    if (cur === -1) return 0;
    let len = 0;
    while (cur !== -1 && len < ASTAR_MAX_NODES) {
      const gx = (cur % ASTAR_GRID_W) + winX;
      const gy = Math.trunc(cur / ASTAR_GRID_W) + winY;
      this.path[len++] = gy * this.mapW + gx;
      cur = this.parent[cur];
    }
    this.pathLen = len;
    return len;
  }

  pathTileX(index) {
    if (index < 0 || index >= this.pathLen || this.mapW <= 0) return 0;
    return this.path[index] % this.mapW;
  }

  pathTileY(index) {
    if (index < 0 || index >= this.pathLen || this.mapW <= 0) return 0;
    return Math.trunc(this.path[index] / this.mapW);
  }
}

// ---------------------------------------------------------------------------
// 50-slot Particle System (g.java + f.java:13275-13387)
// ---------------------------------------------------------------------------
export class ParticleSystem {
  constructor() {
    this.slots = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots.push(this._blankSlot());
    }
  }

  _blankSlot() {
    return {
      spriteIdx: 0, anim: 0, frame: 0,
      xQ8: 0, yQ8: 0, prevXQ8: 0, prevYQ8: 0,
      vxQ8: 0, vyQ8: 0, lifeMs: -1, gravQ8: 0,
      targetXQ8: -1, targetYQ8: -1, delayMs: -1, accumMs: 0,
    };
  }

  clear() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots[i].lifeMs = -1;
      this.slots[i].accumMs = 0;
    }
  }

  spawn(spriteIdx, anim, xPx, yPx, vx, vy, lifeMs, grav, targetX = -1, targetY = -1, delayMs = -1) {
    let chosen = -1;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.slots[i].lifeMs <= 0) chosen = i; // exact f.java:13284-13288 last slot wins
    }
    if (chosen === -1) return -1;
    const p = this.slots[chosen];
    p.spriteIdx = spriteIdx;
    p.anim = anim;
    p.frame = 0;
    p.xQ8 = xPx << 8;
    p.yQ8 = yPx << 8;
    p.prevXQ8 = p.xQ8;
    p.prevYQ8 = p.yQ8;
    p.vxQ8 = divQ8(vx << 8, 1000);
    p.vyQ8 = divQ8(vy << 8, 1000);
    p.lifeMs = lifeMs;
    p.gravQ8 = divQ8(grav << 8, 1000);
    p.targetXQ8 = targetX === -1 ? -1 : targetX << 8;
    p.targetYQ8 = targetY === -1 ? -1 : targetY << 8;
    p.delayMs = delayMs;
    p.accumMs = 0;
    return chosen;
  }

  update(dtMs, paused = false) {
    if (paused) return true;
    const dt = Math.max(0, Math.min(250, dtMs | 0));
    let any = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.slots[i];
      if (p.lifeMs <= 0) continue;
      p.accumMs += dt;
      while (p.accumMs >= PARTICLE_STEP_MS) {
        p.accumMs -= PARTICLE_STEP_MS;
        if (p.lifeMs > 0) p.lifeMs -= PARTICLE_STEP_MS;
        p.prevXQ8 = p.xQ8;
        p.prevYQ8 = p.yQ8;
        const dx = p.targetXQ8 - p.xQ8;
        const dy = p.targetYQ8 - p.yQ8;
        const dxp = p.targetXQ8 - p.prevXQ8;
        const dyp = p.targetYQ8 - p.prevYQ8;
        const dist = q8Hypot(dx, dy);
        if (p.targetXQ8 === -1 || p.delayMs > 0) {
          p.delayMs -= PARTICLE_STEP_MS;
          if (p.targetXQ8 !== -1 && p.delayMs <= 0) {
            p.vxQ8 = divQ8(dxp, 1000);
            p.vyQ8 = divQ8(dyp, 1000);
          } else {
            p.vyQ8 += mulQ8(p.gravQ8, PARTICLE_STEP_MS);
          }
        } else if (dist > PARTICLE_ARRIVE_Q8) {
          const rx = Math.abs(divQ8(dxp - dx, dxp));
          const ry = Math.abs(divQ8(dyp - dy, dyp));
          p.vxQ8 += divQ8(mulQ8(dx, rx), 1000);
          p.vyQ8 += divQ8(mulQ8(dy, ry), 1000);
        } else {
          p.lifeMs = -1;
        }
        p.xQ8 += mulQ8(p.vxQ8, PARTICLE_STEP_MS);
        p.yQ8 += mulQ8(p.vyQ8, PARTICLE_STEP_MS);
      }
      any = true;
    }
    return any;
  }

  render(ctx, gc, paused = false) {
    const drawFn = gc?.sprites;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.slots[i];
      if (p.lifeMs <= 0) continue;
      const sx = roundQ8(p.xQ8);
      const sy = roundQ8(p.yQ8);
      const spr = this._resolveSprite(drawFn, p.spriteIdx);
      if (spr) {
        const fc = Math.max(1, getAnimFrameCount(spr, p.anim));
        drawSpriteAnimFrame(ctx, spr, p.anim, p.frame % fc, sx, sy, 0, 0);
      } else {
        ctx.fillStyle = "#fff6a8";
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
      if (!paused) p.frame++;
    }
  }

  _resolveSprite(sprites, idx) {
    if (!sprites) return null;
    if (idx === 14) return sprites.fx14;
    if (idx === 15) return sprites.fx15;
    if (idx === 18) return sprites.burst18;
    if (idx === 23) return sprites.spark23;
    if (idx === 9) return sprites.ui9;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Camera Controller (c.java:3256-3469, 700-725)
// ---------------------------------------------------------------------------
export class CameraState {
  constructor() {
    this.reset();
  }

  reset() {
    this.xQ8 = 0;
    this.yQ8 = 0;
    this.targetId = -1;
    this.followMode = 1;
    this.easeOffX = 0;
    this.easeOffY = 0;
    this.easeTimeMs = 0;
    this.biasX = 0;
    this.biasY = 0;
    this.margins = [0, 0, 0, 0];
    this.overrideRect = [250, 0, 500, 500];
    this.overrideZoneIdx = -1;
    this.activeZoneIdx = -1;
    this.fallbackZoneIdx = -1;
    this.locked = false;
    this.cineOverride = false;
    this.shakeMag = 0;
    this.shakeFrames = 0;
    this.shakeOffXQ8 = 0;
    this.shakeOffYQ8 = 0;
  }

  get camX() { return roundQ8(this.xQ8); }
  get camY() { return roundQ8(this.yQ8); }

  setTarget(entityId) {
    this.targetId = entityId;
    this.followMode = 1;
  }

  triggerShake(magPx, frames) {
    this.shakeMag = magPx;
    this.shakeFrames = frames;
  }

  clampToZone(zones) {
    if (this.activeZoneIdx === -1 && this.overrideZoneIdx === -1) return;
    let zx = 0, zy = 0, zw = 0, zh = 0;
    if (this.overrideZoneIdx === -1) {
      if (!zones || this.activeZoneIdx < 0 || this.activeZoneIdx >= zones.length) return;
      if (zones[this.activeZoneIdx].active === 0) {
        this.activeZoneIdx = this.fallbackZoneIdx;
        if (this.activeZoneIdx < 0 || this.activeZoneIdx >= zones.length) return;
      }
      const z = zones[this.activeZoneIdx];
      zx = roundQ8(z.xQ8) + z.camOffX;
      zy = roundQ8(z.yQ8) + z.camOffY - this.margins[1];
      zw = z.w;
      zh = z.h + this.margins[1];
    } else if (this.overrideZoneIdx === 0) {
      [zx, zy, zw, zh] = this.overrideRect;
    } else {
      return;
    }

    const vw = SRC_WIDTH - this.margins[2];
    const vh = SRC_HEIGHT - this.margins[3];
    if (vh >= zh) this.yQ8 = (zy + ((zh - vh) >> 1)) << 8;
    else if (this.yQ8 < (zy << 8)) this.yQ8 = zy << 8;
    else if (this.yQ8 + (vh << 8) > ((zy + zh) << 8)) this.yQ8 = (zy + zh - vh) << 8;

    if (vw >= zw) this.xQ8 = (zx + ((zw - vw) >> 1)) << 8;
    else if (this.xQ8 < (zx << 8)) this.xQ8 = zx << 8;
    else if (this.xQ8 + (vw << 8) > ((zx + zw) << 8)) this.xQ8 = (zx + zw - vw) << 8;
  }

  snapTo(txQ8, tyQ8, isPlayer, mapW, mapH, zones) {
    this.easeOffX = 0;
    this.easeOffY = 0;
    this.easeTimeMs = 0;
    this.followMode = 1;
    this.xQ8 = txQ8 - (200 << 8);
    this.yQ8 = tyQ8 - 30720 - (isPlayer ? 10240 : 0);
    this.clampToZone(zones);
    this._clampToMap(mapW, mapH);
  }

  _clampToMap(mapW, mapH) {
    if (mapW <= SRC_WIDTH) this.xQ8 = Math.trunc((mapW - SRC_WIDTH) / 2) << 8;
    else if (this.xQ8 < 0) this.xQ8 = 0;
    else if (this.xQ8 + (SRC_WIDTH << 8) > (mapW << 8)) this.xQ8 = (mapW - SRC_WIDTH) << 8;

    if (mapH <= SRC_HEIGHT) this.yQ8 = Math.trunc((mapH - SRC_HEIGHT) / 2) << 8;
    else if (this.yQ8 < 0) this.yQ8 = 0;
    else if (this.yQ8 + (SRC_HEIGHT << 8) > (mapH << 8)) this.yQ8 = (mapH - SRC_HEIGHT) << 8;
  }

  update(dtMs, isCutscene, txQ8, tyQ8, isPlayer, mapW, mapH, zones, rng) {
    if (this.locked || this.targetId === -1) return;
    if (isCutscene) {
      this.xQ8 = txQ8 - (200 << 8);
      this.yQ8 = tyQ8 - 30720 - (isPlayer ? 10240 : 0);
      this._clampToMap(mapW, mapH);
      return;
    }
    const prevX = roundQ8(this.xQ8) + this.easeOffX + this.biasX;
    const prevY = roundQ8(this.yQ8) + this.easeOffY + this.biasY;
    this.xQ8 = txQ8 - (200 << 8);
    this.yQ8 = tyQ8 - 30720 - (isPlayer ? 10240 : 0);

    this.xQ8 -= this.biasX << 8;
    this.yQ8 -= this.biasY << 8;
    this.clampToZone(zones);
    this.xQ8 += this.biasX << 8;
    this.yQ8 += this.biasY << 8;

    let stepX = 0, stepY = 0;
    if (this.followMode === 0) {
      this.easeOffX += roundQ8(this.xQ8) - prevX;
      this.easeOffY += roundQ8(this.yQ8) - prevY;
      stepX = Math.abs(this.easeOffX);
      stepY = Math.abs(this.easeOffY);
      this.easeTimeMs += dtMs;
      if ((this.easeOffX === 0 && this.easeOffY === 0) || this.easeTimeMs >= 0) {
        this.followMode = 1;
      }
    } else {
      stepX = Math.trunc((dtMs * 8) / 70);
      stepY = Math.trunc((dtMs * 5) / 70);
    }

    if (this.easeOffY > 0) this.easeOffY = Math.max(0, this.easeOffY - stepY);
    else if (this.easeOffY < 0) this.easeOffY = Math.min(0, this.easeOffY + stepY);
    if (this.easeOffX > 0) this.easeOffX = Math.max(0, this.easeOffX - stepX);
    else if (this.easeOffX < 0) this.easeOffX = Math.min(0, this.easeOffX + stepX);

    this.xQ8 -= (this.easeOffX + this.biasX) << 8;
    this.yQ8 -= (this.easeOffY + this.biasY) << 8;

    if (this.shakeFrames > 0) {
      this.shakeFrames--;
      const mag2 = this.shakeMag << 1;
      const rx = rng ? rng.nextRange(0, mag2) : Math.floor(Math.random() * mag2);
      const ry = rng ? rng.nextRange(0, mag2) : Math.floor(Math.random() * mag2);
      this.shakeOffXQ8 = (rx - this.shakeMag) << 8;
      this.shakeOffYQ8 = (ry - this.shakeMag) << 8;
    } else {
      this.shakeOffXQ8 = 0;
      this.shakeOffYQ8 = 0;
    }
    this.xQ8 += this.shakeOffXQ8;
    this.yQ8 += this.shakeOffYQ8;

    if (this.followMode === 1) this.clampToZone(zones);
    this._clampToMap(mapW, mapH);
  }

  drawFogRects(ctx, playerXQ8, playerYQ8, zones) {
    if (!zones || zones.length === 0) return;
    const cx = this.camX;
    const cy = this.camY;
    ctx.fillStyle = "rgba(40, 32, 64, 0.50)"; // exact 0x80282040
    for (let i = 0; i < zones.length; i++) {
      if (i === this.activeZoneIdx) continue;
      const z = zones[i];
      if (z.active !== 0) continue;
      const inside = playerXQ8 > z.xQ8 && playerXQ8 < z.xQ8 + (z.w << 8) &&
                     playerYQ8 > z.yQ8 && playerYQ8 < z.yQ8 + (z.h << 8);
      if (inside) continue;
      let x0 = roundQ8(z.xQ8) + z.fogOffX - cx;
      let y0 = roundQ8(z.yQ8) + z.fogOffY - cy;
      let x1 = x0 + z.fogW;
      let y1 = y0 + z.fogH;
      if (x1 >= 0 && x0 <= SRC_WIDTH && y1 >= 0 && y0 <= SRC_HEIGHT) {
        if (x0 < 0) x0 = 0;
        if (x1 > SRC_WIDTH) x1 = SRC_WIDTH;
        if (y0 < 0) y0 = 0;
        if (y1 > SRC_HEIGHT) y1 = SRC_HEIGHT;
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Backpack, Reputation & Conversation Meter (c.java:2559-2747, 2796-2814)
// ---------------------------------------------------------------------------
export class BackpackState {
  constructor() {
    this.items = new Int16Array(BACKPACK_CAP);
    this.wheel = new Int16Array(WHEEL_CAP);
    this.reset();
  }

  reset() {
    this.items.fill(-1);
    this.wheel.fill(-1);
    this.cursor = 0;
    this.wheelTimerMs = 0;
    this.rotatingLeft = false;
    this.rotatingRight = false;
    // f.r carousel focus (c.java:1409-1427,1481-1483). Entered by tapping the
    // backpack button (f.a(), f.java:1122-1136) or, as the web keyboard overlay,
    // with L/R; while unfocused L/R does not cycle the selection.
    this.focused = false;
  }

  addItem(itemId) {
    let i = 0;
    while (i < BACKPACK_CAP && this.items[i] > -1) {
      if (this.items[i] === itemId) {
        this.cursor = i;
        this.rebuildWheel();
        return;
      }
      i++;
    }
    if (i >= BACKPACK_CAP) return;
    this.items[i] = itemId;
    this.cursor = i;
    this.rebuildWheel();
  }

  removeItem(itemId) {
    let i = 0;
    while (i < BACKPACK_CAP && this.items[i] !== itemId) i++;
    if (i < BACKPACK_CAP) {
      for (let j = i; j < BACKPACK_CAP - 1; j++) this.items[j] = this.items[j + 1];
      this.items[BACKPACK_CAP - 1] = -1;
    }
    this.cursor = 0;
    this.rebuildWheel();
  }

  hasItem(itemId) {
    for (let i = 0; i < BACKPACK_CAP; i++) {
      if (this.items[i] === itemId) return true;
    }
    return false;
  }

  isEmpty() {
    for (let i = 0; i < BACKPACK_CAP; i++) if (this.items[i] > -1) return false;
    return true;
  }

  count() {
    for (let i = 0; i < BACKPACK_CAP - 1; i++) if (this.items[i] === -1) return i;
    return BACKPACK_CAP;
  }

  rebuildWheel() {
    this.wheel.fill(-1);
    const n = this.count();
    if (n === 0) return;
    if (this.cursor < 0 || this.cursor >= n) this.cursor = 0;
    this.wheel[0] = this.items[this.cursor];
    if (n > 1) {
      this.wheel[1] = this.items[(this.cursor + 1) % n];
      if (n > 2) {
        this.wheel[6] = this.items[(this.cursor + n - 1) % n];
        if (n > 3) {
          this.wheel[2] = this.items[(this.cursor + 2) % n];
          if (n > 4) {
            this.wheel[5] = this.items[(this.cursor + n - 2) % n];
            if (n > 5) {
              this.wheel[3] = this.items[(this.cursor + 3) % n];
              if (n > 6) this.wheel[4] = this.items[(this.cursor + n - 3) % n];
            }
          }
        }
      }
    }
  }

  // Enter carousel focus (f.r = true, c.java:1481-1483): wheel slots b[] are
  // rebuilt from the current cursor (I()). Empty backpack cannot focus (!c.b()).
  enterFocus() {
    if (this.isEmpty()) return false;
    this.rebuildWheel();
    this.rotatingLeft = false;
    this.rotatingRight = false;
    this.wheelTimerMs = 0;
    this.focused = true;
    return true;
  }

  exitFocus() {
    this.focused = false;
    this.rotatingLeft = false;
    this.rotatingRight = false;
    this.wheelTimerMs = 0;
  }

  // Selected item while focused (c.b[0]); -1 while rotating or empty.
  selectedItem() {
    if (this.rotatingLeft || this.rotatingRight) return -1;
    return this.wheel[0];
  }

  cycle(delta) {
    const n = this.count();
    if (!this.focused || n < 2 || this.rotatingLeft || this.rotatingRight) return;
    // c.java:1420-1427: cursor moves immediately; I() rebuild is deferred to
    // p() (tickWheel) and the HUD slides the old wheel by c.r pixels meanwhile.
    this.cursor = (this.cursor + delta + n) % n;
    this.wheelTimerMs = 0;
    if (delta < 0) this.rotatingLeft = true;
    else this.rotatingRight = true;
  }

  tickWheel(dtMs) {
    // c.java:2666-2673 p(): r += 85*dt>>10; r > 85 -> r=0, I(), h=i=false.
    // wheelTimerMs therefore counts Java c.r units (0..85), not milliseconds.
    if (!this.rotatingLeft && !this.rotatingRight) return;
    this.wheelTimerMs += floorDivPow2(85 * dtMs, 10);
    if (this.wheelTimerMs > 85) {
      this.wheelTimerMs = 0;
      this.rebuildWheel();
      this.rotatingLeft = false;
      this.rotatingRight = false;
    }
  }

  packMask(globalItems) {
    let mask = 0;
    for (let i = 0; i < BACKPACK_CAP; i++) {
      const id = this.items[i];
      if (id !== -1 && (globalItems ? id < 100 : id >= 100)) {
        const bit = globalItems ? id : id % 100;
        if (bit >= 0 && bit < 32) mask |= (1 << bit);
      }
    }
    return mask | 0;
  }

  unpackMask(mask, globalItems, chapterP = 11) {
    for (let bit = 0; bit < 30; bit++) {
      if (((mask >>> bit) & 1) === 1) {
        this.addItem(globalItems ? bit : bit + 100 * (chapterP - 11 + 1));
      }
    }
  }
}

export class ReputationState {
  constructor() {
    this.reset();
  }

  reset() {
    this.xpChapterStart = 0;
    this.xpTarget = 0;
    this.xpDisplay = 0;
    this.level = 0;
    this.flashTimerMs = 0;
  }

  barPercent() {
    const prev = this.level > 0 ? REP_THRESHOLDS[this.level - 1] : 0;
    const curr = REP_THRESHOLDS[Math.min(this.level, REP_THRESHOLDS.length - 1)];
    const span = Math.max(1, curr - prev);
    return Math.round(((this.xpDisplay - prev) * 100) / span);
  }

  addXp(delta) {
    this.xpTarget = Math.min(REP_THRESHOLDS[19], Math.max(0, this.xpTarget + (delta | 0)));
  }

  update(allowTick, levelUpActive) {
    if (this.flashTimerMs > 0) this.flashTimerMs = Math.max(0, this.flashTimerMs - 16);
    if (!allowTick || levelUpActive) return false;
    if (this.xpDisplay < this.xpTarget) {
      this.xpDisplay = Math.min(REP_THRESHOLDS[19], this.xpDisplay + 2);
      this.flashTimerMs = 400;
    }
    if (this.xpDisplay > this.xpTarget) this.xpDisplay = this.xpTarget;
    if (this.level >= 0 && this.level < 20 && this.xpDisplay >= REP_THRESHOLDS[this.level]) {
      this.xpDisplay = REP_THRESHOLDS[this.level];
      return true;
    }
    return false;
  }

  completeLevelUp() {
    if (this.level >= 0 && this.level < 20 && this.xpDisplay >= REP_THRESHOLDS[this.level]) {
      this.level++;
    }
  }

  isSettled() {
    return this.xpDisplay === this.xpTarget;
  }
}

export class ConvMeterState {
  constructor() {
    this.reset();
  }

  reset() {
    this.score = 0;
    this.display = 0;
    this.maxScore = 100;
    this.target = 0;
    this.barPct = 0;
    this.barActive = false;
  }

  updateDisplay(dtMs) {
    const step = floorDivPow2(40 * dtMs, 10);
    if (this.display < this.score) this.display = Math.min(this.score, this.display + step);
    else if (this.display > this.score) this.display = Math.max(this.score, this.display - step);
  }

  updateBar(dtMs) {
    const step = floorDivPow2(dtMs * 75, 10);
    if (this.display < this.target) {
      if (!this.barActive) return;
      this.barPct -= step;
      if (this.barPct < 0) {
        this.barPct = 0;
        this.barActive = false;
      }
    } else {
      this.barActive = true;
      const span = Math.max(1, this.maxScore - this.target);
      const goal = 50 + (Math.trunc((100 * (this.display - this.target)) / span) >> 1);
      this.barPct = Math.min(goal, this.barPct + step);
    }
  }
}

// ---------------------------------------------------------------------------
// SaveManager (localStorage "HUHS_WEB_SAVE_V1", mirroring HUHS 593B + HUHSOD)
// ---------------------------------------------------------------------------
export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    langId: 0,
    soundOn: true,
    audioAnimSetting: 0,
    vibrationOn: true,
    hasSavedGame: false,
    tipsOff: false,
    chapterP: 11,
    storyProgress: 0,
    roomQ: 5,
    variantR: 0,
    preservePos: false,
    chapterIntro: true,
    sideChapterActive: false,
    dayOffset: 0,
    sideChapterIdx: 0,
    sideChapterIntroStr: 0,
    scriptVars: new Array(17).fill(0),
    collectibles: new Array(6).fill(0),
    forcedNpcs: [-1, -1, -1, -1, -1],
    friendProfilesMask: 0,
    countdownMs: 0,
    countdownTriggerId: 0,
    scriptFlagN: false,
    camLockActive: false,
    camLockXQ8: 0,
    camLockYQ8: 0,
    gameCompleted: false,
    maxChapterUnlocked: 0,
    chapterUnlockFf: 0,
    highestChapter: 0,
    minigamesMask: 0,
    radarActive: false,
    radarTargets: new Array(10).fill(-1),
    achievementsMask: 0,
    gender: 0, // 0 = Lena, 1 = Ben
    repLevel: 0,
    repXpTarget: 0,
    repXpChapterStart: 0,
    invGlobalMask: 1, // bit 0 = MAP
    invChapterMask: 0,
    playerPxX: 0,
    playerPxY: 0,
    playerOutfit: -1,
    playerPortrait: -1,
    activeQuestSlot: -1,
    activeQuestCount: 0,
    quests: [new Array(28).fill(0), new Array(28).fill(0), new Array(28).fill(0)],
    chapterSlot: 0,
    playerName: "Lena",
    huhsod: null, // { actors: [...], triggers: [...] }
    chineseProgress: { bestScore: 0, stars: 0, plays: 0 }, // Lớp Tiếng Trung (Toà Ngoại Ngữ 2F)
  };
}

export class SaveManager {
  static load() {
    try {
      const raw = globalThis.localStorage?.getItem(SAVE_STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== SAVE_VERSION) return createDefaultSave();
      const def = createDefaultSave();
      const gender = parsed.gender | 0;
      if (gender < 0 || gender >= PLAYABLE_CHAR_COUNT) return def;
      const merged = { ...def, ...parsed, version: SAVE_VERSION, gender };
      if (!Array.isArray(merged.scriptVars) || merged.scriptVars.length !== 17) merged.scriptVars = new Array(17).fill(0);
      if (!Array.isArray(merged.collectibles) || merged.collectibles.length !== 6) merged.collectibles = new Array(6).fill(0);
      if (!Array.isArray(merged.forcedNpcs) || merged.forcedNpcs.length !== 5) merged.forcedNpcs = [-1, -1, -1, -1, -1];
      if (!Array.isArray(merged.radarTargets) || merged.radarTargets.length !== 10) merged.radarTargets = new Array(10).fill(-1);
      if (!Array.isArray(merged.quests) || merged.quests.length !== 3) merged.quests = [new Array(28).fill(0), new Array(28).fill(0), new Array(28).fill(0)];
      if (!merged.chineseProgress || typeof merged.chineseProgress !== "object") {
        merged.chineseProgress = { bestScore: 0, stars: 0, plays: 0 };
      }
      merged.maxChapterUnlocked = merged.highestChapter;
      return merged;
    } catch {
      return createDefaultSave();
    }
  }

  static persist(save, full = true) {
    try {
      const current = SaveManager.load();
      if (!full) {
        // Mirrors f.java:5819 Options-only save guard
        current.soundOn = !!save.soundOn;
        current.vibrationOn = !!save.vibrationOn;
        current.tipsOff = !!save.tipsOff;
        current.audioAnimSetting = save.audioAnimSetting | 0;
        current.hasSavedGame = !!save.hasSavedGame;
        globalThis.localStorage?.setItem(SAVE_STORAGE_KEY, JSON.stringify(current));
        return true;
      }
      save.version = SAVE_VERSION;
      if (save.gender < 0 || save.gender >= PLAYABLE_CHAR_COUNT) return false;
      save.highestChapter = save.maxChapterUnlocked | 0;
      globalThis.localStorage?.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
      return true;
    } catch {
      return false;
    }
  }

  static reset(saveObj) {
    const keepSound = saveObj ? !!saveObj.soundOn : true;
    const keepVib = saveObj ? !!saveObj.vibrationOn : true;
    const keepTips = saveObj ? !!saveObj.tipsOff : false;
    const fresh = createDefaultSave();
    fresh.soundOn = keepSound;
    fresh.vibrationOn = keepVib;
    fresh.tipsOff = keepTips;
    SaveManager.persist(fresh, true);
    return fresh;
  }

  static encodeHuhsod(world) {
    const actors = [];
    for (let i = 0; i < world.actorList.length; i++) {
      const e = world.actorList[i];
      if (!e) continue;
      // Wire order mirrors f.java:5732-5757: id, xQ8 (c.y) BEFORE yQ8 (c.x), hidden, params
      actors.push({
        id: e.id,
        xQ8: e.xQ8,
        yQ8: e.yQ8,
        hidden: !!e.hidden,
        c: e.c ? Array.from(e.c) : [],
      });
    }
    const triggers = [];
    for (let i = 0; i < world.triggerList.length; i++) {
      const e = world.triggerList[i];
      if (!e) continue;
      triggers.push({
        id: e.id,
        xQ8: e.xQ8,
        yQ8: e.yQ8,
        c: e.c ? Array.from(e.c) : [],
      });
    }
    return { actors, triggers };
  }

  static decodeHuhsod(world, delta) {
    if (!delta || !Array.isArray(delta.actors) || !Array.isArray(delta.triggers)) return false;
    if (delta.actors.length !== world.actorList.length || delta.triggers.length !== world.triggerList.length) {
      return false;
    }
    for (let i = 0; i < delta.actors.length; i++) {
      if (world.actorList[i].id !== delta.actors[i].id) return false;
    }
    for (let i = 0; i < delta.triggers.length; i++) {
      if (world.triggerList[i].id !== delta.triggers[i].id) return false;
    }
    for (let i = 0; i < delta.actors.length; i++) {
      const e = world.actorList[i];
      const d = delta.actors[i];
      e.xQ8 = d.xQ8 | 0;
      e.yQ8 = d.yQ8 | 0;
      e.hidden = !!d.hidden;
      if (e.c && Array.isArray(d.c)) {
        for (let k = 0; k < Math.min(e.c.length, d.c.length); k++) e.c[k] = d.c[k] | 0;
      }
      e.flags |= ENT_FLAG_NEEDS_SORT;
    }
    for (let i = 0; i < delta.triggers.length; i++) {
      const e = world.triggerList[i];
      const d = delta.triggers[i];
      e.xQ8 = d.xQ8 | 0;
      e.yQ8 = d.yQ8 | 0;
      if (e.c && Array.isArray(d.c)) {
        for (let k = 0; k < Math.min(e.c.length, d.c.length); k++) e.c[k] = d.c[k] | 0;
      }
    }
    return true;
  }
}

// ---------------------------------------------------------------------------
// Flexible BSprite adapter (works with js/bsprite.js exports)
// ---------------------------------------------------------------------------
function getAnimFrameCount(spr, animIdx) {
  if (!spr) return 1;
  if (typeof spr.getAnimFrameCount === "function") return spr.getAnimFrameCount(animIdx);
  if (spr.anims && spr.anims[animIdx]) return spr.anims[animIdx].count || 1;
  if (typeof spr.animCount === "number") return 1;
  return 1;
}

function getAnimDurationMs(spr, animIdx, frameIdx) {
  if (!spr) return 132;
  if (typeof spr.getAnimFrameDurationMs === "function") {
    return spr.getAnimFrameDurationMs(animIdx, frameIdx);
  }
  if (typeof spr.getAnimFrameDuration === "function") {
    const t = spr.getAnimFrameDuration(animIdx, frameIdx);
    return t > 0 ? t * 66 : 0;
  }
  if (spr.anims && spr.aframes && spr.anims[animIdx]) {
    const a = spr.anims[animIdx];
    if (frameIdx < 0 || frameIdx >= a.count) return 0;
    const af = spr.aframes[a.first + frameIdx];
    return af ? Math.max(1, af.dur || af.duration || 2) * 66 : 0;
  }
  return 132;
}

// Screen bbox helpers for the Pass 2 cutaway (i.java:714-736 computes [minX, minY, maxX, maxY], max exclusive).
function animFrameScreenBox(spr, animIdx, afLocalIdx, x, y, mmSlot) {
  const af = typeof spr.getAnimFrame === "function" ? spr.getAnimFrame(animIdx, afLocalIdx) : null;
  if (!af) return null;
  const tf = af.flags & 7;
  // Anim offset is only transformed by the caller tf (0 here), not by af.flags (i.java:831-860).
  const ox = af.ox;
  const oy = af.oy;
  const mm = mmSlot >= 0 ? mmSlot : null;
  const fb = spr.getFrameBounds(af.frameIdx, tf, mm);
  if (!fb || fb.w <= 0 || fb.h <= 0) return null;
  return [x + ox + fb.minX, y + oy + fb.minY, x + ox + fb.maxX, y + oy + fb.maxY];
}

function frameScreenBox(spr, frameIdx, x, y, mmSlot) {
  const fb = spr.getFrameBounds(frameIdx, 0, mmSlot >= 0 ? mmSlot : null);
  if (!fb || fb.w <= 0 || fb.h <= 0) return null;
  return [x + fb.minX, y + fb.minY, x + fb.maxX, y + fb.maxY];
}

// c.java a(int[]): only stored if it overlaps the 400x240 screen, then clamped to it.
function storeOccluder(rects, box) {
  if (!box) return;
  const d = box.slice();
  if (d[0] <= SRC_WIDTH && d[2] >= 0 && d[1] <= SRC_HEIGHT && d[3] >= 0) {
    if (d[0] < 0) d[0] = 0;
    if (d[2] > SRC_WIDTH) d[2] = SRC_WIDTH;
    if (d[1] < 0) d[1] = 0;
    if (d[3] > SRC_HEIGHT) d[3] = SRC_HEIGHT;
    rects.push(d);
  }
}

// c.java:1984 / 2091: sprite bbox, then e[3]-- before either overhead restamp.
function animOccluderBox(spr, animIdx, afLocalIdx, x, y, mmSlot) {
  const box = animFrameScreenBox(spr, animIdx, afLocalIdx, x, y, mmSlot);
  if (!box) return null;
  box[3]--;
  return box;
}

// c.java:1986-1993 (NPC ±15) and 2093-2108 (player ±21).
// Pre-sprite a(box, false) is drawn and its return is ignored.
// After the sprite, NPC uses `a(false) || a(true)` so a true first call skips
// force. Player always runs both. Only those post-sprite results grow the box.
function paintActorOccluded(ctx, rects, pass2, spr, animIdx, frameIdx, x, y, pal, mm, expansion, alwaysForce, map, camX, camY, entities) {
  const box = animOccluderBox(spr, animIdx, frameIdx, x, y, mm);
  if (box && map?.restampBox) map.restampBox(ctx, box, false, camX, camY, entities);
  drawSpriteAnimFrame(ctx, spr, animIdx, frameIdx, x, y, pal, 0, mm);
  let hit = false;
  if (box && map?.restampBox) {
    if (alwaysForce) {
      if (map.restampBox(ctx, box, false, camX, camY, entities)) hit = true;
      if (map.restampBox(ctx, box, true, camX, camY, entities)) hit = true;
    } else {
      hit = map.restampBox(ctx, box, false, camX, camY, entities)
        || map.restampBox(ctx, box, true, camX, camY, entities);
    }
  }
  if (!pass2 || !box) return;
  if (hit) {
    box[0] -= expansion;
    box[1] -= expansion;
    box[2] += expansion;
    box[3] += expansion;
  }
  storeOccluder(rects, box);
}

function pushFrameOccluder(rects, spr, frameIdx, x, y, mmSlot) {
  storeOccluder(rects, frameScreenBox(spr, frameIdx, x, y, mmSlot));
}

// q.a(d, e) (q.java:574-581): inclusive rectangle overlap.
function rectsOverlap(d, e) {
  return !(d[2] < e[0] || d[0] > e[2] || d[3] < e[1] || d[1] > e[3]);
}

function drawSpriteAnimFrame(ctx, spr, animIdx, frameIdx, x, y, pal = 0, tf = 0, mmSlot = -1) {
  if (!spr) return;
  if (typeof spr.setPalette === "function") spr.setPalette(pal);
  else if ("currentPal" in spr) spr.currentPal = pal;
  if (mmSlot >= 0) {
    if (typeof spr.setActiveMapping === "function") spr.setActiveMapping(mmSlot);
    else if (typeof spr.setMappingSlot === "function") spr.setMappingSlot(mmSlot);
  }
  if (typeof spr.drawAnimFrame === "function") {
    spr.drawAnimFrame(ctx, animIdx, frameIdx, x, y, pal, tf, mmSlot >= 0 ? mmSlot : undefined);
  } else if (typeof spr.paintAFrame === "function") {
    spr.paintAFrame(ctx, animIdx, frameIdx, x, y, tf, pal);
  }
}

function drawSpriteFrame(ctx, spr, frameIdx, x, y, pal = 0, tf = 0, mmSlot = -1) {
  if (!spr) return;
  if (typeof spr.setPalette === "function") spr.setPalette(pal);
  if (mmSlot >= 0) {
    if (typeof spr.setActiveMapping === "function") spr.setActiveMapping(mmSlot);
    else if (typeof spr.setMappingSlot === "function") spr.setMappingSlot(mmSlot);
  }
  if (typeof spr.drawFrame === "function") {
    spr.drawFrame(ctx, frameIdx, x, y, pal, tf, mmSlot >= 0 ? mmSlot : undefined);
  } else if (typeof spr.paintFrame === "function") {
    spr.paintFrame(ctx, frameIdx, x, y, tf, pal);
  }
}

function applySpriteMapping(spr, slot, mmBytes) {
  if (!spr || !mmBytes || mmBytes.length < 4) return;
  if (typeof spr.setModuleMapping === "function") {
    spr.setModuleMapping(slot, mmBytes);
  } else if (typeof spr.loadModuleMapping === "function") {
    spr.loadModuleMapping(slot, mmBytes);
  } else if (typeof spr.setMapping === "function") {
    spr.setMapping(slot, mmBytes);
  }
}

// ---------------------------------------------------------------------------
// Script block skipper mirroring f.java:15983-16022 (for room/chapter scans)
// ---------------------------------------------------------------------------
function skipScriptBlock(r) {
  while (!r.eof()) {
    const start = r.pos;
    const op = r.readU8();
    if (op < 101) {
      r.seek(start);
      break;
    }
    if (op === 101) {
      r.skip(2); // trigger id u16
      const len = r.readU8();
      r.skip(len);
    } else {
      const nArgs = r.readU8();
      r.skip(nArgs << 1);
    }
  }
}

// ---------------------------------------------------------------------------
// WorldEngine — complete 1:1 world simulation & rendering
// ---------------------------------------------------------------------------
export class WorldEngine {
  constructor() {
    this.buckets = [[], [], [], [], []];
    this.entitiesById = new Map();
    this.actorList = [];    // f.n[] (index 0 = player)
    this.triggerList = [];  // f.m[]
    this.camZones = [];     // f.a[] (p=52)
    this.player = null;
    this.playerWalk = null;
    this.dog = null;        // f.d (p=25)
    this.cameraEnt = null;  // p=13
    this.questArrow = null; // p=18

    this.pathfinder = new Pathfinder();
    this.particles = new ParticleSystem();
    this.camera = new CameraState();
    this.backpack = new BackpackState();
    this.reputation = new ReputationState();
    this.convMeter = new ConvMeterState();

    this.poiLocks = [-1, -1, -1, -1, -1];
    this.rumorPool = [];
    this.questArrowAlphaMs = 150;
    this.questArrowFadingIn = true;

    // Player control state (c.java statics)
    this.fsmState = 0;         // c.k (0..6)
    this.facingMask = DIR_DOWN;// c.l
    this.prevMoveMask = 0;     // c.R
    this.speed = 0;            // c.m
    this.speedPct = 100;       // c.aj
    this.runHoldMs = 0;        // c.S
    this.walkHoldMs = 0;       // c.Y
    this.slideRetryMs = 0;     // c.K
    this.slidePrefDir = 0;     // c.Z
    this.interactSlots = new Array(INTERACT_SLOT_CAP).fill(null);
    this.interactMaxSlot = 0;
    this.sprintToggle = false; // c.d
    this.disguiseToggle = false; // c.e
    this.hitWall = false;      // c.f
    this.blockedSliding = false; // c.k
    this.diagonalActive = false; // c.l
    this.cutsceneArrived = false; // c.a
    this.activeNpcId = 0;      // c.b
    this.inputDirMask = 0;     // c.ag
    this.pathStep = 0;         // c.af
    this.pathGoalTileX = -1;
    this.pathGoalTileY = -1;
    this.tapActive = false;

    this.defaultRoomQ = 5;
    this.defaultVariantR = 0;
    this.spawnWarpId = -1;
    this.roomQ = 5;
    this.chapterP = 11;
    this.variantR = 0;
    this.gender = 0;

    this.propSprites = new Array(21).fill(null);
    this.charSprites = new Array(7).fill(null);
    this.campusGateGuard = CAMPUS_GATE_GUARD;
    this._guardImageLoaded = false;
    this.portraitSprites = new Array(14).fill(null);
    this.collectibleCaps = DEFAULT_COLLECTIBLE_CAPS;
    this._assetsBound = false;
    this._scriptDoorCache = [];
    this._lastGc = null;
  }

  // Loads all 5 body archetypes + 5 *_MM packs (152 mappings), 14 portraits + /13..26, props /7[0..20] + /8.
  bindAssets(gc, BSpriteCtor = null) {
    if (!gc?.packs) return;
    this._lastGc = gc;
    const packs = gc.packs;
    const sprites = gc.sprites || {};
    const makeSpr = (bytes, tag) => {
      if (!bytes || bytes.length < 6) return null;
      if (BSpriteCtor) return new BSpriteCtor(bytes, tag);
      if (sprites.BSprite) return new sprites.BSprite(bytes, tag);
      return null;
    };

    // Characters 2..6 + ALL module mappings
    for (let arch = 2; arch <= 6; arch++) {
      let spr = typeof sprites.charBody === "function" ? sprites.charBody(arch) : sprites.chars?.[arch];
      if (!spr) {
        const blob = packs.openPackEntry("/CHARACTERS", arch);
        spr = makeSpr(blob, `char_${arch}`);
      }
      if (spr) {
        const mmPack = CHAR_MM_PACKS[arch];
        const mmCount = packs.hasPack(mmPack) ? packs.getPackCount(mmPack) : 0;
        const limit = Math.min(CHAR_MM_COUNTS[arch] || mmCount, mmCount);
        for (let slot = 0; slot < limit; slot++) {
          const mm = packs.openPackEntry(mmPack, slot);
          if (mm) applySpriteMapping(spr, slot, mm);
        }
      }
      this.charSprites[arch] = spr;
    }

    // Portraits 0..13 + /13../26 module mappings
    for (let pIdx = 0; pIdx < 14; pIdx++) {
      let spr = typeof sprites.portrait === "function" ? sprites.portrait(pIdx) : sprites.portraits?.[pIdx];
      if (!spr) {
        const blob = packs.openPackEntry("/PORTRAITS", pIdx);
        spr = makeSpr(blob, `port_${pIdx}`);
      }
      if (spr) {
        const mmPack = PORTRAIT_MM_PACKS[pIdx];
        const mmCount = packs.hasPack(mmPack) ? packs.getPackCount(mmPack) : 0;
        const limit = Math.min(PORTRAIT_MM_COUNTS[pIdx] || mmCount, mmCount);
        for (let slot = 0; slot < limit; slot++) {
          const mm = packs.openPackEntry(mmPack, slot);
          if (mm) applySpriteMapping(spr, slot, mm);
        }
      }
      this.portraitSprites[pIdx] = spr;
    }

    // World props /7[0..20] + /8 highlight/normal pairs
    for (let s = 0; s < 21; s++) {
      let spr = sprites.worldProps?.[s] || (typeof sprites.prop === "function" ? sprites.prop(s) : null);
      if (!spr && packs.hasPack("/7")) {
        const blob = packs.openPackEntry("/7", s);
        spr = makeSpr(blob, `prop_${s}`);
      }
      if (spr && packs.hasPack("/8")) {
        const m0 = packs.openPackEntry("/8", s << 1);
        const m1 = packs.openPackEntry("/8", (s << 1) + 1);
        if (m0) applySpriteMapping(spr, 0, m0);
        if (m1) applySpriteMapping(spr, 1, m1);
      }
      this.propSprites[s] = spr;
    }
    this._assetsBound = true;
  }

  getPlayerTileX() {
    return this.player ? Math.trunc(roundQ8(this.player.xQ8) / TILE_SIZE) : 0;
  }

  getPlayerTileY() {
    return this.player ? Math.trunc(roundQ8(this.player.yQ8) / TILE_SIZE) : 0;
  }

  getPlayerPxX() {
    return this.player ? roundQ8(this.player.xQ8) : 0;
  }

  getPlayerPxY() {
    return this.player ? roundQ8(this.player.yQ8) : 0;
  }

  getDoors() {
    return this.triggerList.filter((e) => e && e.type === 56);
  }

  getCameraZones() {
    return this.camZones.map((e) => ({
      id: e.id,
      xQ8: e.xQ8,
      yQ8: e.yQ8,
      w: e.c[0] || 0,
      h: e.c[1] || 0,
      camOffX: e.c[2] || 0,
      camOffY: e.c[3] || 0,
      fogOffX: e.c[6] || 0,
      fogOffY: e.c[7] || 0,
      fogW: e.c[8] || 0,
      fogH: e.c[9] || 0,
      active: e.c[10] || 0,
    }));
  }

  clearAll() {
    this.buckets = [[], [], [], [], []];
    this.entitiesById.clear();
    this.actorList = [];
    this.triggerList = [];
    this.camZones = [];
    this.player = null;
    this.playerWalk = null;
    this.dog = null;
    this.cameraEnt = null;
    this.questArrow = null;
    this.poiLocks = [-1, -1, -1, -1, -1];
    this.rumorPool = [];
    this.questArrowAlphaMs = 150;
    this.questArrowFadingIn = true;
    this.fsmState = 0;
    this.facingMask = DIR_DOWN;
    this.prevMoveMask = 0;
    this.speed = 0;
    this.speedPct = 100;
    this.runHoldMs = 0;
    this.walkHoldMs = 0;
    this.slideRetryMs = 0;
    this.slidePrefDir = 0;
    this.interactSlots.fill(null);
    this.interactMaxSlot = 0;
    this.hitWall = false;
    this.blockedSliding = false;
    this.diagonalActive = false;
    this.cutsceneArrived = false;
    this.tapActive = false;
    this.pathfinder.clear();
    this.particles.clear();
    this.backpack.exitFocus();
    this.camera.reset();
    this._scriptDoorCache = [];
  }

  // Loads exact chapter [0] + room [0] entities from PackStore (f.java:3748-4131).
  loadRoom(gc, chapterP, roomQ, opts = {}) {
    this._lastGc = gc;
    if (!this._assetsBound) this.bindAssets(gc);
    this.clearAll();

    this.chapterP = chapterP;
    this.gender = gc.save?.gender ?? gc.state?.playerGender ?? 0;
    this.variantR = opts.variantR ?? gc.state?.variantR ?? 0;

    // Restore persistent backpack/rep from save if starting/continuing
    if (opts.restoreSaveState && gc.save) {
      this.backpack.reset();
      this.backpack.unpackMask(gc.save.invGlobalMask | 0, true, chapterP);
      this.backpack.unpackMask(gc.save.invChapterMask | 0, false, chapterP);
      if (this.backpack.isEmpty()) this.backpack.addItem(0);
      this.reputation.level = gc.save.repLevel | 0;
      this.reputation.xpTarget = gc.save.repXpTarget | 0;
      this.reputation.xpDisplay = this.reputation.xpTarget;
      this.reputation.xpChapterStart = gc.save.repXpChapterStart | 0;
    }

    const packs = gc.packs;
    const chapPack = CHAPTER_PACKS[chapterP];
    const chapBytes = packs.hasPack(chapPack) ? packs.openPackEntry(chapPack, 0) : null;

    // First scan chapter stream for default (Q, R)
    let resolvedQ = roomQ > 0 ? roomQ : -1;
    let defaultQ = 5;
    let defaultR = 0;
    if (chapBytes) {
      const r = new LeReader(chapBytes);
      let sectionQ = -2;
      while (!r.eof()) {
        const op = r.readU8();
        if (op === 1) {
          r.skip(8);
          defaultQ = r.readI16();
          if (resolvedQ === -1) resolvedQ = defaultQ;
          defaultR = r.readI16();
          if (opts.variantR === undefined) this.variantR = defaultR;
        } else if (op === 21) {
          r.skip(8);
          sectionQ = r.readI16();
          const warpDefault = r.readI16();
          if (sectionQ === resolvedQ) this.spawnWarpId = warpDefault;
        } else if (op === 101) {
          r.seek(r.pos - 1);
          skipScriptBlock(r);
        } else {
          r.skip(6);
          const nParams = r.readI16();
          r.skip(Math.max(0, nParams) << 1);
        }
      }
    }
    if (resolvedQ < 1 || resolvedQ > 9) resolvedQ = defaultQ >= 1 && defaultQ <= 9 ? defaultQ : 5;
    this.roomQ = resolvedQ;
    this.defaultRoomQ = defaultQ;
    this.defaultVariantR = defaultR;
    if (gc.state) {
      gc.state.roomQ = this.roomQ;
      gc.state.variantR = this.variantR;
    }

    // Load tilemap graphics + collision grid via TilemapEngine
    if (gc.tilemap && typeof gc.tilemap.loadRoom === "function") {
      gc.tilemap.loadRoom(this.roomQ, this.variantR, gc.state?.storyO ?? 0, this.chapterP);
    }

    // Reserve actor slot 0 for player (f.java:3900)
    this.actorList.push(null);

    // Parse chapter [0] entities for (roomQ || Q==10 global)
    const chapRecords = [];
    let fallbackPlayerArgs = null;
    if (chapBytes) {
      const r = new LeReader(chapBytes);
      let sectionQ = -2;
      while (!r.eof()) {
        const op = r.readU8();
        if (op === 1) {
          r.skip(12);
        } else if (op === 21) {
          r.skip(8);
          sectionQ = r.readI16();
          r.skip(2);
        } else if (op === 101) {
          r.seek(r.pos - 1);
          skipScriptBlock(r);
        } else {
          const id = r.readI16();
          const x = r.readI16();
          const y = r.readI16();
          const nParams = r.readI16();
          const args = [op, id, x, y];
          for (let i = 0; i < nParams; i++) args.push(r.readI16());
          if (op === 15) {
            // f.java:3924-3926: player = first op 15 in the chapter default room section (fy == fx), never a sub-section's op 15
            if (sectionQ === defaultQ && !fallbackPlayerArgs) {
              fallbackPlayerArgs = args;
            }
          } else if (sectionQ === this.roomQ || sectionQ === 10) {
            chapRecords.push(args);
          }
        }
      }
    }

    if (!this.player && fallbackPlayerArgs) {
      const pEnt = this.spawnEntity(1, fallbackPlayerArgs, gc);
      this.player = pEnt;
      this.actorList[0] = pEnt;
    }

    // Ensure player exists even on quick-play rooms or chapters without matching op=15
    if (!this.player) {
      const bodyIdx = this.gender === 0 ? 3 : 2;
      const outfit = this.gender === 0 ? 0 : 0;
      const portIdx = this.gender === 0 ? 7 : 0;
      const px = opts.spawnX ?? 400;
      const py = opts.spawnY ?? 300;
      const fallbackArgs = [15, -2, px, py, 3, outfit, 7, 1, 0, 2, outfit, 0, 1, 0];
      this.player = this.spawnEntity(1, fallbackArgs, gc);
      this.player.spriteIdx = bodyIdx;
      this.player.c[1] = outfit;
      this.player.portraitIdx = portIdx;
      this.player.c[2] = portIdx;
      this.player.c[4] = 1;
      this.actorList[0] = this.player;
    }

    for (const args of chapRecords) {
      const ent = this.spawnEntity(1, args, gc);
      if (ent) this._classifyEntity(ent, false);
    }

    // Parse room pack /45../53 [0] (adds +10000 to id per f.java:4060)
    const roomPack = ROOM_PACKS[this.roomQ];
    const roomBytes = packs.hasPack(roomPack) ? packs.openPackEntry(roomPack, 0) : null;
    if (roomBytes) {
      const r = new LeReader(roomBytes);
      while (!r.eof()) {
        const op = r.readU8();
        if (op === 101) {
          r.seek(r.pos - 1);
          skipScriptBlock(r);
        } else {
          const id = r.readI16() + 10000;
          const x = r.readI16();
          const y = r.readI16();
          const nParams = r.readI16();
          const args = [op, id, x, y];
          for (let i = 0; i < nParams; i++) args.push(r.readI16());
          const ent = this.spawnEntity(1, args, gc);
          if (ent) this._classifyEntity(ent, true);
        }
      }
    }

    // Ensure system camera entity (p=13), overlay marker (p=10), quest arrow (p=18).
    // f.java:3030-3044 injects p=10 at (0,0) id -100 so campus/garden overlay
    // y-sorts with props; room packs do not contain a type 10 record.
    this.cameraEnt = this.spawnEntity(1, [13, -199, 802, 274], gc);
    this.cameraEnt.depthW = 0;
    this.camera.setTarget(-2);
    this.spawnEntity(1, [10, -100, 0, 0, 0], gc);
    this.questArrow = this.spawnEntity(2, [18, -100, 0, 0, 0, -1, 0, 0], gc);
    if (this.questArrow) {
      this.questArrow.hidden = true;
      this.questArrow.bodyAnim = -1;
    }

    // Apply requested spawn position (from warp or saved game)
    if (typeof opts.spawnX === "number" && typeof opts.spawnY === "number") {
      this.player.xQ8 = opts.spawnX << 8;
      this.player.yQ8 = opts.spawnY << 8;
    } else if (opts.restoreSaveState && gc.save && (gc.save.playerPxX > 0 || gc.save.playerPxY > 0)) {
      this.player.xQ8 = gc.save.playerPxX << 8;
      this.player.yQ8 = gc.save.playerPxY << 8;
    }
    this.player.prevXQ8 = this.player.xQ8;
    this.player.prevYQ8 = this.player.yQ8;
    this.player.flags |= ENT_FLAG_NEEDS_SORT;

    // Restore HUHSOD entity deltas on continue when matching room
    if (opts.restoreSaveState && gc.save?.huhsod) {
      SaveManager.decodeHuhsod(this, gc.save.huhsod);
    }

    // Custom feature content (injected after HUHSOD decode so saved entity
    // counts stay consistent): FL building door on campus / Chinese classroom.
    this._injectChineseContent(gc);

    // Assign active camera zone containing player
    this._selectActiveCamZone();

    // Mark forced NPCs & rumor NPCs (c.java:2761, 2831)
    if (gc.save?.forcedNpcs) this.markForcedNpcs(gc.save.forcedNpcs);
    this.assignRumorNpcs(gc.packs?.rng);

    // Configure 27x17 A* pathfinder against tilemap collision
    const mapW = this._mapWidthTiles(gc);
    const mapH = this._mapHeightTiles(gc);
    this.pathfinder.configure(mapW, mapH, (tx, ty) => this._isSolidTile(tx, ty, gc));

    // Snap camera cleanly onto player
    const zones = this.getCameraZones();
    this.camera.snapTo(this.player.xQ8, this.player.yQ8, true, mapW * TILE_SIZE, mapH * TILE_SIZE, zones);
    this.updateAllScreenPos();

    // Trigger room BGM (f.java:744 ar[])
    const bgmId = ROOM_BGM[this.roomQ];
    if (bgmId >= 0 && gc.audio) gc.audio.play(bgmId, true);

    return {
      chapterP: this.chapterP,
      roomQ: this.roomQ,
      variantR: this.variantR,
      spawnWarpId: this.spawnWarpId,
      actorCount: this.actorList.length,
      triggerCount: this.triggerList.length,
      camZoneCount: this.camZones.length,
      actorIds: this.actorList.map((e) => (e ? e.id : -1)),
      trigEntityIds: this.triggerList.map((e) => (e ? e.id : -1)),
    };
  }

  _classifyEntity(e) {
    switch (e.type) {
      case 4:
      case 6:
      case 16:
      case 17:
      case 25:
      case 26:
      case 51:
        this.actorList.push(e);
        break;
      case 52:
        this.camZones.push(e);
        break;
      case 53:
      case 54:
      case 55:
      case 56:
        this.triggerList.push(e);
        break;
      default:
        break;
    }
  }

  // Injects the custom Foreign-Language building (campus room 5) and the
  // Chinese classroom (NW room of roomQ 2, "lớp học tiếng trung trên nhà 2 tầng").
  _injectChineseContent(gc) {
    if (this.roomQ === 5) {
      const door = this.spawnEntity(1, [56, FL_DOOR_TRIGGER_ID, FL_BUILDING_TILES.doorTx * 16, FL_BUILDING_TILES.doorTy * 16, 1, 32, 16, 2, CN_CLASS_SPAWN.x, CN_CLASS_SPAWN.y, 0, 0, 1], gc);
      if (door) this._classifyEntity(door);
    } else if (this.roomQ === 2) {
      const tx = CN_CLASS_TILES.teacherTx * 16 + 8;
      const ty = CN_CLASS_TILES.teacherTy * 16;
      const teacherArgs = [4, CN_TEACHER_ID, tx, ty, 3, 1, 0, 8, 0, 2, 1, 0, 8, 0, 0, 0, 0, -1, 0, -1, -1, -1, 0, 0, 0, 0];
      const teacher = this.spawnEntity(1, teacherArgs, gc);
      if (teacher) {
        teacher.customChineseTeacher = true;
        teacher.c[9] = 0;
        teacher.c[5] = 1; // interact-slot gate (case 4 requires c[5] > 0 || c[6] > 0)
        this._classifyEntity(teacher);
      }
      const exitSouth = this.spawnEntity(1, [56, CN_EXIT_TRIGGER_ID, CN_CLASS_TILES.aisleX0 * 16, 256, 1, 32, 16, 5, FL_DOOR_SPAWN.x, FL_DOOR_SPAWN.y, 0, 0, 1], gc);
      if (exitSouth) this._classifyEntity(exitSouth);
      const exitAisle = this.spawnEntity(1, [56, CN_EXIT_TRIGGER_ID + 1, 208, 304, 1, 32, 64, 5, FL_DOOR_SPAWN.x, FL_DOOR_SPAWN.y, 0, 0, 1], gc);
      if (exitAisle) this._classifyEntity(exitAisle);
    }
  }

  _selectActiveCamZone() {
    this.camera.activeZoneIdx = -1;
    this.camera.fallbackZoneIdx = -1;
    for (let i = 0; i < this.camZones.length; i++) {
      const z = this.camZones[i];
      if (z.c[10] === 1) this.camera.fallbackZoneIdx = i;
      const inside = this.player.xQ8 >= z.xQ8 && this.player.xQ8 <= z.xQ8 + (z.c[0] << 8) &&
                     this.player.yQ8 >= z.yQ8 && this.player.yQ8 <= z.yQ8 + (z.c[1] << 8);
      if (inside) {
        this.camera.activeZoneIdx = i;
        return;
      }
    }
    this.camera.activeZoneIdx = this.camera.fallbackZoneIdx;
  }

  // Exact entity factory matching c.java:5205-5607
  spawnEntity(bucket, args, gc) {
    if (!args || args.length < 4) return null;
    const at = (i) => (i >= 0 && i < args.length ? args[i] | 0 : 0);
    const type = at(0);
    const pCount = paramCountForType(type);
    const e = {
      type,
      id: at(1),
      xQ8: at(2) << 8, // Java c.y
      yQ8: at(3) << 8, // Java c.x
      prevXQ8: at(2) << 8,
      prevYQ8: at(3) << 8,
      screenX: 0,
      screenY: 0,
      spriteIdx: -1,
      anim: 0,
      portraitIdx: -1,
      vField: 0,
      depthW: 0,
      flags: ENT_FLAG_NEEDS_SORT,
      bucket,
      hidden: false,
      c: new Int32Array(pCount),
      vfxPal: 0,
      vfxBlend: 0,
      bodyAnim: 0,
      bodyFrame: 0,
      bodyLoops: -1,
      bodyTimerMs: 0,
      bodyFinished: false,
      questAnim: -1,
      questFrame: 0,
      questTimerMs: 0,
    };

    const isFound = (grp, idx) => (((gc?.save?.collectibles?.[grp] ?? 0) >>> idx) & 1) === 1;
    const isPersist = (grp) => (this.collectibleCaps[grp]?.[8] ?? 0) === 1;

    switch (type) {
      case 1:
      case 21:
        break;
      case 2:
        e.depthW = 100;
        e.c[7] = at(4);
        e.c[2] = (gc?.packs?.rng ? gc.packs.rng.nextRange(0, 4) : 0);
        e.bodyAnim = 72 + e.c[2];
        e.bodyLoops = 1;
        break;
      case 3:
        for (let k = 0; k < 13; k++) e.c[k] = at(4 + k);
        break;
      case 4:
        e.c[13] = 0;
        if (this.gender === 0 && at(6) !== -1) {
          e.c[1] = at(6); e.c[2] = at(7); e.c[3] = at(8); e.c[0] = at(5); e.c[4] = at(24);
          e.spriteIdx = at(4);
        } else if (this.gender === 1 && at(11) !== -1) {
          e.c[1] = at(11); e.c[2] = at(12); e.c[3] = at(13); e.c[0] = at(10); e.c[4] = at(25);
          e.spriteIdx = at(9);
        }
        e.c[24] = at(22); e.c[5] = at(19); e.c[6] = at(14); e.c[7] = at(15); e.c[8] = at(16);
        e.c[15] = at(17); e.c[17] = at(18);
        e.anim = e.c[0];
        e.bodyAnim = e.c[0];
        e.portraitIdx = e.c[2];
        e.c[18] = e.c[24] === 1 ? 1 : 0;
        e.c[12] = Math.abs(e.c[0]) % 4;
        e.depthW = 100;
        e.c[20] = -1;
        e.c[21] = at(20);
        e.c[22] = at(21);
        e.c[25] = at(23) - 1;
        // f.java:2909: c[1] = c.c(s, c[1]) so extras share Ben's body with their own MM slot.
        e.c[1] = remapCharOutfit(e.spriteIdx, e.c[1]);
        if (e.c[25] >= 0) {
          if (isFound(4, e.c[25])) e.hidden = true;
          else e.c[17] = 1;
        }
        if (e.c[25] < 0 && e.c[7] > 0 && this.rumorPool.length < RUMOR_POOL_CAP) {
          this.rumorPool.push(e.id);
        }
        break;
      case 5:
        for (let k = 0; k < 6; k++) e.c[k] = at(4 + k);
        break;
      case 6:
        e.depthW = 100;
        e.spriteIdx = at(4);
        for (let k = 0; k < 5; k++) e.c[k] = at(5 + k);
        e.c[5] = 0;
        e.anim = e.c[1];
        e.bodyAnim = e.c[1];
        e.bodyLoops = 1;
        break;
      case 7:
        e.c[0] = at(4);
        e.c[1] = at(5);
        break;
      case 10:
        // Overlay marker (c.java:5326-5331): w=0 so it y-sorts with props.
        e.depthW = 0;
        break;
      case 13:
        e.depthW = 100;
        break;
      case 15:
        e.depthW = 100;
        if (this.gender === 0) {
          e.c[1] = at(5); e.c[2] = at(6); e.c[3] = at(7); e.c[4] = at(8);
          e.spriteIdx = at(4);
        } else {
          e.c[1] = at(10); e.c[2] = at(11); e.c[3] = at(12); e.c[4] = at(13);
          e.spriteIdx = at(9);
        }
        e.portraitIdx = e.c[2];
        e.bodyAnim = 1;
        // f.java:2920: player outfit id -> mapping slot (same table as NPCs).
        e.c[1] = remapCharOutfit(e.spriteIdx, e.c[1]);
        break;
      case 16:
        if (at(13) === 1) return null;
        e.spriteIdx = at(5);
        e.depthW = at(8);
        e.hidden = at(4) === 0;
        e.c[0] = at(6); e.c[1] = at(7);
        e.c[2] = at(9) + (e.id > 10000 ? 10000 : 0);
        e.c[3] = at(10); e.c[4] = at(11); e.c[5] = at(12); e.c[6] = at(14);
        if (e.depthW > 100) e.c[6] = 1;
        e.yQ8 += e.c[4] << 8;
        break;
      case 17:
        if (at(13) === 1) return null;
        e.depthW = at(8);
        e.spriteIdx = at(5);
        e.anim = at(6);
        e.bodyAnim = at(6);
        e.hidden = at(4) === 0;
        e.c[0] = at(7);
        e.c[2] = at(10) + (e.id > 10000 ? 10000 : 0);
        e.c[3] = at(11);
        e.c[1] = at(9) + 10000;
        e.c[4] = at(12);
        e.c[5] = -1;
        e.yQ8 += e.c[4] << 8;
        break;
      case 18:
        e.depthW = 100;
        for (let k = 0; k < 4; k++) e.c[k] = at(4 + k);
        break;
      case 19:
        e.c[0] = at(4); e.c[1] = at(5);
        break;
      case 20:
        for (let k = 0; k < 17; k++) e.c[k] = at(4 + k);
        break;
      case 22: {
        e.spriteIdx = at(4);
        e.depthW = 100;
        e.c[0] = at(5);
        let mask = 0;
        if (at(6) === 1) mask |= 1;
        if (at(7) === 1) mask |= 4;
        if (at(8) === 1) mask |= 8;
        if (at(9) === 1) mask |= 32;
        if (at(10) === 1) mask |= 64;
        e.c[1] = mask;
        break;
      }
      case 23:
        e.c[0] = at(4);
        e.depthW = 1000;
        break;
      case 24:
        e.c[0] = at(4); e.c[1] = 0; e.c[2] = at(5);
        e.depthW = 100;
        e.spriteIdx = 8;
        e.bodyAnim = e.c[2] === 14 ? 7 : 5;
        break;
      case 25:
        e.depthW = 100;
        e.spriteIdx = 14;
        e.anim = 4;
        e.bodyAnim = 4;
        this.dog = e;
        break;
      case 26:
        e.depthW = at(11);
        e.spriteIdx = at(5);
        e.anim = at(8);
        e.bodyAnim = at(8);
        e.hidden = at(4) === 0;
        e.c[0] = at(6); e.c[1] = at(7) - 1; e.c[2] = at(8); e.c[3] = at(9);
        e.c[4] = at(10); e.c[5] = at(12); e.c[6] = at(13);
        if (isFound(e.c[0], e.c[1])) {
          if (isPersist(e.c[0])) {
            e.c[7] = 1;
            e.anim = e.c[3];
            e.bodyAnim = e.c[3];
          } else {
            e.type = -1;
            e.hidden = true;
          }
        }
        break;
      case 27:
        e.depthW = 99;
        e.c[2] = e.xQ8;
        e.c[3] = e.yQ8;
        break;
      case 51:
        e.c[0] = at(4); e.c[1] = at(5);
        e.depthW = 100;
        break;
      case 52:
        for (let k = 0; k < 11; k++) e.c[k] = at(4 + k);
        break;
      case 53:
        if (at(8) === 1) return null;
        for (let k = 0; k < 4; k++) e.c[k] = at(4 + k);
        e.c[4] = 1;
        break;
      case 54:
        for (let k = 0; k < 4; k++) e.c[k] = at(4 + k);
        break;
      case 55:
        for (let k = 0; k < 6; k++) e.c[k] = at(4 + k);
        break;
      case 56:
        for (let k = 0; k < 9; k++) e.c[k] = at(4 + k);
        e.c[9] = 1;
        break;
      case 100: e.depthW = 100; break;
      case 101: e.depthW = 99; break;
      case 102: e.depthW = 0; break;
      case 200: e.depthW = 99; break;
      case 201: e.depthW = 100; break;
      default:
        return null;
    }

    this.buckets[bucket].push(e);
    if (e.id !== 0 && e.id !== -100) this.entitiesById.set(e.id, e);
    return e;
  }

  findById(entityId) {
    if (entityId === -2) return this.player;
    return this.entitiesById.get(entityId) || null;
  }

  get entities() {
    return Array.from(this.entitiesById.values());
  }

  get camX() { return this.camera.camX; }
  set camX(v) { this.camera.xQ8 = (v | 0) << 8; }
  get camY() { return this.camera.camY; }
  set camY(v) { this.camera.yQ8 = (v | 0) << 8; }

  triggerEntityController(entityId, scriptVm, gc = this._lastGc) {
    const e = this.findById(entityId);
    if (!e) return false;
    if (e.type === 3) {
      if (e.c[0] === 0) {
        let count = 0;
        for (let k = 1; k < 13 && e.c[k] !== 0; k++) count++;
        if (count <= 0) return true;
        let pick = gc?.packs?.rng ? gc.packs.rng.nextRange(0, count) : 0;
        const actNpc = this.findById(this.activeNpcId);
        if (actNpc && actNpc.type === 4) pick = Math.abs(actNpc.id) % count;
        const target = e.c[pick + 1];
        if (target) scriptVm?.dispatchAction?.(116, target);
        return true;
      }
      let idxVal = 0;
      const sel = e.c[0];
      if (sel === 1) idxVal = scriptVm?.storyProgress ?? 0;
      else if (sel === 2) idxVal = this.gender | 0;
      else if (sel >= 3 && sel <= 9) idxVal = scriptVm?.vars?.[sel - 3] ?? 0;
      else if (sel >= 11 && sel <= 18) idxVal = scriptVm?.vars?.[sel - 4] ?? 0;
      else if (sel === 19) idxVal = (this.chapterP - 11) + 1;
      else if (sel === 20) idxVal = 1;
      else if (sel === 21) idxVal = scriptVm?.vars?.[15] ?? 0;
      else if (sel === 22) idxVal = scriptVm?.vars?.[16] ?? 0;
      while (idxVal >= 0) {
        if (idxVal + 1 >= e.c.length || e.c[idxVal + 1] === 0) {
          idxVal--;
          continue;
        }
        if (this.chapterP === 15 && e.id === 675 && this.disguiseToggle) idxVal = 0;
        scriptVm?.dispatchAction?.(116, e.c[idxVal + 1]);
        break;
      }
      return true;
    }
    if (e.type === 5) {
      const sel = e.c[0];
      const op = e.c[1];
      const rhs = e.c[2];
      const onTrue = e.c[3];
      const onFalse = e.c[4];
      let val = 0;
      if (sel === 0) val = gc?.packs?.rng ? gc.packs.rng.nextRange(0, 100) : 0;
      else if (sel === 1) val = scriptVm?.storyProgress ?? 0;
      else if (sel === 2) val = this.gender | 0;
      else if (sel >= 3 && sel <= 9) val = scriptVm?.vars?.[sel - 3] ?? 0;
      else if (sel === 10) val = ((gc?.save?.achievementsMask ?? 0) >>> (e.c[5] | 0)) & 1;
      else if (sel >= 11 && sel <= 18) val = scriptVm?.vars?.[sel - 4] ?? 0;
      else if (sel === 19) val = (this.chapterP - 11) + 1;
      else if (sel === 20) val = 1;
      else if (sel === 21) val = scriptVm?.vars?.[15] ?? 0;
      else if (sel === 22) val = scriptVm?.vars?.[16] ?? 0;
      let out = 0;
      if (op === 0) out = val === rhs ? onTrue : onFalse;
      else if (op === 1) out = val !== rhs ? onTrue : onFalse;
      else if (op === 2) out = val < rhs ? onTrue : onFalse;
      else if (op === 3) out = val > rhs ? onTrue : onFalse;
      if (out !== 0) scriptVm?.dispatchAction?.(116, out);
      return true;
    }
    return false;
  }

  findNpcByProfile(profileIdx) {
    const b1 = this.buckets[1];
    for (let i = 0; i < b1.length; i++) {
      const e = b1[i];
      if (e.type === 4 && e.c[2] === profileIdx) return e;
    }
    return null;
  }

  markForcedNpcs(forcedIds) {
    for (let i = 0; i < forcedIds.length; i++) {
      const id = forcedIds[i];
      if (id && id !== -1) {
        const npc = this.findById(id);
        if (npc && npc.type === 4) npc.c[23] = 1;
      }
    }
  }

  assignRumorNpcs(rng) {
    const quota = Math.trunc(this.rumorPool.length / 5);
    let assigned = 0;
    let tries = 0;
    while (assigned < quota && this.rumorPool.length > 0 && tries < quota * 64 + 64) {
      tries++;
      const pick = rng ? rng.nextRange(0, this.rumorPool.length) : Math.floor(Math.random() * this.rumorPool.length);
      const npc = this.findById(this.rumorPool[pick]);
      if (!npc || npc.type !== 4 || npc.c[18] === 1) continue;
      npc.c[18] = 1;
      assigned++;
    }
    this.rumorPool = [];
  }

  _mapWidthTiles(gc) {
    return gc?.tilemap?.width ?? gc?.tilemap?.mapW ?? 212;
  }

  _mapHeightTiles(gc) {
    return gc?.tilemap?.height ?? gc?.tilemap?.mapH ?? 92;
  }

  isInChineseClassroom() {
    if (this.roomQ !== 2 || !this.player) return false;
    const px = this.getPlayerPxX();
    const py = this.getPlayerPxY();
    return px >= CN_CLASS_TILES.x0 * 16 && px < (CN_CLASS_TILES.x1 + 1) * 16 && py >= CN_CLASS_TILES.y0 * 16 && py < (CN_CLASS_TILES.y1 + 2) * 16;
  }

  _isSolidTile(tx, ty, gc) {
    // Custom Toà Ngoại Ngữ footprint on campus (south-west lawn): the wing is
    // solid except the door gap on its south wall (trigger warps inside).
    if (this.roomQ === 5) {
      // Wayfinding openings (parking lot -> school gate -> FL door):
      //  - parking exit among the NW cars (tiles 9..11, 12..16)
      //  - west lane + gate opening through the south fence (tiles 2..5, 12..86):
      //    without this the fence rows y70..73 seal the lane and the player
      //    feels trapped at the school gate.
      //  - south strip along the building front (tiles 2..27, 84..86) to the door.
      if (tx >= 9 && tx <= 11 && ty >= 12 && ty <= 16) return false;
      if (tx >= 2 && tx <= 5 && ty >= 12 && ty <= 86) return false;
      if (tx >= 2 && tx <= 27 && ty >= 84 && ty <= 86) return false;
      const b = FL_BUILDING_TILES;
      if (tx >= b.x0 && tx <= b.x1 && ty >= b.y0 && ty <= b.y1) {
        const isDoorGap = ty === b.y1 && tx >= b.doorTx && tx <= b.doorTx + 1;
        if (!isDoorGap) return true;
      }
    }
    // Custom Chinese classroom furniture in room 2 NW room: desks flank a
    // central aisle (cols 8-9) that leads south to the exit triggers.
    if (this.roomQ === 2) {
      const c = CN_CLASS_TILES;
      if (tx >= c.x0 && tx <= c.x1 && ty >= c.y0 && ty <= c.y1) {
        const inAisle = tx >= c.aisleX0 && tx <= c.aisleX1 && ty >= c.aisleY0;
        const teacherCell = tx === c.teacherTx && ty === c.teacherTy;
        if (!inAisle || teacherCell) return true;
      }
    }
    if (gc?.tilemap && typeof gc.tilemap.isSolidTile === "function") {
      return gc.tilemap.isSolidTile(tx, ty);
    }
    const w = this._mapWidthTiles(gc);
    const h = this._mapHeightTiles(gc);
    return tx <= 0 || ty <= 0 || tx >= w || ty >= h;
  }

  // -------------------------------------------------------------------------
  // Main per-frame update (c.java:601-615, 811-1907)
  // -------------------------------------------------------------------------
  update(gc, dtMs) {
    this._lastGc = gc;
    const dt = Math.max(0, Math.min(200, dtMs | 0));
    const sub = gc?.state?.subState ?? 0;
    const scriptRunning = !!(gc?.narrative?.isScriptRunning?.() || gc?.narrative?.isCutsceneActive?.());

    // Update particles always (f.m())
    this.particles.update(dt, sub === 6);

    // Update reputation smoothly in FreeRoam (c.q())
    if (sub === 0) {
      const wantLevelUp = this.reputation.update(true, false);
      if (wantLevelUp) {
        if (gc.narrative?.openLevelUp) gc.narrative.openLevelUp(this.reputation.level, gc);
        else if (gc.setSubState) gc.setSubState(9);
        return;
      }
    }

    // Update conversation meter during F=7
    if (sub === 7) {
      this.convMeter.updateDisplay(dt);
      this.convMeter.updateBar(dt);
    }

    // Update backpack carousel animation
    if (this.backpack.rotatingLeft || this.backpack.rotatingRight) {
      this.backpack.tickWheel(dt);
    }

    // Read unified input into player inputDirMask (FreeRoam only)
    if (sub === 0 && !scriptRunning && gc?.input) {
      this._processInput(gc, dt);
    } else {
      this.inputDirMask = 0;
    }

    // Update all entities in buckets 0..4
    for (let b = 0; b < LAYER_COUNT; b++) {
      const list = this.buckets[b];
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        if (e.type === -1) {
          list.splice(i, 1);
          continue;
        }
        this._updateEntity(e, dt, gc, sub, scriptRunning);
      }
      // Y-sort bucket when dirty
      list.sort((a, c) => entitySortKey(a) - entitySortKey(c));
    }

    // Update active camera zone based on player pos
    if (this.player && this.camZones.length > 0 && sub === 0) {
      this._selectActiveCamZone();
    }

    // Update triggers & warps
    if (sub === 0) {
      for (let i = 0; i < this.triggerList.length; i++) {
        this._updateTrigger(this.triggerList[i], dt, gc);
      }
    }

    this._tickPlayerWalk(dt);

    // Update camera
    if (this.player) {
      const mapW = this._mapWidthTiles(gc) * TILE_SIZE;
      const mapH = this._mapHeightTiles(gc) * TILE_SIZE;
      const zones = this.getCameraZones();
      this.camera.update(
        dt, sub === 2, this.player.xQ8, this.player.yQ8, true,
        mapW, mapH, zones, gc?.packs?.rng,
      );
      if (gc.save) {
        gc.save.playerPxX = roundQ8(this.player.xQ8);
        gc.save.playerPxY = roundQ8(this.player.yQ8);
      }
    }

    this.updateAllScreenPos();
  }

  _processInput(gc, dt) {
    const inp = gc.input;
    let mask = 0;
    if (inp.up) mask |= DIR_UP;
    if (inp.down) mask |= DIR_DOWN;
    if (inp.left) mask |= DIR_LEFT;
    if (inp.right) mask |= DIR_RIGHT;

    // Optional Shift sprint boost (keyboard convenience)
    const heldShift = !!inp.shift;
    if (heldShift) this.sprintToggle = true;
    else if (!this._manualSprintItem && this.sprintToggle && mask === 0) this.sprintToggle = false;

    // Backpack carousel focus f.r (c.java:1409-1483, f.java:1122-1136). The
    // original enters it by tapping the ui9 frame-135 button at bottom-left
    // (f.a()); L/R (web overlay Q/E) is the keyboard equivalent. While focused
    // the player stands still: Left/L cycles -1, Right/R cycles +1 (only when
    // count >= 2 and not rotating), A uses wheel[0] b[0] (or tapping the ui9
    // frame-12 panel, f.c()), and B/Up/Down (or re-tapping the button) exits.
    const bp = this.backpack;
    if (inp.pointerJustDown && this._backpackButtonHit(gc, inp.pointerX, inp.pointerY)) {
      if (bp.focused) bp.exitFocus();
      else bp.enterFocus();
      this.tapActive = false;
      this.inputDirMask = 0;
      return;
    }
    if (bp.focused) {
      this.inputDirMask = 0;
      if (!bp.rotatingLeft && !bp.rotatingRight) {
        if (inp.lP || inp.leftP) bp.cycle(-1);
        else if (inp.rP || inp.rightP) bp.cycle(1);
        else if (inp.aP || (inp.pointerJustDown && this._carouselPanelHit(gc, inp.pointerX, inp.pointerY))) {
          const sel = bp.selectedItem();
          if (sel >= -1 && !(sel === -1 && bp.count() > 0)) this.useBackpackItem(sel, gc);
        } else if (inp.bP || inp.upP || inp.downP) {
          bp.exitFocus();
        }
      }
      return;
    }
    if (inp.lP || inp.rP) {
      bp.enterFocus();
      this.tapActive = false;
      this.inputDirMask = 0;
      return;
    }

    // Pointer click-to-walk via 27x17 A* pathfinder (e.java)
    if (inp.pointerJustDown && this.player && inp.pointerX >= 0 && inp.pointerY >= 0) {
      // Skip HUD corner areas
      const inHud = (inp.pointerX < 54 && inp.pointerY > 192) || (inp.pointerX > 346 && inp.pointerY > 192);
      if (!inHud) {
        const wx = this.camera.camX + inp.pointerX;
        const wy = this.camera.camY + inp.pointerY;
        // Check if player tapped directly on an interactable NPC/door within 45px
        const clickedNpc = this._findClickedInteractable(inp.pointerX, inp.pointerY);
        if (clickedNpc && fastHypotQ8(this.player.xQ8, this.player.yQ8, clickedNpc.xQ8, clickedNpc.yQ8) <= 14000) {
          this.faceEntityToward(this.player, clickedNpc);
          this._interactWith(clickedNpc, gc);
          return;
        }
        const stx = this.getPlayerTileX();
        const sty = this.getPlayerTileY();
        const gtx = Math.trunc(wx / TILE_SIZE);
        const gty = Math.trunc(wy / TILE_SIZE);
        const winX = Math.max(1, Math.trunc(this.camera.camX / TILE_SIZE));
        const winY = Math.max(1, Math.trunc(this.camera.camY / TILE_SIZE));
        const len = this.pathfinder.findPath(stx, sty, 0, gtx, gty, winX, winY);
        if (len > 1) {
          this.tapActive = true;
          this.pathStep = 1;
          this.pathGoalTileX = gtx;
          this.pathGoalTileY = gty;
        }
      }
    }

    // Cancel A* tap-walk on direct D-pad press
    if (mask !== 0) {
      this.tapActive = false;
      this.inputDirMask = mask;
    } else if (this.tapActive && this.player && this.pathStep < this.pathfinder.pathLen) {
      const idx = this.pathfinder.pathLen - 1 - this.pathStep;
      const ntx = this.pathfinder.pathTileX(idx);
      const nty = this.pathfinder.pathTileY(idx);
      const ptx = this.getPlayerTileX();
      const pty = this.getPlayerTileY();
      if (ptx === ntx && pty === nty) {
        this.pathStep++;
        if (this.pathStep >= this.pathfinder.pathLen) {
          this.tapActive = false;
          this.inputDirMask = 0;
        }
      }
      if (this.tapActive) {
        const dx = ntx - ptx;
        const dy = nty - pty;
        if (dx < 0) this.inputDirMask |= DIR_LEFT;
        else if (dx > 0) this.inputDirMask |= DIR_RIGHT;
        if (dy < 0) this.inputDirMask |= DIR_UP;
        else if (dy > 0) this.inputDirMask |= DIR_DOWN;
      }
    } else {
      this.inputDirMask = 0;
    }

    // Interact on A/Enter/Space
    if (inp.aP) {
      this.tapActive = false;
      this.tryInteract(gc);
    }

    // Keep dt referenced cleanly
    void dt;
  }

  // f.a() (f.java:1122-1136): backpack button hit rect [0, 240-h, w + w/2 + 5,
  // h + h/2] where w/h are ui9 frame 135 (33x39, b[135] in ui9) size. The
  // AnimCursor a[10] sprite is a[9] (ui9), so the tap target is ui9-based.
  _backpackButtonHit(gc, x, y) {
    const spr = gc?.sprites?.ui9;
    let w = 33, h = 39;
    try {
      const b = spr?.getFrameBounds?.(135, 0, null);
      if (b && b.w > 0 && b.h > 0) { w = b.w; h = b.h; }
    } catch {}
    return x >= 0 && x <= w + (w >> 1) + 5 && y >= 240 - h && y <= 240 - h + (h + (h >> 1));
  }

  // f.c() (f.java:1155-1167): ui9 frame-12 carousel panel hit rect
  // [400-var0, 240-var0-20, var0, var0] >> 1 for x, var0 = ui9.d(12) (62px).
  _carouselPanelHit(gc, x, y) {
    const spr = gc?.sprites?.ui9;
    let s = 62;
    try {
      const b = spr?.getFrameBounds?.(12, 0, null);
      if (b && b.h > 0) s = b.h;
    } catch {}
    const x0 = (400 - s) >> 1;
    const y0 = 240 - s - 20;
    return x >= x0 && x <= x0 + s && y >= y0 && y <= y0 + s;
  }

  _findClickedInteractable(sx, sy) {
    const b1 = this.buckets[1];
    for (let i = b1.length - 1; i >= 0; i--) {
      const e = b1[i];
      if (e.hidden || (e.type !== 4 && e.type !== 6 && e.type !== 24 && e.type !== 26)) continue;
      if (Math.abs(sx - e.screenX) <= 18 && sy >= e.screenY - 58 && sy <= e.screenY + 8) {
        return e;
      }
    }
    return null;
  }

  _tickAnim(e, dtMs, spr) {
    if (e.bodyFinished || !spr) return;
    const dur = getAnimDurationMs(spr, e.bodyAnim, e.bodyFrame);
    if (dur <= 0) return;
    e.bodyTimerMs += dtMs;
    if (e.bodyTimerMs >= dur) {
      e.bodyTimerMs -= dur;
      e.bodyFrame++;
      const nextDur = getAnimDurationMs(spr, e.bodyAnim, e.bodyFrame);
      if (nextDur <= 0) {
        if (e.bodyLoops > 0) {
          e.bodyLoops--;
          if (e.bodyLoops === 0) {
            e.bodyFrame = Math.max(0, e.bodyFrame - 1);
            e.bodyFinished = true;
            return;
          }
        }
        e.bodyFrame = 0;
      }
    }
  }

  _updateEntity(e, dtMs, gc, sub, scriptRunning) {
    // Advance body AnimCursor (66ms ticks matching h.java:16,158)
    let animSpr = null;
    if (e.type === 15 || e.type === 4) animSpr = this.charSprites[e.spriteIdx];
    else if (e.type === 2) animSpr = this.propSprites[7];
    else if (e.type === 6 || e.type === 17 || e.type === 24 || e.type === 25 || e.type === 26) {
      animSpr = this.propSprites[e.spriteIdx];
    } else if (e.type === 51) {
      animSpr = gc?.sprites?.ui9 || null;
    } else if (e.type === 18) {
      animSpr = gc?.sprites?.ui9 || null;
    }
    if (e.type === 15) this._tickAnim(e, Math.trunc((dtMs * this.speedPct) / 100), animSpr);
    else this._tickAnim(e, dtMs, animSpr);

    if (e.prevXQ8 !== e.xQ8 || e.prevYQ8 !== e.yQ8) {
      if (e.type !== 27 && e.type !== 102) e.flags |= ENT_FLAG_NEEDS_SORT;
    }
    e.prevXQ8 = e.xQ8;
    e.prevYQ8 = e.yQ8;

    switch (e.type) {
      case 2: this._updateBird(e, dtMs, gc); break;
      case 4: this._updateNpc(e, dtMs, gc, sub, scriptRunning); break;
      case 6: this._updateDoorProp(e, gc); break;
      case 15: this._updatePlayer(e, dtMs, gc, sub, scriptRunning); break;
      case 16:
        if (e.c[5] === 1 && this.player && fastHypotQ8(e.xQ8, e.yQ8, this.player.xQ8, this.player.yQ8) <= 7680) {
          e.hidden = false;
          e.c[5] = 0;
        }
        break;
      case 17:
        e.c[5] = e.anim;
        break;
      case 18:
        this._updateQuestArrow(e, dtMs, gc, sub);
        break;
      case 27: {
        const period = e.c[0] === 1 ? 12000 : e.c[0] === 2 ? 8000 : 16000;
        const r = gc?.packs?.rng;
        e.c[4] += Math.min(dtMs, 200) + (r ? r.nextRange(0, 200) : 0);
        e.xQ8 = e.c[2] + Math.trunc((e.c[4] << 8) / period) * SRC_WIDTH;
        e.yQ8 = e.c[3] + Math.trunc((e.c[4] << 8) / 10000) * SRC_HEIGHT;
        if (roundQ8(e.yQ8) - 3 > SRC_HEIGHT || roundQ8(e.xQ8) - 3 > SRC_WIDTH) {
          if ((r ? r.nextRange(0, 2) : 0) === 0) {
            e.xQ8 = (r ? r.nextRange(1, SRC_WIDTH) : 100) << 8;
            e.yQ8 = (r ? r.nextRange(-30, -1) : -10) << 8;
          } else {
            e.xQ8 = (r ? r.nextRange(-30, -1) : -10) << 8;
            e.yQ8 = (r ? r.nextRange(1, SRC_HEIGHT) : 80) << 8;
          }
          e.c[2] = e.xQ8;
          e.c[3] = e.yQ8;
          e.c[4] = 0;
        }
        break;
      }
      case 102: {
        const period = e.c[0] === 0 ? 3000 : 1600;
        const len = e.c[0] === 0 ? 6 : 8;
        e.yQ8 += Math.trunc((dtMs << 8) / period) * SRC_HEIGHT;
        if (roundQ8(e.yQ8) - len > SRC_HEIGHT) {
          const r = gc?.packs?.rng;
          e.xQ8 = (r ? r.nextRange(1, SRC_WIDTH) : 120) << 8;
          e.yQ8 = (r ? r.nextRange(-30, -1) : -12) << 8;
        }
        break;
      }
      case 201: {
        const step = Math.min(dtMs, 500);
        e.c[6] = Math.min(e.c[7], e.c[6] + step);
        if (e.c[10] === 1 && e.c[7] > 0) {
          e.c[8] = Math.trunc((e.c[6] << 8) / e.c[7]);
          e.c[0] = e.c[2] + e.c[4] * e.c[8];
          e.c[1] = e.c[3] + ballisticHeightQ8(PARABOLIC_INIT_VY_Q8, e.c[6]);
          if (e.c[6] === e.c[7]) {
            e.c[0] = e.c[2] + (e.c[4] << 8);
            e.c[1] = e.c[3] + (e.c[5] << 8);
            e.c[10] = 0; e.c[9] = 1; e.c[6] = 0; e.c[7] = 800;
            e.bodyAnim = 2; e.bodyLoops = 1; e.bodyFinished = false;
          }
        }
        break;
      }
      default:
        break;
    }
  }

  _updateDoorProp(e, gc) {
    if (!this.player) return;
    const inRange = this._isDoorInRange(e, this.player);
    if (e.c[5] === 0) {
      if (inRange && this.reputation.level >= e.c[4] && e.c[2] !== 1) {
        e.c[5] = 1;
        e.bodyAnim = e.c[0];
        e.bodyLoops = 1;
        e.bodyFrame = 0;
        e.bodyTimerMs = 0;
        e.bodyFinished = false;
        this.armTrigger(e);
        gc?.audio?.play(11, false);
      }
    } else if (e.c[5] === 1) {
      if (e.c[6] === 0 && !inRange) {
        e.c[5] = 2;
        e.bodyAnim = e.c[1];
        e.bodyLoops = 1;
        e.bodyFrame = 0;
        e.bodyTimerMs = 0;
        e.bodyFinished = false;
      }
    } else if (e.c[5] === 2 && e.bodyFinished) {
      e.c[5] = 0;
      this.armTrigger(e);
    }
  }

  _updateNpc(e, dtMs, gc, sub, scriptRunning) {
    if (sub !== 1 || this.activeNpcId !== e.id) {
      switch (e.c[9]) {
        case 0:
          if (e.c[13] === 1 && this.player && fastHypotQ8(e.xQ8, e.yQ8, this.player.xQ8, this.player.yQ8) > 11520) {
            e.bodyAnim = e.c[0];
            e.bodyLoops = -1;
            e.c[13] = 0;
          }
          break;
        case 1:
        case 2:
          this._updateNpcWalk(e, dtMs, scriptRunning);
          break;
        case 3:
          if (e.c[16] <= 0) {
            e.c[16] = 0;
            const wp = this.findById(e.c[15]);
            e.c[14]++;
            if (!wp || e.c[14] >= 4 || wp.c[4 * e.c[14]] < 0) {
              if (!wp || wp.c[16] === 0) {
                this.setNpcAiState(e, 0);
                break;
              }
              e.c[14] = 0;
            }
            e.c[10] = wp.c[4 * e.c[14]];
            e.c[11] = wp.c[1 + 4 * e.c[14]];
            this.setNpcAiState(e, 1);
          }
          e.c[16] -= dtMs;
          break;
        case 4:
          if (this.player) {
            const nx = Math.trunc(roundQ8(e.xQ8) / 16);
            const ny = Math.trunc(roundQ8(e.yQ8) / 16);
            const px = this.getPlayerTileX();
            const py = this.getPlayerTileY();
            const tx = Math.trunc(e.c[10] / 16);
            const ty = Math.trunc(e.c[11] / 16);
            const clear = nx !== tx
              ? (tx < nx ? (Math.abs(py - ny) >= 2 || px >= nx || nx - px > 2)
                         : (Math.abs(py - ny) >= 2 || px <= nx || px - nx > 2))
              : (ty < ny ? (Math.abs(px - nx) >= 2 || py >= ny || ny - py > 2)
                         : (Math.abs(px - nx) >= 2 || py <= ny || py - ny > 2));
            if (clear) {
              this.setNpcAiState(e, 1);
              for (let i = 0; i < POI_LOCK_CAP; i++) {
                if (this.poiLocks[i] === e.c[15]) this.poiLocks[i] = -1;
              }
            }
          }
          break;
        case 5:
          if (!this._isPoiLocked(e.c[15])) this.setNpcAiState(e, 1);
          break;
        case 6:
          if (e.bodyFinished) {
            this.setNpcAiState(e, e.c[26] !== 1 && e.c[26] !== 2 ? e.c[26] : 4);
          }
          break;
        default:
          break;
      }
    }

    // Overhead quest/rumor/profile icon animation (c.java:931-971)
    let targetQuestAnim = -1;
    if (e.c[23] === 1) targetQuestAnim = 69;
    else if (e.c[18] === 1) targetQuestAnim = 70;
    else if (e.c[25] >= 0 && !(((gc?.save?.collectibles?.[4] ?? 0) >>> e.c[25]) & 1)) targetQuestAnim = 69;
    else if (e.c[21] >= 0 && e.c[22] !== (((gc?.save?.achievementsMask ?? 0) >>> e.c[21]) & 1)) targetQuestAnim = 71;

    e.questAnim = targetQuestAnim;
    if (targetQuestAnim >= 0) {
      e.questTimerMs += dtMs;
      if (e.questTimerMs >= 132) {
        e.questTimerMs -= 132;
        const fc = Math.max(1, getAnimFrameCount(gc?.sprites?.ui9, targetQuestAnim));
        e.questFrame = (e.questFrame + 1) % fc;
      }
    }
  }

  _updateNpcWalk(e, dtMs, scriptRunning) {
    if (!this.player) return;
    if (this._isPoiLocked(e.c[15])) {
      this.setNpcAiState(e, 5);
      return;
    }
    const nx = Math.trunc(roundQ8(e.xQ8) / 16);
    const ny = Math.trunc(roundQ8(e.yQ8) / 16);
    const px = this.getPlayerTileX();
    const py = this.getPlayerTileY();
    const tx = Math.trunc(e.c[10] / 16);
    const ty = Math.trunc(e.c[11] / 16);

    if (nx === tx && ny === ty) {
      if (e.c[15] > 0) {
        if (!this.findById(e.c[15])) this.setNpcAiState(e, 0);
        this.setNpcAiState(e, 3);
      } else {
        this.setNpcAiState(e, 0);
      }
      return;
    }

    const stepPx = Math.max(0, floorDivPow2((e.c[9] === 1 ? 75 : 150) * dtMs, 10));
    e.flags |= ENT_FLAG_NEEDS_SORT;
    if (nx !== tx) {
      if (tx < nx) {
        if (!scriptRunning && Math.abs(py - ny) < 2 && px < nx && nx - px <= 2) {
          this.setNpcAiState(e, 4); return;
        }
        e.xQ8 -= stepPx << 8; e.c[12] = 2;
      } else {
        if (!scriptRunning && Math.abs(py - ny) < 2 && px > nx && px - nx <= 2) {
          this.setNpcAiState(e, 4); return;
        }
        e.xQ8 += stepPx << 8; e.c[12] = 3;
      }
    } else if (ty < ny) {
      if (!scriptRunning && Math.abs(px - nx) < 2 && py < ny && ny - py <= 2) {
        this.setNpcAiState(e, 4); return;
      }
      e.yQ8 -= stepPx << 8; e.c[12] = 0;
    } else {
      if (!scriptRunning && Math.abs(px - nx) < 2 && py > ny && py - ny <= 2) {
        this.setNpcAiState(e, 4); return;
      }
      e.yQ8 += stepPx << 8; e.c[12] = 1;
    }

    const targetAnim = (e.c[9] === 1 ? 4 : 8) + e.c[12];
    if (e.bodyAnim !== targetAnim) {
      e.bodyAnim = targetAnim;
      e.bodyLoops = -1;
      e.bodyFrame = 0;
      e.bodyTimerMs = 0;
      e.bodyFinished = false;
    }
  }

  _updateBird(e, dtMs, gc) {
    const r = gc?.packs?.rng;
    const rand = (lo, hi) => (r ? r.nextRange(lo, hi) : lo);
    if (this._isOnScreen(e) && e.c[1] !== 2 && e.c[1] !== 3) {
      const b1 = this.buckets[1];
      for (let i = 0; i < b1.length; i++) {
        const o = b1[i];
        if ((o.type === 4 || o.type === 15) && fastHypotQ8(e.xQ8, e.yQ8, o.xQ8, o.yQ8) < 8960) {
          this._setBirdState(e, 2, gc);
          this._setBirdState(e, 3, gc);
          break;
        }
      }
    }
    switch (e.c[1]) {
      case 0:
        if (e.bodyFinished) {
          const roll = rand(0, 100);
          if (roll < 25) this._setBirdState(e, 2, gc);
          else if (roll < 50) this._setBirdState(e, 1, gc);
          else this._setBirdAnim(e, 0);
        }
        break;
      case 1:
        if (e.bodyFinished) {
          if (rand(0, 100) < 25) this._setBirdState(e, 2, gc);
          else {
            e.c[2] = 3 - (e.c[2] & 3);
            this._setBirdState(e, 1, gc);
          }
        } else if (e.bodyFrame < 12 && e.bodyFrame % 3 !== 0) {
          e.c[4] = e.c[2] !== 0 && e.c[2] !== 1 ? 80 : -80;
          e.c[3] = e.c[2] !== 0 && e.c[2] !== 2 ? 80 : -45;
        } else {
          e.c[3] = 0; e.c[4] = 0;
        }
        break;
      case 2:
        if (e.bodyFinished) this._setBirdState(e, 3, gc);
        break;
      case 3: {
        const perch = this.findById(e.c[7]);
        if (perch) {
          const d = fastHypotQ8(e.xQ8, e.yQ8, perch.xQ8, perch.yQ8);
          e.c[5] = d > (e.c[6] >> 1) ? 50 : -50;
          if (d < 5120) this._setBirdState(e, 4, gc);
        }
        break;
      }
      case 4:
        if (e.bodyFinished) this._setBirdState(e, 0, gc);
        break;
      default:
        break;
    }
    e.xQ8 += floorDivPow2(dtMs * (e.c[3] << 8), 10);
    e.yQ8 += floorDivPow2(dtMs * (e.c[4] << 8), 10);
    e.c[0] = Math.max(0, Math.min(200 << 8, e.c[0] + floorDivPow2(dtMs * (e.c[5] << 8), 10)));
  }

  _setBirdState(e, st, gc) {
    const r = gc?.packs?.rng;
    if (st === 0) {
      this._setBirdAnim(e, 0);
      e.c[3] = e.c[4] = e.c[5] = 0;
    } else if (st === 1) {
      this._setBirdAnim(e, 1);
    } else if (st === 2) {
      const perches = this.buckets[1].filter((o) => o.type === 7 && o.id !== e.c[7]);
      if (perches.length > 0) {
        const pick = perches[r ? r.nextRange(0, perches.length) : 0];
        e.c[7] = pick.id;
        e.c[2] = pick.xQ8 > e.xQ8 ? (pick.yQ8 > e.yQ8 ? 3 : 1) : (pick.yQ8 > e.yQ8 ? 2 : 0);
      }
      this._setBirdAnim(e, 2);
      e.c[3] = e.c[4] = e.c[5] = 0;
    } else if (st === 3) {
      const perch = this.findById(e.c[7]);
      if (perch) {
        const dx = perch.xQ8 - e.xQ8;
        const dy = perch.yQ8 - e.yQ8;
        const man = Math.abs(dx) + Math.abs(dy);
        e.c[6] = fastHypotQ8(e.xQ8, e.yQ8, perch.xQ8, perch.yQ8);
        if (man > 0) {
          e.c[3] = Math.trunc((dx * 200) / man);
          e.c[4] = Math.trunc((dy * 200) / man);
        }
      }
      this._setBirdAnim(e, 3);
    } else if (st === 4) {
      e.c[0] = 0;
      this._setBirdAnim(e, 4);
      e.c[3] = e.c[4] = e.c[5] = 0;
    }
    e.c[1] = st;
  }

  _setBirdAnim(e, st) {
    const base = [72, 90, 78, 82, 86][st] ?? 72;
    e.bodyAnim = base + e.c[2];
    e.bodyLoops = st === 3 ? -1 : 1;
    e.bodyFrame = 0;
    e.bodyTimerMs = 0;
    e.bodyFinished = false;
  }

  _updatePlayer(pl, dtMs, gc, sub, scriptRunning) {
    if (sub !== 0 && sub !== 22) return;
    if (scriptRunning) return;

    // Refresh nearest interactables across all 8 priority slots (c.java:1026-1115)
    this.interactMaxSlot = 0;
    this.interactSlots.fill(null);
    const b1 = this.buckets[1];
    for (let i = 0; i < b1.length; i++) {
      const t = b1[i];
      if (t.hidden) continue;
      const slot = interactPriority(t.type);
      if (slot < 0) continue;
      const prev = this.interactSlots[slot];
      switch (t.type) {
        case 4:
          if ((t.c[5] > 0 || t.c[6] > 0) &&
              Math.abs(pl.xQ8 - t.xQ8) <= 11520 && Math.abs(pl.yQ8 - t.yQ8) <= 11520) {
            const d = fastHypotQ8(pl.xQ8, pl.yQ8, t.xQ8, t.yQ8);
            if (!prev || fastHypotQ8(pl.xQ8, pl.yQ8, prev.xQ8, prev.yQ8) >= d) {
              this.interactSlots[slot] = t;
            }
          }
          break;
        case 6:
          if (this._isDoorInRange(t, pl) && (t.c[2] !== 0 || t.c[4] > this.reputation.level)) {
            this.interactSlots[slot] = t;
          }
          break;
        case 16: {
          const ok = t.c[3] > 0 || ((t.c[2] > 0 || t.id >= 10000) && (t.c[2] > 10000 || t.id < 10000));
          if (ok) {
            const d = fastHypotQ8(pl.xQ8, pl.yQ8, t.xQ8, t.yQ8);
            if (d <= 11520 && (!prev || fastHypotQ8(pl.xQ8, pl.yQ8, prev.xQ8, prev.yQ8) >= d)) {
              this.interactSlots[slot] = t;
            }
          }
          break;
        }
        case 17: {
          const ok = t.c[3] > 0 || ((t.c[2] > 0 || t.id >= 10000) && (t.c[2] > 10000 || t.id < 10000));
          if (ok && fastHypotQ8(pl.xQ8, pl.yQ8, t.xQ8, t.yQ8) <= 11520) {
            this.interactSlots[slot] = t;
          }
          break;
        }
        case 22:
          if (Math.abs(pl.xQ8 - t.xQ8) <= 15360 && Math.abs(pl.yQ8 - t.yQ8) <= 15360) {
            this.interactSlots[slot] = t;
          }
          break;
        case 26:
          if (t.c[7] !== 1 && fastHypotQ8(pl.xQ8, pl.yQ8, t.xQ8, t.yQ8) <= 11520) {
            this.interactSlots[slot] = t;
          }
          break;
        case 55:
          if (t.c[0] !== 0) {
            const zx = roundQ8(t.xQ8), zy = roundQ8(t.yQ8);
            const px = roundQ8(pl.xQ8), py = roundQ8(pl.yQ8);
            if (py >= zy && py < zy + t.c[4] && px >= zx && px < zx + t.c[3]) {
              this.interactSlots[slot] = t;
            }
          }
          break;
        case 56:
          if (t.c[3] !== -1 &&
              t.xQ8 - pl.xQ8 <= 10240 && pl.xQ8 - (t.xQ8 + (t.c[1] << 8)) <= 10240 &&
              t.yQ8 - pl.yQ8 <= 15360 && pl.yQ8 - (t.yQ8 + (t.c[2] << 8)) <= 15360) {
            this.interactSlots[slot] = t;
          }
          break;
        default:
          break;
      }
      if (this.interactMaxSlot < slot) this.interactMaxSlot = slot;
    }

    this.speedPct = 110;
    let moveMask = this.inputDirMask & DIR_ALL_MASK;
    if ((moveMask & this.facingMask) !== 0) moveMask &= this.facingMask;
    else if ((moveMask & DIR_UP) !== 0) moveMask = DIR_UP;
    else if ((moveMask & DIR_DOWN) !== 0) moveMask = DIR_DOWN;
    else if ((moveMask & DIR_LEFT) !== 0) moveMask = DIR_LEFT;
    else if ((moveMask & DIR_RIGHT) !== 0) moveMask = DIR_RIGHT;

    const shouldSprint = () => {
      if (this.sprintToggle) return true;
      if (moveMask !== 0) {
        this.runHoldMs += dtMs;
        if (this.runHoldMs > 1000) {
          this.runHoldMs = 0;
          return true;
        }
      } else {
        this.runHoldMs = 0;
      }
      return false;
    };

    switch (this.fsmState) {
      case 0:
        if (moveMask !== 0) {
          if ((this.facingMask & moveMask) === 0) this.facingMask = moveMask;
          this.setPlayerState(shouldSprint() ? 2 : 1, dtMs);
        } else {
          this.runHoldMs = 0;
          return;
        }
        break;
      case 1:
        if (moveMask !== 0 && !this.checkPlayerCollision(this.facingMask, true, true, dtMs, gc)) {
          if ((this.facingMask & moveMask) === 0) {
            this.facingMask = moveMask;
            this.walkHoldMs = 0;
          } else {
            this.walkHoldMs += dtMs;
          }
          this.setPlayerState(shouldSprint() ? 2 : 1, dtMs);
        } else {
          this.walkHoldMs = 0;
          this.runHoldMs = 0;
          this.slidePrefDir = 0;
          this.setPlayerState(0, dtMs);
        }
        break;
      case 2:
        if (this.checkPlayerCollision(this.facingMask, true, true, dtMs, gc) && !this.blockedSliding) {
          this.setPlayerState(4, dtMs);
        } else if ((moveMask & this.facingMask) !== 0) {
          this.setPlayerState(2, dtMs);
        } else {
          this.slidePrefDir = 0;
          this.setPlayerState(3, dtMs);
          this.slideRetryMs = 0;
        }
        break;
      case 3:
        this.walkHoldMs = 0;
        if ((this.facingMask & moveMask) !== 0) {
          if (this.slideRetryMs > 150) {
            this.setPlayerState(2, dtMs);
            this.slideRetryMs = 0;
            break;
          }
          this.slideRetryMs += dtMs;
        } else if (moveMask !== 0 && (this.facingMask & this.prevMoveMask) !== 0) {
          if (((moveMask | this.facingMask) ^ DIR_VERT_MASK) !== 0 &&
              ((moveMask | this.facingMask) ^ DIR_HORIZ_MASK) !== 0) {
            this.facingMask = moveMask;
            break;
          }
        }
        this.setPlayerState(3, dtMs);
        if (this.speed === 0) this.setPlayerState(0, dtMs);
        break;
      case 4:
        if (pl.bodyFinished || pl.bodyAnim < 12 || pl.bodyAnim > 15) this.setPlayerState(0, dtMs);
        else this.setPlayerState(4, dtMs);
        break;
      case 6: {
        const px = this.getPlayerTileX(), py = this.getPlayerTileY();
        const tx = Math.trunc(pl.c[5] / 16), ty = Math.trunc(pl.c[6] / 16);
        if (px === tx && py === ty) {
          this.setPlayerState(0, dtMs);
          this.cutsceneArrived = true;
          return;
        }
        const stepPx = floorDivPow2(75 * Math.min(75, dtMs), 10);
        if (px !== tx) {
          pl.xQ8 += (tx < px ? -stepPx : stepPx) << 8;
          this.facingMask = tx < px ? DIR_LEFT : DIR_RIGHT;
        } else {
          pl.yQ8 += (ty < py ? -stepPx : stepPx) << 8;
          this.facingMask = ty < py ? DIR_UP : DIR_DOWN;
        }
        this._updatePlayerAnim(pl);
        return;
      }
      default:
        break;
    }

    const mv = this.fsmState === 4 ? -this.speed : this.speed;
    this.movePlayer(this.facingMask, mv, dtMs, gc);
  }

  setPlayerState(next, dtMs) {
    if (this.fsmState !== next || (this.prevMoveMask & this.facingMask) === 0) {
      this.fsmState = next;
      if (next !== 3) this.prevMoveMask = this.facingMask;
      if (this.player) this._updatePlayerAnim(this.player);
    }
    const stepDt = Math.min(75, dtMs);
    if (next === 0 || next === 6) {
      this.walkHoldMs = 0; this.speed = 0;
    } else if (next === 1) {
      this.speed = Math.min(32, this.speed + Math.trunc(((stepDt * 3) << 8) / 4900));
    } else if (next === 2) {
      this.walkHoldMs = 0;
      this.speed = Math.min(51, this.speed + Math.trunc(((stepDt * 5) << 8) / 4900));
    } else if (next === 3 || next === 4) {
      this.walkHoldMs = 0;
      this.speed = Math.max(0, this.speed - Math.trunc(((stepDt * 3) << 8) / 4900));
    }
  }

  _updatePlayerAnim(pl) {
    let anim = 0;
    let loops = -1;
    if (this.fsmState !== 3) this.prevMoveMask = this.facingMask;
    if (this.facingMask === DIR_UP) anim = 0;
    else if (this.facingMask === DIR_DOWN) anim = 1;
    else if (this.facingMask === DIR_LEFT) anim = 2;
    else if (this.facingMask === DIR_RIGHT) anim = 3;

    if (this.fsmState === 1 || this.fsmState === 6) anim += 4;
    else if (this.fsmState === 2) anim += 8;
    else if (this.fsmState === 3) anim += 16;
    else if (this.fsmState === 4) { anim += 12; loops = 1; }

    if (anim !== pl.bodyAnim) {
      pl.bodyAnim = anim;
      pl.bodyLoops = loops;
      pl.bodyFrame = 0;
      pl.bodyTimerMs = 0;
      pl.bodyFinished = false;
    }
  }

  movePlayer(dirMask, speedVal, dtMs, gc) {
    const pl = this.player;
    if (!pl) return false;
    const stepDt = Math.min(75, dtMs);
    let spd = speedVal;
    if (this.fsmState === 3 && (this.facingMask & this.prevMoveMask) === 0) spd >>= 1;
    this.diagonalActive = false;
    let rem = Math.trunc((spd * stepDt * this.speedPct) / 100);
    const inp = gc?.input || {};
    let firstSub = true;

    while (rem > 0) {
      const sub = rem > 2048 ? 2048 : rem;
      const diag = Math.trunc((sub * 71) / 100);
      const saveX = pl.xQ8;
      const saveY = pl.yQ8;

      if (dirMask === DIR_UP) {
        if (inp.left) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), gc)) pl.yQ8 -= diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 -= diag;
        } else if (inp.right) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), gc)) pl.yQ8 -= diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 += diag;
        } else {
          pl.yQ8 -= sub;
        }
      } else if (dirMask === DIR_DOWN) {
        if (inp.right) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), gc)) pl.yQ8 += diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 += diag;
        } else if (inp.left) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), gc)) pl.yQ8 += diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 -= diag;
        } else {
          pl.yQ8 += sub;
        }
      } else if (dirMask === DIR_LEFT) {
        if (inp.up) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), gc)) pl.yQ8 -= diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 -= diag;
        } else if (inp.down) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), gc)) pl.yQ8 += diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 -= diag;
        } else {
          pl.xQ8 -= sub;
        }
      } else if (dirMask === DIR_RIGHT) {
        if (inp.up) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 - (diag + (PLAYER_HALF_RADIUS << 8))) / 16), gc)) pl.yQ8 -= diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 += diag;
        } else if (inp.down) {
          this.diagonalActive = true;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8) / 16), Math.trunc(roundQ8(pl.yQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), gc)) pl.yQ8 += diag;
          if (!this._isSolidTile(Math.trunc(roundQ8(pl.xQ8 + diag + (PLAYER_HALF_RADIUS << 8)) / 16), Math.trunc(roundQ8(pl.yQ8) / 16), gc)) pl.xQ8 += diag;
        } else {
          pl.xQ8 += sub;
        }
      }

      if (this.checkPlayerCollision(dirMask, false, firstSub, dtMs, gc)) {
        // Restore cleanly so player never clips into solid tiles
        pl.xQ8 = saveX;
        pl.yQ8 = saveY;
        this.hitWall = true;
        return false;
      }
      firstSub = false;
      rem -= sub;
    }
    return true;
  }

  checkPlayerCollision(dirMask, includeSpeed, allowNudge, dtMs, gc) {
    const pl = this.player;
    if (!pl) return false;
    const radius = this.fsmState === 4 ? -PLAYER_HALF_RADIUS : PLAYER_HALF_RADIUS;
    let px = roundQ8(pl.xQ8);
    let py = roundQ8(pl.yQ8);
    let halfW = 0;
    let probe = radius;
    if (allowNudge) this.blockedSliding = false;
    if (includeSpeed) probe = radius + roundQ8(this.speed * Math.min(75, dtMs));

    const mapW = this._mapWidthTiles(gc);
    const mapH = this._mapHeightTiles(gc);
    const solid = (tx, ty) => this._isSolidTile(tx, ty, gc);

    if ((dirMask & DIR_VERT_MASK) !== 0) {
      halfW = PLAYER_HALF_RADIUS - roundQ8(NUDGE_STEP_Q8);
      py += (dirMask & DIR_UP) !== 0 ? -probe : probe - 1;
      if (allowNudge && !this.diagonalActive) {
        if (solid(Math.trunc((px - PLAYER_HALF_RADIUS) / 16), Math.trunc(py / 16)) &&
            !solid(Math.trunc((px + PLAYER_HALF_RADIUS) / 16), Math.trunc(py / 16))) {
          pl.xQ8 += NUDGE_STEP_Q8;
          px = roundQ8(pl.xQ8);
          this.blockedSliding = true;
        } else if (solid(Math.trunc((px + PLAYER_HALF_RADIUS) / 16), Math.trunc(py / 16)) &&
                   !solid(Math.trunc((px - PLAYER_HALF_RADIUS) / 16), Math.trunc(py / 16))) {
          pl.xQ8 -= NUDGE_STEP_Q8;
          px = roundQ8(pl.xQ8);
          this.blockedSliding = true;
        }
      }
      return solid(Math.trunc(px / 16), Math.trunc(py / 16)) ||
             solid(Math.trunc((px + halfW) / 16), Math.trunc(py / 16)) ||
             solid(Math.trunc((px - halfW) / 16), Math.trunc(py / 16));
    }

    if ((dirMask & DIR_HORIZ_MASK) !== 0) {
      px += (dirMask & DIR_RIGHT) !== 0 ? probe - 1 : -probe;
      if (allowNudge && !this.diagonalActive) {
        if (solid(Math.trunc(px / 16), Math.trunc((py - PLAYER_HALF_RADIUS) / 16)) &&
            !solid(Math.trunc(px / 16), Math.trunc((py + PLAYER_HALF_RADIUS) / 16))) {
          pl.yQ8 += NUDGE_STEP_Q8;
          py = roundQ8(pl.yQ8);
          this.blockedSliding = true;
        } else if (solid(Math.trunc(px / 16), Math.trunc((py + PLAYER_HALF_RADIUS) / 16)) &&
                   !solid(Math.trunc(px / 16), Math.trunc((py - PLAYER_HALF_RADIUS) / 16))) {
          pl.yQ8 -= NUDGE_STEP_Q8;
          py = roundQ8(pl.yQ8);
          this.blockedSliding = true;
        }
      }
      void mapW; void mapH;
      return solid(Math.trunc(px / 16), Math.trunc(py / 16)) ||
             solid(Math.trunc(px / 16), Math.trunc((py - PLAYER_HALF_RADIUS) / 16));
    }
    return false;
  }

  tryInteract(gc) {
    if (!this.player) return false;
    // Highest priority interact slot wins (c.java:1491-1581: 0..7)
    for (let slot = INTERACT_SLOT_CAP - 1; slot >= 0; slot--) {
      const target = this.interactSlots[slot];
      if (!target) continue;
      if (this._interactWith(target, gc)) return true;
    }
    return false;
  }

  _interactWith(target, gc) {
    if (!this.player || !target) return false;
    this.faceEntityToward(this.player, target);
    const nar = gc?.narrative;

    if (target.type === 4) {
      this.activeNpcId = target.id;
      target.c[13] = 1;
      this.faceNpcFromPlayerDir(target);
      // Custom Chinese teacher (Lớp Tiếng Trung, Toà Ngoại Ngữ 2F): opens the lesson event.
      if (target.customChineseTeacher) {
        if (gc?.chineseClass?.start?.(gc)) {
          gc.showToast?.("Cô Lan: Chào em! Vào học Tiếng Trung nhé — 你好!", 2200);
          return true;
        }
        gc?.showToast?.("Cô Lan đang bận — hãy quay lại sau nhé!", 1800);
        gc?.audio?.play(11, false);
        return true;
      }
      let scriptId = target.c[6] > 0 ? target.c[6] : target.c[5];
      if (target.c[18] === 1 && target.c[7] > 0) scriptId = target.c[7];
      if (nar && typeof nar.triggerScript === "function" && scriptId > 0) {
        nar.triggerScript(scriptId, target.id);
      } else if (gc?.showToast) {
        const nameIdx = Math.max(0, Math.min(12, target.portraitIdx >= 13 ? 12 : target.portraitIdx));
        gc.showToast(563 + nameIdx, 2000);
      }
      gc?.audio?.play(11, false);
      return true;
    }
    if (target.type === 6) {
      if (nar && typeof nar.triggerScript === "function" && target.c[3] > 0) {
        nar.triggerScript(target.c[3], this.player.id);
      }
      return true;
    }
    if (target.type === 16 || target.type === 17) {
      const sid = target.c[2] > 0 ? target.c[2] : target.c[3];
      if (nar && typeof nar.triggerScript === "function" && sid > 0) {
        nar.triggerScript(sid, this.player.id);
      }
      return true;
    }
    if (target.type === 26) {
      this.collectEntity(target, gc);
      return true;
    }
    if (target.type === 55) {
      this.useBackpackItem(-1, gc);
      return true;
    }
    return false;
  }

  collectEntity(ent, gc) {
    if (!ent || !gc?.save) return;
    let grp = 0, idx = 0;
    if (ent.type === 4) {
      grp = 4; idx = ent.c[25];
    } else {
      gc.audio?.play(9, false);
      grp = ent.c[0]; idx = ent.c[1];
      if (this.collectibleCaps[grp]?.[8] === 1) {
        ent.bodyAnim = ent.c[3];
        ent.c[7] = 1;
      } else {
        ent.hidden = true;
      }
    }
    if (grp >= 0 && grp < 6 && idx >= 0 && idx < 32) {
      gc.save.collectibles[grp] |= (1 << idx);
    }
    if (ent.type === 26 && ent.c[6] > 0 && gc.narrative?.triggerScript) {
      gc.narrative.triggerScript(ent.c[6], ent.id);
    }
    this.reputation.addXp(25);
    gc.saveGame?.(true);
  }

  useBackpackItem(itemId, gc) {
    const zone = this.interactSlots[0];
    if (zone && zone.type === 55) {
      const expected = zone.c[1];
      if (zone.c[5] > 0 && expected > 0 && expected !== itemId) {
        gc?.narrative?.triggerScript?.(zone.c[5], -1);
        return;
      }
      if (zone.c[2] > 0 && expected === itemId) {
        gc?.narrative?.triggerScript?.(zone.c[2], -1);
        return;
      }
    }
    if (itemId === 0 && !(this.chapterP === 16 && this.roomQ === 6)) {
      this.backpack.exitFocus();
      gc?.transitionTo?.(21); // MapOverlay
      return;
    }
    if (itemId === 2) {
      const npc = this.interactSlots[3];
      if (npc && this.player) {
        this.setNpcAiState(npc, 6);
        this.setPlayerState(0, 0);
        this.player.bodyAnim = (this.facingMask !== DIR_UP && this.facingMask !== DIR_LEFT) ? 92 : 91;
        this.player.bodyLoops = 1;
        this.player.bodyFrame = 0;
        this.player.bodyFinished = false;
        this.particles.spawn(14, 1, this.player.screenX, this.player.screenY - 36, 0, -40, 800, 0);
      }
      return;
    }
    if (itemId === 4) {
      this._manualSprintItem = !this._manualSprintItem;
      this.sprintToggle = this._manualSprintItem;
      this.disguiseToggle = false;
      this.backpack.exitFocus(); // c.java:4064 f.r = false
      this.setPlayerState(0, 0);
      return;
    }
    if (itemId === 5) {
      this.disguiseToggle = !this.disguiseToggle;
      this.sprintToggle = false;
      this.backpack.exitFocus(); // c.java:4071 f.r = false
      this.setPlayerState(0, 0);
      return;
    }
    // Item feedback string
    const grp = Math.trunc(itemId / 100);
    const mod = itemId % 100;
    const bases = [785, 803, 815, 821, 833, 845, 863];
    if (grp >= 0 && grp < bases.length && gc?.showToast) {
      gc.showToast(bases[grp] + mod * 3, 2200);
    }
  }

  _updateTrigger(t, dtMs, gc) {
    if (!t || !this.player) return;
    if (t.type === 53 || t.type === 56) {
      if (t.c[0] !== 1) return;
      const w = t.c[1], h = t.c[2];
      const armed = t.type === 56 ? t.c[9] : t.c[4];
      const px = this.getPlayerPxX(), py = this.getPlayerPxY();
      const tx = roundQ8(t.xQ8), ty = roundQ8(t.yQ8);
      const inside = py >= ty && py < ty + h && px >= tx && px < tx + w;
      if (armed === 1 && inside) {
        if (t.type === 56) {
          const dstQ = t.c[3] === -1 ? this.roomQ : t.c[3];
          // Same-room door: f.b(Q, x, y, -1, 0, 0) with Q == var0 only teleports (f.java:17059-17062, 9316-9338; c.java:5045, 5057)
          if (dstQ === this.roomQ) {
            this.teleportEntity(this.player.id, t.c[4], t.c[5]);
            t.c[9] = 0;
          } else {
            gc?.loadChapterRoom?.(this.chapterP, dstQ, { spawnX: t.c[4], spawnY: t.c[5] });
          }
          this.hitWall = true;
          return;
        }
        if (t.c[3] >= 0 && gc?.narrative?.triggerScript) {
          gc.narrative.triggerScript(t.c[3], t.id);
        }
      }
      if (t.type === 56) t.c[9] = inside ? 0 : 1;
      else t.c[4] = inside ? 0 : 1;
    } else if (t.type === 54 && t.c[0] === 1 && t.c[4] >= 0) {
      t.c[4] -= dtMs;
      if (t.c[4] <= 0) {
        t.c[4] = -1;
        t.c[0] = 0;
        if (t.c[2] >= 0 && gc?.narrative?.triggerScript) {
          gc.narrative.triggerScript(t.c[2], t.id);
        }
      }
    }
  }

  _updateQuestArrow(e, dtMs, gc, sub) {
    if (sub !== 0 || !this.player) {
      e.hidden = true;
      return;
    }
    const qSlot = gc?.narrative?.script?.primaryQuestSlot ?? gc?.save?.activeQuestSlot ?? -1;
    const qArr = gc?.save?.quests?.[qSlot];
    if (qSlot < 0 || !qArr || qArr[5] === 1) {
      e.hidden = true;
      return;
    }
    e.hidden = false;
    // Find active quest coordinate target
    for (let i = 0; i < 5; i++) {
      const flagIdx = i === 0 ? 2 : 6 + 3 * (i - 1);
      if (qArr[flagIdx] >= 0) {
        e.xQ8 = (qArr[18 + (i << 1)] || 0) << 8;
        e.yQ8 = (qArr[19 + (i << 1)] || 0) << 8;
        break;
      }
    }
    e.screenX = roundQ8(e.xQ8) - this.camera.camX;
    e.screenY = roundQ8(e.yQ8) - this.camera.camY;

    if (Math.abs(e.screenX - this.player.screenX) < 40 && Math.abs(e.screenY - this.player.screenY) < 40) {
      if (this.questArrowFadingIn) {
        this.questArrowAlphaMs -= dtMs;
        if (this.questArrowAlphaMs < 0) { this.questArrowAlphaMs = 0; this.questArrowFadingIn = false; }
      } else {
        this.questArrowAlphaMs += dtMs;
        if (this.questArrowAlphaMs > 150) { this.questArrowAlphaMs = 150; this.questArrowFadingIn = true; }
      }
    } else {
      this.questArrowAlphaMs = 150;
      this.questArrowFadingIn = true;
    }

    if (this._isOnScreen(e)) {
      e.bodyAnim = 28;
    } else {
      if (e.screenX > 10 && e.screenX < 390) e.bodyAnim = e.screenY < this.player.screenY ? 29 : 33;
      else if (e.screenY > 40 && e.screenY < 220) e.bodyAnim = e.screenX > this.player.screenX ? 31 : 35;
      else if (e.screenX > this.player.screenX) e.bodyAnim = e.screenY < this.player.screenY ? 30 : 32;
      else e.bodyAnim = e.screenY < this.player.screenY ? 36 : 34;
      e.screenX = Math.max(10, Math.min(390, e.screenX));
      e.screenY = Math.max(40, Math.min(220, e.screenY));
      if (e.screenX < 53 && e.screenY > 188) e.screenY = 188;
    }
  }

  armTrigger(e) {
    if (!e) return;
    if (e.type === 53) e.c[4] = 1;
    else if (e.type === 54) e.c[4] = -1;
    else if (e.type === 56) e.c[9] = 1;
  }

  setNpcAiState(npc, newState) {
    if (!npc || npc.c.length < 27 || npc.c[9] === newState) return;
    if (newState === 0 || newState === 5) {
      npc.bodyAnim = npc.c[12]; npc.bodyLoops = -1; npc.bodyFrame = 0; npc.bodyTimerMs = 0; npc.bodyFinished = false;
    } else if (newState === 3) {
      const wp = this.findById(npc.c[15]);
      if (wp) {
        npc.c[16] = wp.c[3 + 4 * npc.c[14]];
        npc.bodyAnim = wp.c[2 + 4 * npc.c[14]];
        npc.bodyLoops = -1; npc.bodyFrame = 0; npc.bodyTimerMs = 0; npc.bodyFinished = false;
      }
    } else if (newState === 4) {
      for (let i = 0; i < POI_LOCK_CAP; i++) {
        if (this.poiLocks[i] === -1) { this.poiLocks[i] = npc.c[15]; break; }
      }
      npc.bodyAnim = npc.c[12]; npc.bodyLoops = -1;
    } else if (newState === 6) {
      npc.bodyAnim = 0; npc.bodyLoops = 5; npc.bodyFrame = 0; npc.bodyTimerMs = 0; npc.bodyFinished = false;
    }
    npc.c[26] = npc.c[9];
    npc.c[9] = newState;
  }

  faceEntityToward(actor, target) {
    if (actor.yQ8 > target.yQ8) this.facingMask = DIR_UP;
    else if (actor.xQ8 > target.xQ8) this.facingMask = DIR_LEFT;
    else if (actor.yQ8 < target.yQ8) this.facingMask = DIR_DOWN;
    else if (actor.xQ8 < target.xQ8) this.facingMask = DIR_RIGHT;
    if (actor === this.player) this._updatePlayerAnim(actor);
  }

  faceNpcFromPlayerDir(npc) {
    let anim = 0;
    if (this.facingMask === DIR_UP) anim = 1;
    else if (this.facingMask === DIR_DOWN) anim = 0;
    else if (this.facingMask === DIR_LEFT) anim = 3;
    else if (this.facingMask === DIR_RIGHT) anim = 2;
    npc.bodyAnim = anim;
    npc.bodyLoops = -1;
    npc.bodyFrame = 0;
    npc.bodyTimerMs = 0;
    npc.bodyFinished = false;
  }

  _isDoorInRange(door, pl) {
    if (Math.abs(door.xQ8 - pl.xQ8) > 7680) return false;
    return door.yQ8 > pl.yQ8 ? door.yQ8 - pl.yQ8 <= 10240 : pl.yQ8 - door.yQ8 <= 11520;
  }

  _isPoiLocked(poiId) {
    if (poiId === -1) return false;
    for (let i = 0; i < POI_LOCK_CAP; i++) if (this.poiLocks[i] === poiId) return true;
    return false;
  }

  _isOnScreen(e) {
    if (e.type === 10 || e.type === 56 || e.type === 27 || e.type === 102) return true;
    return e.screenY + 165 >= 0 && e.screenY - 165 <= SRC_HEIGHT &&
           e.screenX + 165 >= 0 && e.screenX - 165 <= SRC_WIDTH;
  }

  updateAllScreenPos() {
    const cx = this.camera.camX;
    const cy = this.camera.camY;
    for (let b = 0; b < LAYER_COUNT; b++) {
      const list = this.buckets[b];
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.type === 18) continue;
        if (e.type === 27 || e.type === 100 || e.type === 101 || e.type === 102) {
          e.screenX = roundQ8(e.xQ8);
          e.screenY = roundQ8(e.yQ8);
        } else if (e.type === 201) {
          e.screenX = roundQ8(e.c[0]) - cx;
          e.screenY = roundQ8(e.c[1]) - cy;
        } else {
          e.screenX = roundQ8(e.xQ8) - cx;
          e.screenY = roundQ8(e.yQ8) - cy;
        }
      }
    }
  }

  // ScriptVm host helpers
  setEntityAnim(id, anim, loops = -1) {
    const e = this.findById(id);
    if (!e) return;
    e.bodyAnim = anim; e.bodyLoops = loops; e.bodyFrame = 0; e.bodyTimerMs = 0; e.bodyFinished = false;
  }

  teleportEntity(id, pxX, pxY) {
    const e = this.findById(id);
    if (!e) return;
    e.xQ8 = pxX << 8; e.yQ8 = pxY << 8;
    e.prevXQ8 = e.xQ8; e.prevYQ8 = e.yQ8;
    e.flags |= ENT_FLAG_NEEDS_SORT;
  }

  setEntityHidden(id, hidden) {
    const e = this.findById(id);
    if (e) e.hidden = !!hidden;
  }

  walkNpcTo(id, dstX, dstY, run = false) {
    const e = this.findById(id);
    if (!e || e.c.length < 12) return;
    e.c[10] = dstX; e.c[11] = dstY;
    this.setNpcAiState(e, run ? 2 : 1);
  }

  walkEntityTo(id, tx, ty, mode = 0) {
    if (id === -2 || id === this.player?.id) {
      this.playerWalk = { x: tx | 0, y: ty | 0, run: mode === 1 };
      if (this.player) this.player.moving = true;
      return;
    }
    this.walkNpcTo(id, tx | 0, ty | 0, mode === 1);
  }

  npcWalkToObj(npcId, objId) {
    const npc = this.findById(npcId);
    const obj = this.findById(objId);
    if (!npc || !obj || npc.c.length < 16) return;
    npc.c[15] = objId;
    npc.c[14] = 0;
    npc.c[10] = obj.xQ8 >> 8;
    npc.c[11] = obj.yQ8 >> 8;
    this.setNpcAiState(npc, 1);
  }

  setNpcFlag134(npcId) {
    const e = this.findById(npcId);
    if (e && e.c) e.c[16] = 1;
  }

  setPropOcclusion(propId, mode) {
    const e = this.findById(propId);
    if (!e || !e.c) return;
    e.c[6] = mode === 0 ? 1 : 0;
    e.hidden = mode !== 0;
  }

  _tickPlayerWalk(dtMs) {
    const pl = this.player;
    const tgt = this.playerWalk;
    if (!pl || !tgt) return;
    const px = pl.xQ8 >> 8;
    const py = pl.yQ8 >> 8;
    const dx = tgt.x - px;
    const dy = tgt.y - py;
    if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) {
      pl.xQ8 = tgt.x << 8;
      pl.yQ8 = tgt.y << 8;
      pl.moving = false;
      this.playerWalk = null;
      return;
    }
    const step = Math.max(1, Math.trunc(((tgt.run ? 150 : 75) * dtMs) / 1024));
    const dist = Math.max(1, Math.hypot(dx, dy));
    pl.xQ8 += Math.round((dx / dist) * step) << 8;
    pl.yQ8 += Math.round((dy / dist) * step) << 8;
    pl.moving = true;
  }

  // -------------------------------------------------------------------------
  // Exact 1:1 Rendering (base tiles -> Y-sorted chars/props w/ overlay p=10 -> fog -> arrows -> particles)
  // -------------------------------------------------------------------------
  render(ctx, gc) {
    ctx.imageSmoothingEnabled = false;
    const camX = this.camera.camX;
    const camY = this.camera.camY;

    // Layer 0: Base Tilemap (original ARGB1555 colors!)
    if (gc?.tilemap && typeof gc.tilemap.drawBase === "function") {
      gc.tilemap.drawBase(ctx, camX, camY);
    } else {
      ctx.fillStyle = "#1a2030";
      ctx.fillRect(0, 0, SRC_WIDTH, SRC_HEIGHT);
    }

    // Entities bucket 0 (bg effects/rain)
    this._renderBucket(ctx, gc, 0);

    // Custom Chinese classroom floor/desks must be under actors (room 2 only).
    if (this.roomQ === 2) this._renderChineseContent(ctx, gc, true);

    // Overlay p=10 is y-sorted with props (c.java:681-690, 2021-2036). Trees with
    // larger y draw after the overlay; do not blit the whole overlay over c[6]==0.
    this._renderBucket(ctx, gc, 1);

    // Inactive p=52 room fog rectangles (c.java:700-725)
    if (this.player) {
      this.camera.drawFogRects(ctx, this.player.xQ8, this.player.yQ8, this.getCameraZones());
    }

    // Buckets 2..4 (quest arrow, ambient overlays)
    this._renderBucket(ctx, gc, 2);
    this._renderBucket(ctx, gc, 3);
    this._renderBucket(ctx, gc, 4);

    // World particles (f.ad())
    this.particles.render(ctx, gc, gc?.state?.subState === 6);

    // Custom FL building and gate guard on campus drawn after actors.
    if (this.roomQ === 5) {
      this._renderChineseContent(ctx, gc, false);
      const guardX = CAMPUS_GATE_GUARD.x - this.camera.camX;
      const guardY = CAMPUS_GATE_GUARD.y - this.camera.camY;
      const guard = gc?.sprites?.gateGuard;
      if (guard?.complete && guard.naturalWidth === CAMPUS_GUARD_IMAGE_SIZE.w && guard.naturalHeight === CAMPUS_GUARD_IMAGE_SIZE.h &&
          guardX + CAMPUS_GUARD_IMAGE_SIZE.w > 0 && guardX < SRC_WIDTH &&
          guardY + CAMPUS_GUARD_IMAGE_SIZE.h > 0 && guardY < SRC_HEIGHT) {
        this._guardImageLoaded = true;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(guard, guardX, guardY, CAMPUS_GUARD_IMAGE_SIZE.w, CAMPUS_GUARD_IMAGE_SIZE.h);
      }
    }
  }

  _renderChineseContent(ctx, gc, classroomOnly = false) {
    const camX = this.camera.camX;
    const camY = this.camera.camY;
    ctx.save();
    ctx.textBaseline = "alphabetic";
    if (!classroomOnly && this.roomQ === 5) {
      const b = FL_BUILDING_TILES;
      const x = b.x0 * 16 - camX;
      const y = b.y0 * 16 - camY;
      const w = (b.x1 - b.x0 + 1) * 16;
      const h = (b.y1 - b.y0 + 1) * 16;
      if (x + w > 0 && x < SRC_WIDTH && y + h > 0 && y < SRC_HEIGHT) {
        // Two floors + roof over the lawn footprint.
        ctx.fillStyle = "#8a4a3a";
        ctx.fillRect(x, y, w, 26);
        ctx.fillStyle = "#782e32";
        ctx.fillRect(x - 4, y - 8, w + 8, 12);
        for (let rx = x - 4; rx < x + w + 6; rx += 16) {
          ctx.fillStyle = "#93262e";
          ctx.fillRect(rx, y - 12, 12, 8);
        }
        ctx.fillStyle = "#e8d9b0";
        ctx.fillRect(x, y + 58, w, h - 58);
        ctx.fillStyle = "#d9c48f";
        ctx.fillRect(x, y + 96, w, 6);
        // Windows (2 floors)
        ctx.fillStyle = "#9fd4e8";
        for (let wyRow = 0; wyRow < 2; wyRow++) {
          const wy = y + 30 + wyRow * 62;
          for (let wx = x + 14; wx < x + w - 26; wx += 34) {
            if (wyRow === 1 && wx > x + w / 2 - 30 && wx < x + w / 2 + 30) continue;
            ctx.fillRect(wx, wy, 20, 24);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(wx, wy, 20, 3);
            ctx.fillStyle = "#9fd4e8";
          }
        }
        // Sign band between floors
        ctx.fillStyle = "#b03a2e";
        ctx.fillRect(x + w / 2 - 104, y + 52, 208, 22);
        ctx.strokeStyle = "#f4e3b2";
        ctx.strokeRect(x + w / 2 - 104, y + 52, 208, 22);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("TOÀ NGOẠI NGỮ", x + w / 2 - 34, y + 67);
        ctx.font = "bold 13px sans-serif";
        ctx.fillText("外语楼", x + w / 2 + 66, y + 68);
        // Entrance door on the south wall (matches warp trigger + collision gap)
        const dx = b.doorTx * 16 - camX;
        const dy = b.doorTy * 16 - camY;
        ctx.fillStyle = "#4a2c1a";
        ctx.fillRect(dx, dy - 26, 32, 42);
        ctx.fillStyle = "#6b4226";
        ctx.fillRect(dx + 3, dy - 23, 26, 39);
        ctx.fillStyle = "#5aa469";
        ctx.fillRect(dx - 10, dy + 8, 14, 10);
        ctx.fillRect(dx + 28, dy + 8, 14, 10);
        ctx.font = "9px sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.fillText("Lớp Tiếng Trung ↑ Tầng 2", x + w / 2, y + h + 12);
        // Wayfinding signs so players coming from north/east find the SOUTH door:
        // the entrance is on the bottom wall of the building, not the roof side.
        const sign = (sx, sy, label, arrow) => {
          ctx.fillStyle = "#6b4226";
          ctx.fillRect(sx - 3, sy - 4, 6, 24);
          ctx.fillStyle = "#8a5a2b";
          ctx.fillRect(sx - 62, sy - 26, 124, 22);
          ctx.strokeStyle = "#f4e3b2";
          ctx.strokeRect(sx - 62, sy - 26, 124, 22);
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 10px sans-serif";
          ctx.fillText(label, sx, sy - 11);
          ctx.font = "bold 12px sans-serif";
          ctx.fillText(arrow, sx, sy + 26);
        };
        // East approach: go south past the east wall, then west along the south wall.
        sign(b.x1 * 16 + 52 - camX, b.y1 * 16 - 44 - camY, "TOÀ NGOẠI NGỮ", "↓");
        // West approach: go east along the south wall to the door.
        sign(b.x0 * 16 - 8 - camX, b.y1 * 16 + 34 - camY, "LỐI VÀO →", "→");
        // Pulsing marker directly above the entrance door (door centre x, south wall).
        const bob = Math.sin((gc?.nowMs ?? performance.now()) / 280) * 3;
        const mx = dx + 16;
        const my = dy - 44 + bob;
        ctx.fillStyle = "#ffd23f";
        ctx.beginPath();
        ctx.moveTo(mx - 11, my);
        ctx.lineTo(mx + 11, my);
        ctx.lineTo(mx, my + 14);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#7a4a00";
        ctx.stroke();
        ctx.textAlign = "left";
      }
      // --- Wayfinding from parking lot (north) to FL building (south-west) ---
      // Route (BFS-verified walkable): parking (NW cars) -> south along west lane
      // (tile x=3) -> east along corridor y=68 -> south through hedge gap (x~69-79)
      // -> west along south lawn (y=85-86) -> north into south door (tile 24-25,83).
      // Signs are drawn wherever the camera is, not only near the building.
      const wsign = (wx, wy, label, arrow) => {
        const sx = wx - camX, sy = wy - camY;
        if (sx < -150 || sx > SRC_WIDTH + 150 || sy < -80 || sy > SRC_HEIGHT + 80) return;
        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = "#6b4226"; ctx.fillRect(sx - 3, sy - 2, 6, 26);
        ctx.fillStyle = "#8a5a2b"; ctx.fillRect(sx - 78, sy - 30, 156, 26);
        ctx.strokeStyle = "#f4e3b2"; ctx.lineWidth = 1; ctx.strokeRect(sx - 78, sy - 30, 156, 26);
        ctx.fillStyle = "#ffffff"; ctx.font = "bold 10px sans-serif";
        ctx.fillText(label, sx, sy - 12);
        ctx.font = "bold 14px sans-serif"; ctx.fillStyle = "#ffd23f";
        const bob2 = Math.sin((gc?.nowMs ?? performance.now()) / 260) * 2;
        ctx.fillText(arrow, sx, sy + 20 + bob2);
        ctx.restore();
      };
      // At the parking lot itself (cars at ~(174,192)px, tile 10,12): head south.
      wsign(10 * 16 + 8, 13 * 16, "TOÀ NGOẠI NGỮ ↓", "↓");
      // Halfway down the west lane (tile 3,40): keep going south.
      wsign(3 * 16 + 8, 40 * 16, "TOÀ NGOẠI NGỮ ↓", "↓");
      // Bottom of west lane / start of east corridor (tile 3,68): turn east.
      wsign(4 * 16 + 8, 68 * 16, "LỐI VÀO →", "→");
      // East corridor mid-point (tile 40,68): keep going east to the hedge gap.
      wsign(40 * 16 + 8, 68 * 16, "LỐI VÀO →", "→");
      // At the hedge gap (tile ~74,68): go south through the opening.
      wsign(74 * 16 + 8, 68 * 16, "XUỐNG ↓", "↓");
      // South lawn east end (tile 69,85): turn west toward the door.
      wsign(69 * 16 + 8, 85 * 16, "← CỬA TÒA", "←");
      // --- Visible sandy path: parking -> west lane -> school gate -> FL door ---
      // Drawn here (after actors) with alpha so the route reads at a glance.
      const pathRect = (tx0, ty0, tx1, ty1) => {
        const px0 = tx0 * 16 - camX, py0 = ty0 * 16 - camY;
        const pw = (tx1 - tx0 + 1) * 16, ph = (ty1 - ty0 + 1) * 16;
        if (px0 + pw < 0 || px0 > SRC_WIDTH || py0 + ph < 0 || py0 > SRC_HEIGHT) return;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = "#d9c48f";
        ctx.fillRect(px0, py0, pw, ph);
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#a8743a";
        ctx.strokeRect(px0 + 0.5, py0 + 0.5, pw - 1, ph - 1);
        ctx.restore();
      };
      pathRect(2, 12, 5, 86);    // west lane through the school gate
      pathRect(2, 84, 27, 86);   // south strip to the FL door
      pathRect(9, 12, 11, 16);   // parking exit among the cars
      // School-gate posts at the fence opening (tiles 2..5, y~70).
      {
        const gx0 = 2 * 16 - camX, gx1 = 6 * 16 - camX, gy = 70 * 16 - camY;
        if (gx1 > 0 && gx0 < SRC_WIDTH && gy > -60 && gy < SRC_HEIGHT + 60) {
          ctx.save();
          ctx.fillStyle = "#7a3b2e";
          ctx.fillRect(gx0 - 6, gy - 6, 10, 30);
          ctx.fillRect(gx1 - 4, gy - 6, 10, 30);
          ctx.fillStyle = "#93262e";
          ctx.fillRect(gx0 - 26, gy - 16, (gx1 - gx0) + 42, 12);
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 9px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("CỔNG TRƯỜNG", (gx0 + gx1) / 2 - 2, gy - 5);
          ctx.restore();
        }
      }
      // Extra signs on the short direct route (gate -> south strip -> door).
      wsign(4 * 16 + 8, 71 * 16, "CỔNG TRƯỜNG ↓", "↓");
      wsign(12 * 16 + 8, 85 * 16, "LỐI VÀO →", "→");
    } else if (classroomOnly && this.roomQ === 2) {
      const c = CN_CLASS_TILES;
      const x = c.x0 * 16 - camX;
      const y = c.y0 * 16 - camY;
      const w = (c.x1 - c.x0 + 1) * 16;
      const h = (c.y1 - c.y0 + 1) * 16;
      if (x + w > 0 && x < SRC_WIDTH && y + h > 0 && y < SRC_HEIGHT) {
        // Warm classroom floor over the NW room.
        ctx.fillStyle = "#c9a06a";
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = "rgba(120,80,40,0.55)";
        for (let lx = x; lx <= x + w; lx += 16) {
          ctx.beginPath(); ctx.moveTo(lx, y); ctx.lineTo(lx, y + h); ctx.stroke();
        }
        // Blackboard with Hanzi at the north wall.
        ctx.fillStyle = "#274434";
        ctx.fillRect(x + 22, y + 6, w - 44, 34);
        ctx.strokeStyle = "#8a5a2b";
        ctx.strokeRect(x + 22, y + 6, w - 44, 34);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 15px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("中文课  ·  汉语", x + w / 2, y + 27);
        // Red banners flanking the board.
        ctx.fillStyle = "#c0392b";
        ctx.fillRect(x + 4, y + 6, 14, 44);
        ctx.fillRect(x + w - 18, y + 6, 14, 44);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px sans-serif";
        ctx.fillText("学", x + 11, y + 26);
        ctx.fillText("习", x + w - 11, y + 26);
        // Desks/chairs matching the solid tiles either side of the aisle.
        for (let ty = c.y0; ty <= c.y1; ty++) {
          for (let tx = c.x0; tx <= c.x1; tx++) {
            const inAisle = tx >= c.aisleX0 && tx <= c.aisleX1 && ty >= c.aisleY0;
            if (inAisle || (tx === c.teacherTx && ty === c.teacherTy)) continue;
            const dxp = tx * 16 - camX;
            const dyp = ty * 16 - camY;
            ctx.fillStyle = "#7a4a22";
            ctx.fillRect(dxp + 1, dyp + 4, 14, 9);
            ctx.fillStyle = "#a8743a";
            ctx.fillRect(dxp + 1, dyp + 4, 14, 3);
            ctx.fillStyle = "#3e5a78";
            ctx.fillRect(dxp + 3, dyp + 13, 10, 3);
          }
        }
        ctx.textAlign = "left";
      }
    }
    ctx.restore();
  }

  // Pass 2 redraw of p=16 c[6]==0 props clipped to earlier occluders (c.java:2117-2145).
  _drawPropCutaway(ctx, e, occluderRects) {
    const spr = this.propSprites[e.spriteIdx];
    if (!spr || !e.c) return;
    const sx = Math.round(e.screenX);
    const sy = Math.round(e.screenY);
    const py = sy - e.c[4];
    const box = frameScreenBox(spr, e.c[0], sx, py, 0);
    if (!box) return;
    box[0]--; // e[0]-- (c.java:2127)
    // c.java:2133 `this.a.a.a(1)` selects module-mapping slot 1 (/8[2s+1]), not colour palette 1.
    const mm = 1;
    for (let k = 0; k < occluderRects.length; k++) {
      const d = occluderRects[k];
      if (!rectsOverlap(d, box)) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(d[0], d[1], d[2] - d[0], d[3] - d[1] + 1);
      ctx.clip();
      drawSpriteFrame(ctx, spr, e.c[0], sx, py, 0, 0, mm);
      ctx.restore();
    }
  }

  _renderBucket(ctx, gc, b, foregroundOnly = null) {
    const list = this.buckets[b];
    const ui9 = gc?.sprites?.ui9 || null;
    // Pass 2 cutaway occluders (c.java d[][], M = 0 at c.java:665)
    const occluderRects = [];
    const pass2 = b === 1;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.hidden || e.type === -1 || !this._isOnScreen(e)) continue;
      const sx = Math.round(e.screenX);
      const sy = Math.round(e.screenY);

      switch (e.type) {
        case 10: {
          // c.java:2021-2036 m() case 10 — campus/garden overlay at this y-sort slot.
          if (gc?.tilemap && typeof gc.tilemap.drawOverlay === "function") {
            gc.tilemap.drawOverlay(ctx, this.camera.camX, this.camera.camY);
          }
          break;
        }
        case 4: { // NPC with exact *_MM outfit + palette + shadow + quest icon
          const spr = this.charSprites[e.spriteIdx];
          if (spr) {
            const mm = remapCharOutfit(e.spriteIdx, e.c[1]);
            const pal = charPaletteForOutfit(e.spriteIdx, mm);
            paintActorOccluded(
              ctx, occluderRects, pass2, spr, e.bodyAnim, e.bodyFrame, sx, sy, pal, mm, 15, false,
              gc?.tilemap, this.camera.camX, this.camera.camY, this.buckets[1],
            );
          }
          if (e.questAnim >= 0 && ui9) {
            drawSpriteAnimFrame(ctx, ui9, e.questAnim, e.questFrame, sx, sy - 75, 0, 0);
          }
          break;
        }
        case 15: { // Player avatar with exact *_MM outfit + sprint/disguise remap + palette
          let arch = e.spriteIdx;
          let mm = remapCharOutfit(arch, e.c[1]);
          if (this.sprintToggle) {
            const start = this.gender === 0 ? 5 : 0;
            for (let k = start; k < start + 5; k++) {
              const from = remapCharOutfit(arch, OUTFIT_REMAP_PAIRS[k][0]);
              const to = remapCharOutfit(arch, OUTFIT_REMAP_PAIRS[k][1]);
              if (from === mm) { mm = to; break; }
            }
          } else if (this.disguiseToggle) {
            arch = 2;
            mm = remapCharOutfit(2, this.gender === 0 ? 26 : 25);
          }
          const spr = this.charSprites[arch];
          if (spr) {
            const pal = charPaletteForOutfit(arch, mm);
            paintActorOccluded(
              ctx, occluderRects, pass2, spr, e.bodyAnim, e.bodyFrame, sx, sy, pal, mm, 21, true,
              gc?.tilemap, this.camera.camX, this.camera.camY, this.buckets[1],
            );
          }
          break;
        }
        case 2: { // Bird
          const spr = this.propSprites[7];
          if (spr) drawSpriteAnimFrame(ctx, spr, e.bodyAnim, e.bodyFrame, sx, sy - roundQ8(e.c[0]), 0, 0);
          break;
        }
        case 6: { // Animated door/locker prop
          const spr = this.propSprites[e.spriteIdx];
          if (spr) drawSpriteAnimFrame(ctx, spr, e.bodyAnim, e.bodyFrame, sx, sy, 0, 0);
          break;
        }
        case 16: { // Static prop (/7[s], frame c[0], /8 mm[0])
          const spr = this.propSprites[e.spriteIdx];
          if (spr) drawSpriteFrame(ctx, spr, e.c[0], sx, sy - e.c[4], 0, 0, 0);
          // p=16 c[6]==1 registers its bbox at (z, A) (c.java:2162)
          if (pass2 && spr && e.c && e.c[6] === 1) pushFrameOccluder(occluderRects, spr, e.c[0], sx, sy, 0);
          if (pass2 && e.c && e.c[6] === 0) this._drawPropCutaway(ctx, e, occluderRects);
          break;
        }
        case 17: { // Animated prop gated by p=52 zone c[1]
          let vis = e.c[1] === 0 || e.c[1] === 10000;
          if (!vis && this.player) {
            const z = this.findById(e.c[1]);
            if (!z || z.type !== 52) vis = true;
            else vis = this.player.xQ8 >= z.xQ8 && this.player.xQ8 <= z.xQ8 + (z.c[0] << 8) &&
                       this.player.yQ8 >= z.yQ8 && this.player.yQ8 <= z.yQ8 + (z.c[1] << 8);
          }
          if (vis) {
            const spr = this.propSprites[e.spriteIdx];
            if (spr) drawSpriteAnimFrame(ctx, spr, e.bodyAnim, e.bodyFrame, sx, sy - e.c[4], 0, 0, 0);
          }
          break;
        }
        case 18: { // Quest arrow
          if (ui9 && e.bodyAnim >= 28) {
            ctx.save();
            ctx.globalAlpha = Math.max(0.25, Math.min(1, this.questArrowAlphaMs / 150));
            drawSpriteAnimFrame(ctx, ui9, e.bodyAnim, e.bodyFrame, sx, sy, 0, 0);
            ctx.restore();
          }
          break;
        }
        case 22: {
          const spr = this.propSprites[e.spriteIdx];
          if (spr) drawSpriteFrame(ctx, spr, e.c[0], sx, sy, 0, 0);
          break;
        }
        case 24:
          if (e.c[0] !== 0) break; // Floor shooting spots (c[0] === 1) are invisible in J2ME (c.java:1750)
        case 25: {
          const spr = this.propSprites[e.spriteIdx];
          if (spr) drawSpriteAnimFrame(ctx, spr, e.bodyAnim, e.bodyFrame, sx, sy, 0, 0);
          break;
        }
        case 26: { // Collectible pickup
          const spr = this.propSprites[e.spriteIdx];
          if (spr) drawSpriteAnimFrame(ctx, spr, e.bodyAnim, e.bodyFrame, sx, sy - e.c[5], 0, 0);
          break;
        }
        case 27: { // Ambient drifting dust speck
          const sz = e.c[0] === 2 ? 4 : e.c[0] === 1 ? 2 : 1;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(sx - (sz >> 1), sy - (sz >> 1), sz, sz);
          break;
        }
        case 51: { // Sparkle marker
          if (e.c[0] === 1 && ui9) drawSpriteAnimFrame(ctx, ui9, e.bodyAnim, e.bodyFrame, sx, sy, 0, 0);
          break;
        }
        case 102: { // Raindrop streak
          ctx.strokeStyle = e.c[0] === 0 ? "#808080" : "#c0c0c0";
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + (e.c[0] === 0 ? 1 : 2), sy + (e.c[0] === 0 ? 6 : 8));
          ctx.stroke();
          break;
        }
        default:
          break;
      }
    }

    // Interaction prompts stay in the final foreground pass so a canopy
    // cannot hide them. NPC type 4 uses a[29] (h wrapping a[36]/touch36)
    // anim 11 at (z, A-73); props 16/17/26 use a[36] frames 33-36
    // (f.java:12102-12108, 12376-12431).
    if (b === 1 && gc?.state?.subState === 0) {
      let target = null;
      for (let slot = INTERACT_SLOT_CAP - 1; slot >= 0; slot--) {
        const candidate = this.interactSlots[slot];
        if (candidate && !candidate.hidden && [4, 16, 17, 26].includes(candidate.type)) {
          target = candidate;
          break;
        }
      }
      const touch36 = gc?.sprites?.touch36;
      if (target && touch36) {
        const sx = Math.round(target.screenX);
        const sy = Math.round(target.screenY);
        const blink = ((gc.state.nowMs || 0) & 256) !== 0;
        if (target.type === 4) {
          if (target.c[9] !== 6) {
            const yOff = (target.bodyAnim === 63 || target.bodyAnim === 64) ? 60 : 73;
            drawSpriteAnimFrame(ctx, touch36, 11, blink ? 1 : 0, sx, sy - yOff, 0, 0);
          }
        } else {
          const spr = this.propSprites[target.spriteIdx];
          let box = null;
          if (target.type === 17) {
            box = animFrameScreenBox(spr, target.bodyAnim, target.bodyFrame, sx, sy, -1);
          } else if (target.type === 16) {
            box = frameScreenBox(spr, target.c[0], sx, sy - target.c[4], -1);
          } else if (target.type === 26) {
            const frame = typeof spr?.getAnimFrame === "function" ? spr.getAnimFrame(target.bodyAnim, target.bodyFrame)?.frameIdx : target.c[0];
            box = frameScreenBox(spr, frame ?? target.c[0], sx, sy - target.c[5], -1);
          }
          if (box) {
            drawSpriteFrame(ctx, touch36, blink ? 35 : 36, sx, box[1], 0, 0);
            drawSpriteFrame(ctx, touch36, blink ? 33 : 34, sx, box[3], 0, 0);
          }
        }
      }
    }
  }
}
