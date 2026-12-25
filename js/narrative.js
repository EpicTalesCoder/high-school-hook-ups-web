// 1:1 HTML5 port of High School Hook Ups Narrative / Script / Conversation Engine:
// - DiaVm: d.java, k.java, l.java, p.java, r.java (/DIA[0..25] RPN VM + 24 host commands)
// - ScriptVm: f.java:9640-11971, 15974-17113, 2000-2538 (opcodes 110..167, cine 11..66, S())
// - DialogUi: F=1 Dialog, F=7 Conversation, F=8 ConvResult, F=9 LevelUp, F=5 CloseupOverlay
//   using real /7[21,41,44,46], /PORTRAITS[0..13]+/13..26, /CHARACTERS, and /3[1..3] BitmapFonts.

import { LeReader, divQ8, roundQ8 } from "./pack_loader.js?v=__BUILD_VERSION__";
import { charPaletteForOutfit } from "./world.js?v=__BUILD_VERSION__";

const TAG_OP = 0x40000000;
const TAG_HOST_CALL = 0x60000000;
const TAG_VAR = 0x20000000;
const TAG_INT = 0x10000000;
const VAL_MASK = 0x8fffffff;
const SIGN_BIT = 0x80000000;
const SIGN_EXT = 0x70000000;
const BOOL_TRUE = 1;
const BOOL_FALSE = 0;

// Exact f.java:161 dialog box animation state table: z[ej][side] (side 0=NPC, 1=player)
const DIALOG_BOX_ANIMS = [
  [-1, -1],
  [2, 5],
  [1, 4],
  [0, 3],
];

// Exact f.java:168 script SFX lookup table q[31]
const SCRIPT_SFX_TABLE = [
  0, 1, 2, 3, -1, -1, 4, 5, 6, 7, 8, -1, -1, -1, -1, -1,
  -1, 12, 16, 14, -1, -1, -1, -1, -1, 9, 10, 11, 13, 14, 15,
];

const HIDDEN_FLAG_BIT = 0x00800000;
const DIA_MAX_PREVIEW_DEPTH = 48;
const CINE_PAYLOAD_LEN = {
  11: 4, 12: 4, 13: 5,
  21: 4, 22: 1, 23: 4, 24: 4,
  31: 4, 32: 2, 34: 4, 35: 6, 36: 8, 37: 2, 38: 4, 39: 6,
  41: 4, 42: 1, 43: 4, 44: 4,
  50: 4,
  60: 6, 61: 6, 62: 2, 63: 8, 64: 2, 65: 6, 66: 6,
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function safeDiv(a, b) {
  if (b === 0) return 0;
  if (a === -2147483648 && b === -1) return -2147483648;
  return (a / b) | 0;
}

function safeMod(a, b) {
  if (b === 0) return 0;
  if (a === -2147483648 && b === -1) return 0;
  return (a % b) | 0;
}

function isOp(w) { return (w & TAG_OP) !== 0; }
function isVar(w) { return (w & TAG_VAR) !== 0; }
function isInt(w) { return (w & TAG_INT) !== 0; }
function isBool(w) { return (w & TAG_INT) === 0; }

function extractVal(w) {
  if (isOp(w)) return w & 0xffff;
  if ((w & SIGN_BIT) !== 0) return (w | SIGN_EXT) | 0;
  return (w & VAL_MASK) | 0;
}

function packInt(v) {
  return (((v | 0) & VAL_MASK) | TAG_INT) | 0;
}

function stripInlineIcons(str) {
  if (!str) return "";
  return str.replace(/_?\\\[[^\]]*\]/g, "");
}

// Exact 2-pass token expansion matching f.java:5065-5165.
export function expandRichText(src, genderId, playerName, scriptVars, packs, keepIcons = true) {
  if (!src) return "";
  let s = String(src);
  // Pass 1a: \%A..\%G -> scriptVars[0..6]
  s = s.replace(/\\%([A-Ga-g])/g, (_, ch) => {
    const idx = ch.toUpperCase().charCodeAt(0) - 65;
    return scriptVars && idx >= 0 && idx < scriptVars.length ? String(scriptVars[idx] | 0) : "0";
  });
  // Pass 1b: \{a|b\} -> genderId==0 takes first branch
  while (true) {
    const start = s.indexOf("\\{");
    if (start === -1) break;
    const bar = s.indexOf("|", start + 2);
    if (bar === -1) break;
    const end = s.indexOf("}", bar + 1);
    if (end === -1) break;
    const chosen = genderId === 0 ? s.slice(start + 2, bar) : s.slice(bar + 1, end);
    s = s.slice(0, start) + chosen + s.slice(end + 1);
  }
  // Pass 2: %l / %b (runs after \{...} so \{%l|%b} resolves!)
  const lenaDef = packs?.getString?.(560) || "Lena";
  const benDef = packs?.getString?.(559) || "Ben";
  s = s.replace(/%([lb])/g, (_, code) => {
    if (code === "l") return genderId === 0 && playerName ? playerName : lenaDef;
    return genderId === 1 && playerName ? playerName : benDef;
  });
  if (!keepIcons) {
    s = stripInlineIcons(s);
  }
  return s;
}

// ---------------------------------------------------------------------------
// DiaVm — Exact 1:1 port of d.java, k.java, l.java, p.java, r.java
// ---------------------------------------------------------------------------
export class DiaVm {
  constructor() {
    this.host = null;
    this.clear();
  }

  setHost(host) {
    this.host = host;
  }

  clear() {
    this.loaded = false;
    this.loadedIndex = -1;
    this.nodes = [];
    this.defaultNode = -1;
    this.entries = [];
    this.activeEntry = null;
    this.currentNode = -1;
    this.returnEntryId = -1;
    this.boolVars = [false];
    this.intVars = [0];
    this.stack = new Int32Array(32);
    this.sp = 0;
    this.lastReturnReg = BOOL_TRUE;
    this.cache = new Array(24).fill(null);
    this.filterCmd = -1;
    this.previewMax = -2147483648;
    this.previewMin = 2147483647;
    this.unknownOpCount = 0;
    this.unknownHostFnCount = 0;
    this.lastUnknownOp = -1;
    this.lastUnknownHostFn = -1;
    this.previewDepthOverflowed = false;
  }

  clearCache() {
    this.filterCmd = -1;
    for (let i = 0; i < 24; i++) {
      if (this.cache[i]) this.cache[i].fill(0);
    }
  }

  setCacheScalar(slot, val) {
    if (slot < 0 || slot >= 24) return;
    if (!this.cache[slot] || this.cache[slot].length !== 1) {
      this.cache[slot] = [val | 0];
    } else {
      this.cache[slot][0] = val | 0;
    }
  }

  getCache(slot, idx = 0, fallback = 0) {
    const arr = this.cache[slot];
    return arr && idx >= 0 && idx < arr.length ? arr[idx] | 0 : fallback;
  }

  getCacheArray(slot) {
    const arr = this.cache[slot];
    return arr ? arr.slice() : [];
  }

  resetPreviewBounds() {
    this.previewMax = -2147483648;
    this.previewMin = 2147483647;
  }

  loadFromPack(packs, diaIndex) {
    this.clear();
    if (!packs || diaIndex < 0 || diaIndex >= 26) return false;
    const data = packs.openPackEntry("/DIA", diaIndex);
    if (!this.loadFromBytes(data)) return false;
    this.loadedIndex = diaIndex;
    return true;
  }

  _readExprList(r) {
    const count = r.readU8();
    if (!r.ok()) return null;
    const list = [];
    for (let i = 0; i < count; i++) {
      const tokCount = r.readI16();
      if (!r.ok() || tokCount < 0) return null;
      const toks = new Int32Array(tokCount);
      for (let t = 0; t < tokCount; t++) {
        toks[t] = r.readI32();
      }
      if (!r.ok()) return null;
      list.push(toks);
    }
    return list;
  }

  loadFromBytes(data) {
    this.clear();
    if (!data || data.length < 5) return false;
    // Entry 24 in /DIA is a 25-byte 0x05DF BSprite asset, not a dialogue graph.
    if (data[0] === 0xdf && data[1] === 0x05) return false;

    const r = new LeReader(data);
    const nNodes = r.readI16();
    if (!r.ok() || nNodes < 0 || nNodes > 256) return false;

    const nodes = [];
    for (let i = 0; i < nNodes; i++) {
      r.readI16(); // unused node field
      const hasChoice = r.readU8() !== 0;
      const autoSkip = r.readU8() !== 0;
      const enterExprs = this._readExprList(r);
      if (!enterExprs) return false;
      const nEdges = r.readU8();
      if (!r.ok()) return false;
      const edges = [];
      for (let e = 0; e < nEdges; e++) {
        const dst = r.readI16();
        const guardExprs = this._readExprList(r);
        if (!guardExprs) return false;
        edges.push({ dst, guards: guardExprs, passed: false });
      }
      nodes.push({
        hasChoice,
        autoSkip,
        enterExprs,
        edges,
        passedCount: 0,
      });
    }

    const defNode = r.readI16();
    const nEntries = r.readU8();
    if (!r.ok()) return false;
    const entries = [];
    for (let i = 0; i < nEntries; i++) {
      const entryId = r.readI32();
      const startNode = r.readI16();
      if (!r.ok()) return false;
      entries.push({ entryId, startNode });
    }
    if (!r.ok() || r.pos !== data.length) return false;

    this.nodes = nodes;
    this.defaultNode = defNode >= 0 && defNode < nNodes ? defNode : -1;
    this.entries = entries;
    this.loaded = true;
    return true;
  }

  _push(w) {
    if (this.sp < this.stack.length) {
      this.stack[this.sp++] = w | 0;
    }
  }

  _pop() {
    if (this.sp <= 0) return BOOL_FALSE;
    return this.stack[--this.sp] | 0;
  }

  _readOperand(w) {
    if (!isVar(w)) return extractVal(w);
    const idx = extractVal(w);
    if (isBool(w)) return this.boolVars[idx] ? 1 : 0;
    return this.intVars[idx] | 0;
  }

  _assignOperand(target, val, mutate) {
    const idx = extractVal(target);
    if (isBool(target)) {
      if (mutate && idx >= 0 && idx < this.boolVars.length) {
        this.boolVars[idx] = val !== 0;
      }
      return val !== 0 ? BOOL_TRUE : BOOL_FALSE;
    }
    if (mutate && idx >= 0 && idx < this.intVars.length) {
      this.intVars[idx] = val | 0;
    }
    return packInt(val);
  }

  _executeHostFn(fnId, args, mutate) {
    const h = this.host || {};
    const a0 = args.length > 0 ? args[0] | 0 : 0;
    const a1 = args.length > 1 ? args[1] | 0 : 0;
    const writeCache = (slot, src) => {
      this.cache[slot] = src.map((x) => x | 0);
    };

    switch (fnId) {
      case 0: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        const gender = h.getGender ? h.getGender() : 0;
        if (gender !== 0 && args.length >= 2) args[0] = args[1];
        writeCache(16, args);
        return;
      }
      case 1:
      case 4:
      case 13:
      case 15:
      case 16:
      case 17:
      case 21: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        writeCache(fnId, args);
        return;
      }
      case 2: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        if (mutate && h.cameraShake) h.cameraShake(a0, a1);
        // Intentional bytecode fall-through matching p.java:52-71 (case 2 -> 11 -> 19)
      }
      // falls through
      case 11: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        if (mutate && h.setFade) h.setFade(a0);
        // Intentional bytecode fall-through matching p.java:60-71 (case 11 -> 19)
      }
      // falls through
      case 19: {
        const mood = h.getMood ? h.getMood() : 0;
        this.lastReturnReg = packInt(mood);
        return;
      }
      case 3: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        const gender = h.getGender ? h.getGender() : 0;
        if (gender !== 0 && args.length >= 2) args[0] = args[1];
        writeCache(15, args);
        return;
      }
      case 5: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        if (mutate && h.vibrate) h.vibrate(a0);
        return;
      }
      case 6: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        if (h.setMoodTarget) h.setMoodTarget(a0);
        return;
      }
      case 7: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        writeCache(7, args);
        const nextPreview = clamp(this.getCache(0, 0, 0) + a0, 0, 100);
        this.setCacheScalar(0, nextPreview);
        if (mutate) {
          const curMood = h.getMood ? h.getMood() : 0;
          const maxMood = h.getMoodMax ? h.getMoodMax() : 100;
          if (h.playSfx) h.playSfx(a0 > 0 ? 16 : 12);
          if (h.setMood) h.setMood(clamp(curMood + a0, 0, maxMood));
        }
        return;
      }
      case 8:
      case 23: {
        // Original p.java calls h.a(int), which always returns false (h.java:228-230).
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        return;
      }
      case 9: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        if (h.setMoodMax) h.setMoodMax(a0);
        return;
      }
      case 10: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        if (h.setMood) h.setMood(a0);
        if (h.setMoodDisplay) h.setMoodDisplay(a0);
        return;
      }
      case 12: {
        const target = h.getMoodTarget ? h.getMoodTarget() : 0;
        this.lastReturnReg = packInt(target);
        return;
      }
      case 18: {
        const val = h.getScriptVar ? h.getScriptVar(a0) : 0;
        this.lastReturnReg = packInt(val);
        return;
      }
      case 20: {
        if (this.filterCmd !== -1 && fnId !== this.filterCmd) return;
        if (h.setDialogParam) h.setDialogParam(a0);
        return;
      }
      case 22: {
        const gender = h.getGender ? h.getGender() : 0;
        this.lastReturnReg = packInt(gender);
        return;
      }
      case 14:
      default: {
        this.unknownHostFnCount++;
        this.lastUnknownHostFn = fnId;
        return;
      }
    }
  }

  evalTokens(tokens, mutate) {
    if (!tokens || tokens.length === 0) return true;
    this.sp = 0;
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i] | 0;
      if (!isOp(w)) {
        this._push(w);
        continue;
      }
      if ((w & TAG_HOST_CALL) === TAG_HOST_CALL) {
        const fnId = extractVal(w);
        const argc = (w >> 16) & 0xff;
        this.lastReturnReg = BOOL_TRUE;
        const args = new Array(argc);
        for (let k = argc - 1; k >= 0; k--) {
          args[k] = this._readOperand(this._pop());
        }
        this._executeHostFn(fnId, args, mutate);
        this._push(this.lastReturnReg);
        continue;
      }

      const op = extractVal(w);
      if (op === 5 || op === 30 || op === 23 || op === 25) {
        const rhs = this._pop();
        let out = BOOL_TRUE;
        if (isBool(rhs) && op === 5) {
          out = this._readOperand(rhs) === 0 ? BOOL_TRUE : BOOL_FALSE;
        } else if (isInt(rhs)) {
          if (op === 30) out = packInt(~this._readOperand(rhs));
          else if (op === 25) out = packInt(-this._readOperand(rhs));
          else if (op === 23) out = rhs;
          else { this.unknownOpCount++; this.lastUnknownOp = op; }
        } else {
          this.unknownOpCount++;
          this.lastUnknownOp = op;
        }
        this._push(out);
        continue;
      }

      if (op === 16) {
        const fVal = this._pop();
        const tVal = this._pop();
        const cond = this._pop();
        if (isBool(cond)) {
          this._push(this._readOperand(cond) !== 0 ? tVal : fVal);
        } else {
          this.unknownOpCount++;
          this.lastUnknownOp = op;
          this._push(BOOL_TRUE);
        }
        continue;
      }

      const rhsW = this._pop();
      const lhsW = this._pop();
      let out = BOOL_TRUE;
      let handled = true;

      if (isBool(rhsW) && isBool(lhsW)) {
        const rb = this._readOperand(rhsW) !== 0;
        const lb = this._readOperand(lhsW) !== 0;
        switch (op) {
          case 22: out = lb && rb ? BOOL_TRUE : BOOL_FALSE; break;
          case 1: out = lb || rb ? BOOL_TRUE : BOOL_FALSE; break;
          case 19: out = lb === rb ? BOOL_TRUE : BOOL_FALSE; break;
          case 4: out = lb !== rb ? BOOL_TRUE : BOOL_FALSE; break;
          case 14:
            if (isVar(lhsW)) out = this._assignOperand(lhsW, rb ? 1 : 0, mutate);
            else handled = false;
            break;
          default: handled = false; break;
        }
      } else if (isInt(rhsW) && isInt(lhsW)) {
        const ri = this._readOperand(rhsW);
        const li = this._readOperand(lhsW);
        switch (op) {
          case 19: out = li === ri ? BOOL_TRUE : BOOL_FALSE; break;
          case 4: out = li !== ri ? BOOL_TRUE : BOOL_FALSE; break;
          case 17: out = li > ri ? BOOL_TRUE : BOOL_FALSE; break;
          case 0: out = li >= ri ? BOOL_TRUE : BOOL_FALSE; break;
          case 15: out = li < ri ? BOOL_TRUE : BOOL_FALSE; break;
          case 2: out = li <= ri ? BOOL_TRUE : BOOL_FALSE; break;
          case 9: out = packInt((li + ri) | 0); break;
          case 11: out = packInt((li - ri) | 0); break;
          case 10: out = packInt(Math.imul(li, ri)); break;
          case 12: out = packInt(safeDiv(li, ri)); break;
          case 6: out = packInt(safeMod(li, ri)); break;
          case 8: out = packInt(li & ri); break;
          case 28: out = packInt(li | ri); break;
          case 24: out = packInt(li ^ ri); break;
          case 14: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, ri, mutate); break;
          case 29: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, (li + ri) | 0, mutate); break;
          case 27: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, (li - ri) | 0, mutate); break;
          case 21: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, li & ri, mutate); break;
          case 20: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, li | ri, mutate); break;
          case 7: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, li ^ ri, mutate); break;
          case 18: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, Math.imul(li, ri), mutate); break;
          case 26: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, safeDiv(li, ri), mutate); break;
          case 3: handled = isVar(lhsW); if (handled) out = this._assignOperand(lhsW, safeMod(li, ri), mutate); break;
          default: handled = false; break;
        }
      } else {
        handled = false;
      }

      if (!handled) {
        this.unknownOpCount++;
        this.lastUnknownOp = op;
        out = BOOL_TRUE;
      }
      this._push(out);
    }

    if (this.sp !== 1) return true;
    const top = this.stack[0];
    if (top !== BOOL_TRUE && top !== BOOL_FALSE) {
      this._pop();
      return true;
    }
    return this._pop() === BOOL_TRUE;
  }

  _evalExprList(exprs, mutate) {
    if (!exprs || exprs.length === 0) return true;
    let all = true;
    for (let i = 0; i < exprs.length; i++) {
      const res = this.evalTokens(exprs[i], mutate);
      all = res && all;
    }
    return all;
  }

  _evalNodeGuards(nodeIdx, mutate) {
    const node = this.nodes[nodeIdx];
    if (!node) return;
    let passCount = 0;
    for (let e = 0; e < node.edges.length; e++) {
      const edge = node.edges[e];
      edge.passed = edge.guards.length === 0 ? true : this._evalExprList(edge.guards, mutate);
      if (edge.passed) passCount++;
    }
    node.passedCount = passCount;
  }

  _evalNodeEnter(nodeIdx, mutate) {
    const node = this.nodes[nodeIdx];
    if (!node) return;
    this._evalExprList(node.enterExprs, mutate);
  }

  _evalNodeAndGuards(nodeIdx, mutate) {
    this._evalNodeGuards(nodeIdx, mutate);
    this._evalNodeEnter(nodeIdx, mutate);
  }

  _resolveChoiceNode(nodeIdx, choiceIdx) {
    const node = this.nodes[nodeIdx];
    if (!node || node.edges.length === 0) return -1;
    let skipped = 0;
    let idx = 0;
    let picked = 0;
    do {
      if (!node.edges[idx].passed) skipped++;
      picked = idx++;
    } while (idx < node.edges.length && picked - skipped < choiceIdx);
    const edge = node.edges[picked];
    return edge.passed && edge.dst >= 0 && edge.dst < this.nodes.length ? edge.dst : -1;
  }

  saveVars() {
    return { b: this.boolVars.slice(), i: this.intVars.slice() };
  }

  loadVars(snap) {
    this.boolVars = snap.b.slice();
    this.intVars = snap.i.slice();
  }

  startEntry(entryId) {
    if (!this.loaded) return false;
    this.clearCache();
    if (this.defaultNode >= 0 && this.returnEntryId < 0) {
      this._evalNodeEnter(this.defaultNode, true);
    }
    this.activeEntry = this.entries.find((e) => e.entryId === entryId) || null;
    this.currentNode = -1;
    if (!this.activeEntry) {
      this.returnEntryId = -1;
      return false;
    }
    let next = this.activeEntry.startNode;
    let guard = 0;
    while (next >= 0 && next < this.nodes.length && this.nodes[next].autoSkip && guard++ < this.nodes.length) {
      this.currentNode = next;
      this._evalNodeAndGuards(this.currentNode, true);
      next = this._resolveChoiceNode(this.currentNode, 0);
    }
    this.returnEntryId = -1;
    return true;
  }

  step() {
    if (!this.loaded || !this.activeEntry) return false;
    let guard = 0;
    do {
      if (++guard > this.nodes.length * 2 + 4) return false;
      if (this.currentNode < 0) {
        const s = this.activeEntry.startNode;
        if (s < 0 || s >= this.nodes.length) return false;
        this.currentNode = s;
      } else {
        if (this.nodes[this.currentNode].hasChoice) return false;
        const next = this._resolveChoiceNode(this.currentNode, 0);
        if (next < 0) {
          if (this.returnEntryId <= 0) return false;
          if (!this.startEntry(this.returnEntryId)) return false;
          if (this.currentNode < 0) continue;
        } else {
          this.currentNode = next;
        }
      }
      this._evalNodeAndGuards(this.currentNode, true);
    } while (this.currentNode >= 0 && this.nodes[this.currentNode].autoSkip);
    return this.currentNode >= 0;
  }

  previewCurrentNode() {
    if (this.currentNode >= 0) {
      this._evalNodeEnter(this.currentNode, false);
    }
  }

  getChoiceCount() {
    const node = this.nodes[this.currentNode];
    return node && node.hasChoice ? node.passedCount : 0;
  }

  getPrimaryStringId() {
    return this.getCache(4, 0, -1);
  }

  previewChoices(cacheSlot) {
    const node = this.nodes[this.currentNode];
    if (!node || !node.hasChoice) return [];
    const out = new Array(node.passedCount);
    for (let i = 0; i < node.passedCount; i++) {
      this.setCacheScalar(cacheSlot, 0);
      const child = this._resolveChoiceNode(this.currentNode, i);
      if (child >= 0) this._evalNodeEnter(child, false);
      out[i] = this.getCache(cacheSlot, 0, 0);
    }
    this._evalNodeEnter(this.currentNode, false);
    return out;
  }

  previewChoice(choiceIdx) {
    const node = this.nodes[this.currentNode];
    if (!node || !node.hasChoice || choiceIdx < 0 || choiceIdx >= node.passedCount) return;
    const child = this._resolveChoiceNode(this.currentNode, choiceIdx);
    if (child >= 0) this._evalNodeEnter(child, false);
  }

  selectChoice(choiceIdx) {
    const node = this.nodes[this.currentNode];
    if (!node || !node.hasChoice || choiceIdx < 0 || choiceIdx >= node.passedCount) return false;
    const child = this._resolveChoiceNode(this.currentNode, choiceIdx);
    if (child < 0) return false;
    this.currentNode = child;
    this._evalNodeAndGuards(this.currentNode, true);
    return true;
  }

  // Iterative traversal matching p.java:293-323 (depth cap 48 covers dia[6] max depth 36).
  previewReachableBounds(cacheSlot, filterCmd, nodeIdx, mutate) {
    if (!this.loaded || nodeIdx < 0 || nodeIdx >= this.nodes.length) return;
    const stack = [];
    const pushFrame = (target) => {
      if (target < 0 || target >= this.nodes.length) return;
      if (stack.length >= DIA_MAX_PREVIEW_DEPTH) {
        this.previewDepthOverflowed = true;
        return;
      }
      this.filterCmd = filterCmd;
      this._evalNodeGuards(target, mutate);
      this._evalNodeEnter(target, mutate);
      stack.push({
        nodeIdx: target,
        nextChild: 0,
        passedCount: this.nodes[target].passedCount,
        saved: this.saveVars(),
      });
    };

    pushFrame(nodeIdx);
    let safety = 0;
    while (stack.length > 0 && ++safety < 60000) {
      const top = stack[stack.length - 1];
      if (top.nextChild < top.passedCount) {
        const ci = top.nextChild++;
        const child = this._resolveChoiceNode(top.nodeIdx, ci);
        if (child >= 0) {
          pushFrame(child);
          continue;
        }
        this.loadVars(top.saved);
        this._evalNodeGuards(top.nodeIdx, mutate);
        continue;
      }
      this.filterCmd = -1;
      const sc = this.getCache(cacheSlot, 0, 0);
      if (sc < this.previewMin) this.previewMin = sc;
      if (sc > this.previewMax) this.previewMax = sc;
      stack.pop();
      if (stack.length > 0) {
        const parent = stack[stack.length - 1];
        this.loadVars(parent.saved);
        this._evalNodeGuards(parent.nodeIdx, mutate);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// ScriptVm — Exact 1:1 port of f.java:10867-11971, 15974-17113, 2000-2538
// ---------------------------------------------------------------------------
export class ScriptVm {
  constructor() {
    this.host = null;
    this.clear();
  }

  setHost(host) {
    this.host = host;
  }

  clear() {
    this.resetForChapterLoad();
    this.vars = new Int32Array(17);
    this.resetQuests();
    this.forcedNpcs = new Int32Array(5).fill(-1);
    this.radarTargets = new Int32Array(10);
    this.storyProgress = 0;
    this.timerMs = 0;
    this.timerTriggerId = 0;
    this.timerVisible = false;
    this.timerActive = false;
    this.radarActive = false;
    this.flagVar7 = false;
  }

  resetForChapterLoad() {
    this.scriptBytes = [];
    this.triggers = [];
    this.triggerQueue = [];
    this.callStack = [];
    this.pc = 0;
    this.remaining = 0;
    this.activeTriggerIdx = -1;
    this.running = false;
    this.inlineCine = false;
    this.scriptWaitFlag = false;
    this.randomPickCounter = 0;
    this.diaIds = [];
    this.outfitBlocks = [];
    this.seenMinigamesMask = 0;

    this.cineData = null;
    this.cineGroups = [];
    this.cineTracks = [];
    this.activeCineBase = 0;
    this.activeCineCount = 0;
    this.nextCineId = -1;
    this.postCineFrames = 0;
    this.cineSkippable = false;
    this.cineFollowActor = false;
    this.cineCameraUpdated = false;

    this.unknownScriptOpCount = 0;
    this.unknownCineOpCount = 0;
    this.unknownActionCount = 0;
    this.lastUnknownScriptOp = -1;
    this.lastUnknownCineOp = -1;
    this.lastUnknownAction = -1;
  }

  _readArgI16(argIndex, basePc = this.pc) {
    const off = basePc + 2 + argIndex * 2;
    if (off < 0 || off + 1 >= this.scriptBytes.length) return 0;
    const u16 = (this.scriptBytes[off] & 0xff) | ((this.scriptBytes[off + 1] & 0xff) << 8);
    return u16 & 0x8000 ? u16 - 0x10000 : u16;
  }

  _readArgU16(argIndex, basePc = this.pc) {
    const off = basePc + 2 + argIndex * 2;
    if (off < 0 || off + 1 >= this.scriptBytes.length) return 0;
    return (this.scriptBytes[off] & 0xff) | ((this.scriptBytes[off + 1] & 0xff) << 8);
  }

  _writeArgI16(basePc, argIndex, val) {
    const off = basePc + 2 + argIndex * 2;
    if (off < 0 || off + 1 >= this.scriptBytes.length) return;
    const u = val & 0xffff;
    this.scriptBytes[off] = u & 0xff;
    this.scriptBytes[off + 1] = (u >> 8) & 0xff;
  }

  // Exact f.java:15983-16169 script block scanner (returns updated position).
  loadScriptBlock(data, pos, add10000, collect) {
    while (pos < data.length) {
      const op = data[pos++] & 0xff;
      if (op < 101) {
        pos--;
        break;
      }
      let trigId = 0;
      if (op === 101) {
        trigId = (data[pos] & 0xff) | ((data[pos + 1] & 0xff) << 8);
        if (add10000) trigId += 10000;
        pos += 2;
      }
      const argc = data[pos++] & 0xff;
      if (op === 101) {
        if (collect) {
          this.triggers.push({ id: trigId, offset: this.scriptBytes.length, count: 0 });
        }
        pos += argc; // Note f.java:16002/16056 skips argc bytes for op 101 headers
        continue;
      }

      const payloadBytes = argc << 1;
      const opStart = this.scriptBytes.length;
      if (collect && this.triggers.length > 0) {
        this.triggers[this.triggers.length - 1].count++;
        this.scriptBytes.push(op, argc);
        for (let i = 0; i < payloadBytes; i++) {
          this.scriptBytes.push(data[pos + i] & 0xff);
        }
      }
      pos += payloadBytes;

      if (!collect || this.triggers.length === 0) continue;
      if (op === 129 && argc >= 8) {
        const blk = [];
        for (let k = 0; k < 8; k++) blk.push(this._readArgI16(k, opStart));
        this.outfitBlocks.push(blk);
      } else if (op === 154 && argc >= 1) {
        const rawDiaId = this._readArgI16(0, opStart);
        const slot = this.diaIds.length;
        this.diaIds.push(rawDiaId);
        this._writeArgI16(opStart, 0, slot);
      } else if (op === 156 && argc >= 1) {
        const mgId = this._readArgI16(0, opStart);
        if (mgId >= 0 && mgId < 32) this.seenMinigamesMask |= 1 << mgId;
      }
    }
    return pos;
  }

  remapTriggerOps(actorIds, trigEntityIds) {
    const trigIds = this.triggers.map((t) => t.id);
    const remap = (off, argIdx, tbl) => {
      const wanted = this._readArgU16(argIdx, off);
      const found = tbl.indexOf(wanted);
      this._writeArgI16(off, argIdx, found);
    };
    for (const trig of this.triggers) {
      let off = trig.offset;
      for (let i = 0; i < trig.count; i++) {
        const op = this.scriptBytes[off] & 0xff;
        if (op === 111) remap(off, 0, actorIds);
        else if (op === 112) {
          remap(off, 0, trigEntityIds);
          remap(off, 1, trigIds);
        } else if (op === 113) remap(off, 0, trigEntityIds);
        else if (op === 114) remap(off, 0, trigIds);
        const argc = this.scriptBytes[off + 1] & 0xff;
        off += 2 + (argc << 1);
      }
    }
  }

  loadCinematics(data) {
    this.cineData = null;
    this.cineGroups = [];
    this.cineTracks = [];
    if (!data || data.length === 0) return false;
    const r = new LeReader(data);
    const nGroups = r.readU8();
    if (!r.ok()) return false;
    const groups = [];
    for (let g = 0; g < nGroups; g++) {
      const id = r.readI16();
      const count = r.readU8();
      if (!r.ok()) return false;
      groups.push({ id, count, base: 0 });
    }
    const tracks = [];
    for (const grp of groups) {
      grp.base = tracks.length;
      for (let s = 0; s < grp.count; s++) {
        const start = r.pos;
        const type = r.readU8();
        const flags = r.readU8();
        if (type === 2 || type === 3) r.skip(2);
        const keyCount = r.readI16();
        if (!r.ok() || keyCount < 0) return false;
        for (let k = 0; k < keyCount; k++) {
          r.skip(2);
          const nActs = r.readU8();
          for (let a = 0; a < nActs; a++) {
            const op = r.readU8();
            const len = CINE_PAYLOAD_LEN[op];
            if (len === undefined) {
              this.unknownCineOpCount++;
              this.lastUnknownCineOp = op;
              return false;
            }
            r.skip(len);
          }
        }
        tracks.push({
          start,
          end: r.pos,
          type,
          flags,
          active: false,
          cur: -1,
          prev: -1,
          frame: -1,
          velXQ8: 0,
          velYQ8: 0,
          targetId: -1,
          auxId: -1,
        });
      }
    }
    if (!r.ok() || r.pos !== data.length) return false;
    this.cineData = data;
    this.cineGroups = groups;
    this.cineTracks = tracks;
    return true;
  }

  hasTrigger(id) {
    return this.triggers.some((t) => t.id === id);
  }

  enqueueTrigger(id) {
    if (!this.hasTrigger(id) || this.triggerQueue.length >= 10) return false;
    this.triggerQueue.push(id);
    return true;
  }

  popQueuedTrigger() {
    return this.triggerQueue.length > 0 ? this.triggerQueue.pop() : -1;
  }

  clearTriggerQueue() {
    this.triggerQueue.length = 0;
  }

  runTriggerImmediate(id) {
    const idx = this.triggers.findIndex((t) => t.id === id);
    if (idx < 0) return false;
    this.running = false;
    this.activeTriggerIdx = idx;
    this.pc = this.triggers[idx].offset;
    this.remaining = this.triggers[idx].count;
    return this.runImmediate();
  }

  _popCallFrame() {
    while (this.callStack.length > 0 && this.remaining === 0) {
      const fr = this.callStack.pop();
      this.pc = fr.pc;
      this.remaining = fr.rem;
      this.activeTriggerIdx = fr.triggerIdx;
    }
  }

  _finishIfIdle() {
    this.running = false;
    const h = this.host || {};
    const transActive = h.isTransitionDone ? !h.isTransitionDone() : false;
    if (!transActive && this.triggerQueue.length === 0 && this.postCineFrames <= 0) {
      if (h.saveGame) h.saveGame();
    }
  }

  _setNpcForced(npcId, enabled) {
    const h = this.host || {};
    for (let i = 0; i < 5; i++) {
      if (this.forcedNpcs[i] === -1 && enabled === 1) {
        this.forcedNpcs[i] = npcId;
        if (h.setNpcForced) h.setNpcForced(npcId, 1);
        return;
      }
      if (this.forcedNpcs[i] === npcId && enabled === 0) {
        this.forcedNpcs[i] = -1;
        if (h.setNpcForced) h.setNpcForced(npcId, 0);
      }
    }
  }

  _setRadarTarget(npcId, enabled) {
    if (enabled === 1) {
      for (let i = 0; i < 10; i++) {
        if (this.radarTargets[i] === 0) { this.radarTargets[i] = npcId; return; }
      }
      return;
    }
    for (let i = 0; i < 10; i++) {
      if (this.radarTargets[i] === npcId) { this.radarTargets[i] = 0; return; }
    }
  }

  runImmediate() {
    const h = this.host || {};
    if (this.pc < 0 || this.pc >= this.scriptBytes.length) {
      this.running = false;
      return true;
    }
    let op = this.scriptBytes[this.pc] & 0xff;
    if (this.remaining > 0 && (op === 153 || op === 119)) {
      this.inlineCine = false;
      if (this.getCinematicMaxFrames(this._readArgI16(0)) <= 1) {
        op = 119;
        this.inlineCine = true;
      }
    }

    let safety = 0;
    while (this.remaining > 0 && op < 150 && ++safety < 256) {
      switch (op) {
        case 110: h.setEntityAnim?.(this._readArgI16(0), this._readArgI16(1), -1, false); break;
        case 111: if (this._readArgI16(0) >= 0) h.setEntityParam0BySlot?.(this._readArgI16(0), this._readArgI16(1)); break;
        case 112:
          if (this._readArgI16(0) >= 0 && this._readArgI16(1) >= 0) {
            h.setTriggerParamBySlot?.(this._readArgI16(0), 1, this._readArgI16(1), false);
          }
          break;
        case 113:
          if (this._readArgI16(0) >= 0) {
            const v = this._readArgI16(1);
            h.setTriggerParamBySlot?.(this._readArgI16(0), 0, v, v === 1);
          }
          break;
        case 114: break;
        case 115: {
          const eid = this._readArgI16(0), tx = this._readArgI16(1), ty = this._readArgI16(2);
          const mode = this._readArgI16(3), instant = this._readArgI16(4);
          if (instant === 1) h.teleportEntity?.(eid, tx, ty, true);
          else this.dispatchAction(115, eid, tx, ty, mode);
          break;
        }
        case 116: this.dispatchAction(116, this._readArgI16(0)); break;
        case 117:
        case 118: {
          const v = this._readArgI16(0);
          if (this.storyProgress <= v) this.storyProgress = v;
          break;
        }
        case 119:
          this.startCinematic(this._readArgI16(0), false);
          if (this.inlineCine) {
            this.tickBackgroundCinematics();
            this.tickForegroundCinematic(false);
            this.tickPostCineIdle();
            this.inlineCine = false;
          }
          break;
        case 120:
          if (this.primaryQuestSlot >= 0 && this.primaryQuestSlot < 3) {
            const q = this.quests[this.primaryQuestSlot];
            if (this._readArgI16(0) === 1) {
              q[2] = this._readArgI16(2);
              q[3] = this._readArgI16(3);
              q[5] = this._readArgI16(5);
              this.resolveQuestDoors();
            } else {
              q[5] = 1;
            }
          }
          break;
        case 121: this.dispatchAction(108, 9 + this._readArgI16(0), 0); break;
        case 122: h.setEntityHidden?.(this._readArgI16(0), this._readArgI16(1) !== 1); break;
        case 123: this.dispatchAction(120, this._readArgI16(0)); break;
        case 124: h.returnToMainMenu?.(); break;
        case 125: this.dispatchAction(122, this._readArgI16(0), this._readArgI16(1)); break;
        case 126: {
          const qa = [];
          for (let i = 0; i < 18; i++) qa.push(this._readArgI16(i));
          this.addQuest(qa);
          break;
        }
        case 127: this.removeQuest(this._readArgI16(0), -1); break;
        case 128:
          h.roomWarp?.(this._readArgI16(0), this._readArgI16(1), this._readArgI16(2),
                      this._readArgI16(3), this._readArgI16(4), this._readArgI16(5));
          break;
        case 129: {
          const g = h.getGender ? h.getGender() : 0;
          const b = g === 0 ? 0 : 4;
          h.applyOutfit?.(this._readArgI16(b), this._readArgI16(b + 1),
                         this._readArgI16(b + 2), this._readArgI16(b + 3), false);
          break;
        }
        case 130: h.cameraShake?.(this._readArgI16(0), this._readArgI16(1)); break;
        case 131: h.flashWhite?.(this._readArgI16(0)); break;
        case 132: this.dispatchAction(116, this._readArgI16(0)); break;
        case 133: {
          const idx = this._readArgI16(0), mode = this._readArgI16(1), val = this._readArgI16(2);
          if (idx >= 0 && idx < 17) {
            if (mode === 0) this.vars[idx] = val;
            else if (mode === 1) this.vars[idx] = (this.vars[idx] + val) | 0;
            else if (mode === 2) this.vars[idx] = (this.vars[idx] - val) | 0;
            if (idx === 7 && mode === 0) {
              if (val === 1) this.flagVar7 = true;
              else if (val === 0) this.flagVar7 = false;
            }
          }
          break;
        }
        case 134: this.dispatchAction(125, this._readArgI16(0)); break;
        case 135: h.setDoorState?.(this._readArgI16(0), this._readArgI16(1)); break;
        case 136: this.completeQuestStep(this._readArgI16(0), this._readArgI16(1), this._readArgI16(2)); break;
        case 137: h.setNpcFlag137?.(this._readArgI16(0)); break;
        case 138: h.saveGame?.(); break;
        case 139: h.unlockAchievement?.(this._readArgI16(0)); break;
        case 140: h.collectPickup?.(this._readArgI16(0)); break;
        case 141: {
          const mode = this._readArgI16(0), secs = this._readArgI16(1), trig = this._readArgI16(2);
          if (mode === 0) {
            this.timerMs = (secs + 1) * 2000;
            this.timerVisible = true;
            this.timerActive = false;
            this.timerTriggerId = trig;
          } else if (mode === 1) this.timerActive = false;
          else if (mode === 2) { this.timerVisible = true; this.timerActive = true; }
          else if (mode === 3) { this.timerActive = false; this.timerVisible = false; this.timerMs = 0; }
          else if (mode === 4) this.timerVisible = true;
          break;
        }
        case 142: h.saveGame?.(); return false;
        case 143: this._setNpcForced(this._readArgI16(0), this._readArgI16(1)); break;
        case 144: this.dispatchAction(108, this._readArgI16(0), 1); break;
        case 145: this.radarActive = this._readArgI16(0) === 1; break;
        case 146: this._setRadarTarget(this._readArgI16(0), this._readArgI16(1)); break;
        case 147: h.setSubState?.(27); break;
        case 148:
          if (this._readArgI16(2) === 1) h.setCameraLock?.(false, 0, 0);
          else h.setCameraLock?.(true, this._readArgI16(0) << 8, this._readArgI16(1) << 8);
          break;
        case 149: h.setRoomVariantR?.(this._readArgI16(0)); break;
        default:
          this.unknownScriptOpCount++;
          this.lastUnknownScriptOp = op;
          break;
      }

      this.remaining--;
      const isCall = op === 114;
      if (this.remaining > 0 || isCall) {
        const prevPc = this.pc;
        if (this.remaining > 0) {
          this.pc += 2 + ((this.scriptBytes[this.pc + 1] & 0xff) << 1);
        }
        if (isCall) {
          const targetIdx = this._readArgI16(0, prevPc);
          if (this.callStack.length < 10) {
            this.callStack.push({ pc: this.pc, rem: this.remaining, triggerIdx: this.activeTriggerIdx });
          }
          if (targetIdx >= 0 && targetIdx < this.triggers.length) {
            this.activeTriggerIdx = targetIdx;
            this.pc = this.triggers[targetIdx].offset;
            this.remaining = this.triggers[targetIdx].count;
          } else {
            this.remaining = 0;
          }
        }
      } else if (this.callStack.length > 0) {
        this._popCallFrame();
      }

      if (this.remaining > 0 && this.pc < this.scriptBytes.length) {
        op = this.scriptBytes[this.pc] & 0xff;
        if (op === 153 || op === 119) {
          this.inlineCine = false;
          if (this.getCinematicMaxFrames(this._readArgI16(0)) <= 1) {
            op = 119;
            this.inlineCine = true;
          }
        }
      } else {
        break;
      }
    }

    if (this.remaining <= 0) {
      this._finishIfIdle();
      return true;
    }

    // Enter blocking opcode (>= 150)
    switch (op) {
      case 150:
        h.setEntityAnim?.(this._readArgI16(0), this._readArgI16(1), 1, true);
        this.scriptWaitFlag = true;
        break;
      case 151:
        h.startDialog?.(this._readArgI16(0), this._readArgI16(1), this._readArgI16(2), this._readArgI16(3));
        break;
      case 152: {
        const itemId = this._readArgI16(0);
        h.playSound?.(9, false);
        h.giveItem?.(itemId);
        h.startGiveItemPopup?.(itemId);
        break;
      }
      case 153: this.dispatchAction(100, 0, this._readArgI16(0)); break;
      case 154:
        h.startConversation?.(this._readArgI16(0), this._readArgI16(1));
        h.setSubState?.(7);
        break;
      case 155: h.startPopup?.(this._readArgI16(1)); break;
      case 156:
        h.startMinigame?.(this._readArgI16(0), this._readArgI16(1),
                         this._readArgI16(2), this._readArgI16(3), this._readArgI16(4));
        break;
      case 157:
        h.startWaitWalkTo?.(this._readArgI16(0), this._readArgI16(1), this._readArgI16(2), this._readArgI16(3));
        break;
      case 158: {
        let count = 0;
        for (let k = 0; k < 6; k++) if (this._readArgI16(k + 4) > 0) count++;
        if (count > 0) {
          let pick = h.randomRange ? h.randomRange(0, count) : 0;
          if (h.isActiveSpeakerNpc?.()) pick = this.randomPickCounter++ % count;
          pick = clamp(pick, 0, 5);
          h.startDialog?.(this._readArgI16(pick + 4), this._readArgI16(0), this._readArgI16(1), this._readArgI16(2));
        }
        break;
      }
      case 159: {
        let pick = h.randomRange ? h.randomRange(0, 2) : 0;
        if (h.isActiveSpeakerNpc?.()) {
          const spId = h.getActiveSpeakerId ? h.getActiveSpeakerId() : 0;
          pick = ((spId + this.randomPickCounter) & 0x7fffffff) % 2;
        }
        h.startDialog?.(this._readArgI16(pick + 4), this._readArgI16(0), this._readArgI16(1), this._readArgI16(2));
        break;
      }
      case 160:
      case 164:
        this.dispatchAction(103, this._readArgI16(0), this._readArgI16(5), 0);
        break;
      case 161: h.startMapTutorial?.(); break;
      case 162: this.dispatchAction(120, this._readArgI16(0)); break;
      case 163: h.startProfileCard?.(this._readArgI16(0), this._readArgI16(1)); break;
      case 165: h.setOutfitGlobalLock?.(true); break;
      case 166: h.startTransition?.(this._readArgI16(0)); break;
      case 167:
        h.playSound?.(7, false);
        h.startChapterBanner?.();
        break;
      default:
        this.unknownScriptOpCount++;
        this.lastUnknownScriptOp = op;
        break;
    }

    this.running = true;
    return false;
  }

  tickActiveScript(dtMs) {
    if (!this.running || this.remaining <= 0 || this.pc >= this.scriptBytes.length) return false;
    const h = this.host || {};
    const op = this.scriptBytes[this.pc] & 0xff;
    let done = false;

    switch (op) {
      case 150:
        if (h.isEntityAnimFinished?.(this._readArgI16(0))) {
          this.scriptWaitFlag = false;
          done = true;
        }
        break;
      case 151: done = h.pollDialog ? h.pollDialog(this._readArgI16(1), this._readArgI16(4)) : true; break;
      case 152: done = h.pollGiveItemPopup ? h.pollGiveItemPopup(dtMs) : true; break;
      case 153: {
        const sub = h.getSubState ? h.getSubState() : 0;
        done = sub !== 2 && sub !== 1;
        break;
      }
      case 154: {
        const sub = h.getSubState ? h.getSubState() : 0;
        done = sub !== 7 && (h.isConversationDone ? h.isConversationDone() : true);
        break;
      }
      case 155: done = h.pollPopup ? h.pollPopup(this._readArgI16(1)) : true; break;
      case 156: done = h.pollMinigame ? h.pollMinigame() : true; break;
      case 157: done = h.pollWaitWalkTo ? h.pollWaitWalkTo(this._readArgI16(0)) : true; break;
      case 158:
      case 159: done = h.pollDialog ? h.pollDialog(this._readArgI16(0), this._readArgI16(3)) : true; break;
      case 160:
        done = h.pollChoiceQuiz
          ? h.pollChoiceQuiz(this._readArgI16(1), this._readArgI16(2), this._readArgI16(3),
                             this._readArgI16(4), this._readArgI16(5), this._readArgI16(6),
                             this._readArgI16(7), this._readArgI16(8), this._readArgI16(9))
          : true;
        break;
      case 161: done = h.pollMapTutorial ? h.pollMapTutorial() : true; break;
      case 162: done = h.isReputationSettled ? h.isReputationSettled() : true; break;
      case 163: done = h.pollProfileCard ? h.pollProfileCard(dtMs) : true; break;
      case 164:
        done = h.pollBranchChoice
          ? h.pollBranchChoice(this._readArgI16(1), this._readArgI16(2), this._readArgI16(3), this._readArgI16(4))
          : true;
        break;
      case 165:
        done = h.stepSmoothMove
          ? h.stepSmoothMove(this._readArgI16(0), this._readArgI16(1), this._readArgI16(2), this._readArgI16(3), dtMs)
          : true;
        break;
      case 166: done = h.isTransitionDone ? h.isTransitionDone() : true; break;
      case 167: done = h.pollChapterBanner ? h.pollChapterBanner(dtMs) : true; break;
      default:
        this.unknownScriptOpCount++;
        this.lastUnknownScriptOp = op;
        done = true;
        break;
    }

    if (done) {
      if (--this.remaining > 0) {
        this.pc += 2 + ((this.scriptBytes[this.pc + 1] & 0xff) << 1);
        this.runImmediate();
      } else if (this.callStack.length > 0) {
        this._popCallFrame();
        this.runImmediate();
      } else {
        this._finishIfIdle();
      }
    }
    return done;
  }

  _startTrack(trackIdx, loop) {
    const tr = this.cineTracks[trackIdx];
    if (!tr || !this.cineData) return;
    this._stopTrack(trackIdx);
    const h = this.host || {};
    tr.active = true;
    tr.frame = -1;
    tr.prev = -1;
    tr.velXQ8 = 0;
    tr.velYQ8 = 0;
    tr.targetId = -1;
    tr.auxId = -1;

    const r = new LeReader(this.cineData);
    r.seek(tr.start + 2);
    if (tr.type === 1) {
      h.lockCameraToEntity?.(-1);
    } else if (tr.type === 2) {
      tr.targetId = r.readI16();
      h.setCineActorRef?.(trackIdx, tr.targetId);
    } else if (tr.type === 3) {
      tr.auxId = r.readI16();
    }
    r.skip(2);
    tr.cur = r.pos;
    tr.flags = loop ? tr.flags | 2 : tr.flags & ~2;
  }

  _stopTrack(trackIdx) {
    const tr = this.cineTracks[trackIdx];
    if (!tr) return;
    tr.active = false;
    if (tr.targetId !== -1) this.host?.clearCineActorRef?.(trackIdx);
    tr.targetId = -1;
    tr.auxId = -1;
  }

  getCinematicMaxFrames(cineId) {
    if (!this.cineData) return 0;
    let maxF = 0;
    for (const grp of this.cineGroups) {
      if (grp.id !== cineId) continue;
      for (let s = 0; s < grp.count; s++) {
        const tr = this.cineTracks[grp.base + s];
        const r = new LeReader(this.cineData);
        r.seek(tr.start + 2 + (tr.type === 2 || tr.type === 3 ? 2 : 0));
        const nf = r.readI16();
        if (nf > maxF) maxF = nf;
      }
    }
    return maxF;
  }

  startCinematic(cineId, skippable) {
    this.cineSkippable = skippable;
    const grp = this.cineGroups.find((g) => g.id === cineId);
    if (!grp) return false;
    this.postCineFrames++;
    if (!this.inlineCine) this.host?.setSubState?.(2);
    this.activeCineBase = grp.base;
    this.activeCineCount = grp.count;
    for (let i = 0; i < grp.count; i++) this._startTrack(grp.base + i, false);
    return true;
  }

  startBackgroundCinematic(cineId, loop) {
    const grp = this.cineGroups.find((g) => g.id === cineId);
    if (!grp) return;
    for (let i = 0; i < grp.count; i++) this._startTrack(grp.base + i, loop);
  }

  controlCinematicTracks(cineId, mode) {
    const grp = this.cineGroups.find((g) => g.id === cineId);
    if (!grp) return;
    this.activeCineBase = grp.base;
    this.activeCineCount = grp.count;
    for (let i = 0; i < grp.count; i++) {
      if (mode === 0) this._stopTrack(grp.base + i);
      else this.cineTracks[grp.base + i].active = mode === 2;
    }
  }

  stopCinematicLoop(cineId) {
    const grp = this.cineGroups.find((g) => g.id === cineId);
    if (!grp) return false;
    for (let i = 0; i < grp.count; i++) this.cineTracks[grp.base + i].flags &= ~2;
    return true;
  }

  endForegroundCinematic(fastForward = false) {
    const h = this.host || {};
    // Skip runs the remaining keys so the player and camera land where a full playback ends (f.java:11581-11604).
    if (fastForward && this.activeCineCount > 0) {
      let guard = 0;
      let allDone = false;
      while (!allDone && guard++ < 4000) {
        allDone = true;
        for (let i = 0; i < this.activeCineCount; i++) {
          if (!this._stepTrack(this.activeCineBase + i)) allDone = false;
        }
      }
    }
    h.lockCameraToEntity?.(h.getPlayerId ? h.getPlayerId() : -2);
    for (let i = 0; i < this.activeCineCount; i++) this._stopTrack(this.activeCineBase + i);
    this.activeCineCount = 0;
    if (!this.inlineCine) h.setSubState?.(3);
  }

  _stepTrack(trackIdx) {
    const tr = this.cineTracks[trackIdx];
    if (!this.cineData || !tr || tr.cur === -1) return true;
    const h = this.host || {};
    tr.frame++;
    const r = new LeReader(this.cineData);
    r.seek(tr.cur);
    const keyFrame = r.readI16();

    if (tr.frame === keyFrame) {
      const nActs = r.readU8();
      for (let a = 0; a < nActs; a++) {
        const op = r.readU8();
        switch (op) {
          case 11: {
            this.cineFollowActor = false;
            const cx = r.readI16(), cy = r.readI16();
            h.setCameraPosPx?.(cx, cy);
            this.cineCameraUpdated = true;
            break;
          }
          case 12: this.cineFollowActor = false; r.skip(4); break;
          case 13: {
            const targetIdx = r.readU8();
            r.skip(4);
            if (targetIdx < this.cineTracks.length) {
              h.lockCameraToEntity?.(this.cineTracks[targetIdx].targetId);
            }
            this.cineFollowActor = true;
            break;
          }
          case 21: h.snapEntityForCine?.(tr.targetId, r.readI16(), r.readI16()); break;
          case 22: h.setEntityAnim?.(tr.targetId, r.readU8(), -1, false); break;
          case 23: {
            const m = r.readI32();
            if ((m & HIDDEN_FLAG_BIT) !== 0) h.setEntityHidden?.(tr.targetId, true);
            h.setEntityFlagsBits?.(tr.targetId, m, true);
            break;
          }
          case 24: {
            const m = r.readI32();
            if ((m & HIDDEN_FLAG_BIT) !== 0) h.setEntityHidden?.(tr.targetId, false);
            h.setEntityFlagsBits?.(tr.targetId, m, false);
            break;
          }
          case 31: r.skip(4); break;
          case 32: r.skip(2); break;
          case 34: h.onCineAction?.(r.readI16(), r.readI16(), -1, -1, -1); break;
          case 35: h.onCineAction?.(r.readI16(), r.readI16(), r.readI16(), -1, -1); break;
          case 36: h.onCineAction?.(r.readI16(), r.readI16(), r.readI16(), r.readI16(), -1); break;
          case 37: this.dispatchAction(r.readI16()); break;
          case 38: this.dispatchAction(r.readI16(), r.readI16()); break;
          case 39: this.dispatchAction(r.readI16(), r.readI16(), r.readI16()); break;
          case 41: h.setAuxEntityPosPx?.(tr.auxId, r.readI16(), r.readI16()); break;
          case 42: h.setAuxEntityAnim?.(tr.auxId, r.readU8()); break;
          case 43: h.setAuxEntityFlags?.(tr.auxId, r.readI32(), true); break;
          case 44: h.setAuxEntityFlags?.(tr.auxId, r.readI32(), false); break;
          case 50: this.dispatchAction(100, r.readI16(), r.readI16()); break;
          case 60: this.dispatchAction(103, r.readI16(), r.readI16(), r.readI16()); break;
          case 61: this.dispatchAction(104, r.readI16(), r.readI16(), r.readI16()); break;
          case 62: this.dispatchAction(105, r.readI16()); break;
          case 63: this.dispatchAction(r.readI16(), r.readI16(), r.readI16(), r.readI16()); break;
          case 64: this.dispatchAction(108, r.readI16()); break;
          case 65: this.dispatchAction(110, r.readI16(), r.readI16(), r.readI16()); break;
          case 66: this.dispatchAction(111, r.readI16(), r.readI16(), r.readI16()); break;
          default:
            this.unknownCineOpCount++;
            this.lastUnknownCineOp = op;
            break;
        }
      }
      tr.velXQ8 = 0;
      tr.velYQ8 = 0;
      tr.prev = tr.cur;
      if (r.pos >= tr.end) {
        tr.cur = -1;
      } else {
        tr.cur = r.pos;
        const nFrame = r.readI16();
        const df = nFrame - tr.frame;
        if (df > 0 && tr.cur + 4 <= this.cineData.length) {
          const nextOp = this.cineData[tr.cur + 3];
          const nr = new LeReader(this.cineData);
          nr.seek(tr.cur + 4);
          if (tr.type === 1 && nextOp === 11) {
            const cam = h.getCameraPosPx ? h.getCameraPosPx() : { x: 0, y: 0 };
            const tx = nr.readI16(), ty = nr.readI16();
            tr.velXQ8 = divQ8((tx - cam.x) << 8, df << 8);
            tr.velYQ8 = divQ8((ty - cam.y) << 8, df << 8);
          } else if (tr.type === 1 && nextOp === 12) {
            tr.velXQ8 = divQ8(200 << 8, df << 8);
            tr.velYQ8 = divQ8(120 << 8, df << 8);
          } else if (tr.type === 2 && nextOp === 21) {
            const pos = h.getEntityPosQ8 ? h.getEntityPosQ8(tr.targetId) : { xQ8: 0, yQ8: 0 };
            const tx = nr.readI16(), ty = nr.readI16();
            tr.velXQ8 = divQ8((tx << 8) - pos.xQ8, df << 8);
            tr.velYQ8 = divQ8((ty << 8) - pos.yQ8, df << 8);
          } else if (tr.type === 3 && nextOp === 41) {
            const pos = h.getAuxEntityPosQ8 ? h.getAuxEntityPosQ8(tr.auxId) : { xQ8: 0, yQ8: 0 };
            const tx = nr.readI16(), ty = nr.readI16();
            tr.velXQ8 = divQ8((tx << 8) - pos.xQ8, df << 8);
            tr.velYQ8 = divQ8((ty << 8) - pos.yQ8, df << 8);
          }
        }
      }
    } else if ((tr.flags & 1) !== 0) {
      if (tr.type === 1) {
        if (!this.cineFollowActor && h.getCameraPosPx && h.setCameraPosPx) {
          const cam = h.getCameraPosPx();
          h.setCameraPosPx(cam.x + roundQ8(tr.velXQ8), cam.y + roundQ8(tr.velYQ8));
        }
        this.cineCameraUpdated = true;
      } else if (tr.type === 2) {
        h.moveEntityQ8?.(tr.targetId, tr.velXQ8, tr.velYQ8);
      } else if (tr.type === 3) {
        h.moveEntityQ8?.(tr.auxId, tr.velXQ8, tr.velYQ8);
      }
    }
    return false;
  }

  tickBackgroundCinematics() {
    for (let i = 0; i < this.cineTracks.length; i++) {
      const tr = this.cineTracks[i];
      if (!tr.active) continue;
      if (i >= this.activeCineBase && i < this.activeCineBase + this.activeCineCount) continue;
      if (this._stepTrack(i)) {
        if ((tr.flags & 2) !== 0) this._startTrack(i, true);
        else this._stopTrack(i);
      }
    }
  }

  tickForegroundCinematic(skipPressed) {
    if (this.activeCineCount <= 0) return;
    if (this.cineSkippable && skipPressed) {
      this.endForegroundCinematic(true);
      if (this.nextCineId >= 0) {
        const nid = this.nextCineId;
        this.nextCineId = -1;
        this.startCinematic(nid, false);
      }
      return;
    }
    this.cineCameraUpdated = false;
    let allDone = true;
    let guard = 0;
    if (!this.inlineCine) {
      for (let i = 0; i < this.activeCineCount; i++) {
        allDone = this._stepTrack(this.activeCineBase + i) && allDone;
      }
    } else {
      do {
        allDone = true;
        for (let i = 0; i < this.activeCineCount; i++) {
          if (!this._stepTrack(this.activeCineBase + i)) allDone = false;
        }
      } while (!allDone && this.inlineCine && ++guard < 512);
    }
    if (allDone) this.endForegroundCinematic();
  }

  tickPostCineIdle() {
    if (--this.postCineFrames <= 0) {
      this.postCineFrames = 0;
      if (!this.inlineCine) this.host?.setSubState?.(0);
      this.host?.lockCameraToEntity?.(-2);
    }
  }

  dispatchAction(cmd, a1 = -1, a2 = -1, a3 = -1, a4 = -1) {
    const h = this.host || {};
    switch (cmd) {
      case 10: case 11: case 12:
      case 20: case 21: case 22: case 23: case 24: case 25:
        h.setEntityAnim?.(a1, cmd, -1, false);
        return;
      case 100:
        if (a1 === 0) this.startCinematic(a2, false);
        else if (a1 === 1) this.startBackgroundCinematic(a2, false);
        else if (a1 === 2) this.startBackgroundCinematic(a2, true);
        else if (a1 >= 1000) {
          this.nextCineId = a1 % 1000;
          this.startCinematic(a2, true);
        }
        return;
      case 101: this.controlCinematicTracks(a1, a2); return;
      case 102: this.stopCinematicLoop(a1); return;
      case 103:
        this.inlineCine = false;
        h.startDialog?.(a1, a2, a3, a4);
        return;
      case 104: case 105: case 106: case 109: case 110: case 111: case 113:
        return;
      case 108: {
        if (a1 >= 0 && a1 < SCRIPT_SFX_TABLE.length) {
          const track = SCRIPT_SFX_TABLE[a1];
          if (track >= 0) h.playSound?.(track, a2 === 1);
        }
        return;
      }
      case 115: h.walkEntityTo?.(a1, a2, a3, a4); return;
      case 116:
        if (!this.enqueueTrigger(a1)) h.dispatchTrigger?.(a1);
        return;
      case 117: if (this.storyProgress <= a1) this.storyProgress = a1; return;
      case 118: h.giveItem?.(a1); return;
      case 119: h.removeItem?.(a1); return;
      case 120: h.addReputation?.(a1); return;
      case 121: h.setPropOcclusion?.(a1 + 10000, a2); return;
      case 122: h.npcWalkToObj?.(a1, a2); return;
      case 123: h.cameraShake?.(a1, a2); return;
      case 124: h.flashWhite?.(a1); return;
      case 125: h.setOutfitGlobalLock?.(a1 === 0); return;
      default:
        this.unknownActionCount++;
        this.lastUnknownAction = cmd;
        return;
    }
  }

  resetQuests() {
    this.quests = [new Int32Array(28), new Int32Array(28), new Int32Array(28)];
    for (let i = 0; i < 3; i++) this.quests[i][0] = -1;
    this.activeQuestCount = 0;
    this.primaryQuestSlot = -1;
  }

  addQuest(args) {
    if (this.activeQuestCount >= 2 || !args) return;
    let slot = 0;
    while (slot < 3 && this.quests[slot][0] !== -1) slot++;
    if (slot >= 3) return;
    const curQ = this.host?.getCurrentRoomQ ? this.host.getCurrentRoomQ() : 0;
    const q = this.quests[slot];
    for (let i = 0; i < 18; i++) q[i] = args[i] | 0;
    if (q[4] < 0) q[4] = curQ;
    if (q[8] < 0) q[8] = curQ;
    if (q[11] < 0) q[11] = curQ;
    if (q[14] < 0) q[14] = curQ;
    if (q[17] < 0) q[17] = curQ;
    this.activeQuestCount++;
    const kind = q[1] === -1 ? 1 : q[1];
    if (kind === 1) {
      if (this.primaryQuestSlot >= 0) this.removeQuest(-1, this.primaryQuestSlot);
      this.primaryQuestSlot = slot;
    }
    this.resolveQuestDoors();
    this.host?.onQuestChanged?.();
  }

  removeQuest(questId, slotIdx) {
    if (this.activeQuestCount <= 0) return;
    let slot = slotIdx;
    if (slot === -1) slot = this.quests.findIndex((q) => q[0] === questId);
    if (slot < 0 || slot >= 3) return;
    this.activeQuestCount--;
    this.quests[slot][0] = -1;
    if (this.primaryQuestSlot === slot) this.primaryQuestSlot = -1;
  }

  completeQuestStep(questId, stepIdx, doneFlag) {
    if (this.activeQuestCount <= 0) return;
    const slot = this.quests.findIndex((q) => q[0] === questId);
    if (slot < 0) return;
    const q = this.quests[slot];
    const field = stepIdx > 0 ? 6 + 3 * (stepIdx - 1) : 2;
    if (doneFlag === 1 && field >= 0 && field < 28) q[field] = -1;
    if (q[2] === -1 && q[6] === -1 && q[9] === -1 && q[12] === -1 && q[15] === -1) {
      this.removeQuest(questId, slot);
    }
    this.resolveQuestDoors();
    this.host?.onQuestChanged?.();
  }

  // Exact S() quest door resolver (f.java:10789-10852)
  resolveQuestDoors() {
    const h = this.host || {};
    const curQ = h.getCurrentRoomQ ? h.getCurrentRoomQ() : 0;
    const doors = h.getRoomDoors ? h.getRoomDoors() : [];
    for (let qi = 0; qi < 3; qi++) {
      const q = this.quests[qi];
      if (q[0] <= 0) continue;
      for (let s = 0; s < 5; s++) {
        const base = s === 0 ? 2 : 6 + 3 * (s - 1);
        if (q[base] < 0) continue;
        const targetQ = q[base + 2];
        if (targetQ === curQ) {
          q[18 + (s << 1)] = q[base];
          q[18 + (s << 1) + 1] = q[base + 1];
          continue;
        }
        let exact = null;
        let campus = null;
        let any = null;
        for (const d of doors) {
          if (d.isPrimary !== 1 && d.c?.[8] !== 1) continue;
          const dst = d.dstRoomQ ?? d.targetRoom ?? d.c?.[3];
          if (dst === targetQ || (targetQ === 2 && dst === 1)) {
            exact = d;
            break; // take first exact match
          } else if (dst === 5 && !campus) {
            campus = d;
          } else if (!any) {
            any = d;
          }
        }
        // Prefer exact target room. Only fall back to campus (room 5) if no exact door exists.
        // Do not prefer campus over a real destination door.
        const chosen = exact || (targetQ === 5 ? campus : null) || any;
        if (chosen) {
          const w = chosen.widthPx ?? chosen.w ?? chosen.c?.[1] ?? 0;
          const hh = chosen.heightPx ?? chosen.h ?? chosen.c?.[2] ?? 0;
          const x = chosen.xPx ?? chosen.x ?? roundQ8(chosen.xQ8 ?? 0);
          const y = chosen.yPx ?? chosen.y ?? roundQ8(chosen.yQ8 ?? 0);
          const yBias = curQ === 5 || curQ === 8 ? hh : 0;
          q[18 + (s << 1)] = x + (w >> 1);
          q[18 + (s << 1) + 1] = yBias + y + (hh >> 1);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// DialogUi — 1:1 400x240 Original Gameloft UI Renderer & Controller
// ---------------------------------------------------------------------------
function drawFrameSafe(spr, ctx, frame, x, y, pal = 0, tf = 0, mm = null) {
  if (!spr || frame < 0) return false;
  if (typeof spr.drawFrame === "function") {
    spr.drawFrame(ctx, frame, x | 0, y | 0, pal | 0, tf | 0, mm);
    return true;
  }
  return false;
}

function drawAnimSafe(spr, ctx, anim, aframe, x, y, pal = 0, tf = 0, mm = null) {
  if (!spr || anim < 0) return false;
  if (typeof spr.drawAnimFrame === "function") {
    spr.drawAnimFrame(ctx, anim, aframe | 0, x | 0, y | 0, pal | 0, tf | 0, mm);
    return true;
  }
  return false;
}

function getAnimLenSafe(spr, anim) {
  if (!spr || anim < 0) return 1;
  if (typeof spr.getAnimFrameCount === "function") return Math.max(1, spr.getAnimFrameCount(anim));
  if (spr.anims && spr.anims[anim]) return Math.max(1, spr.anims[anim].count || spr.anims[anim].length || 1);
  return 1;
}

// Burst a[18] length; 0 when the sprite or anim is missing (f.java h.a() is already done).
function burstAnimLen(spr, anim) {
  if (!spr || anim < 0) return 0;
  let n = 0;
  if (typeof spr.getAnimFrameCount === "function") n = spr.getAnimFrameCount(anim);
  else if (spr.anims && spr.anims[anim]) n = spr.anims[anim].count || spr.anims[anim].length || 0;
  n = n | 0;
  return n > 0 ? n : 0;
}

function fontLineH(font, fallback = 11) {
  if (!font) return fallback;
  if (typeof font.getLineHeight === "function") return font.getLineHeight();
  if (typeof font.lineHeight === "number") return font.lineHeight;
  return fallback;
}

function fontWrap(font, text, maxW) {
  if (!text) return [""];
  if (font && typeof font.wrapText === "function") {
    const out = font.wrapText(text, maxW);
    const arr = Array.isArray(out) ? out : String(out).split("\n");
    return arr.map((item) => (typeof item === "string" ? item : (item?.text ?? "")));
  }
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  const avg = 6;
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && next.length * avg > maxW) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

function fontDraw(font, ctx, str, x, y, pal = 0, anchor = 0, opts = null) {
  if (!str) return;
  if (font && typeof font.drawString === "function") {
    font.drawString(ctx, str, x | 0, y | 0, pal | 0, anchor | 0, opts);
    return;
  }
  ctx.save();
  ctx.font = "bold 10px monospace";
  ctx.fillStyle = pal === 4 ? "#ffffff" : pal === 2 ? "#aaaaaa" : "#111111";
  ctx.textAlign = (anchor & 8) ? "right" : (anchor & 1) ? "center" : "left";
  ctx.textBaseline = (anchor & 32) ? "bottom" : (anchor & 2) ? "middle" : "top";
  ctx.fillText(stripInlineIcons(str).replace(/\\[\^_0-9]/g, ""), x | 0, y | 0);
  ctx.restore();
}

function ptInRect(px, py, r) {
  return r && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
}

export class DialogUi {
  constructor() {
    this.reset();
  }

  reset() {
    this.mode = 0; // 0=None, 1=Dialog, 5=Closeup, 7=Conversation, 8=ConvResult, 9=LevelUp
    this.boxState = 0; // ej: 0=closed, 1=closing, 2=open, 3=opening
    this.boxAnimTimer = 0;
    this.boxAFrame = 0;
    this.textRaw = "";
    this.textExpanded = "";
    this.lines = [""];
    this.linesPerPage = 4;
    this.curPage = 0;
    this.totalPages = 1;
    this.revealMs = 0;
    this.revealDurationMs = 400;

    this.speakerId = -1;
    this.speakerSide = 0; // 0=NPC left, 1=player right
    this.speakerNameStrId = -1;
    this.portraitAnim = 0;
    this.portraitGenderFlag = 0;

    this.choiceMode = false;
    this.choiceStrIds = [];
    this.choiceOrder = [];
    this.choiceCursor = 0;
    this.choiceScroll = 0;
    this.choiceRects = [];
    // Pixel-based Q&A choice scroll state matching f.java:10164-10246, 10306-10325, 10474-10574 (er, eu, ew, aj, eE)
    this.choiceScrollY = 140;
    this.choiceScrollTargetY = 140;
    this.choiceScrollLerpMs = 0;
    this.choiceScrollEnabled = false;
    this.choiceTotalH = 0;
    this.choiceItemHeights = [];

    this.convEntryId = 0;
    this.convPhase = 0; // eB: 0=speech, 1=enter choice, 2=choices, 3=step
    this.convNodePrepared = false;
    this.convNeedShuffle = true;
    this.convCheckedFail = false;
    this.convFailed = false;
    this.convRetry = false;
    this.convDiaIndex = 0;
    this.convMood = 0;
    this.convMoodDisplay = 0;
    this.convMoodMax = 100;
    this.convMoodTarget = 0; // c.r() sets c.J = 0; DIA opcode 6 raises the target
    this.convIconFlag = 0;
    this.convPlayerTag = 0;
    this.convFeedbackStrId = -1;
    this.convFeedbackTimerMs = 0;
    this.convSpeechTimerMs = 0;
    this.bestCount = 0;
    this.goodCount = 0;
    this.badCount = 0;
    this.convLeftSpeaker = -1;
    this.convRightSpeaker = -1;
    this.convLeftAnim = 0;
    this.convRightAnim = 0;
    this.convActiveSide = 0;
    this.convPrevTalkId = -1;
    this.convFadeMs = 400;

    this.resultIsSummary = false;
    this.resultStrId = -1;
    this.resultTimerMs = 0;
    this.popupAnimState = 13; // a[0] enter 13 -> idle 14
    this.popupAFrame = 0;
    this.popupTimer = 0;

    this.levelUpLevel = 0;
    this.levelUpTimerMs = 0;
    this.levelUpPhase = 0; // burst18 anim 0 -> 1 -> 2

    this.closeupTarget = 2;
    this.closeupPal = 2;
    this.closeupFrame = 0;

    this.scrollUpRect = { x: 184, y: 118, w: 32, h: 18 };
    this.scrollDownRect = { x: 184, y: 215, w: 32, h: 22 };
    this.backBtnRect = { x: 0, y: 158, w: 30, h: 36 };
  }

  _prepareText(raw, gc, font, maxW, boxH) {
    this.textRaw = raw || "";
    const vars = gc?.narrative?.script?.vars || null;
    this.textExpanded = expandRichText(
      this.textRaw,
      gc?.state?.playerGender ?? 0,
      gc?.state?.playerName || "Lena",
      vars,
      gc?.packs,
      true
    );
    // Keep \[sprite|pal|anim] so BitmapFont can reserve width and draw the /7[31] icon.
    this.lines = fontWrap(font, this.textExpanded.replace(/(^|[^\\])_/g, "$1"), maxW);
    const lh = Math.max(9, fontLineH(font, 11));
    this.linesPerPage = Math.max(1, Math.floor(boxH / lh));
    this.totalPages = Math.max(1, Math.ceil(this.lines.length / this.linesPerPage));
    this.curPage = 0;
    this.revealMs = 0;
    this.revealDurationMs = clamp(this.textExpanded.length * 14, 320, 2200);
  }

  openDialog(strId, speakerId, portraitAnim, genderFlag, gc) {
    this.mode = 1;
    this.choiceMode = false;
    this.choiceStrIds = [];
    this.choiceOrder = [];
    this.choiceCursor = 0;
    this.choiceRects = [];
    this.speakerId = speakerId;
    // Side 1 is the player: pink bar, name on the right, portrait on the left.
    this.speakerSide = this._isPlayerSpeaker(speakerId, gc) ? 1 : 0;
    this.speakerNameStrId = speakerId >= 0 ? 563 + speakerId : -1;
    this.portraitAnim = portraitAnim | 0;
    this.portraitGenderFlag = genderFlag | 0;
    this.boxState = 3;
    this.boxAFrame = 0;
    this.boxAnimTimer = 0;
    const raw = strId >= 0 ? gc?.packs?.getString(strId) || "" : "";
    this._prepareText(raw, gc, gc?.sprites?.font2, 360, 57);
  }

  openChoicePrompt(strId0, strId1, speakerId, gc) {
    this.mode = 1;
    this.choiceMode = true;
    this.choiceStrIds = [strId0, strId1];
    this.choiceOrder = [0, 1];
    this.choiceCursor = 0;
    this.choiceScroll = 0;
    this.speakerId = speakerId;
    // Side 1 is the player: pink bar, name on the right, portrait on the left.
    this.speakerSide = this._isPlayerSpeaker(speakerId, gc) ? 1 : 0;
    this.speakerNameStrId = speakerId >= 0 ? 563 + speakerId : -1;
    this.boxState = 2;
    this.revealMs = this.revealDurationMs;
  }

  startConversation(dia, diaIndex, entryId, startMood, moodMax, moodTarget, gc) {
    this.reset();
    this.mode = 7;
    this.convEntryId = entryId;
    this.convDiaIndex = diaIndex | 0;
    this.convMood = startMood | 0;
    this.convMoodDisplay = startMood | 0;
    this.convMoodMax = moodMax > 0 ? moodMax : 100;
    this.convMoodTarget = moodTarget | 0;
    this.convPhase = 3;
    this.convNeedShuffle = true;
    this.convCheckedFail = false;
    this.convFailed = false;
    this.convNodePrepared = false;
    this.boxState = 3;
    this.boxAFrame = 0;

    if (!dia.loadFromPack(gc?.packs, diaIndex)) {
      this.convFailed = true;
      this.openConvResult(true, 960, gc);
      return false;
    }
    dia.startEntry(entryId);
    dia.setCacheScalar(0, this.convMood);
    const gender = gc?.state?.playerGender ?? 0;
    this.convIconFlag = dia.getCache(13, 0, 0);
    this.convPlayerTag = dia.getCache(1, gender, 0);
    this.convRightSpeaker = gender === 0 ? 7 : 0;
    this.convLeftSpeaker = -1;
    const talkId = dia.getCache(17, gender, -1);
    if (talkId >= 0 && talkId !== 99 && talkId !== this.convPlayerTag) {
      this.convLeftSpeaker = talkId;
      this.convActiveSide = 0;
    } else if (talkId >= 0 && talkId !== 99) {
      this.convRightSpeaker = talkId;
      this.convActiveSide = 1;
    }
    gc?.audio?.play?.(1, false);
    return true;
  }

  openConvResult(isSummary, failStrId, gc) {
    this.mode = 8;
    this.resultIsSummary = isSummary;
    this.resultStrId = failStrId;
    this.resultTimerMs = 0;
    this.popupAnimState = 13;
    this.popupAFrame = 0;
    this.popupTimer = 0;
    if (failStrId >= 0) {
      this._prepareText(gc?.packs?.getString(failStrId) || "", gc, gc?.sprites?.font2, 195, 72);
    }
    gc?.audio?.play?.(13, false);
  }

  openLevelUp(level, gc) {
    this.mode = 9;
    this.levelUpLevel = level | 0;
    this.levelUpTimerMs = 0;
    this.levelUpPhase = 0;
    this.boxAFrame = 0;
    this.boxAnimTimer = 0;
    gc?.audio?.play?.(7, false);
  }

  openCloseup(targetBody = 2, pal = 2, frame = 0) {
    this.mode = 5;
    this.closeupTarget = targetBody;
    this.closeupPal = pal;
    this.closeupFrame = frame;
  }

  close() {
    this.mode = 0;
    this.boxState = 0;
  }

  _isPlayerSpeaker(speakerId, gc) {
    const g = gc?.state?.playerGender ?? 0;
    return speakerId === -2 || (g === 0 && speakerId === 7) || (g === 1 && speakerId === 0);
  }

  _tickBoxAnim(dtMs, gc) {
    this.boxAnimTimer += dtMs;
    if (this.boxAnimTimer >= 66) {
      this.boxAnimTimer %= 66;
      const ui9 = gc?.sprites?.ui9;
      if (this.boxState === 3) {
        const anim = DIALOG_BOX_ANIMS[3][this.speakerSide];
        if (++this.boxAFrame >= getAnimLenSafe(ui9, anim)) {
          this.boxState = 2;
          this.boxAFrame = 0;
        }
      } else if (this.boxState === 1) {
        const anim = DIALOG_BOX_ANIMS[1][this.speakerSide];
        if (++this.boxAFrame >= getAnimLenSafe(ui9, anim)) {
          this.boxState = 0;
          this.boxAFrame = 0;
          this.mode = 0;
          return true;
        }
      } else {
        this.boxAFrame = (this.boxAFrame + 1) % getAnimLenSafe(ui9, DIALOG_BOX_ANIMS[2][this.speakerSide]);
      }
    }
    return false;
  }

  update(gc, dia, dtMs) {
    const inp = gc?.input || {};
    const confirm = !!(inp.aP || inp.startP);
    const tapConfirm = !!inp.pointerJustUp;
    const px = inp.pointerX ?? -1;
    const py = inp.pointerY ?? -1;

    if (this.mode === 1) {
      if (this._tickBoxAnim(dtMs, gc)) return false;
      if (this.boxState === 3 || this.boxState === 1) return true;
      if (this.choiceMode) {
        if (inp.upP && this.choiceCursor > 0) this.choiceCursor--;
        if (inp.downP && this.choiceCursor + 1 < this.choiceStrIds.length) this.choiceCursor++;
        if (tapConfirm) {
          for (let i = 0; i < this.choiceRects.length; i++) {
            if (ptInRect(px, py, this.choiceRects[i])) {
              this.choiceCursor = i;
              this.boxState = 1;
              this.boxAFrame = 0;
              return false;
            }
          }
        }
        if (confirm) {
          this.boxState = 1;
          this.boxAFrame = 0;
          return false;
        }
        return true;
      }

      this.revealMs = Math.min(this.revealDurationMs, this.revealMs + dtMs);
      if (confirm || tapConfirm) {
        if (this.revealMs < this.revealDurationMs) {
          this.revealMs = this.revealDurationMs;
        } else if (this.curPage + 1 < this.totalPages) {
          this.curPage++;
          this.revealMs = 0;
        } else {
          this.boxState = 1;
          this.boxAFrame = 0;
          return false;
        }
      }
      return true;
    }

    if (this.mode === 7) {
      return this._updateConversation(gc, dia, dtMs);
    }

    if (this.mode === 8) {
      this.resultTimerMs += dtMs;
      this.popupTimer += dtMs;
      if (this.popupTimer >= 66) {
        this.popupTimer %= 66;
        const ui9 = gc?.sprites?.ui9;
        if (this.popupAnimState === 13) {
          if (++this.popupAFrame >= getAnimLenSafe(ui9, 13)) {
            this.popupAnimState = 14;
            this.popupAFrame = 0;
          }
        } else {
          this.popupAFrame = (this.popupAFrame + 1) % getAnimLenSafe(ui9, 14);
        }
      }
      if (this.popupAnimState === 14 && (confirm || tapConfirm)) {
        // f.java:8089-8096: success returns to free roam; failure restarts F=7.
        if (this.convFailed) {
          this.convRetry = true;
          this.mode = 0;
          return false;
        }
        this.mode = 0;
        gc?.setSubState?.(0);
        return false;
      }
      return true;
    }

    if (this.mode === 9) {
      // f.java:8098-8127 case 9: anim 0 done → 1; A/Start/touch → 2; anim 2 done → free roam.
      const b18 = gc?.sprites?.burst18;
      const len0 = burstAnimLen(b18, 0);
      const len1 = burstAnimLen(b18, 1);
      const len2 = burstAnimLen(b18, 2);
      const tap = confirm || tapConfirm || !!inp.pointerJustDown;
      this.boxAnimTimer += dtMs;
      if (this.levelUpPhase === 0 && len0 <= 0) {
        this.levelUpPhase = 1;
        this.boxAFrame = 0;
      }
      if (this.boxAnimTimer >= 66) {
        this.boxAnimTimer %= 66;
        this.boxAFrame++;
        if (this.levelUpPhase === 0 && (len0 <= 0 || this.boxAFrame >= len0)) {
          this.levelUpPhase = 1;
          this.boxAFrame = 0;
        } else if (this.levelUpPhase === 1) {
          if (len1 > 0) this.boxAFrame %= len1;
        } else if (this.levelUpPhase === 2 && (len2 <= 0 || this.boxAFrame >= len2)) {
          this.mode = 0;
          return false;
        }
      }
      if (this.levelUpPhase === 1 && tap) {
        this.levelUpPhase = 2;
        this.boxAFrame = 0;
        if (len2 <= 0) {
          this.mode = 0;
          return false;
        }
      }
      if (this.levelUpPhase === 2 && len2 <= 0) {
        this.mode = 0;
        return false;
      }
      return true;
    }

    if (this.mode === 5) {
      if (confirm || inp.bP || tapConfirm) {
        this.mode = 0;
        return false;
      }
      return true;
    }
    return false;
  }

  _updateConversation(gc, dia, dtMs) {
    const inp = gc?.input || {};
    const confirm = !!(inp.aP || inp.startP);
    const tapConfirm = !!inp.pointerJustUp;
    const px = inp.pointerX ?? -1;
    const py = inp.pointerY ?? -1;
    const gender = gc?.state?.playerGender ?? 0;

    if (this.convFeedbackTimerMs > 0) {
      this.convFeedbackTimerMs = Math.max(0, this.convFeedbackTimerMs - dtMs);
      if (this.convFeedbackTimerMs === 0) this.convFeedbackStrId = -1;
    }
    this.convFadeMs = Math.min(400, this.convFadeMs + dtMs);

    const stepMood = Math.max(1, (40 * dtMs) >> 10);
    if (this.convMoodDisplay < this.convMood) {
      this.convMoodDisplay = Math.min(this.convMood, this.convMoodDisplay + stepMood);
    } else if (this.convMoodDisplay > this.convMood) {
      this.convMoodDisplay = Math.max(this.convMood, this.convMoodDisplay - stepMood);
    }

    if (this.convPhase === 0) {
      this.convSpeechTimerMs = Math.min(400, this.convSpeechTimerMs + dtMs);
      this.revealMs = Math.min(this.revealDurationMs, this.revealMs + dtMs);
      if (confirm || tapConfirm) {
        if (this.revealMs < this.revealDurationMs) {
          this.revealMs = this.revealDurationMs;
        } else if (this.curPage + 1 < this.totalPages) {
          this.curPage++;
          this.revealMs = 0;
        } else if (this.convSpeechTimerMs >= 200) {
          if (dia.getChoiceCount() > 0) this.convPhase = 1;
          else { this.convNeedShuffle = true; this.convPhase = 3; }
        }
      } else if (inp.rightP && dia.getChoiceCount() > 0) {
        this.convPhase = 1;
      }
    } else if (this.convPhase === 1) {
      this.convPhase = 2;
      this.convNodePrepared = false;
      this.choiceCursor = 0;
      this.choiceScroll = 0;
      this.choiceScrollY = 140;
      this.choiceScrollTargetY = 140;
      this.choiceScrollLerpMs = 0;
      this.choiceScrollEnabled = false;
      this.convSpeechTimerMs = 0;
    } else if (this.convPhase === 2) {
      this.convSpeechTimerMs = Math.min(400, this.convSpeechTimerMs + dtMs);
      const count = this.choiceOrder.length;
      let pickedChoice = false;
      const stepUp = () => {
        if (this.choiceCursor > 0) {
          this.choiceCursor--;
          dia.previewChoice(this.choiceOrder[this.choiceCursor]);
          if (this.choiceScrollEnabled) {
            const h = this.choiceItemHeights[this.choiceCursor] ?? 11;
            this.choiceScrollTargetY += h + 6;
            this.choiceScrollLerpMs = 0;
            if (this.choiceScrollTargetY > 140) this.choiceScrollTargetY = 140;
          }
        }
      };
      const stepDown = () => {
        if (this.choiceCursor + 1 < count) {
          const prevH = this.choiceItemHeights[this.choiceCursor] ?? 11;
          this.choiceCursor++;
          dia.previewChoice(this.choiceOrder[this.choiceCursor]);
          if (this.choiceScrollEnabled) {
            this.choiceScrollTargetY -= prevH + 6;
            this.choiceScrollLerpMs = 0;
            if (this.choiceScrollTargetY + this.choiceTotalH < 215) {
              this.choiceScrollTargetY = 215 - this.choiceTotalH;
            }
          }
        } else if (this.choiceScrollEnabled && this.choiceScrollTargetY + this.choiceTotalH > 215) {
          this.choiceScrollTargetY = 215 - this.choiceTotalH;
          this.choiceScrollLerpMs = 0;
        }
      };
      if (inp.upP) {
        stepUp();
      } else if (inp.downP) {
        stepDown();
      } else if (inp.leftP || inp.bP) {
        this.convPhase = 3;
      } else if (tapConfirm) {
        if (ptInRect(px, py, this.backBtnRect)) {
          this.convPhase = 3;
        } else if (this.choiceScrollEnabled && this.choiceScrollY < 135 && ptInRect(px, py, this.scrollUpRect)) {
          stepUp();
        } else if (this.choiceScrollEnabled && this.choiceScrollTargetY + this.choiceTotalH > 215 && ptInRect(px, py, this.scrollDownRect)) {
          stepDown();
        } else {
          for (let i = 0; i < this.choiceRects.length; i++) {
            const cr = this.choiceRects[i];
            if (ptInRect(px, py, cr)) {
              if (this.choiceCursor === cr.idx) pickedChoice = true;
              else {
                this.choiceCursor = cr.idx;
                dia.previewChoice(this.choiceOrder[this.choiceCursor]);
              }
              break;
            }
          }
        }
      }

      // Smooth pixel scroll interpolation (f.java:10234-10246)
      if (this.choiceScrollEnabled && this.choiceScrollY !== this.choiceScrollTargetY) {
        this.choiceScrollLerpMs = Math.min(1000, this.choiceScrollLerpMs + dtMs);
        const dir = this.choiceScrollTargetY - this.choiceScrollY < 0 ? -1 : 1;
        const delta = Math.trunc(((this.choiceScrollLerpMs << 8) / 1000) * (this.choiceScrollTargetY - this.choiceScrollY)) >> 8;
        this.choiceScrollY += delta !== 0 ? delta : dir;
        if (dir !== (this.choiceScrollTargetY - this.choiceScrollY < 0 ? -1 : 1)) {
          this.choiceScrollY = this.choiceScrollTargetY;
        }
      }

      if (pickedChoice || (confirm && this.convSpeechTimerMs >= 200)) {
        const scores = dia.previewChoices(7);
        const origIdx = this.choiceOrder[this.choiceCursor] ?? 0;
        const chosenScore = origIdx < scores.length ? scores[origIdx] : 0;
        if (chosenScore < 0) {
          this.badCount++;
          this.convFeedbackStrId = 1705;
        } else {
          const isBest = scores.every((s) => s <= chosenScore);
          if (isBest) { this.bestCount++; this.convFeedbackStrId = 1706; }
          else { this.goodCount++; this.convFeedbackStrId = 1704; }
        }
        this.convFeedbackTimerMs = 1500;
        this.convNeedShuffle = true;
        this.convPhase = 3;
        // Restore cache[0] before selectChoice because previewChoices(7) writes to cache[0].
        dia.setCacheScalar(0, this.convMood);
        dia.selectChoice(origIdx);
        this.convMood = dia.getCache(0, 0, this.convMood);
      }
    } else if (this.convPhase === 3) {
      this.convPhase = 0;
      this.convNodePrepared = false;
      this.convSpeechTimerMs = 0;
    }

    if (!this.convNodePrepared) {
      let stepped = this.convPhase === 0 || this.convPhase === 3 ? dia.step() : true;
      if (!stepped && dia.getChoiceCount() <= 0) {
        this.convFailed = this.convMood < this.convMoodTarget;
        gc?.audio?.play?.(this.convFailed ? 5 : 7, false);
        this.openConvResult(true, this.convFailed ? 960 : -1, gc);
        return true;
      }

      if (this.convPhase === 2 || this.convPhase === 1) {
        this.choiceMode = true;
        this.speakerNameStrId = dia.getCache(21, 0, -1);
        const rawIds = dia.previewChoices(4);
        this.choiceStrIds = rawIds.slice(0, dia.getChoiceCount());
        if (this.convNeedShuffle && this.choiceStrIds.length > 0) {
          this.convNeedShuffle = false;
          this.choiceOrder = this.choiceStrIds.map((_, i) => i);
          for (let i = 0; i < this.choiceOrder.length; i++) {
            const j = Math.floor(Math.random() * this.choiceOrder.length);
            const tmp = this.choiceOrder[j];
            this.choiceOrder[j] = this.choiceOrder[i];
            this.choiceOrder[i] = tmp;
          }
        }
        this._measureConvChoices(gc);
        if (this.choiceOrder.length > 0) {
          dia.previewChoice(this.choiceOrder[this.choiceCursor] ?? 0);
        }
      } else {
        this.choiceMode = false;
        if (!this.convCheckedFail && stepped) {
          dia.resetPreviewBounds();
          dia.setCacheScalar(0, this.convMood);
          dia.previewReachableBounds(0, 7, dia.currentNode, false);
          dia.setCacheScalar(0, this.convMood);
          if (dia.previewMax < this.convMoodTarget) {
            this.convMood = 0;
            this.convFailed = true;
            this.convCheckedFail = true;
            this.convFeedbackStrId = 1707;
            this.convFeedbackTimerMs = 1500;
            dia.setReturnEntryId(this.convEntryId + 1);
            dia.startEntry(this.convEntryId + 1);
            stepped = dia.step();
          } else {
            this.convCheckedFail = true;
          }
        }
        if (!stepped) dia.previewCurrentNode();
        this.speakerNameStrId = dia.getCache(21, 0, -1);
        const lineId = dia.getPrimaryStringId();
        this._prepareText(lineId >= 0 ? gc?.packs?.getString(lineId) || "" : "", gc, gc?.sprites?.font1, 300, 62);
      }

      const talkId = dia.getCache(17, gender, -1);
      if (talkId !== this.convPrevTalkId) {
        this.convPrevTalkId = talkId;
        this.convFadeMs = 0;
      }
      if (talkId >= 0 && talkId !== 99 && talkId !== this.convPlayerTag) {
        this.convLeftSpeaker = talkId;
        this.convLeftAnim = dia.getCache(15, 0, 0);
        this.convActiveSide = 0;
      } else if (talkId >= 0 && talkId !== 99) {
        this.convRightSpeaker = talkId;
        this.convRightAnim = dia.getCache(16, 0, 0);
        this.convActiveSide = 1;
      } else {
        this.convRightSpeaker = gender === 0 ? 7 : 0;
        this.convRightAnim = dia.getCache(16, 0, 0);
        this.convActiveSide = 1;
      }
      this.convIconFlag = dia.getCache(13, 0, 0);
      this.convNodePrepared = true;
    }
    return true;
  }

  _drawPortrait(ctx, gc, speakerId, exprFrame, x, y, isPlayerSide, active) {
    if (speakerId < 0 || !gc?.sprites?.portrait) return;
    const pSpr = gc.sprites.portrait(speakerId);
    if (!pSpr) return;
    // Portrait 7 (Lena) naturally faces right; Portraits 0..6,8..13 naturally face left.
    // Left-side portraits face right; right-side portraits face left.
    const flip = isPlayerSide ? (speakerId === 7 ? 0 : 1) : (speakerId === 7 ? 1 : 0);
    let mm = null;
    if (gc?.world) {
      if (isPlayerSide && gc.world.player && gc.world.player.portraitIdx === speakerId) {
        mm = gc.world.player.c?.[4] ?? 1;
      } else {
        const npc = gc.world.findNpcByProfile?.(speakerId);
        if (npc) mm = npc.c?.[4] ?? 1;
      }
      if (mm !== null && pSpr.mmSlots && !pSpr.mmSlots[mm]) mm = null;
    }
    ctx.save();
    if (!active) ctx.globalAlpha = 0.52;
    drawFrameSafe(pSpr, ctx, Math.max(0, exprFrame | 0), x, y, 0, flip, mm);
    ctx.restore();
  }

  draw(ctx, gc) {
    if (this.mode === 1) this.drawDialog(ctx, gc);
    else if (this.mode === 7) this.drawConversation(ctx, gc);
    else if (this.mode === 8) this.drawConvResult(ctx, gc);
    else if (this.mode === 9) this.drawLevelUp(ctx, gc);
    else if (this.mode === 5) this.drawCloseup(ctx, gc);
  }

  drawDialog(ctx, gc) {
    const ui9 = gc?.sprites?.ui9;
    const touch36 = gc?.sprites?.touch36;
    const font2 = gc?.sprites?.font2;
    const font3 = gc?.sprites?.font3;
    const nowMs = gc?.state?.nowMs ?? 0;

    // Real /7[21] animated dialog frame (a[4])
    const animId = DIALOG_BOX_ANIMS[this.boxState]?.[this.speakerSide] ?? DIALOG_BOX_ANIMS[2][this.speakerSide];
    if (!drawAnimSafe(ui9, ctx, animId, this.boxAFrame, 200, 130, 0, 0)) {
      ctx.fillStyle = "rgba(32,24,64,0.92)";
      ctx.fillRect(4, 158, 392, 76);
      ctx.strokeStyle = "#ffffff";
      ctx.strokeRect(4.5, 158.5, 391, 75);
    }

    if (this.boxState !== 2) return;

    // Portrait bottom sits on the dialog bar's top edge. Player stays left, other speaker right.
    if (this.speakerId >= 0) {
      const playerSide = this.speakerSide === 1;
      const px = playerSide ? 0 : 400;
      const pSpr = gc?.sprites?.portrait?.(this.speakerId);
      const spr = pSpr?.sprite || pSpr;
      const bounds = spr?.getFrameBounds ? spr.getFrameBounds(Math.max(0, this.portraitAnim | 0), 0, null) : null;
      const barTop = 158;
      const py = bounds ? barTop - bounds.maxY : barTop;
      this._drawPortrait(ctx, gc, this.speakerId, this.portraitAnim, px, py, playerSide, true);
    }

    // Speaker name header (f.java:10038-10062)
    if (this.speakerNameStrId >= 0) {
      let nm = expandRichText(
        gc?.packs?.getString(this.speakerNameStrId) || "",
        gc?.state?.playerGender ?? 0,
        gc?.state?.playerName || "Lena",
        gc?.narrative?.script?.vars,
        gc?.packs,
        false
      );
      const colon = gc?.packs?.getString(168) || "";
      if (nm && colon) nm += colon;
      // Name plate sits opposite the portrait: player on the right, other speaker on the left.
      fontDraw(font3, ctx, nm, this.speakerSide === 1 ? 395 : 5, 164, 0, (this.speakerSide === 1 ? 8 : 4) | 32);
    }

    if (this.choiceMode) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(6, 165, 380, 59);
      ctx.clip();
      this.choiceRects = [];
      let y = 170;
      for (let i = 0; i < this.choiceStrIds.length; i++) {
        const raw = gc?.packs?.getString(this.choiceStrIds[i]) || "";
        const txt = expandRichText(raw, gc?.state?.playerGender ?? 0, gc?.state?.playerName || "Lena", gc?.narrative?.script?.vars, gc?.packs, true);
        const h = 24;
        this.choiceRects.push({ x: 6, y, w: 380, h, idx: i });
        if (i === this.choiceCursor) {
          ctx.fillStyle = "#86d6ff";
          ctx.fillRect(6, y - 2, 380, h);
        }
        drawFrameSafe(ui9, ctx, i === this.choiceCursor ? 10 : 11, 13, y + 7, 0, 0);
        fontDraw(font2, ctx, txt, 24, y + 2, 0, 0);
        y += h + 3;
      }
      ctx.restore();
      return;
    }

    // Wrapped text clipped to (6, 165, 380, 59)
    ctx.save();
    ctx.beginPath();
    ctx.rect(6, 165, 380, 59);
    ctx.clip();
    const lh = Math.max(9, fontLineH(font2, 12));
    const start = this.curPage * this.linesPerPage;
    const end = Math.min(this.lines.length, start + this.linesPerPage);
    const totalChars = this.textExpanded.length;
    const visChars = this.revealMs >= this.revealDurationMs
      ? totalChars
      : Math.floor((totalChars * this.revealMs) / Math.max(1, this.revealDurationMs));
    let drawn = 0;
    for (let ln = start; ln < end; ln++) {
      const line = typeof this.lines[ln] === "string" ? this.lines[ln] : String(this.lines[ln]?.text ?? "");
      let part = this.revealMs >= this.revealDurationMs
        ? line
        : line.slice(0, Math.max(0, visChars - drawn));
      const openIcon = part.lastIndexOf("\\[");
      if (openIcon !== -1 && part.indexOf("]", openIcon) === -1) part = part.slice(0, openIcon);
      if (part) {
        fontDraw(font2, ctx, part, 10, 168 + (ln - start) * lh, 0, 0);
      }
      drawn += line.length + 1;
    }
    ctx.restore();

    if (this.revealMs >= this.revealDurationMs) {
      drawFrameSafe(touch36, ctx, (nowMs & 256) !== 0 ? 37 : 38, 380, 215, 0, 0);
    }
  }

  drawConversation(ctx, gc) {
    const ui9 = gc?.sprites?.ui9;
    const touch36 = gc?.sprites?.touch36;
    const fx21 = gc?.sprites?.fx21;
    const font1 = gc?.sprites?.font1;
    const nowMs = gc?.state?.nowMs ?? 0;

    // Dual portraits matching f.java:9860-9895 & 201 bottom anchor
    if (this.convLeftSpeaker >= 0) {
      this._drawPortrait(ctx, gc, this.convLeftSpeaker, this.convLeftAnim, 0, 196, false, this.convActiveSide === 0);
    }
    if (this.convRightSpeaker >= 0) {
      this._drawPortrait(ctx, gc, this.convRightSpeaker, this.convRightAnim, 400, 196, true, this.convActiveSide === 1);
    }

    // Real /7[21] Conversation Mood Meter anchored at (200, 120) per f.java:11340, 11777
    const mx = 46, my = 21, mw = 294, mh = 10;
    drawFrameSafe(ui9, ctx, 154, 200, 120, 0, 0);
    drawFrameSafe(ui9, ctx, 155, 200, 120, 0, 0);
    const ratio = clamp(this.convMoodDisplay / Math.max(1, this.convMoodMax), 0, 1);
    const fillW = Math.round(mw * ratio);
    ctx.fillStyle = this.convMood >= this.convMoodTarget ? "#58d400" : "#ff669e";
    ctx.fillRect(mx, my, fillW, mh);
    const tRatio = clamp(this.convMoodTarget / Math.max(1, this.convMoodMax), 0, 1);
    const tOff = Math.round(mw * tRatio);
    drawFrameSafe(ui9, ctx, 157, 46 + tOff, 120, 0, 0);
    drawFrameSafe(ui9, ctx, 156, 46 + fillW, 120, 0, 0);

    // Feedback banner (BEST / GOOD / BAD / COMPLETE FAILURE)
    if (this.convFeedbackStrId >= 0 && this.convFeedbackTimerMs > 0) {
      // Java f.java:12581-12590: no opaque box; font3, alpha eI/1500, y = 95 - 55*eI/1500 (drifts 40 -> 95 while fading)
      const fb = (gc?.packs?.getString(this.convFeedbackStrId) || "").trim().toUpperCase();
      const fbFont = gc?.sprites?.font3 || font1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, this.convFeedbackTimerMs / 1500));
      const fbY = Math.round(95 - (55 * this.convFeedbackTimerMs) / 1500);
      fontDraw(fbFont, ctx, fb, 200, fbY, 0, 17);
      ctx.restore();
    }

    // Real /7[44] speech bubble panel at (200, 130) (f.java:10459-10462)
    const bubbleFrame = (this.convIconFlag === 0 ? 0 : 2) + (this.convActiveSide === 0 ? 1 : 0);
    if (!drawFrameSafe(fx21, ctx, bubbleFrame, 200, 130, 0, 0)) {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillRect(20, 118, 360, 108);
      ctx.strokeStyle = "#302058";
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 118, 360, 108);
      ctx.lineWidth = 1;
    }

    if (this.convPhase === 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(25, 110, 335, 110);
      ctx.clip();
      const lh = Math.max(10, fontLineH(font1, 11));
      const start = this.curPage * this.linesPerPage;
      const end = Math.min(this.lines.length, start + this.linesPerPage);
      const blockH = (end - start) * lh;
      const y0 = 160 - (blockH >> 1);
      for (let ln = start; ln < end; ln++) {
        fontDraw(font1, ctx, this.lines[ln], 200, y0 + (ln - start) * lh, 0, 1);
      }
      ctx.restore();
      if (this.convSpeechTimerMs >= 200 && (nowMs & 256) !== 0) {
        fontDraw(font1, ctx, gc?.packs?.getString(38) || "CONTINUE", 200, 222, 0, 3);
      }
    } else if (this.convPhase === 2) {
      const count = this.choiceOrder.length;
      this.choiceRects = [];
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 135, 400, 80);
      ctx.clip();
      let y = Math.round(this.choiceScrollY);
      const lh = Math.max(10, fontLineH(font1, 11));
      for (let idx = 0; idx < count; idx++) {
        const origIdx = this.choiceOrder[idx];
        const raw = gc?.packs?.getString(this.choiceStrIds[origIdx]) || "";
        const txt = expandRichText(raw, gc?.state?.playerGender ?? 0, gc?.state?.playerName || "Lena", gc?.narrative?.script?.vars, gc?.packs, true);
        const wlines = fontWrap(font1, txt, 300);
        const itemH = Math.max(lh, wlines.length * lh);
        if (idx === this.choiceCursor) {
          ctx.fillStyle = "#86d6ff";
          ctx.fillRect(25, y - 3, 335, itemH + 5);
        }
        drawFrameSafe(ui9, ctx, idx === this.choiceCursor ? 10 : 11, 30, y + 5, 0, 0);
        for (let k = 0; k < wlines.length; k++) {
          fontDraw(font1, ctx, wlines[k], 40, y + k * lh, 0, 0);
        }
        // Clipped hit rect j[idx] inside [135..215] (f.java:10506-10528)
        const top = Math.max(135, y);
        const bot = Math.min(215, y + itemH);
        if (bot > top) {
          this.choiceRects.push({ x: 25, y: top, w: 335, h: bot - top, idx });
        }
        y += itemH + 6;
      }
      ctx.restore();

      // Scroll dividers & arrows matching f.java:10535-10592 (aj, er < 135, var0 - 6 > 215)
      if (this.choiceScrollEnabled) {
        ctx.fillStyle = "#000000";
        ctx.fillRect(27, 134, 323, 1); // x=27..349 at y=134 (f.java:10536)
        ctx.fillRect(27, 215, 323, 1); // x=27..349 at y=215 (f.java:10537)
        if (this.choiceScrollY < 135) drawAnimSafe(touch36, ctx, 39, 0, 200, 128, 0, 3);
        if (y - 6 > 215) drawAnimSafe(touch36, ctx, 39, 0, 200, 227, 0, 0);
      }
      drawAnimSafe(touch36, ctx, 39, 0, 15, 175, 0, 4);
      if (this.convSpeechTimerMs >= 200 && (nowMs & 256) !== 0) {
        fontDraw(font1, ctx, gc?.packs?.getString(44) || "SELECT", 200, 222, 0, 3);
      }
    }
  }

  _measureConvChoices(gc) {
    const font1 = gc?.sprites?.font1 || gc?.sprites?.font2;
    const lh = Math.max(10, fontLineH(font1, 11));
    const count = this.choiceOrder.length;
    this.choiceItemHeights = [];
    let totalH = 0;
    for (let idx = 0; idx < count; idx++) {
      const origIdx = this.choiceOrder[idx];
      const raw = gc?.packs?.getString(this.choiceStrIds[origIdx]) || "";
      const txt = expandRichText(raw, gc?.state?.playerGender ?? 0, gc?.state?.playerName || "Lena", gc?.narrative?.script?.vars, gc?.packs, true);
      const wlines = fontWrap(font1, txt, 300);
      const h = Math.max(lh, wlines.length * lh);
      this.choiceItemHeights.push(h);
      totalH += h + (idx < count - 1 ? 6 : 0);
    }
    this.choiceTotalH = totalH;
    if (140 + totalH > 215) {
      this.choiceScrollEnabled = true;
      this.choiceScrollY = 140;
      this.choiceScrollTargetY = 140;
    } else {
      this.choiceScrollEnabled = false;
      const centered = 140 + ((75 - totalH) >> 1);
      this.choiceScrollY = centered;
      this.choiceScrollTargetY = centered;
    }
    this.choiceScrollLerpMs = 0;
  }

  drawConvResult(ctx, gc) {
    const ui9 = gc?.sprites?.ui9;
    const touch36 = gc?.sprites?.touch36;
    const font2 = gc?.sprites?.font2;
    const nowMs = gc?.state?.nowMs ?? 0;

    if (!drawAnimSafe(ui9, ctx, this.popupAnimState, this.popupAFrame, 200, 127, 0, 0)) {
      ctx.fillStyle = "rgba(28,22,56,0.94)";
      ctx.fillRect(88, 44, 224, 156);
      ctx.strokeStyle = "#ffd840";
      ctx.strokeRect(88.5, 44.5, 223, 155);
    }

    if (this.popupAnimState !== 14) return;
    if (this.resultIsSummary && this.resultStrId !== 960) {
      fontDraw(font2, ctx, gc?.packs?.getString(1711) || "RESULTS", 200, 64, 0, 3);
      fontDraw(font2, ctx, `${gc?.packs?.getString(1712) || "BEST:"} ${this.bestCount}`, 180, 92, 0, 17);
      fontDraw(font2, ctx, `${gc?.packs?.getString(1713) || "GOOD:"} ${this.goodCount}`, 180, 108, 0, 17);
      fontDraw(font2, ctx, `${gc?.packs?.getString(1714) || "BAD:"} ${this.badCount}`, 180, 124, 0, 17);
      const g = gc?.state?.playerGender ?? 0;
      const arch = g === 0 ? 3 : 2;
      const mm = gc?.world?.player?.c?.[1] ?? (g === 0 ? 12 : 11);
      const pal = charPaletteForOutfit(arch, mm);
      const body = gc?.sprites?.charBody?.(arch);
      drawAnimSafe(body, ctx, this.bestCount > this.goodCount ? 36 : 24, 0, 274, 153, pal, 0, mm);
    } else {
      const lh = Math.max(10, fontLineH(font2, 12));
      for (let i = 0; i < this.lines.length; i++) {
        fontDraw(font2, ctx, this.lines[i], 200, 92 + i * lh, 0, 17);
      }
    }
    drawFrameSafe(touch36, ctx, (nowMs & 256) !== 0 ? 37 : 38, 288, 187, 0, 0);
  }

  drawLevelUp(ctx, gc) {
    const ui9 = gc?.sprites?.ui9;
    const b18 = gc?.sprites?.burst18;
    const font2 = gc?.sprites?.font2;
    const font3 = gc?.sprites?.font3;
    const nowMs = gc?.state?.nowMs ?? 0;

    drawAnimSafe(b18, ctx, this.levelUpPhase, this.boxAFrame, 200, 120, 0, 0);
    if (this.levelUpPhase !== 1) return;

    const g = gc?.state?.playerGender ?? 0;
    const arch = g === 0 ? 3 : 2;
    const mm = gc?.world?.player?.c?.[1] ?? (g === 0 ? 12 : 11);
    const pal = charPaletteForOutfit(arch, mm);
    const body = gc?.sprites?.charBody?.(arch);
    drawAnimSafe(body, ctx, 0, this.boxAFrame % getAnimLenSafe(body, 0), 200, 150, pal, 0, mm); // idle pose instead of bump/wall anim 40

    const heading = (gc?.packs?.getString(171) || "LEVEL UP!").toUpperCase();
    fontDraw(font3, ctx, heading, 200, 50, 1, 3);
    drawFrameSafe(ui9, ctx, 74, 128, 50, 0, 0);
    drawFrameSafe(ui9, ctx, 74, 272, 50, 0, 0);
    drawFrameSafe(ui9, ctx, 55, 197, 126, 0, 0);
    drawFrameSafe(ui9, ctx, 55, 197, 105, 0, 3);

    fontDraw(font2, ctx, `${gc?.packs?.getString(170) || "LEVEL"} ${this.levelUpLevel + 1}`, 200, 180, 4, 3);
    const title = expandRichText(
      gc?.packs?.getString(1684 + this.levelUpLevel) || "",
      g,
      gc?.state?.playerName || "Lena",
      gc?.narrative?.script?.vars,
      gc?.packs,
      false
    );
    fontDraw(font2, ctx, title, 200, 180 + fontLineH(font2, 12), 4, 3);

    if ((nowMs & 256) !== 0) {
      fontDraw(font3, ctx, (gc?.packs?.getString(38) || "CONTINUE").toUpperCase(), 200, 230, 0, 33);
    }
  }

  drawCloseup(ctx, gc) {
    const body = gc?.sprites?.charBody?.(this.closeupTarget);
    drawFrameSafe(body, ctx, this.closeupFrame, 120, 120, this.closeupPal, 0);
  }
}

// ---------------------------------------------------------------------------
// NarrativeEngine — Unified façade attached at gc.narrative
// ---------------------------------------------------------------------------
export class NarrativeEngine {
  constructor() {
    this.dia = new DiaVm();
    this.script = new ScriptVm();
    this.dialog = new DialogUi();
    this.cineTimerMs = 0;
  }

  get quests() {
    return this.script.quests;
  }

  isScriptRunning() {
    return this.script.running;
  }

  isCutsceneActive() {
    return this.script.activeCineCount > 0;
  }

  isConversationActive() {
    return this.dialog.mode === 7;
  }

  closeDialog() {
    this.dialog.close();
  }

  triggerScript(id, callerId = -1) {
    if (id === undefined || id === null || id < 0) return false;
    if (this.script.enqueueTrigger(id)) return true;
    this.script.host?.dispatchTrigger?.(id, callerId);
    return true;
  }

  attachHosts(diaHost, scriptHost) {
    this.dia.setHost(diaHost);
    this.script.setHost(scriptHost);
  }

  get dialogUi() {
    return this.dialog;
  }

  hasActiveBlocking() {
    return this.dialog.mode !== 0 || this.script.running || this.script.activeCineCount > 0;
  }

  loadChapterRoom(roomBytes, chapBytes, chapCineBytes, chapterP, roomQ, actorIds = [], trigEntityIds = []) {
    this.dialog.close();
    this.script.resetForChapterLoad();
    if (chapBytes) {
      let pos = 0;
      let fy = -2;
      while (pos < chapBytes.length) {
        const op = chapBytes[pos++] & 0xff;
        if (op === 1) pos += 12;
        else if (op === 21) {
          pos += 8;
          fy = (chapBytes[pos] & 0xff) | ((chapBytes[pos + 1] & 0xff) << 8);
          if (fy & 0x8000) fy -= 0x10000;
          pos += 4;
        } else if (op === 101) {
          pos = this.script.loadScriptBlock(chapBytes, pos - 1, false, fy === roomQ || fy === 10);
        } else {
          pos += 6;
          let n = (chapBytes[pos] & 0xff) | ((chapBytes[pos + 1] & 0xff) << 8);
          if (n & 0x8000) n -= 0x10000;
          pos += 2 + n * 2;
        }
      }
    }
    if (roomBytes) {
      let pos = 0;
      while (pos < roomBytes.length) {
        const op = roomBytes[pos++] & 0xff;
        if (op === 101) {
          pos = this.script.loadScriptBlock(roomBytes, pos - 1, true, true);
        } else {
          pos += 6;
          let n = (roomBytes[pos] & 0xff) | ((roomBytes[pos + 1] & 0xff) << 8);
          if (n & 0x8000) n -= 0x10000;
          pos += 2 + n * 2;
        }
      }
    }
    if (actorIds.length || trigEntityIds.length) {
      this.script.remapTriggerOps(actorIds, trigEntityIds);
    }
    if (chapCineBytes) {
      this.script.loadCinematics(chapCineBytes);
    }
    void chapterP;
  }

  openDialog(strIdOrGc, speakerId = -1, anim = 0, genderFlag = 0, gc = null) {
    if (strIdOrGc && typeof strIdOrGc === "object" && !gc) {
      const realGc = strIdOrGc;
      const o = (speakerId && typeof speakerId === "object") ? speakerId : {};
      const sid = o.strId | 0;
      if (sid <= 0) return;
      this.dialog.openDialog(sid, o.speakerId ?? -1, o.portraitAnim ?? 0, o.side ?? 0, realGc);
      realGc?.setSubState?.(1);
      return;
    }
    if ((strIdOrGc | 0) <= 0) return;
    this.dialog.openDialog(strIdOrGc | 0, speakerId | 0, anim | 0, genderFlag | 0, gc);
    gc?.setSubState?.(1);
  }

  openChoicePrompt(strId0OrGc, strId1 = -1, speakerId = -1, gc = null) {
    if (strId0OrGc && typeof strId0OrGc === "object" && !gc) {
      const realGc = strId0OrGc;
      const list = Array.isArray(strId1) ? strId1 : [];
      this.dialog.openChoicePrompt(list[0] ?? 0, list[1] ?? -1, typeof speakerId === "number" ? speakerId : -1, realGc);
      realGc?.setSubState?.(1);
      return;
    }
    this.dialog.openChoicePrompt(strId0OrGc, strId1, speakerId, gc);
    gc?.setSubState?.(1);
  }

  openPopup(strIdOrGc, maybeIdOrGc = null, gc = null) {
    const isObj = strIdOrGc && typeof strIdOrGc === "object";
    const realGc = isObj ? strIdOrGc : (maybeIdOrGc && typeof maybeIdOrGc === "object" ? maybeIdOrGc : gc);
    const strId = isObj ? (maybeIdOrGc | 0) : (strIdOrGc | 0);
    if (strId <= 0) return;
    this.dialog.openDialog(strId, -1, 0, 0, realGc);
    realGc?.setSubState?.(1);
  }

  openConversation(slotOrGc, entryId = 0, opts = {}, gc = null) {
    if (slotOrGc && typeof slotOrGc === "object") {
      return this.startConversation(entryId | 0, 0, typeof opts === "object" ? opts : {}, slotOrGc);
    }
    return this.startConversation(slotOrGc, entryId, opts, gc);
  }

  startConversation(diaSlotOrIdx, entryId, opts, gc) {
    const rawIdx = diaSlotOrIdx >= 0 && diaSlotOrIdx < this.script.diaIds.length
      ? this.script.diaIds[diaSlotOrIdx]
      : diaSlotOrIdx;
    const ok = this.dialog.startConversation(
      this.dia,
      rawIdx,
      entryId | 0,
      opts?.startMood ?? 0,
      opts?.moodMax ?? 100,
      opts?.moodTarget ?? 0,
      gc
    );
    if (ok) gc?.setSubState?.(7);
    return ok;
  }

  openLevelUp(newLevel, gc) {
    this.dialog.openLevelUp(newLevel, gc);
    gc?.setSubState?.(9);
  }

  openCloseup(targetBody, pal, frame, gc) {
    this.dialog.openCloseup(targetBody, pal, frame);
    gc?.setSubState?.(5);
  }

  update(gc, dtMs) {
    // 66ms cinematic cadence matching f.fw (f.java:7969-7972)
    this.cineTimerMs += dtMs;
    if (this.cineTimerMs >= 66) {
      this.cineTimerMs %= 66;
      this.script.tickBackgroundCinematics();
      if (this.script.activeCineCount > 0) {
        const skip = !!(gc?.input?.startP || gc?.input?.bP);
        this.script.tickForegroundCinematic(skip);
      } else if (this.script.postCineFrames > 0) {
        this.script.tickPostCineIdle();
      }
    }

    if (this.dialog.mode !== 0) {
      const active = this.dialog.update(gc, this.dia, dtMs);
      if (!active && this.dialog.mode === 0) {
        const sub = gc?.state?.subState ?? 0;
        if (this.dialog.convRetry) {
          const diaIndex = this.dialog.convDiaIndex | 0;
          const entryId = this.dialog.convEntryId | 0;
          this.dialog.convRetry = false;
          this.dialog.startConversation(this.dia, diaIndex, entryId, 0, 100, 0, gc);
          gc?.setSubState?.(7);
          return;
        }
        if (sub === 9 && gc?.world?.reputation) {
          gc.world.reputation.completeLevelUp();
          gc?.setSubState?.(0);
        }
        // Dialog uses F=1. Closing it must return to free roam even if the script already ended on the same frame.
        if (sub === 1 || sub === 7 || sub === 8) {
          gc?.setSubState?.(0);
        } else if (sub !== 0 && sub !== 9 && sub !== 27 && !this.script.running) {
          gc?.setSubState?.(0);
        }
      }
    }

    if (this.script.running) {
      this.script.tickActiveScript(dtMs);
    } else if (this.script.triggerQueue.length > 0 && this.dialog.mode === 0 && this.script.activeCineCount === 0) {
      this.script.runTriggerImmediate(this.script.popQueuedTrigger());
    }
  }

  draw(ctx, gc) {
    this.dialog.draw(ctx, gc);
  }
}

