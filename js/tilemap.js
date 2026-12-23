// Exact 1:1 JS port of h.java + f.java:738-743, 2996-3004, 12923-13040 tilemap engine.
// Loads full-color ARGB1555 TILESETS[0..4] directly via BSprite (zero 4bpp loss).

import { LeReader, floorDiv16 } from './pack_loader.js';
import { BSprite } from './bsprite.js';

export const TILE_SIZE = 16;

// Exact room/layer/tileset table matching f.java:738-743 & /EN[2][85..93].
export const ROOM_SPECS = [
  { id: 0, name: 'Global',     baseMap: null,  overlayMap: null,  entityPack: '/44', baseTs: -1, overlayTs: -1, hasOverlay: false },
  { id: 1, name: 'Classrooms', baseMap: '/33', overlayMap: null,  entityPack: '/45', baseTs: 0,  overlayTs: -1, hasOverlay: false },
  { id: 2, name: 'Classrooms', baseMap: '/34', overlayMap: null,  entityPack: '/46', baseTs: 0,  overlayTs: -1, hasOverlay: false },
  { id: 3, name: 'Gym',        baseMap: '/35', overlayMap: null,  entityPack: '/47', baseTs: 4,  overlayTs: -1, hasOverlay: false },
  { id: 4, name: 'Cafeteria',  baseMap: '/36', overlayMap: null,  entityPack: '/48', baseTs: 0,  overlayTs: -1, hasOverlay: false },
  { id: 5, name: 'Campus',     baseMap: '/37', overlayMap: '/38', entityPack: '/49', baseTs: 1,  overlayTs: 3,  hasOverlay: true },
  { id: 6, name: 'Auditorium', baseMap: '/39', overlayMap: null,  entityPack: '/50', baseTs: 0,  overlayTs: -1, hasOverlay: false },
  { id: 7, name: 'Library',    baseMap: '/40', overlayMap: null,  entityPack: '/51', baseTs: 0,  overlayTs: -1, hasOverlay: false },
  { id: 8, name: 'Home',       baseMap: '/41', overlayMap: null,  entityPack: '/52', baseTs: 2,  overlayTs: -1, hasOverlay: false },
  { id: 9, name: 'Garden',     baseMap: '/42', overlayMap: '/43', entityPack: '/53', baseTs: 1,  overlayTs: 3,  hasOverlay: true },
];

export function mapCollisionNibble(nibble) {
  // Exact mapping from f.java:12990-13013.
  switch (nibble & 0x0F) {
    case 4:
    case 5:
      return 8;
    case 8:
      return 9;
    case 12:
    case 13:
      return 1;
    default:
      return 0;
  }
}

export class TilemapEngine {
  constructor(packStore) {
    this.packs = packStore;
    this.tilesets = []; // BSprite[0..4]
    this.mapCache = new Map();
    this.roomQ = 0;
    this.activeVariant = 0;
    this.hasOverlay = false;
    this.baseLayer = null;
    this.overlayLayer = null;
    this.baseTs = null;
    this.overlayTs = null;
    this.coll = null;     // Uint8Array (bits: 1=map solid, 2=dynamic NPC solid)
    this.overhead = null; // Uint8Array (8=overhead/roof)
    this.w = 0;
    this.h = 0;
    this.pixelW = 0;
    this.pixelH = 0;
    this._tileColorCache = new Map();
  }

  init() {
    this.tilesets = [];
    const tsCount = this.packs.getPackCount('/TILESETS');
    for (let i = 0; i < tsCount; i++) {
      const raw = this.packs.openPackEntry('/TILESETS', i);
      const bs = new BSprite(raw, `TILESETS[${i}]`);
      this.tilesets.push(bs);
    }
    return this.tilesets.length === 5 && this.tilesets.every((t) => t.ok);
  }

  parseTilemapPack(packPath) {
    if (this.mapCache.has(packPath)) return this.mapCache.get(packPath);
    const cnt = this.packs.getPackCount(packPath);
    if (cnt < 3) return null;
    const dimBuf = this.packs.openPackEntry(packPath, 0);
    if (!dimBuf || dimBuf.length !== 4) return null;
    const dr = new LeReader(dimBuf);
    const w = dr.readU16();
    const h = dr.readU16();
    const cells = w * h;
    const tiles = this.packs.openPackEntry(packPath, 1);
    const attrs = this.packs.openPackEntry(packPath, 2);
    if (!tiles || tiles.length !== cells || !attrs || attrs.length !== cells) return null;
    const extraColl = cnt >= 4 ? this.packs.openPackEntry(packPath, 3) : null;
    const parsed = { w, h, tiles, attrs, extraColl };
    this.mapCache.set(packPath, parsed);
    return parsed;
  }

  roomSpec(roomQ) {
    return (roomQ >= 0 && roomQ < ROOM_SPECS.length) ? ROOM_SPECS[roomQ] : ROOM_SPECS[0];
  }

  loadRoom(roomQ, variantR = 0, storyO = 0, chapterP = 11) {
    if (this.tilesets.length === 0) this.init();
    this.unloadRoom();
    if (roomQ < 1 || roomQ > 9) return false;
    const spec = ROOM_SPECS[roomQ];
    const baseLayer = this.parseTilemapPack(spec.baseMap);
    const baseTs = this.tilesets[spec.baseTs];
    if (!baseLayer || !baseTs || !baseTs.ok) return false;

    let overlayLayer = null;
    let overlayTs = null;
    if (spec.hasOverlay && spec.overlayMap && spec.overlayTs >= 0) {
      overlayLayer = this.parseTilemapPack(spec.overlayMap);
      overlayTs = this.tilesets[spec.overlayTs];
      if (!overlayLayer || !overlayTs || !overlayTs.ok) return false;
    }

    // Palette variant selection matching f.java:2996-3004.
    let variant = 0;
    if (roomQ === 9 && storyO >= 11) {
      variant = 3;
    } else if (roomQ === 5 || roomQ === 9) {
      variant = variantR;
    } else if (roomQ === 3 && chapterP === 16) {
      variant = 1;
    }
    if (variant < 0 || variant >= baseTs.palCount) variant = 0;

    this.roomQ = roomQ;
    this.activeVariant = variant;
    this.baseLayer = baseLayer;
    this.overlayLayer = overlayLayer;
    this.baseTs = baseTs;
    this.overlayTs = overlayTs;
    this.hasOverlay = overlayLayer !== null;
    this.w = baseLayer.w;
    this.h = baseLayer.h;
    this.pixelW = this.w * TILE_SIZE;
    this.pixelH = this.h * TILE_SIZE;

    const total = this.w * this.h;
    this.coll = new Uint8Array(total);
    this.overhead = new Uint8Array(total);

    // Apply collision nibbles from room pack entry [1] (f.java:3019-3020) and overlay entry [3] (f.java:3025).
    if (this.packs.getPackCount(spec.entityPack) >= 2) {
      const collNib = this.packs.openPackEntry(spec.entityPack, 1);
      this._applyCollisionNibbles(baseLayer, collNib, false);
    }
    if (this.hasOverlay && overlayLayer.extraColl) {
      this._applyCollisionNibbles(overlayLayer, overlayLayer.extraColl, true);
    }
    return true;
  }

  unloadRoom() {
    this.roomQ = 0;
    this.activeVariant = 0;
    this.hasOverlay = false;
    this.baseLayer = null;
    this.overlayLayer = null;
    this.baseTs = null;
    this.overlayTs = null;
    this.coll = null;
    this.overhead = null;
    this.w = 0;
    this.h = 0;
    this.pixelW = 0;
    this.pixelH = 0;
  }

  _applyCollisionNibbles(layer, nibbles, isOverlay) {
    if (!layer || !nibbles || nibbles.length === 0) return;
    const maxIds = nibbles.length * 2;
    const { w, h, tiles } = layer;
    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        const idx = ty * w + tx;
        const tid = tiles[idx];
        if (tid >= 255 || tid >= maxIds) continue;
        const packed = nibbles[tid >> 1];
        const nib = (tid & 1) === 0 ? ((packed >> 4) & 0x0F) : (packed & 0x0F);
        const flag = mapCollisionNibble(nib);
        if (!isOverlay) {
          this.coll[idx] = flag & 1;
          this.overhead[idx] = flag & 8;
        } else {
          if (flag === 1 || flag === 9) this.coll[idx] |= 1;
          if (flag === 8 || flag === 9) this.overhead[idx] |= 8;
        }
      }
    }
  }

  isSolidTile(tx, ty) {
    if (!this.coll) return true;
    // Matches f.java:13016 out-of-bounds rule.
    if (tx <= 0 || tx >= this.w || ty <= 0 || ty >= this.h) return true;
    return (this.coll[ty * this.w + tx] & 7) !== 0;
  }

  isOverheadTile(tx, ty) {
    if (!this.overhead || tx < 0 || tx >= this.w || ty < 0 || ty >= this.h) return false;
    return this.overhead[ty * this.w + tx] !== 0;
  }

  setDynamicNpcSolid(tx, ty, solid) {
    if (!this.coll || tx < 0 || tx >= this.w || ty < 0 || ty >= this.h) return;
    const i = ty * this.w + tx;
    if (solid) this.coll[i] |= 2;
    else this.coll[i] &= ~2;
  }

  tileIdAt(layer, tx, ty) {
    const lv = layer === 1 ? this.overlayLayer : this.baseLayer;
    if (!lv || tx < 0 || ty < 0 || tx >= lv.w || ty >= lv.h) return 255;
    return lv.tiles[ty * lv.w + tx];
  }

  tileAttrAt(layer, tx, ty) {
    const lv = layer === 1 ? this.overlayLayer : this.baseLayer;
    if (!lv || tx < 0 || ty < 0 || tx >= lv.w || ty >= lv.h) return 0;
    return lv.attrs[ty * lv.w + tx];
  }

  clampCamera(camX, camY, viewW = 400, viewH = 240) {
    const maxX = Math.max(0, this.pixelW - viewW);
    const maxY = Math.max(0, this.pixelH - viewH);
    return {
      x: Math.max(0, Math.min(maxX, Math.round(camX))),
      y: Math.max(0, Math.min(maxY, Math.round(camY))),
    };
  }

  get width() {
    return this.w;
  }

  get height() {
    return this.h;
  }

  _drawLayer(ctx, layer, ts, camX, camY, viewW, viewH) {
    if (!ctx || !layer || !ts) return;
    const cx = Math.round(camX);
    const cy = Math.round(camY);
    const tx0 = Math.max(0, floorDiv16(cx));
    const ty0 = Math.max(0, floorDiv16(cy));
    const tx1 = Math.min(layer.w - 1, floorDiv16(cx + viewW - 1));
    const ty1 = Math.min(layer.h - 1, floorDiv16(cy + viewH - 1));
    const pal = this.activeVariant < ts.palCount ? this.activeVariant : 0;

    for (let ty = ty0; ty <= ty1; ty++) {
      const sy = ty * TILE_SIZE - cy;
      const rowOff = ty * layer.w;
      for (let tx = tx0; tx <= tx1; tx++) {
        const tid = layer.tiles[rowOff + tx];
        if (tid === 255 || tid >= ts.frames.length) continue;
        const attr = layer.attrs[rowOff + tx] & 3;
        const sx = tx * TILE_SIZE - cx;
        // Cached full-color tile frame canvas with exact h.java:699-704 flip anchor compensation
        const entry = ts.getFrameCanvas(tid, pal, attr, null);
        if (entry) {
          const dx = sx + ((attr & 1) ? TILE_SIZE : 0) + entry.ox;
          const dy = sy + ((attr & 2) ? TILE_SIZE : 0) + entry.oy;
          ctx.drawImage(entry.canvas, dx, dy);
        }
      }
    }
  }

  drawBase(ctx, camX, camY, viewW = 400, viewH = 240) {
    this._drawLayer(ctx, this.baseLayer, this.baseTs, camX, camY, viewW, viewH);
  }

  drawOverlay(ctx, camX, camY, viewW = 400, viewH = 240) {
    if (this.hasOverlay) {
      this._drawLayer(ctx, this.overlayLayer, this.overlayTs, camX, camY, viewW, viewH);
    }
  }

  getTileColor(tx, ty) {
    if (!this.baseLayer || !this.baseTs || tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) {
      return '#222430';
    }
    const tid = this.baseLayer.tiles[ty * this.w + tx];
    const pal = this.activeVariant < this.baseTs.palCount ? this.activeVariant : 0;
    const key = `${this.baseTs.id}:${pal}:${tid}`;
    const cached = this._tileColorCache.get(key);
    if (cached) return cached;
    const fr = this.baseTs.getFrame(tid);
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let n = 0;
    if (fr && fr.count > 0) {
      const fm = this.baseTs.fmods[fr.first];
      const dec = this.baseTs.decodeModuleRgba(fm.idx, pal, 0);
      if (dec) {
        for (let i = 0; i < dec.rgba.length; i += 16) {
          if (dec.rgba[i + 3] > 0) {
            rSum += dec.rgba[i];
            gSum += dec.rgba[i + 1];
            bSum += dec.rgba[i + 2];
            n++;
          }
        }
      }
    }
    const col = n > 0
      ? `rgb(${(rSum / n) | 0},${(gSum / n) | 0},${(bSum / n) | 0})`
      : '#3b4252';
    this._tileColorCache.set(key, col);
    return col;
  }
}
