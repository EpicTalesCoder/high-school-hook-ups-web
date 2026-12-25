// Exact 1:1 port of Gameloft i.java (BSprite 0x05DF, 55-slot Module Mapping, BitmapFont)
// and h.java:4-220 (AnimCursor). Zero external deps; works in both browser Canvas and Node tests.

import { LeReader } from './pack_loader.js?v=__BUILD_VERSION__';

export const BSPRITE_MAGIC = 0x05DF;
export const MAX_MM_SLOTS = 55;
export const MAX_NESTED_DEPTH = 8;
export const ANIM_UNIT_MS = 66;

// J2ME anchor flags (Graphics.HCENTER..BASELINE)
export const ANCHOR_HCENTER = 1;
export const ANCHOR_VCENTER = 2;
export const ANCHOR_LEFT = 4;
export const ANCHOR_RIGHT = 8;
export const ANCHOR_TOP = 16;
export const ANCHOR_BOTTOM = 32;
export const ANCHOR_BASELINE = 64;

// Structural flags (i.java:130-550)
const F_MOD_COORDS = 1 << 5;
const F_LONG_DATA_LEN = 1 << 7;
const F_SHORT_FMOD_OFF = 1 << 10;
const F_SHORT_FMOD_CNT = 1 << 11;
const F_AUTO_FRAME_BOX = 1 << 12;
const F_HAS_FRAME_RECTS = 1 << 15;
const F_SHORT_AF_OFF = 1 << 18;
const F_HAS_PALETTES = 1 << 24;

// Palette format codes (signed i16 LE)
const PAL_ARGB8888 = -30584; // 0x8888
const PAL_ARGB4444 = 17476;  // 0x4444
const PAL_ARGB1555 = 21781;  // 0x5515
const PAL_RGB565 = 25861;    // 0x6505

// Pixel encoding codes (signed i16 LE)
const ENC_I64_RLE = 25840;      // 0x64F0
const ENC_I127_RLE = 10225;     // 0x27F1
const ENC_I256_RLE = 22258;     // 0x56F2
const ENC_I16 = 5632;           // 0x1600
const ENC_I4 = 1024;            // 0x0400
const ENC_I2 = 512;             // 0x0200
const ENC_I256 = 22018;         // 0x5602
const ENC_I64_RLE_A = -22976;   // 0xA640
const ENC_I127_RLE_A = -24281;  // 0xA127
const ENC_I256_RLE2_A = -23978; // 0xA256

// Transform composition lookup tables (i.java:99-102)
const TO_J2ME_TRANS = [0, 2, 1, 3, 5, 7, 4, 6];
const FLIP_X_TABLE = [1, 0, 3, 2, 6, 7, 4, 5];
const FLIP_Y_TABLE = [2, 3, 0, 1, 5, 4, 7, 6];
const ROT_90_TABLE = [4, 5, 6, 7, 3, 2, 1, 0];

const HAS_DOM = typeof document !== 'undefined' && typeof document.createElement === 'function';

function makeCanvas(w, h) {
  if (!HAS_DOM || w <= 0 || h <= 0) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function composeTransform(childFlags, parentFlip) {
  let tf = childFlags & 0xFF;
  if (parentFlip & 1) tf = FLIP_X_TABLE[tf & 7] | (tf & 0xF8);
  if (parentFlip & 2) tf = FLIP_Y_TABLE[tf & 7] | (tf & 0xF8);
  if (parentFlip & 4) tf = ROT_90_TABLE[tf & 7] | (tf & 0xF8);
  return tf;
}

export function toJ2meSpriteTransform(tf) {
  return TO_J2ME_TRANS[tf & 7];
}

export function mapTransformedCoord(sx, sy, sw, sh, tf) {
  switch (tf & 7) {
    case 0: return { dx: sx, dy: sy, dw: sw, dh: sh };
    case 1: return { dx: sw - 1 - sx, dy: sy, dw: sw, dh: sh };
    case 2: return { dx: sx, dy: sh - 1 - sy, dw: sw, dh: sh };
    case 3: return { dx: sw - 1 - sx, dy: sh - 1 - sy, dw: sw, dh: sh };
    case 4: return { dx: sh - 1 - sy, dy: sx, dw: sh, dh: sw };
    case 5: return { dx: sh - 1 - sy, dy: sw - 1 - sx, dw: sh, dh: sw };
    case 6: return { dx: sy, dy: sx, dw: sh, dh: sw };
    case 7: return { dx: sy, dy: sw - 1 - sx, dw: sh, dh: sw };
    default: return { dx: sx, dy: sy, dw: sw, dh: sh };
  }
}

function decodeArgbToRgba(argb) {
  const a = (argb >>> 24) & 0xFF;
  const r = (argb >>> 16) & 0xFF;
  const g = (argb >>> 8) & 0xFF;
  const b = argb & 0xFF;
  return `rgba(${r},${g},${b},${(a === 0 && (argb & 0xFFFFFF) !== 0 ? 255 : a) / 255})`;
}

export function parseModuleMapPairs(mmBytes) {
  if (!mmBytes || mmBytes.length < 4) return null;
  const n = Math.floor(mmBytes.length / 4);
  const map = new Map();
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const src = mmBytes[o] | (mmBytes[o + 1] << 8);
    const dst = mmBytes[o + 2] | (mmBytes[o + 3] << 8);
    map.set(src, dst);
  }
  return map;
}

export class BSprite {
  constructor(bytes, id = '') {
    this.id = id;
    this.ok = false;
    this.unreadBytes = -1;
    this.bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    this.flags = 0;
    this.mods = [];
    this.fmods = [];
    this.rects = [];
    this.frames = [];
    this.aframes = [];
    this.anims = [];
    this.palFmt = 0;
    this.palCount = 0;
    this.palCols = 0;
    this.palettes = []; // array of Uint32Array (packed 0xAARRGGBB)
    this.basePalettes = [];
    this.pixelEnc = 0;
    this.rleMask = 0;
    this.rleShift = 0;
    this.modPixelBlobs = [];
    this.hasSemiAlpha = false;
    this.mmSlots = new Array(MAX_MM_SLOTS).fill(null);
    this.activeMmSlot = -1;
    this._modCanvasCache = new Map();
    this._frameCanvasCache = new Map();
    this._boundsCache = new Map();
    this._parse();
  }

  _parse() {
    if (this.bytes.length < 8) return;
    const r = new LeReader(this.bytes);
    const magic = r.readU16();
    if (magic !== BSPRITE_MAGIC) return;
    this.flags = r.readU32();
    const wideFModOff = (this.flags & F_SHORT_FMOD_OFF) !== 0;
    const wideFModCnt = (this.flags & F_SHORT_FMOD_CNT) !== 0;
    const hasRects = (this.flags & F_HAS_FRAME_RECTS) !== 0;
    const autoBox = (this.flags & F_AUTO_FRAME_BOX) !== 0;
    const wideAFOff = (this.flags & F_SHORT_AF_OFF) !== 0;
    const longData = (this.flags & F_LONG_DATA_LEN) !== 0;

    // 1. Modules
    const modCount = r.readU16();
    this.mods = new Array(modCount);
    for (let i = 0; i < modCount; i++) {
      const tag = r.readU8();
      const m = { tag, type: 0, w: 0, h: 0, argb: 0, sx: 0, sy: 0, e0: 0, e1: 0, e2: 0, e3: 0 };
      switch (tag) {
        case 0:
          m.type = 0;
          if (this.flags & F_MOD_COORDS) {
            m.sx = r.readI16();
            m.sy = r.readI16();
          }
          m.w = r.readU8();
          m.h = r.readU8();
          break;
        case 255: // outline rect
          m.type = 1;
          m.argb = r.readU32();
          m.w = r.readU8();
          m.h = r.readU8();
          break;
        case 254: // filled rect
          m.type = 2;
          m.argb = r.readU32();
          m.w = r.readU8();
          m.h = r.readU8();
          break;
        case 253: // empty marker
          m.type = 5;
          m.w = r.readU8();
          m.h = r.readU8();
          break;
        case 252: // drawArc
          m.type = 3;
          m.argb = r.readU32();
          m.w = r.readU8();
          m.h = r.readU8();
          m.e0 = r.readI16();
          m.e1 = r.readI16();
          break;
        case 251: // fillArc
          m.type = 4;
          m.argb = r.readU32();
          m.w = r.readU8();
          m.h = r.readU8();
          m.e0 = r.readI16();
          m.e1 = r.readI16();
          break;
        case 250: // drawTriangle
          m.type = 6;
          m.argb = r.readU32();
          m.e0 = r.readI16();
          m.e1 = r.readI16();
          m.e2 = r.readI16();
          m.e3 = r.readI16();
          break;
        case 249: // fillTriangle
          m.type = 7;
          m.argb = r.readU32();
          m.e0 = r.readI16();
          m.e1 = r.readI16();
          m.e2 = r.readI16();
          m.e3 = r.readI16();
          break;
        default:
          return;
      }
      this.mods[i] = m;
    }

    // 2. Frame modules
    const fmodCount = r.readU16();
    this.fmods = new Array(fmodCount);
    for (let i = 0; i < fmodCount; i++) {
      const lo = r.readU8();
      const ox = wideFModOff ? r.readI16() : r.readI8();
      const oy = wideFModOff ? r.readI16() : r.readI8();
      const flags = r.readU8();
      this.fmods[i] = {
        idx: lo | ((flags & 0xC0) << 2),
        ox,
        oy,
        flags,
        nested: (flags & 0x10) !== 0,
      };
    }

    // 3. Optional frame collision rects
    if (hasRects) {
      const rectCount = r.readU16();
      this.rects = new Array(rectCount);
      for (let i = 0; i < rectCount; i++) {
        if (wideFModOff) {
          this.rects[i] = { x: r.readI16(), y: r.readI16(), w: r.readU16(), h: r.readU16() };
        } else {
          this.rects[i] = { x: r.readI8(), y: r.readI8(), w: r.readU8(), h: r.readU8() };
        }
      }
    }

    // 4. Frames + optional bboxes
    const frameCount = r.readU16();
    this.frames = new Array(frameCount);
    let rectPrefix = 0;
    for (let i = 0; i < frameCount; i++) {
      const count = wideFModCnt ? r.readU16() : r.readU8();
      const first = r.readU16();
      const rectCnt = hasRects ? r.readU8() : 0;
      this.frames[i] = { count, first, firstRect: rectPrefix, rectCnt, bx: 0, by: 0, bw: 0, bh: 0 };
      rectPrefix += rectCnt;
    }
    if (frameCount > 0 && !autoBox) {
      for (let i = 0; i < frameCount; i++) {
        if (wideFModOff) {
          this.frames[i].bx = r.readI16();
          this.frames[i].by = r.readI16();
          this.frames[i].bw = r.readU16();
          this.frames[i].bh = r.readU16();
        } else {
          this.frames[i].bx = r.readI8();
          this.frames[i].by = r.readI8();
          this.frames[i].bw = r.readU8();
          this.frames[i].bh = r.readU8();
        }
      }
    }

    // 5. Anim frames
    const afCount = r.readU16();
    this.aframes = new Array(afCount);
    for (let i = 0; i < afCount; i++) {
      const lo = r.readU8();
      const dur = r.readU8();
      const ox = wideAFOff ? r.readI16() : r.readI8();
      const oy = wideAFOff ? r.readI16() : r.readI8();
      const flags = r.readU8();
      this.aframes[i] = {
        frameIdx: lo | ((flags & 0xC0) << 2),
        dur,
        ox,
        oy,
        flags,
      };
    }

    // 6. Anims
    const animCount = r.readU16();
    this.anims = new Array(animCount);
    for (let i = 0; i < animCount; i++) {
      this.anims[i] = { count: r.readU8(), first: r.readU16() };
    }

    // 7. Palettes + encoded image streams
    if (modCount > 0 && (this.flags & F_HAS_PALETTES) !== 0 && r.remaining > 0) {
      this.palFmt = r.readI16();
      this.palCount = r.readU8();
      const rawCols = r.readU8();
      this.palCols = rawCols === 0 ? 256 : rawCols;
      this.palettes = new Array(this.palCount);
      this.basePalettes = new Array(this.palCount);

      for (let p = 0; p < this.palCount; p++) {
        const pal = new Uint32Array(this.palCols);
        for (let c = 0; c < this.palCols; c++) {
          let argb = 0;
          if (this.palFmt === PAL_ARGB8888) {
            argb = r.readU32() >>> 0;
            const a = (argb >>> 24) & 0xFF;
            if (a > 0 && a < 255) this.hasSemiAlpha = true;
          } else if (this.palFmt === PAL_ARGB4444) {
            const v = r.readU16();
            const a4 = (v >>> 12) & 0xF;
            const r4 = (v >>> 8) & 0xF;
            const g4 = (v >>> 4) & 0xF;
            const b4 = v & 0xF;
            if (a4 > 0 && a4 < 15) this.hasSemiAlpha = true;
            argb = ((((a4 << 4) | a4) << 24) | (((r4 << 4) | r4) << 16) | (((g4 << 4) | g4) << 8) | ((b4 << 4) | b4)) >>> 0;
          } else if (this.palFmt === PAL_ARGB1555) {
            const v = r.readU16();
            if ((v & 0x8000) !== 0) {
              const r5 = (v >>> 10) & 31;
              const g5 = (v >>> 5) & 31;
              const b5 = v & 31;
              const r8 = (r5 << 3) | (r5 >>> 2);
              const g8 = (g5 << 3) | (g5 >>> 2);
              const b8 = (b5 << 3) | (b5 >>> 2);
              argb = ((0xFF << 24) | (r8 << 16) | (g8 << 8) | b8) >>> 0;
            }
          } else if (this.palFmt === PAL_RGB565) {
            const v = r.readU16();
            if (v !== 0xF81F) {
              const r5 = (v >>> 11) & 31;
              const g6 = (v >>> 5) & 63;
              const b5 = v & 31;
              const r8 = (r5 << 3) | (r5 >>> 2);
              const g8 = (g6 << 2) | (g6 >>> 4);
              const b8 = (b5 << 3) | (b5 >>> 2);
              argb = ((0xFF << 24) | (r8 << 16) | (g8 << 8) | b8) >>> 0;
            }
          } else {
            return;
          }
          pal[c] = argb >>> 0;
        }
        this.palettes[p] = pal;
        this.basePalettes[p] = new Uint32Array(pal);
      }

      this.pixelEnc = r.readI16();
      if (this.pixelEnc === ENC_I64_RLE_A || this.pixelEnc === ENC_I127_RLE_A || this.pixelEnc === ENC_I256_RLE2_A) {
        this.hasSemiAlpha = true;
      }
      if (this.pixelEnc === ENC_I64_RLE || this.pixelEnc === ENC_I64_RLE_A) {
        let rem = this.palCols - 1;
        let mask = 1;
        let shift = 0;
        while (rem !== 0) {
          rem >>= 1;
          mask <<= 1;
          shift++;
        }
        this.rleMask = mask - 1;
        this.rleShift = shift;
      }

      this.modPixelBlobs = new Array(modCount);
      for (let m = 0; m < modCount; m++) {
        const len = longData ? r.readU32() : r.readI16();
        if (len < 0) return;
        const blob = r.readBytes(len);
        if (!blob) return;
        this.modPixelBlobs[m] = blob;
      }
    }

    this.unreadBytes = r.remaining;
    this.ok = r.ok() && r.remaining === 0;
  }

  // --- Module mapping (i.java:564, 613-635) ---

  setModuleMapping(slotIdx, mmBytesOrMap) {
    if (slotIdx < 0 || slotIdx >= MAX_MM_SLOTS) return false;
    if (!mmBytesOrMap) {
      this.mmSlots[slotIdx] = null;
    } else if (mmBytesOrMap instanceof Map) {
      this.mmSlots[slotIdx] = mmBytesOrMap;
    } else {
      this.mmSlots[slotIdx] = parseModuleMapPairs(mmBytesOrMap);
    }
    this._frameCanvasCache.clear();
    this._boundsCache.clear();
    return true;
  }

  clearModuleMapping(slotIdx = -1) {
    if (slotIdx < 0) {
      this.mmSlots.fill(null);
      this.activeMmSlot = -1;
    } else if (slotIdx < MAX_MM_SLOTS) {
      this.mmSlots[slotIdx] = null;
    }
    this._frameCanvasCache.clear();
    this._boundsCache.clear();
  }

  setActiveMapping(slotIdx) {
    this.activeMmSlot = (slotIdx >= 0 && slotIdx < MAX_MM_SLOTS) ? slotIdx : -1;
    return this;
  }

  remapModule(modIdx, mmSlots = null) {
    if (mmSlots === null) {
      if (this.activeMmSlot < 0) return modIdx;
      const m = this.mmSlots[this.activeMmSlot];
      return (m && m.has(modIdx)) ? m.get(modIdx) : modIdx;
    }
    if (typeof mmSlots === 'number') {
      const m = (mmSlots >= 0 && mmSlots < MAX_MM_SLOTS) ? this.mmSlots[mmSlots] : null;
      return (m && m.has(modIdx)) ? m.get(modIdx) : modIdx;
    }
    if (mmSlots instanceof Map) {
      return mmSlots.has(modIdx) ? mmSlots.get(modIdx) : modIdx;
    }
    if (Array.isArray(mmSlots)) {
      let cur = modIdx;
      for (let i = 0; i < mmSlots.length; i++) {
        const entry = mmSlots[i];
        const m = typeof entry === 'number'
          ? (entry >= 0 && entry < MAX_MM_SLOTS ? this.mmSlots[entry] : null)
          : entry;
        if (m && m.has(cur)) cur = m.get(cur);
      }
      return cur;
    }
    return modIdx;
  }

  applyMappingChain(slotList) {
    // Returns a flat Map combining ordered mmSlots so callers can cache/pass it cleanly.
    const merged = new Map();
    if (!Array.isArray(slotList)) return merged;
    for (let i = 0; i < slotList.length; i++) {
      const s = slotList[i];
      const m = typeof s === 'number' ? this.mmSlots[s] : s;
      if (!m) continue;
      for (const [k, v] of m.entries()) {
        merged.set(k, v);
      }
    }
    return merged;
  }

  // --- Palette manipulation (i.java:1474-1518, 2353-2395) ---

  resetPalette(palIdx = -1) {
    if (palIdx < 0) {
      for (let i = 0; i < this.basePalettes.length; i++) {
        this.palettes[i] = new Uint32Array(this.basePalettes[i]);
      }
    } else if (palIdx < this.basePalettes.length) {
      this.palettes[palIdx] = new Uint32Array(this.basePalettes[palIdx]);
    }
    this._modCanvasCache.clear();
    this._frameCanvasCache.clear();
  }

  setPaletteOverride(palIdx, argbArrayOrNull) {
    if (palIdx < 0) return;
    if (!argbArrayOrNull) {
      if (palIdx < this.basePalettes.length) {
        this.palettes[palIdx] = new Uint32Array(this.basePalettes[palIdx]);
      }
    } else {
      this.palettes[palIdx] = Uint32Array.from(argbArrayOrNull);
      if (palIdx >= this.palCount) this.palCount = palIdx + 1;
    }
    this._modCanvasCache.clear();
    this._frameCanvasCache.clear();
  }

  getAnimFrameCount(animIdx) {
    return this.anims?.[animIdx]?.count || 0;
  }

  blendPalette(dstPal, palA, palB, t256, tintRgb = 0) {
    const a = this.basePalettes[palA] || this.palettes[palA];
    const b = this.basePalettes[palB] || this.palettes[palB];
    if (!a || !b) return;
    const out = new Uint32Array(a.length);
    const inv = 256 - t256;
    const tr = (tintRgb >>> 16) & 0xFF;
    const tg = (tintRgb >>> 8) & 0xFF;
    const tb = tintRgb & 0xFF;
    for (let i = 0; i < a.length; i++) {
      const ca = a[i];
      const cb = b[i] ?? ca;
      const al = (((ca >>> 24) & 0xFF) * inv + ((cb >>> 24) & 0xFF) * t256) >> 8;
      let rr = (((ca >>> 16) & 0xFF) * inv + ((cb >>> 16) & 0xFF) * t256) >> 8;
      let gg = (((ca >>> 8) & 0xFF) * inv + ((cb >>> 8) & 0xFF) * t256) >> 8;
      let bb = ((ca & 0xFF) * inv + (cb & 0xFF) * t256) >> 8;
      if (tintRgb) {
        rr = Math.min(255, rr + ((tr * t256) >> 8));
        gg = Math.min(255, gg + ((tg * t256) >> 8));
        bb = Math.min(255, bb + ((tb * t256) >> 8));
      }
      out[i] = ((al << 24) | (rr << 16) | (gg << 8) | bb) >>> 0;
    }
    this.setPaletteOverride(dstPal, out);
  }

  setPaletteAlpha(palIdx, alpha255) {
    const base = this.basePalettes[palIdx];
    if (!base) return;
    const out = new Uint32Array(base.length);
    for (let i = 0; i < base.length; i++) {
      const c = base[i];
      const origA = (c >>> 24) & 0xFF;
      const na = origA === 0 ? 0 : ((origA * alpha255) / 255) | 0;
      out[i] = ((na << 24) | (c & 0xFFFFFF)) >>> 0;
    }
    this.setPaletteOverride(palIdx, out);
  }

  copyRedToAlpha(palIdx) {
    const base = this.basePalettes[palIdx];
    if (!base) return;
    const out = new Uint32Array(base.length);
    for (let i = 0; i < base.length; i++) {
      const c = base[i];
      const r = (c >>> 16) & 0xFF;
      out[i] = ((r << 24) | (c & 0xFFFFFF)) >>> 0;
    }
    this.setPaletteOverride(palIdx, out);
  }

  // --- Metadata accessors ---

  getFrame(frameIdx) {
    return (frameIdx >= 0 && frameIdx < this.frames.length) ? this.frames[frameIdx] : null;
  }

  getAnim(animIdx) {
    return (animIdx >= 0 && animIdx < this.anims.length) ? this.anims[animIdx] : null;
  }

  getAnimFrame(animIdx, afLocalIdx) {
    const an = this.getAnim(animIdx);
    if (!an || afLocalIdx < 0 || afLocalIdx >= an.count) return null;
    const idx = an.first + afLocalIdx;
    return (idx >= 0 && idx < this.aframes.length) ? this.aframes[idx] : null;
  }

  getAnimFrameDurationMs(animIdx, afLocalIdx) {
    const af = this.getAnimFrame(animIdx, afLocalIdx);
    return af ? af.dur * ANIM_UNIT_MS : 0;
  }

  getFrameRect(frameIdx, rectIdx = 0, flip = 0) {
    const fr = this.getFrame(frameIdx);
    if (!fr || rectIdx < 0 || rectIdx >= fr.rectCnt) return null;
    const src = this.rects[fr.firstRect + rectIdx];
    if (!src) return null;
    let x = src.x;
    let y = src.y;
    const w = src.w;
    const h = src.h;
    if (flip & 1) x = -x - w;
    if (flip & 2) y = -y - h;
    return { x, y, w, h };
  }

  // --- Pixel decoder (all 10 Gameloft encodings) ---

  _decodeModuleIndices(modIdx) {
    const m = this.mods[modIdx];
    const raw = this.modPixelBlobs[modIdx];
    if (!m || m.type !== 0 || !raw) return null;
    const total = m.w * m.h;
    if (total === 0) return { w: 0, h: 0, idx: new Uint8Array(0), alpha: null };
    const idx = new Uint8Array(total);
    let pos = 0;
    let out = 0;
    const enc = this.pixelEnc;

    if (enc === ENC_I64_RLE || enc === ENC_I64_RLE_A) {
      while (out < total && pos < raw.length) {
        const b = raw[pos++];
        const col = b & this.rleMask;
        let run = (b >> this.rleShift) + 1;
        while (run-- > 0 && out < total) idx[out++] = col;
      }
    } else if (enc === ENC_I127_RLE || enc === ENC_I127_RLE_A) {
      while (out < total && pos < raw.length) {
        const b = raw[pos++];
        if (b > 127) {
          const col = raw[pos++];
          let run = b - 128;
          while (run-- > 0 && out < total) idx[out++] = col;
        } else {
          idx[out++] = b;
        }
      }
    } else if (enc === ENC_I256_RLE) {
      while (out < total && pos < raw.length) {
        const sb = (raw[pos++] << 24) >> 24;
        if (sb < 0) {
          let lit = sb + 128;
          while (lit-- > 0 && out < total && pos < raw.length) idx[out++] = raw[pos++];
        } else {
          const col = raw[pos++];
          let run = sb;
          while (run-- > 0 && out < total) idx[out++] = col;
        }
      }
    } else if (enc === ENC_I256_RLE2_A) {
      while (out < total && pos < raw.length) {
        const b = raw[pos++];
        if (b > 127) {
          let lit = b - 128;
          while (lit-- > 0 && out < total && pos < raw.length) idx[out++] = raw[pos++];
        } else {
          const col = raw[pos++];
          let run = b;
          while (run-- > 0 && out < total) idx[out++] = col;
        }
      }
    } else if (enc === ENC_I16) {
      while (out < total && pos < raw.length) {
        const b = raw[pos++];
        idx[out++] = (b >> 4) & 0xF;
        if (out < total) idx[out++] = b & 0xF;
      }
    } else if (enc === ENC_I4) {
      while (out < total && pos < raw.length) {
        const b = raw[pos++];
        for (let sh = 6; sh >= 0 && out < total; sh -= 2) idx[out++] = (b >> sh) & 3;
      }
    } else if (enc === ENC_I2) {
      while (out < total && pos < raw.length) {
        const b = raw[pos++];
        for (let sh = 7; sh >= 0 && out < total; sh--) idx[out++] = (b >> sh) & 1;
      }
    } else if (enc === ENC_I256) {
      while (out < total && pos < raw.length) idx[out++] = raw[pos++];
    } else {
      return null;
    }

    let alpha = null;
    if (enc === ENC_I64_RLE_A || enc === ENC_I127_RLE_A || enc === ENC_I256_RLE2_A) {
      alpha = new Uint8Array(total);
      alpha.fill(255);
      let ao = 0;
      while (ao < total && pos < raw.length) {
        const b = raw[pos++];
        if (b === 254) {
          if (pos + 1 >= raw.length) break;
          const run = raw[pos++];
          const a = raw[pos++];
          for (let k = 0; k < run && ao < total; k++) alpha[ao++] = a;
        } else {
          alpha[ao++] = b;
        }
      }
    }
    return { w: m.w, h: m.h, idx, alpha };
  }

  decodeModuleRgba(modIdx, pal = 0, tf = 0) {
    const dec = this._decodeModuleIndices(modIdx);
    if (!dec) return null;
    const pIdx = (pal >= 0 && pal < this.palettes.length) ? pal : 0;
    const palette = this.palettes[pIdx];
    if (!palette) return null;
    const { w, h, idx, alpha } = dec;
    const dw = (tf & 4) ? h : w;
    const dh = (tf & 4) ? w : h;
    const rgba = new Uint8ClampedArray(dw * dh * 4);
    for (let sy = 0; sy < h; sy++) {
      for (let sx = 0; sx < w; sx++) {
        const si = sy * w + sx;
        const ci = idx[si];
        const argb = ci < palette.length ? palette[ci] : 0;
        let a = (argb >>> 24) & 0xFF;
        if (alpha) a = alpha[si];
        if (a === 0) continue;
        const { dx, dy } = mapTransformedCoord(sx, sy, w, h, tf);
        const di = (dy * dw + dx) * 4;
        rgba[di] = (argb >>> 16) & 0xFF;
        rgba[di + 1] = (argb >>> 8) & 0xFF;
        rgba[di + 2] = argb & 0xFF;
        rgba[di + 3] = a;
      }
    }
    return { w: dw, h: dh, rgba };
  }

  getModuleCanvas(modIdx, pal = 0, tf = 0) {
    if (!HAS_DOM) return null;
    const pIdx = (pal >= 0 && pal < this.palettes.length) ? pal : 0;
    const t = tf & 7;
    const key = (pIdx << 14) | (t << 11) | (modIdx & 0x7FF);
    const cached = this._modCanvasCache.get(key);
    if (cached !== undefined) return cached;
    const dec = this.decodeModuleRgba(modIdx, pIdx, t);
    if (!dec || dec.w === 0 || dec.h === 0) {
      this._modCanvasCache.set(key, null);
      return null;
    }
    const c = makeCanvas(dec.w, dec.h);
    const cctx = c.getContext('2d');
    const imgData = cctx.createImageData(dec.w, dec.h);
    imgData.data.set(dec.rgba);
    cctx.putImageData(imgData, 0, 0);
    this._modCanvasCache.set(key, c);
    return c;
  }

  drawModule(ctx, modIdx, x, y, pal = 0, tf = 0, alpha = 1) {
    const m = this.mods[modIdx];
    if (!m || !ctx) return;
    const ix = Math.round(x);
    const iy = Math.round(y);
    const prevAlpha = ctx.globalAlpha;
    if (alpha !== 1) ctx.globalAlpha = prevAlpha * alpha;

    if (m.type === 0) {
      const c = this.getModuleCanvas(modIdx, pal, tf);
      if (c) ctx.drawImage(c, ix, iy);
    } else if (m.type === 1) {
      ctx.strokeStyle = decodeArgbToRgba(m.argb);
      ctx.lineWidth = 1;
      ctx.strokeRect(ix + 0.5, iy + 0.5, Math.max(0, m.w - 1), Math.max(0, m.h - 1));
    } else if (m.type === 2) {
      ctx.fillStyle = decodeArgbToRgba(m.argb);
      ctx.fillRect(ix, iy, m.w, m.h);
    } else if (m.type === 3 || m.type === 4) {
      ctx.beginPath();
      const rx = m.w / 2;
      const ry = m.h / 2;
      const start = (-m.e0 * Math.PI) / 180;
      const end = (-(m.e0 + m.e1) * Math.PI) / 180;
      const anticlockwise = m.e1 > 0;
      ctx.ellipse(ix + rx, iy + ry, rx, ry, 0, start, end, anticlockwise);
      if (m.type === 4) {
        ctx.fillStyle = decodeArgbToRgba(m.argb);
        ctx.fill();
      } else {
        ctx.strokeStyle = decodeArgbToRgba(m.argb);
        ctx.stroke();
      }
    } else if (m.type === 6 || m.type === 7) {
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + m.e0, iy + m.e1);
      ctx.lineTo(ix + m.e2, iy + m.e3);
      ctx.closePath();
      if (m.type === 7) {
        ctx.fillStyle = decodeArgbToRgba(m.argb);
        ctx.fill();
      } else {
        ctx.strokeStyle = decodeArgbToRgba(m.argb);
        ctx.stroke();
      }
    }
    if (alpha !== 1) ctx.globalAlpha = prevAlpha;
  }

  _collectFrameOps(frameIdx, baseOx, baseOy, flip, mmSlots, depth, outOps) {
    if (depth >= MAX_NESTED_DEPTH) return;
    const fr = this.getFrame(frameIdx);
    if (!fr) return;
    for (let k = 0; k < fr.count; k++) {
      const fm = this.fmods[fr.first + k];
      if (!fm) continue;
      let idx = fm.idx;
      let ox = fm.ox;
      let oy = fm.oy;
      const tf = composeTransform(fm.flags, flip);
      if (fm.nested) {
        if (flip & 1) ox = -ox;
        if (flip & 2) oy = -oy;
        if (flip & 4) {
          const tmp = ox;
          ox = -oy;
          oy = tmp;
        }
        this._collectFrameOps(idx, baseOx + ox, baseOy + oy, tf & 7, mmSlots, depth + 1, outOps);
        continue;
      }
      idx = this.remapModule(idx, mmSlots);
      const m = this.mods[idx];
      if (!m) continue;
      let mw = m.w;
      let mh = m.h;
      if (fm.flags & 4) {
        const tmp = mw;
        mw = mh;
        mh = tmp;
      }
      if (flip & 1) ox = -ox - mw;
      if (flip & 2) oy = -oy - mh;
      if (flip & 4) {
        const tmp = ox;
        ox = -oy - mh;
        oy = tmp;
        const tw = mw;
        mw = mh;
        mh = tw;
      }
      outOps.push({ modIdx: idx, x: baseOx + ox, y: baseOy + oy, w: mw, h: mh, tf: tf & 7, type: m.type });
    }
  }

  getFrameBounds(frameIdx, flip = 0, mmSlots = null) {
    const ops = [];
    this._collectFrameOps(frameIdx, 0, 0, flip & 7, mmSlots, 0, ops);
    if (ops.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0, ox: 0, oy: 0 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 5) continue;
      if (op.x < minX) minX = op.x;
      if (op.y < minY) minY = op.y;
      if (op.x + op.w > maxX) maxX = op.x + op.w;
      if (op.y + op.h > maxY) maxY = op.y + op.h;
    }
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0, ox: 0, oy: 0 };
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, ox: minX, oy: minY };
  }

  drawFrame(ctx, frameIdx, x, y, pal = 0, tf = 0, mmSlots = null, alpha = 1) {
    if (!ctx) return;
    const ops = [];
    this._collectFrameOps(frameIdx, 0, 0, tf & 7, mmSlots, 0, ops);
    const ix = Math.round(x);
    const iy = Math.round(y);
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 5) continue;
      this.drawModule(ctx, op.modIdx, ix + op.x, iy + op.y, pal, op.tf, alpha);
    }
  }

  getFrameCanvas(frameIdx, pal = 0, tf = 0, mmSlots = null) {
    if (!HAS_DOM) return null;
    const useCache = mmSlots === null;
    const key = useCache ? `${frameIdx}:${pal}:${tf & 7}:${this.activeMmSlot}` : null;
    if (key && this._frameCanvasCache.has(key)) return this._frameCanvasCache.get(key);
    const b = this.getFrameBounds(frameIdx, tf & 7, mmSlots);
    if (b.w <= 0 || b.h <= 0) return null;
    const c = makeCanvas(b.w, b.h);
    const cctx = c.getContext('2d');
    cctx.imageSmoothingEnabled = false;
    this.drawFrame(cctx, frameIdx, -b.minX, -b.minY, pal, tf & 7, mmSlots, 1);
    const entry = { canvas: c, ox: b.minX, oy: b.minY, w: b.w, h: b.h };
    if (key) this._frameCanvasCache.set(key, entry);
    return entry;
  }

  drawAnimFrame(ctx, animIdx, afLocalIdx, x, y, pal = 0, tf = 0, mmSlots = null, alpha = 1) {
    const af = this.getAnimFrame(animIdx, afLocalIdx);
    if (!af) return;
    let ox = af.ox;
    let oy = af.oy;
    if (tf & 1) ox = -ox;
    if (tf & 2) oy = -oy;
    if (tf & 4) {
      const tmp = ox;
      ox = -oy;
      oy = tmp;
    }
    const mergedTf = composeTransform(af.flags, tf);
    this.drawFrame(ctx, af.frameIdx, x + ox, y + oy, pal, mergedTf & 7, mmSlots, alpha);
  }
}

// Lightweight animation cursor matching h.java:4-220
export class AnimCursor {
  constructor(sprite = null, x = 0, y = 0) {
    this.sprite = sprite;
    this.x = x;
    this.y = y;
    this.anim = -1;
    this.frame = 0;
    this.timerMs = 0;
    this.loopsLeft = -1;
    this.transform = 0;
    this.palOverride = -1;
    this.finished = false;
  }

  attach(sprite, x = 0, y = 0) {
    this.sprite = sprite;
    this.x = x;
    this.y = y;
    this.anim = -1;
    this.frame = 0;
    this.timerMs = 0;
    this.loopsLeft = -1;
    this.finished = false;
  }

  setTransform(rawFlags) {
    // Exact swap table from h.java:101-151 (1<->2, 4<->5, 6<->7)
    const map = [0, 2, 1, 3, 5, 4, 7, 6];
    this.transform = map[rawFlags & 7];
  }

  setAnim(animIdx, loops = -1) {
    if (!this.sprite || animIdx < 0 || animIdx >= this.sprite.anims.length) {
      this.anim = -1;
      this.finished = true;
      return;
    }
    this.anim = animIdx;
    this.frame = 0;
    this.timerMs = 0;
    this.loopsLeft = loops;
    this.finished = false;
  }

  setFrame(idx) {
    const fc = this.frameCount();
    if (fc <= 0) {
      this.frame = 0;
      return;
    }
    this.frame = Math.max(0, Math.min(fc - 1, idx));
    this.timerMs = 0;
  }

  frameCount() {
    if (!this.sprite || this.anim < 0) return 0;
    const an = this.sprite.getAnim(this.anim);
    return an ? an.count : 0;
  }

  currentDurationMs() {
    if (!this.sprite || this.anim < 0) return 0;
    return this.sprite.getAnimFrameDurationMs(this.anim, this.frame);
  }

  currentFrameIndex() {
    if (!this.sprite || this.anim < 0) return -1;
    const af = this.sprite.getAnimFrame(this.anim, this.frame);
    return af ? af.frameIdx : -1;
  }

  isFinished() {
    return this.finished;
  }

  advance(dtMs) {
    if (!this.sprite || this.finished || this.anim < 0) return;
    const fc = this.frameCount();
    if (fc <= 0) {
      this.finished = true;
      return;
    }
    // Mirrors h.java:228-250 loop (while timer >= dur, advance frame, then timer += dtMs)
    let dur = this.currentDurationMs();
    while (dur > 0 && this.timerMs >= dur) {
      this.timerMs -= dur;
      if (this.frame < fc - 1) {
        this.frame++;
      } else {
        if (this.loopsLeft === 0) {
          this.finished = true;
          return;
        }
        if (this.loopsLeft > 0) this.loopsLeft--;
        this.frame = 0;
      }
      dur = this.currentDurationMs();
    }
    this.timerMs += dtMs;
  }

  draw(ctx, x = this.x, y = this.y, pal = 0, mmSlots = null, alpha = 1) {
    if (!this.sprite || this.anim < 0 || !ctx) return;
    const usePal = this.palOverride >= 0 ? this.palOverride : pal;
    this.sprite.drawAnimFrame(ctx, this.anim, this.frame, x, y, usePal, this.transform, mmSlots, alpha);
  }
}

// --- Original Gameloft BitmapFont (/3[1..3] + /3[0] charmap, or /7[36] + /7[35]) ---

function decodeCharMapArray(bytes) {
  if (!bytes || bytes.length < 3) return null;
  const tag = bytes[0];
  if (tag === 25) { // GLLib serialized short[] LE (pack_03[0])
    const r = new LeReader(bytes);
    r.skip(1);
    const cnt = r.readU16();
    const arr = new Int16Array(cnt);
    for (let i = 0; i < cnt; i++) arr[i] = r.readI16();
    return arr;
  }
  if (tag === 1) { // GLLib byte[] (pack_7[35])
    const cnt = bytes[1];
    const arr = new Int16Array(cnt);
    for (let i = 0; i < cnt && 2 + i < bytes.length; i++) arr[i] = bytes[2 + i];
    return arr;
  }
  // Raw LE short[] fallback
  const r = new LeReader(bytes);
  const cnt = Math.floor(bytes.length / 2);
  const arr = new Int16Array(cnt);
  for (let i = 0; i < cnt; i++) arr[i] = r.readI16();
  return arr;
}

export class BitmapFont {
  constructor(sprite, charmapBytes = null, emoticonSprite = null) {
    this.sprite = sprite;
    this.emoticonSprite = emoticonSprite;
    this.buckets = 0;
    this.hash = [];
    this.glyphWidths = [];
    this.ascender = 0;
    this.height = 10;
    this.leadingVal = 1;
    this.spaceW = 4;
    this.scaleQ8 = -1;
    this.defaultPal = 0;
    if (charmapBytes) this.loadCharMap(charmapBytes);
    this._cacheMetrics();
  }

  loadCharMap(bytes) {
    const arr = decodeCharMapArray(bytes);
    if (!arr || arr.length < 1) return;
    this.buckets = arr[0];
    this.hash = new Array(this.buckets);
    let p = 1;
    for (let i = 0; i < this.buckets; i++) {
      this.hash[i] = [arr[p++], arr[p++]];
    }
    while (p < arr.length) {
      const bIdx = arr[p++];
      const cnt = arr[p++];
      if (bIdx < 0 || bIdx >= this.buckets) {
        p += cnt * 2;
        continue;
      }
      const bucket = [this.hash[bIdx][0], this.hash[bIdx][1]];
      for (let j = 0; j < cnt; j++) {
        bucket.push(arr[p++], arr[p++]);
      }
      this.hash[bIdx] = bucket;
    }
    this._cacheMetrics();
  }

  _cacheMetrics() {
    if (!this.sprite) return;
    this.glyphWidths = new Array(this.sprite.frames.length);
    for (let f = 0; f < this.sprite.frames.length; f++) {
      // i.java:699-701 / i.java:2314-2316: glyph advance is the first frame-module x offset, not the bitmap width.
      const fr = this.sprite.getFrame(f);
      const fm = fr && fr.count > 0 ? this.sprite.fmods[fr.first] : null;
      const b = this.sprite.getFrameBounds(f, 0, null);
      this.glyphWidths[f] = (fm && fm.ox > 0) ? fm.ox : (b.w || 4);
    }
    // Mirrors i.java:1779-1783 using frame 0 fmod offsets
    const fr0 = this.sprite.getFrame(0);
    if (fr0 && fr0.count >= 3) {
      const oy0 = this.sprite.fmods[fr0.first].oy;
      const oy1 = this.sprite.fmods[fr0.first + 1].oy;
      const oy2 = this.sprite.fmods[fr0.first + 2].oy;
      this.ascender = -oy0;
      this.height = this.ascender + oy1;
      this.leadingVal = oy2 - oy1;
    } else if (this.sprite.frames.length > 0) {
      const b = this.sprite.getFrameBounds(0, 0, null);
      this.ascender = -b.minY;
      this.height = Math.max(8, b.h);
      this.leadingVal = 1;
    }
    const spFrame = this.glyphFrameForCode(32);
    const frSp = this.sprite.getFrame(spFrame);
    if (frSp && frSp.count > 0) {
      // i.java:1783 stores space width as f(spaceFrame, 0), the first module x offset.
      const fm = this.sprite.fmods[frSp.first];
      this.spaceW = fm && fm.ox > 0 ? fm.ox : 4;
    } else {
      this.spaceW = 4;
    }
    if (this.spaceW <= 0) this.spaceW = 4;
  }

  setEmoticonSprite(spr) {
    this.emoticonSprite = spr;
  }

  setScale(scaleQ8) {
    this.scaleQ8 = scaleQ8;
  }

  glyphFrameForCode(code) {
    if (!this.buckets) {
      return (code >= 32 && code - 32 < this.sprite.frames.length) ? (code - 32) : 0;
    }
    const bIdx = ((code % this.buckets) + this.buckets) % this.buckets;
    const b = this.hash[bIdx];
    if (!b) return 1;
    if (b[0] === code) return b[1];
    for (let i = 2; i < b.length; i += 2) {
      if (b[i] === code) return b[i + 1];
    }
    return 1;
  }

  spaceWidth() {
    return this.scaleQ8 >= 0 ? (this.spaceW * this.scaleQ8) >> 8 : this.spaceW;
  }

  lineHeight() {
    const h = this.scaleQ8 >= 0 ? (this.height * this.scaleQ8) >> 8 : this.height;
    return h;
  }

  leading() {
    return this.scaleQ8 >= 0 ? (this.leadingVal * this.scaleQ8) >> 8 : this.leadingVal;
  }

  lineStep() {
    return this.lineHeight() + this.leading();
  }

  charWidth(chOrCode) {
    const code = typeof chOrCode === 'number' ? chOrCode : chOrCode.charCodeAt(0);
    if (code === 32) return this.spaceWidth();
    const fr = this.glyphFrameForCode(code);
    const w = (fr >= 0 && fr < this.glyphWidths.length) ? this.glyphWidths[fr] : 4;
    return this.scaleQ8 >= 0 ? (w * this.scaleQ8) >> 8 : w;
  }

  // Two-pass token expansion matching DialogUi/f.java:5135-5165 (handles \{%l|%b} + %l/%b/%n + %A..%G)
  expandTokens(str, opts = null) {
    if (str == null) return '';
    let s = String(str);
    if (!opts) return s;
    const gender = opts.gender | 0; // 0=Lena, 1=Ben
    const name = opts.playerName || (gender === 0 ? 'Lena' : 'Ben');
    const vars = opts.vars || null;

    // Pass 1: gender branch \{lena|ben} and script var \%A..\%G
    s = s.replace(/\\\{([^|}]*)\|([^}]*)\}/g, (_, a, b) => (gender === 0 ? a : b));
    if (vars) {
      s = s.replace(/\\?%([A-G])/g, (_, letter) => {
        const idx = letter.charCodeAt(0) - 65;
        return idx >= 0 && idx < vars.length ? String(vars[idx]) : '';
      });
    }
    // Pass 2: character name tokens %l, %b, %n
    s = s.replace(/%l/g, gender === 0 ? name : 'Lena');
    s = s.replace(/%b/g, gender === 1 ? name : 'Ben');
    s = s.replace(/%n/g, name);
    return s;
  }

  measureText(rawStr, opts = null) {
    if (!rawStr) return { w: 0, h: this.lineHeight() };
    const str = this.expandTokens(rawStr, opts);
    let bold = !!(opts && opts.bold);
    let lineW = 0;
    let maxW = 0;
    let h = this.lineHeight();
    const step = this.lineStep();
    const emoSpr = (opts && opts.emoticonSprite) || this.emoticonSprite;

    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code === 92 && i + 1 < str.length) { // '\'
        const nx = str.charAt(++i);
        if (nx === '^') {
          bold = !bold;
        } else if (nx === '_') {
          // underline flag does not affect width
        } else if (nx === '[') {
          const end = str.indexOf(']', i + 1);
          if (end !== -1) {
            const parts = str.slice(i + 1, end).split('|');
            const animIdx = parseInt(parts[2] || '0', 10) || 0;
            let ew = this.spaceWidth() * 2;
            if (emoSpr) {
              const fIdx = emoSpr.getAnimFrame(animIdx, 0)?.frameIdx ?? animIdx;
              const eb = emoSpr.getFrameBounds(fIdx, 0, null);
              if (eb.w > 0) ew = eb.w + 2;
            }
            lineW += ew;
            i = end;
          }
        }
        continue;
      }
      if (code === 10) {
        if (lineW > maxW) maxW = lineW;
        lineW = 0;
        h += step;
        continue;
      }
      if (code === 32) {
        lineW += this.spaceWidth();
        continue;
      }
      if (code === 1 && i + 1 < str.length) {
        i++;
        continue;
      }
      if (code === 2 && i + 1 < str.length) {
        const rawFr = str.charCodeAt(++i);
        lineW += (this.glyphWidths[rawFr] ?? 4) + (bold ? 1 : 0);
        continue;
      }
      if (code < 32) continue;
      lineW += this.charWidth(code) + (bold ? 1 : 0);
    }
    if (lineW > maxW) maxW = lineW;
    return { w: maxW, h };
  }

  measureWidth(str, opts = null) {
    return this.measureText(str, opts).w;
  }

  wrapText(rawStr, maxW, opts = null) {
    const str = this.expandTokens(rawStr, opts);
    if (!str) return [];
    const lines = [];
    let bold = !!(opts && opts.bold);
    let underline = !!(opts && opts.underline);
    let pal = (opts && opts.pal !== undefined) ? opts.pal : this.defaultPal;

    const rawLines = str.split('\n');
    for (let rl = 0; rl < rawLines.length; rl++) {
      const seg = rawLines[rl];
      const words = seg.split(' ');
      let cur = '';
      let curW = 0;
      const lineStartBold = bold;
      const lineStartUl = underline;
      const lineStartPal = pal;

      for (let wi = 0; wi < words.length; wi++) {
        const word = words[wi];
        const test = cur ? `${cur} ${word}` : word;
        const tw = this.measureWidth(test, {
          bold: lineStartBold,
          emoticonSprite: (opts && opts.emoticonSprite) || this.emoticonSprite,
        });
        if (cur && tw > maxW) {
          lines.push({ text: cur, width: curW, bold: lineStartBold, underline: lineStartUl, pal: lineStartPal });
          cur = word;
          curW = this.measureWidth(word, { bold: lineStartBold, emoticonSprite: (opts && opts.emoticonSprite) || this.emoticonSprite });
        } else {
          cur = test;
          curW = tw;
        }
      }
      // Track active style flags across wrapped chunks
      for (let i = 0; i < seg.length; i++) {
        if (seg.charCodeAt(i) === 92 && i + 1 < seg.length) {
          const nx = seg.charAt(++i);
          if (nx === '^') bold = !bold;
          else if (nx === '_') underline = !underline;
          else if (nx >= '0' && nx <= '9') pal = nx.charCodeAt(0) - 48;
        }
      }
      lines.push({ text: cur, width: curW, bold: lineStartBold, underline: lineStartUl, pal: lineStartPal });
    }
    return lines;
  }

  drawString(ctx, rawStr, x, y, pal = 0, anchor = LEFT_TOP_DEFAULT, opts = null) {
    if (!ctx || !this.sprite || rawStr == null) return;
    let str = this.expandTokens(rawStr, opts);
    if (!str) return;
    const maxWidth = opts && opts.maxWidth ? opts.maxWidth : 0;
    const emoSpr = (opts && opts.emoticonSprite) || this.emoticonSprite;
    const maxChars = (opts && opts.maxChars >= 0) ? opts.maxChars : -1;

    if (maxWidth > 0) {
      const wrapped = this.wrapText(str, maxWidth, { ...opts, pal, emoticonSprite: emoSpr });
      const startLine = (opts && opts.lineIdx > 0) ? opts.lineIdx : 0;
      const maxLines = (opts && opts.lineCount > 0) ? opts.lineCount : (wrapped.length - startLine);
      const count = Math.min(maxLines, wrapped.length - startLine);
      const step = this.lineStep();
      let baseY = y;
      if (anchor & ANCHOR_BOTTOM) baseY -= step * (count - 1) + this.lineHeight();
      else if (anchor & ANCHOR_VCENTER) baseY -= (step * (count - 1) + this.lineHeight()) >> 1;

      let charsLeft = maxChars;
      let curPal = pal;
      let curBold = !!(opts && opts.bold);
      let curUl = !!(opts && opts.underline);
      for (let i = 0; i < count; i++) {
        const line = wrapped[startLine + i];
        let text = line.text;
        if (charsLeft >= 0) {
          if (charsLeft <= 0) break;
          if (text.length > charsLeft) text = text.slice(0, charsLeft);
          charsLeft -= text.length + 1;
        }
        const hAnchor = anchor & (ANCHOR_LEFT | ANCHOR_HCENTER | ANCHOR_RIGHT);
        const state = this._drawSingleLine(ctx, text, x, baseY + i * step, curPal, hAnchor, curBold, curUl, emoSpr);
        curPal = state.pal;
        curBold = state.bold;
        curUl = state.underline;
      }
      return;
    }

    if (maxChars >= 0 && str.length > maxChars) {
      str = str.slice(0, maxChars);
    }
    const lines = str.split('\n');
    const step = this.lineStep();
    let baseY = y;
    const totalH = lines.length > 0 ? (step * (lines.length - 1) + this.lineHeight()) : 0;
    if (anchor & ANCHOR_BOTTOM) baseY -= totalH;
    else if (anchor & ANCHOR_VCENTER) baseY -= totalH >> 1;

    let curPal = pal;
    let curBold = !!(opts && opts.bold);
    let curUl = !!(opts && opts.underline);
    const hAnchor = anchor & (ANCHOR_LEFT | ANCHOR_HCENTER | ANCHOR_RIGHT);
    for (let i = 0; i < lines.length; i++) {
      const state = this._drawSingleLine(ctx, lines[i], x, baseY + i * step, curPal, hAnchor, curBold, curUl, emoSpr);
      curPal = state.pal;
      curBold = state.bold;
      curUl = state.underline;
    }
  }

  _drawSingleLine(ctx, line, x, y, startPal, hAnchor, startBold, startUl, emoSpr) {
    let pal = startPal;
    let bold = startBold;
    let underline = startUl;
    const mw = this.measureWidth(line, { bold, emoticonSprite: emoSpr });
    let cx = Math.round(x);
    if (hAnchor & ANCHOR_RIGHT) cx -= mw;
    else if (hAnchor & ANCHOR_HCENTER) cx -= mw >> 1;
    const cy = Math.round(y + this.ascender);
    const ulFrame = this.glyphFrameForCode(95);
    const ulW = this.glyphWidths[ulFrame] || 4;
    const savedPal = pal;

    for (let i = 0; i < line.length; i++) {
      const code = line.charCodeAt(i);
      if (code === 92 && i + 1 < line.length) {
        const nx = line.charAt(++i);
        if (nx === '_') {
          underline = !underline;
        } else if (nx === '^') {
          bold = !bold;
        } else if (nx === '[') {
          const end = line.indexOf(']', i + 1);
          if (end !== -1) {
            const parts = line.slice(i + 1, end).split('|');
            const animIdx = parseInt(parts[2] || '0', 10) || 0;
            if (emoSpr) {
              const fIdx = emoSpr.getAnimFrame(animIdx, 0)?.frameIdx ?? animIdx;
              const eb = emoSpr.getFrameBounds(fIdx, 0, null);
              emoSpr.drawFrame(ctx, fIdx, cx - eb.minX, y + ((this.lineHeight() - eb.h) >> 1) - eb.minY, 0, 0, null);
              cx += Math.max(8, eb.w + 2);
            } else {
              cx += this.spaceWidth() * 2;
            }
            i = end;
          }
        } else {
          const np = nx.charCodeAt(0) - 48;
          if (np >= 0 && np < this.sprite.palCount) pal = np;
        }
        continue;
      }
      if (code === 32) {
        if (underline) {
          this.sprite.drawFrame(ctx, ulFrame, cx + ((this.spaceWidth() - ulW) >> 1), cy, pal, 0, null);
        }
        cx += this.spaceWidth();
        continue;
      }
      let frIdx = 0;
      if (code === 1 && i + 1 < line.length) {
        const np = line.charCodeAt(++i);
        if (np === 255) pal = savedPal;
        else if (np < this.sprite.palCount) pal = np;
        continue;
      } else if (code === 2 && i + 1 < line.length) {
        frIdx = line.charCodeAt(++i);
      } else if (code < 32) {
        continue;
      } else {
        frIdx = this.glyphFrameForCode(code);
      }
      if (frIdx < 0 || frIdx >= this.sprite.frames.length) frIdx = 0;
      const gw = this.glyphWidths[frIdx] || 4;
      this.sprite.drawFrame(ctx, frIdx, cx, cy, pal, 0, null);
      if (underline) {
        this.sprite.drawFrame(ctx, ulFrame, cx + ((gw - ulW) >> 1), cy, pal, 0, null);
      }
      if (bold) {
        this.sprite.drawFrame(ctx, frIdx, cx + 1, cy, pal, 0, null);
        cx += 1;
      }
      cx += gw;
    }
    return { pal, bold, underline };
  }
}

const LEFT_TOP_DEFAULT = ANCHOR_LEFT | ANCHOR_TOP;
