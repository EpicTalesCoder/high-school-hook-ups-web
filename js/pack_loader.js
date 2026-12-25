// Exact 1:1 binary loader & math/RNG runtime matching q.java, o.java, and f.java.
// Pure ES module, zero external dependencies.

import { versionedAssetUrl } from "./asset_url.js?v=__BUILD_VERSION__";

const LCG_MUL = 0x5DEECE66Dn;
const LCG_ADD = 0xBn;
const LCG_MASK = (1n << 48n) - 1n;

const ANGLE_QUARTER = 64;
const ANGLE_HALF = 128;
const ANGLE_THREE_Q = 192;
const ANGLE_FULL = 256;

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

export class LeReader {
  constructor(data, offset = 0, byteLength = undefined) {
    if (data instanceof Uint8Array) {
      const start = offset | 0;
      const len = byteLength === undefined ? (data.byteLength - start) : byteLength;
      this.bytes = start === 0 && len === data.byteLength ? data : data.subarray(start, start + len);
      this.view = new DataView(data.buffer, data.byteOffset + start, len);
    } else if (data instanceof ArrayBuffer) {
      this.bytes = new Uint8Array(data, offset, byteLength);
      this.view = new DataView(data, offset, byteLength);
    } else {
      throw new TypeError("LeReader expects Uint8Array or ArrayBuffer");
    }
    this._pos = 0;
    this._ok = true;
  }

  get pos() { return this._pos; }
  get length() { return this.bytes.length; }
  get remaining() { return Math.max(0, this.bytes.length - this._pos); }
  eof() { return this._pos >= this.bytes.length; }
  ok() { return this._ok; }

  seek(offset) {
    if (offset < 0 || offset > this.bytes.length) {
      this._ok = false;
      return false;
    }
    this._pos = offset;
    return true;
  }

  skip(count) {
    return this.seek(this._pos + count);
  }

  _need(n) {
    if (this._pos + n > this.bytes.length) {
      this._ok = false;
      return false;
    }
    return true;
  }

  readU8() {
    if (!this._need(1)) return 0;
    return this.view.getUint8(this._pos++);
  }

  readI8() {
    if (!this._need(1)) return 0;
    return this.view.getInt8(this._pos++);
  }

  readU16() {
    if (!this._need(2)) return 0;
    const v = this.view.getUint16(this._pos, true);
    this._pos += 2;
    return v;
  }

  readI16() {
    if (!this._need(2)) return 0;
    const v = this.view.getInt16(this._pos, true);
    this._pos += 2;
    return v;
  }

  readU32() {
    if (!this._need(4)) return 0;
    const v = this.view.getUint32(this._pos, true);
    this._pos += 4;
    return v;
  }

  readI32() {
    if (!this._need(4)) return 0;
    const v = this.view.getInt32(this._pos, true);
    this._pos += 4;
    return v;
  }

  readBytes(count) {
    if (count < 0 || !this._need(count)) return new Uint8Array(0);
    const out = this.bytes.subarray(this._pos, this._pos + count);
    this._pos += count;
    return out;
  }
}

// Exact java.util.Random 48-bit LCG (BigInt).
export class JavaRandom {
  constructor(seed = 0x12345678n) {
    this.setSeed(seed);
  }

  setSeed(seed) {
    const s = typeof seed === "bigint" ? seed : BigInt(Math.trunc(seed));
    this.state = (s ^ LCG_MUL) & LCG_MASK;
  }

  next(bits) {
    this.state = (this.state * LCG_MUL + LCG_ADD) & LCG_MASK;
    return Number(this.state >> BigInt(48 - bits));
  }

  nextInt(bound = undefined) {
    if (bound === undefined) {
      return this.next(32) | 0;
    }
    const b = bound | 0;
    if (b <= 0) return 0;
    if ((b & (b - 1)) === 0) {
      return Number((BigInt(b) * BigInt(this.next(31))) >> 31n);
    }
    let bits;
    let val;
    do {
      bits = this.next(31);
      val = bits % b;
    } while (((bits - val + (b - 1)) | 0) < 0);
    return val;
  }

  nextRange(minVal, maxVal) {
    if (maxVal <= minVal) return minVal;
    const r = this.nextInt() & 0x7FFFFFFF;
    return minVal + (r % (maxVal - minVal));
  }
}

export function floorDivPow2(v, shift) {
  return (v | 0) >> shift;
}

export function floorDiv16(v) {
  return (v | 0) >> 4;
}

export function roundQ8(vQ8) {
  return ((vQ8 | 0) + 128) >> 8;
}

export function mulQ8(aQ8, bQ8) {
  const p = BigInt(aQ8 | 0) * BigInt(bQ8 | 0) + 128n;
  return Number(p >> 8n) | 0;
}

export function divQ8(aQ8, bQ8) {
  const b = bQ8 | 0;
  if (b === 0) return 0;
  const num = BigInt(aQ8 | 0) << 9n;
  const q = num / BigInt(b) + 1n;
  return Number(q >> 1n) | 0;
}

// o.java / f.java HSV-RGB helpers (0..360, 0..255, 0..255)
export function rgbToHsv(r, g, b) {
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  const delta = max - min;
  const v = max;
  if (max === 0 || delta === 0) return [0, 0, v];
  const s = Math.trunc((delta * 255) / max);
  let h;
  if (max === r) {
    h = Math.trunc((60 * (g - b)) / delta);
    if (h < 0) h += 360;
  } else if (max === g) {
    h = 120 + Math.trunc((60 * (b - r)) / delta);
  } else {
    h = 240 + Math.trunc((60 * (r - g)) / delta);
  }
  return [h, s, v];
}

export function hsvToRgb(h, s, v) {
  let hue = ((h % 360) + 360) % 360;
  if (s <= 0) return [v, v, v];
  const sector = Math.trunc(hue / 60);
  const f = (hue % 60) * 255;
  const p = Math.trunc((v * (255 - s)) / 255);
  const q = Math.trunc((v * (255 * 60 - Math.trunc((s * f) / 255))) / (255 * 60));
  const t = Math.trunc((v * (255 * 60 - Math.trunc((s * (60 * 255 - f)) / 255))) / (255 * 60));
  switch (sector) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

export function invertPaletteRgb(rgb) {
  return (rgb ^ 0x00FFFFFF) >>> 0;
}

export function grayscalePaletteRgb(rgb) {
  const r = (rgb >>> 16) & 0xFF;
  const g = (rgb >>> 8) & 0xFF;
  const b = rgb & 0xFF;
  const lum = Math.trunc((r + g + b) / 3) & 0xFF;
  return ((rgb & 0xFF000000) | (lum << 16) | (lum << 8) | lum) >>> 0;
}

function loadIntArrayFromBlob(blob, expectedCount) {
  const r = new LeReader(blob);
  const hdr = r.readU8();
  const elemMode = hdr >> 4;
  const typeCode = hdr & 7;
  if (typeCode !== 2) return null;
  const len = (hdr & 8) ? r.readU16() : r.readU8();
  if (!r.ok() || len !== expectedCount) return null;
  const out = new Int32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = elemMode === 0 ? r.readI8() : elemMode === 1 ? r.readI16() : r.readI32();
  }
  return r.ok() ? out : null;
}

export class PackStore {
  constructor() {
    this.manifest = null;
    this.files = new Map();      // path -> Uint8Array
    this.packMeta = new Map();   // packPath -> { total, numParts, parts: [{ bytes, startIdx, count, offsets }] }
    this.strBanks = [];          // indexed by bank slot (pack index 0..38)
    this.cosLut = null;
    this.sqrtLut = null;
    this.atanLut = null;
    this.rng = new JavaRandom(0x12345678n);
    this.ready = false;
  }

  async load(manifestUrl = "assets/bin/manifest.json", onProgress = null) {
    const mResp = await fetch(versionedAssetUrl(manifestUrl));
    if (!mResp.ok) throw new Error(`Failed to fetch ${manifestUrl}: ${mResp.status}`);
    this.manifest = await mResp.json();

    const fileNames = this.manifest.files || [];
    const total = fileNames.length;
    let done = 0;
    await Promise.all(
      fileNames.map(async (fn) => {
        const url = `assets/bin/${fn}`;
        const resp = await fetch(versionedAssetUrl(url));
        if (!resp.ok) throw new Error(`Failed to fetch ${url}: ${resp.status}`);
        const buf = await resp.arrayBuffer();
        this.files.set(url, new Uint8Array(buf));
        done++;
        if (onProgress) onProgress(done, total, url);
      }),
    );

    this._indexAll();
    return this;
  }

  loadFromMap(manifest, fileByteMap) {
    this.manifest = manifest;
    this.files.clear();
    for (const [k, v] of Object.entries(fileByteMap)) {
      this.files.set(k, v instanceof Uint8Array ? v : new Uint8Array(v));
    }
    this._indexAll();
    return this;
  }

  _indexAll() {
    this.packMeta.clear();
    for (const [packPath, partUrls] of Object.entries(this.manifest.packs)) {
      const p0 = this.files.get(partUrls[0]);
      if (!p0 || p0.length < 4) continue;
      const r0 = new LeReader(p0);
      const totalEntries = r0.readU16();
      const numParts = r0.readU16();
      const starts = [];
      for (let k = 0; k < numParts; k++) starts.push(r0.readU16());
      const hdrEnd = 4 + 2 * numParts;
      const parts = [];
      for (let k = 0; k < numParts; k++) {
        const pb = this.files.get(partUrls[k]);
        if (!pb) throw new Error(`Missing split part ${partUrls[k]} for ${packPath}`);
        const offPos = k === 0 ? hdrEnd : 0;
        const count = (k === numParts - 1 ? totalEntries : starts[k + 1]) - starts[k];
        const rp = new LeReader(pb);
        rp.seek(offPos);
        const offsets = new Uint32Array(count + 1);
        for (let i = 0; i <= count; i++) offsets[i] = rp.readU32();
        parts.push({ bytes: pb, startIdx: starts[k], count, offsets });
      }
      this.packMeta.set(packPath, { totalEntries, numParts, parts });
    }

    // Index /EN string banks (39 banks, 4,266 UTF-8 strings)
    this.strBanks = [];
    const enCount = this.getPackCount("/EN");
    for (let bi = 0; bi < enCount; bi++) {
      const blob = this.openPackEntry("/EN", bi);
      if (!blob || blob.length < 5) {
        this.strBanks.push({ bankId: -1, count: 0, offsets: new Uint32Array(1), blob: new Uint8Array(0) });
        continue;
      }
      const r = new LeReader(blob);
      const bankId = r.readU8();
      const rawCount = r.readU32();
      const count = Math.min(rawCount, 512);
      const offsets = new Uint32Array(count + 1);
      offsets[0] = 0;
      for (let i = 1; i <= count; i++) offsets[i] = r.readU32();
      const strBlob = blob.subarray(r.pos, r.pos + offsets[count]);
      this.strBanks.push({ bankId, count, offsets, blob: strBlob });
    }

    // Load /1 cos & sqrt LUTs (q.java:407-412, MathRng.cpp)
    const cosBlob = this.openPackEntry("/1", 0);
    const sqrtBlob = this.openPackEntry("/1", 1);
    this.cosLut = cosBlob ? loadIntArrayFromBlob(cosBlob, 65) : null;
    this.sqrtLut = sqrtBlob ? loadIntArrayFromBlob(sqrtBlob, 256) : null;
    this.atanLut = null;
    this.ready = true;
  }

  hasPack(packPath) {
    return this.packMeta.has(packPath);
  }

  getPackCount(packPath) {
    const meta = this.packMeta.get(packPath);
    return meta ? meta.totalEntries : 0;
  }

  openPackEntry(packPath, entryIdx) {
    const meta = this.packMeta.get(packPath);
    if (!meta || entryIdx < 0 || entryIdx >= meta.totalEntries) return null;
    let p = meta.numParts - 1;
    while (p >= 0 && meta.parts[p].startIdx > entryIdx) p--;
    if (p < 0) return null;
    const part = meta.parts[p];
    const localIdx = entryIdx - part.startIdx;
    const start = part.offsets[localIdx];
    const end = part.offsets[localIdx + 1];
    if (end <= start) return new Uint8Array(0);
    const tag = part.bytes[start];
    if (tag >= 127) {
      throw new Error(`Unexpected LZMA-compressed entry in ${packPath}[${entryIdx}]`);
    }
    return part.bytes.subarray(start + 1, end);
  }

  openPackEntryWithType(packPath, entryIdx) {
    const meta = this.packMeta.get(packPath);
    if (!meta || entryIdx < 0 || entryIdx >= meta.totalEntries) return null;
    let p = meta.numParts - 1;
    while (p >= 0 && meta.parts[p].startIdx > entryIdx) p--;
    if (p < 0) return null;
    const part = meta.parts[p];
    const localIdx = entryIdx - part.startIdx;
    const start = part.offsets[localIdx];
    const end = part.offsets[localIdx + 1];
    if (end <= start) return { typeId: -1, data: new Uint8Array(0) };
    return { typeId: part.bytes[start], data: part.bytes.subarray(start + 1, end) };
  }

  decodeImg04(name) {
    const url = this.manifest?.images?.[name];
    const bytes = url ? this.files.get(url) : null;
    if (!bytes || bytes.length < 12) return null;
    const r = new LeReader(bytes);
    const m0 = r.readU8(), m1 = r.readU8(), m2 = r.readU8(), m3 = r.readU8();
    if (m0 !== 0x49 || m1 !== 0x4D || m2 !== 0x47 || m3 !== 0x42) return null; // "IMGB"
    const w = r.readU16();
    const h = r.readU16();
    const ncol = r.readU16();
    const hasTrans = r.readU16() !== 0;
    const pals = new Uint16Array(ncol);
    for (let i = 0; i < ncol; i++) pals[i] = r.readU16();
    const px = r.readBytes(w * h);
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < px.length; i++) {
      const ci = px[i];
      if (hasTrans && ci === 0) continue;
      const v = ci < ncol ? pals[ci] : 0;
      const o = i * 4;
      rgba[o] = (v & 31) << 3;
      rgba[o + 1] = ((v >> 5) & 31) << 3;
      rgba[o + 2] = ((v >> 10) & 31) << 3;
      rgba[o + 3] = 255;
    }
    return { w, h, rgba, hasTrans };
  }

  getString(strId) {
    const id = strId | 0;
    if (id < 0) return "";
    const bankIdx = id >> 9;
    const idx = id & 511;
    const bank = this.strBanks[bankIdx];
    if (!bank || idx >= bank.count) return "";
    const start = bank.offsets[idx];
    const end = bank.offsets[idx + 1];
    if (end <= start) return "";
    return utf8Decoder.decode(bank.blob.subarray(start, end));
  }

  getStringCount() {
    let n = 0;
    for (const b of this.strBanks) n += b.count;
    return n;
  }

  // Angle domain: 0..255 (256 = 360 deg), matching q.java & MathRng.cpp.
  cosQ8(angle256) {
    if (!this.cosLut) return Math.round(Math.cos((angle256 * Math.PI) / 128) * 256);
    let a = angle256 | 0;
    if (a < 0) a = -a;
    a &= ANGLE_FULL - 1;
    if (a <= ANGLE_QUARTER) return this.cosLut[a];
    if (a < ANGLE_HALF) return -this.cosLut[ANGLE_HALF - a];
    if (a <= ANGLE_THREE_Q) return -this.cosLut[a - ANGLE_HALF];
    return this.cosLut[ANGLE_FULL - a];
  }

  sinQ8(angle256) {
    return this.cosQ8(ANGLE_QUARTER - (angle256 | 0));
  }

  // Degree convenience wrapper matching 0..360 -> 0..255
  cosDegQ8(deg) {
    return this.cosQ8(Math.trunc((deg * ANGLE_FULL) / 360));
  }

  sinDegQ8(deg) {
    return this.sinQ8(Math.trunc((deg * ANGLE_FULL) / 360));
  }

  _ensureAtanLut() {
    if (this.atanLut) return;
    const tanQ8 = (ang) => {
      const c = this.cosQ8(ang);
      if (c === 0) return 0x7FFFFFFF;
      return Math.trunc((this.cosQ8(ANGLE_QUARTER - ang) << 8) / c);
    };
    this.atanLut = new Int32Array(257);
    for (let i = 1; i <= 256; i++) {
      let found = ANGLE_QUARTER;
      for (let a = 0; a < ANGLE_QUARTER; a++) {
        if (tanQ8(a) <= i && i < tanQ8(a + 1)) {
          found = a;
          break;
        }
      }
      this.atanLut[i] = found;
    }
  }

  atan2Q8(dy, dx) {
    this._ensureAtanLut();
    if (dy === 0) return dx > 0 ? ANGLE_QUARTER : dx === 0 ? 0 : ANGLE_THREE_Q;
    if (dy > 0) {
      if (dx >= 0) {
        return dy >= dx
          ? this.atanLut[Math.trunc((dx * 256) / dy)]
          : ANGLE_QUARTER - this.atanLut[Math.trunc((dy * 256) / dx)];
      }
      const adx = -dx;
      return dy >= adx
        ? ANGLE_FULL - this.atanLut[Math.trunc((adx * 256) / dy)]
        : ANGLE_THREE_Q + this.atanLut[Math.trunc((dy * 256) / adx)];
    }
    const ady = -dy;
    if (dx >= 0) {
      return ady >= dx
        ? ANGLE_HALF - this.atanLut[Math.trunc((dx * 256) / ady)]
        : ANGLE_QUARTER + this.atanLut[Math.trunc((ady * 256) / dx)];
    }
    const adx = -dx;
    return ady >= adx
      ? ANGLE_HALF + this.atanLut[Math.trunc((adx * 256) / ady)]
      : ANGLE_THREE_Q - this.atanLut[Math.trunc((ady * 256) / adx)];
  }

  isqrt(val) {
    const v = val | 0;
    if (!this.sqrtLut) return v > 0 ? Math.floor(Math.sqrt(v)) : 0;
    if (v >= 65536) {
      if (v >= 16777216) {
        if (v >= 268435456) {
          return v >= 1073741824 ? (this.sqrtLut[v >> 24] << 8) : (this.sqrtLut[v >> 22] << 7);
        }
        return v >= 67108864 ? (this.sqrtLut[v >> 20] << 6) : (this.sqrtLut[v >> 18] << 5);
      }
      if (v >= 1048576) {
        return v >= 4194304 ? (this.sqrtLut[v >> 16] << 4) : (this.sqrtLut[v >> 14] << 3);
      }
      return v >= 262144 ? (this.sqrtLut[v >> 12] << 2) : (this.sqrtLut[v >> 10] << 1);
    }
    if (v >= 256) {
      if (v >= 4096) {
        return v >= 16384 ? this.sqrtLut[v >> 8] : (this.sqrtLut[v >> 6] >> 1);
      }
      return v >= 1024 ? (this.sqrtLut[v >> 4] >> 2) : (this.sqrtLut[v >> 2] >> 3);
    }
    return v >= 0 ? (this.sqrtLut[v] >> 4) : 0;
  }

  balloonFlightTimeMs(gravityQ8, heightPx) {
    const gHalf = roundQ8(mulQ8(128, gravityQ8));
    const disc = this.isqrt(300 * 300 - (gHalf << 2) * -heightPx);
    const num = -300 + disc;
    const denom = gHalf << 1;
    if (denom === 0) return 0;
    return roundQ8(divQ8(num << 8, denom << 8) * 1000);
  }

  balloonPosY(gravityQ8, timeMs) {
    const t1 = Math.trunc(((300 << 8) * timeMs) / 1000);
    const t2 = Math.trunc((Math.trunc((mulQ8(128, gravityQ8) * timeMs) / 1000) * timeMs) / 1000);
    return t1 + t2;
  }
}

export default PackStore;
