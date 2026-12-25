// High School Hook Ups — 1:1 HTML5 Web Port: Minigames Part B
// - F=23 Rhythm Dance (MinigameDance.cpp + f.java:7347-7385, 13970-14228)
// - F=24 Water Balloon Toss (MinigameBalloon.cpp + f.java:7386-7390, 14659-14742, 15109-15662)
// - F=25 Six-Queens Chess Puzzle (MinigameQueens.cpp + f.java:7279-7345, 14931-15003)

import { JavaRandom } from "./pack_loader.js?v=__BUILD_VERSION__";
import { charPaletteForOutfit } from "./world.js?v=__BUILD_VERSION__";

const BALLOON_OUTFIT_POOL = [
  [2, 1], [2, 4], [2, 6], [2, 7], [2, 10],
  [3, 2], [3, 3], [3, 4], [3, 5], [3, 6], [3, 10],
  [4, 0], [4, 2],
  [5, 0], [5, 2], [5, 4], [5, 6], [5, 7], [5, 9], [5, 10],
];

const W = 400;
const H = 240;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function qRound(v) {
  return (v + 128) >> 8;
}

function safeStr(gc, id, fallback = "") {
  const s = gc?.packs?.getString?.(id);
  return s && s.length ? s : fallback;
}

function hitRect(px, py, x, y, w, h) {
  return px >= x && px < x + w && py >= y && py < y + h;
}

// i.java:728-739 frame box and i.java:714-726 anim-frame box: [minX, minY, maxX, maxY] at (x, y).
function frameScreenBox(spr, frameIdx, x, y, mmSlot = null) {
  if (!spr || typeof spr.getFrameBounds !== "function") return null;
  const fb = spr.getFrameBounds(frameIdx, 0, mmSlot);
  if (!fb || fb.w <= 0 || fb.h <= 0) return null;
  return [x + fb.minX, y + fb.minY, x + fb.maxX, y + fb.maxY];
}

function animFrameScreenBox(spr, animIdx, afLocalIdx, x, y, mmSlot = null) {
  if (!spr || typeof spr.getAnimFrame !== "function" || typeof spr.getFrameBounds !== "function") return null;
  const af = spr.getAnimFrame(animIdx, afLocalIdx);
  if (!af) return null;
  const fb = spr.getFrameBounds(af.frameIdx, af.flags & 7, mmSlot);
  if (!fb || fb.w <= 0 || fb.h <= 0) return null;
  return [x + af.ox + fb.minX, y + af.oy + fb.minY, x + af.ox + fb.maxX, y + af.oy + fb.maxY];
}

function aabbOverlap(a, b) {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

function aabbNearMissX(a, b) {
  return (a[2] < b[0] && b[0] - a[2] < 20) || (a[0] > b[2] && a[0] - b[2] < 20);
}

function drawFrame(spr, ctx, frame, x, y, pal = 0, tf = 0, mm = null) {
  if (!spr || typeof spr.drawFrame !== "function") return false;
  try {
    spr.drawFrame(ctx, frame, x, y, pal, tf, mm);
    return true;
  } catch {
    return false;
  }
}

function drawAnim(spr, ctx, anim, aframe, x, y, pal = 0, tf = 0, mm = null) {
  if (!spr || typeof spr.drawAnimFrame !== "function") return false;
  try {
    spr.drawAnimFrame(ctx, anim, aframe, x, y, pal, tf, mm);
    return true;
  } catch {
    return false;
  }
}

function drawText(font, ctx, text, x, y, pal = 0, anchor = 3) {
  const txt = String(text ?? "");
  if (font && typeof font.drawString === "function") {
    try {
      font.drawString(ctx, txt, x, y, pal, anchor);
      return;
    } catch {}
  }
  ctx.save();
  ctx.fillStyle = pal === 1 ? "#ffd84f" : (pal === 2 ? "#7fd8ff" : "#ffffff");
  ctx.font = "bold 12px monospace";
  ctx.textAlign = (anchor & 1) ? "center" : ((anchor & 8) ? "right" : "left");
  ctx.textBaseline = (anchor & 2) ? "middle" : ((anchor & 32) ? "bottom" : "top");
  ctx.fillText(txt, x, y);
  ctx.restore();
}

function drawWrapped(font, ctx, text, x, y, maxW, pal = 0, anchor = 17) {
  const lines = font?.wrapText ? font.wrapText(String(text || ""), maxW) : String(text || "").split("\n");
  const lh = font?.lineStep ? font.lineStep() : (font?.lineHeight ? font.lineHeight() + 1 : 13);
  for (let i = 0; i < lines.length; i++) {
    const lineTxt = typeof lines[i] === "string" ? lines[i] : (lines[i]?.text ?? "");
    drawText(font, ctx, lineTxt, x, y + i * lh, pal, anchor);
  }
}

// ---------------------------------------------------------------------------
// 1. Rhythm Dance Minigame (F=23) — MinigameDance.cpp + f.java:7347, 13970
// ---------------------------------------------------------------------------
const DANCE_DURATION_MS = 30000;
const DANCE_OUTRO_DELAY_MS = 3000;
const DANCE_CUE_WINDOW_MS = 3000;
const DANCE_CUE_COOLDOWN_MS = 400;
const DANCE_START_METER_Q8 = 19456;   // 76 << 8
const DANCE_BAR_FULL_Q8 = 152 << 8;   // 38912
const DANCE_MAX_METER_Q8 = 43776;     // 171 << 8
const DANCE_HIT_GAIN_Q8 = 1536;       // +6 px
const DANCE_MISS_PENALTY_Q8 = 2560;   // -10 px
const DANCE_PLAYER_ANIMS = [73, 74, 75, 76, 77, 78, 79, 80];
const DANCE_CROWD_SPOTS = [
  [70, 160],
  [330, 160],
  [40, 210],
  [360, 210],
];

export class DanceMinigame {
  constructor() {
    this.rng = new JavaRandom(0);
    this.quickPlay = false;
    this.phase = 1; // 0=Tutorial, 1=Playing, 2=OutroDelay, 3=ResultSequence
    this.timeRemainingMs = DANCE_DURATION_MS;
    this.outroDelayMs = 0;
    this.meterQ8 = DANCE_START_METER_Q8;
    this.arrowsForward = true;
    this.padStates = new Int8Array(9); // 0=Idle, 1=Recover, 2=Lit, 4=Miss, 5=Hit
    this.padTicks = new Int8Array(9);
    this.padAccumMs = 0;
    this.litPad = -1;
    this.cueCooldownMs = 200;
    this.cueWindowMs = 0;
    this.playerAnim = 1;
    this.goodMoves = 0;
    this.badMoves = 0;
    this.currentStreak = 0;
    this.longestStreak = 0;
    this.totalResponseMs = 0;
    this.currentResponseMs = 0;
    this.responseActive = false;
    this.arrowOffsetsQ8 = new Int32Array(8);
    this.tutorialStep = 0;
    this.tutorialTimerMs = 0;
    this.resultStep = 0;
    this.resultSlideX = 320;
    this.fadeAlpha = 0;
    this.pendingCardinal = -1;
    this.pendingCardinalMs = 0;
    this.prevHeldPad = -1;
    this.pointerPad = -1;
  }

  enter(gc, subState, opts = {}) {
    this.quickPlay = !!opts.quickPlay;
    this.rng = new JavaRandom((Date.now() ^ 0x23) >>> 0);
    this.phase = !this.quickPlay && opts.tutorial ? 0 : 1;
    this.timeRemainingMs = DANCE_DURATION_MS;
    this.outroDelayMs = 0;
    this.meterQ8 = DANCE_START_METER_Q8;
    this.arrowsForward = true;
    this.padStates.fill(0);
    this.padTicks.fill(0);
    this.padAccumMs = 0;
    this.litPad = -1;
    this.cueCooldownMs = 250;
    this.cueWindowMs = 0;
    this.playerAnim = DANCE_PLAYER_ANIMS[0];
    this.goodMoves = 0;
    this.badMoves = 0;
    this.currentStreak = 0;
    this.longestStreak = 0;
    this.totalResponseMs = 0;
    this.currentResponseMs = 0;
    this.responseActive = false;
    this.tutorialStep = 0;
    this.tutorialTimerMs = 0;
    this.resultStep = 0;
    this.resultSlideX = 320;
    this.fadeAlpha = 0;
    this.pendingCardinal = -1;
    this.pendingCardinalMs = 0;
    this.prevHeldPad = -1;
    this.pointerPad = -1;

    for (let i = 0; i < 8; i++) {
      this.arrowOffsetsQ8[i] = (127 + Math.floor((i * 147) / 8)) << 8;
    }

    const p = gc.world?.player;
    if (p) p.bodyAnim = this.playerAnim;
    gc.audio?.play(this.phase === 1 ? 8 : 2, this.phase === 1);
  }

  _spawnNextCue() {
    const valid = [0, 1, 2, 3, 5, 6, 7, 8];
    const next = valid[this.rng.nextRange(0, valid.length)];
    this.litPad = next;
    this.padStates[next] = 2;
    this.padTicks[next] = 0;
    this.cueWindowMs = DANCE_CUE_WINDOW_MS;
    this.currentResponseMs = 0;
    this.responseActive = true;
  }

  _pickDanceAnim(gc, isHit) {
    if (!isHit) {
      this.playerAnim = 33;
    } else {
      let next = this.playerAnim;
      for (let t = 0; t < 4 && next === this.playerAnim; t++) {
        next = DANCE_PLAYER_ANIMS[this.rng.nextRange(0, DANCE_PLAYER_ANIMS.length)];
      }
      this.playerAnim = next;
    }
    const p = gc.world?.player;
    if (p) p.bodyAnim = this.playerAnim;
  }

  _reactionAnimForMeter() {
    if (this.meterQ8 > DANCE_BAR_FULL_Q8) return 8;
    if (this.meterQ8 > 29184) return 7;
    if (this.meterQ8 > 19456) return 6;
    if (this.meterQ8 > 9728) return 5;
    if (this.meterQ8 > 0) return 4;
    return 9;
  }

  _resolvePadFromPointer(px, py) {
    const dx = px - 320;
    const dy = py - 130;
    if (Math.hypot(dx, dy) < 12 || Math.hypot(dx, dy) > 85) return -1;
    const ang = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    // Sectors around 320,130: 0=UL(225), 1=U(270), 2=UR(315), 5=R(0), 8=DR(45), 7=D(90), 6=DL(135), 3=L(180)
    if (ang >= 202.5 && ang < 247.5) return 0;
    if (ang >= 247.5 && ang < 292.5) return 1;
    if (ang >= 292.5 && ang < 337.5) return 2;
    if (ang >= 337.5 || ang < 22.5) return 5;
    if (ang >= 22.5 && ang < 67.5) return 8;
    if (ang >= 67.5 && ang < 112.5) return 7;
    if (ang >= 112.5 && ang < 157.5) return 6;
    return 3;
  }

  _resolvePadInput(gc, dtMs) {
    const inp = gc.input;
    if (inp.pointerJustDown) {
      const pPad = this._resolvePadFromPointer(inp.pointerX, inp.pointerY);
      if (pPad >= 0) {
        this.pointerPad = pPad;
        return pPad;
      }
    }
    if (!inp.pointerDown) this.pointerPad = -1;

    const dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const raw = dx === 0 && dy === 0 ? -1 : (dy + 1) * 3 + (dx + 1);
    if (inp.aP && raw !== -1) {
      this.pendingCardinal = -1;
      this.pendingCardinalMs = 0;
      this.prevHeldPad = raw;
      return raw;
    }
    if (raw !== -1 && raw === this.litPad) {
      this.pendingCardinal = -1;
      this.pendingCardinalMs = 0;
      this.prevHeldPad = raw;
      return raw;
    }
    const isCard = raw === 1 || raw === 3 || raw === 5 || raw === 7;
    if (raw === -1) {
      const flush = this.pendingCardinal;
      this.pendingCardinal = -1;
      this.pendingCardinalMs = 0;
      this.prevHeldPad = -1;
      return flush;
    }
    if (!isCard) {
      this.pendingCardinal = -1;
      this.pendingCardinalMs = 0;
      this.prevHeldPad = raw;
      return raw;
    }
    if (this.pendingCardinal === raw) {
      this.pendingCardinalMs += dtMs;
      if (this.pendingCardinalMs >= 50) {
        this.pendingCardinal = -1;
        this.pendingCardinalMs = 0;
        this.prevHeldPad = raw;
        return raw;
      }
      return -1;
    }
    if (this.prevHeldPad === -1 && raw !== this.litPad) {
      this.pendingCardinal = raw;
      this.pendingCardinalMs = 0;
      return -1;
    }
    this.prevHeldPad = raw;
    return raw;
  }

  update(gc, dtMs) {
    const inp = gc.input;
    const confirm = inp.aP || inp.startP || inp.pointerJustDown;

    if (this.phase === 0) {
      this.tutorialTimerMs += dtMs;
      if (confirm) {
        this.tutorialTimerMs = 0;
        this.tutorialStep++;
        gc.audio?.play(11, false);
        if (this.tutorialStep === 1) { this.padStates[3] = 2; this.litPad = 3; }
        else if (this.tutorialStep === 2) {
          this.padStates[3] = 0; this.litPad = -1; this.arrowsForward = true;
          this.meterQ8 = clamp(this.meterQ8 + 6400, 0, DANCE_MAX_METER_Q8);
        } else if (this.tutorialStep === 3) {
          this.arrowsForward = false;
          this.meterQ8 = clamp(this.meterQ8 - 12800, 0, DANCE_MAX_METER_Q8);
        } else if (this.tutorialStep >= 7) {
          this.meterQ8 = clamp(this.meterQ8 + 6400, 0, DANCE_MAX_METER_Q8);
          this.arrowsForward = true;
          this.phase = 1;
          gc.audio?.play(8, true);
        }
      }
      return;
    }

    if (this.phase === 1 || this.phase === 2) {
      gc.world?.update?.(gc, dtMs);
      if (this.outroDelayMs > 0) {
        this.outroDelayMs -= dtMs;
        if (this.outroDelayMs <= 0) {
          gc.audio?.stopBgm?.();
          gc.audio?.play(7, false);
          this.phase = 3;
          this.resultStep = 0;
          this.fadeAlpha = 0;
        }
        return;
      }

      if (this.cueCooldownMs > 0) {
        this.cueCooldownMs -= dtMs;
        if (this.cueCooldownMs <= 0) this._spawnNextCue();
      } else if (this.cueWindowMs > 0) {
        this.cueWindowMs -= dtMs;
        if (this.cueWindowMs <= 0 && this.litPad >= 0) {
          this.padStates[this.litPad] = 4;
          this.padTicks[this.litPad] = 0;
          this.litPad = -1;
          this.badMoves++;
          this.currentStreak = 0;
          this.meterQ8 = clamp(this.meterQ8 - DANCE_MISS_PENALTY_Q8, 0, DANCE_MAX_METER_Q8);
          this.arrowsForward = false;
          this._pickDanceAnim(gc, false);
          this.cueCooldownMs = DANCE_CUE_COOLDOWN_MS;
          gc.audio?.play(12, false);
        }
      }

      const activePad = this._resolvePadInput(gc, dtMs);
      for (let i = 0; i < 9; i++) {
        if (i === 4) continue;
        const st = this.padStates[i];
        if (st === 0 && activePad === i) {
          this.padStates[i] = 4;
          this.padTicks[i] = 0;
          this.badMoves++;
          this.currentStreak = 0;
          this.meterQ8 = clamp(this.meterQ8 - DANCE_MISS_PENALTY_Q8, 0, DANCE_MAX_METER_Q8);
          this.arrowsForward = false;
          this._pickDanceAnim(gc, false);
          gc.audio?.play(12, false);
        } else if (st === 1 && this.padTicks[i] >= 3) {
          this.padStates[i] = 0;
        } else if (st === 2 && activePad === i) {
          this.padStates[i] = 5;
          this.padTicks[i] = 0;
          this.litPad = -1;
          this.meterQ8 = clamp(this.meterQ8 + DANCE_HIT_GAIN_Q8, 0, DANCE_MAX_METER_Q8);
          this.currentStreak++;
          this.goodMoves++;
          this.totalResponseMs += this.currentResponseMs;
          this.currentResponseMs = 0;
          this.responseActive = false;
          if (this.currentStreak > this.longestStreak) this.longestStreak = this.currentStreak;
          this.arrowsForward = true;
          this._pickDanceAnim(gc, true);
          gc.audio?.play(11, false);
        } else if (st === 4 && activePad !== i) {
          this.padStates[i] = 1;
          this.padTicks[i] = 0;
        } else if (st === 5 && activePad !== i) {
          this.cueCooldownMs = DANCE_CUE_COOLDOWN_MS;
          this.padStates[i] = 1;
          this.padTicks[i] = 0;
        }
      }

      this.padAccumMs += dtMs;
      if (this.padAccumMs > 66) {
        this.padAccumMs = 0;
        for (let i = 0; i < 9; i++) {
          if (this.padStates[i] === 4 || this.padStates[i] === 5) this.padTicks[i] = 0;
          else this.padTicks[i] = (this.padTicks[i] + 1) & 3;
        }
      }

      // Continuous hype drain (dt * 768 >> 10)
      this.meterQ8 = Math.max(0, this.meterQ8 - ((dtMs * 768) >> 10));

      // Scrolling hype chevron ticks
      const dtC = clamp(dtMs, 0, 200);
      const delta = Math.trunc(((dtC << 8) / 10000) * 147 * (this.arrowsForward ? 1 : -1));
      for (let i = 0; i < 8; i++) {
        let next = this.arrowOffsetsQ8[i] + delta;
        if (this.arrowsForward && qRound(next) > 274) next -= 147 << 8;
        else if (!this.arrowsForward && qRound(next) + 18 < 127) next += 147 << 8;
        this.arrowOffsetsQ8[i] = next;
      }

      if (this.responseActive) this.currentResponseMs += dtMs;
      this.timeRemainingMs -= dtMs;
      if (this.timeRemainingMs <= 0) {
        this.timeRemainingMs = 0;
        this.playerAnim = 1;
        if (gc.world?.player) gc.world.player.bodyAnim = 1;
        this.outroDelayMs = DANCE_OUTRO_DELAY_MS;
        this.phase = 2;
      }
      return;
    }

    if (this.phase === 3) {
      if (this.resultStep === 0) {
        this.fadeAlpha = Math.min(255, this.fadeAlpha + ((255 * dtMs) >> 10));
        if (this.fadeAlpha >= 255) {
          this.resultStep = 2;
          this.resultSlideX = 320;
        }
      } else if (this.resultStep < 5) {
        this.resultSlideX -= (250 * dtMs) >> 10;
        if (this.resultSlideX <= 200) {
          this.resultSlideX = 320;
          this.resultStep++;
        }
      } else {
        this.resultSlideX = Math.max(200, this.resultSlideX - ((250 * dtMs) >> 10));
        if (this.resultSlideX <= 200 && confirm) {
          const scorePx = qRound(this.meterQ8);
          gc.audio?.stopBgm?.();
          gc.finishMinigame({
            id: 3,
            subState: 23,
            score: scorePx,
            maxScore: 171,
            grade: scorePx >= 150 ? 0 : (scorePx >= 120 ? 1 : (scorePx >= 85 ? 2 : 3)),
            won: scorePx >= 76,
            rewardXp: Math.min(120, Math.floor(scorePx / 2) + this.longestStreak * 2),
            unlockAchievementId: -1,
            quickPlay: this.quickPlay,
          });
        }
      }
    }
  }

  render(ctx, gc) {
    const mg39 = gc.sprites?.mg39;
    const touch36 = gc.sprites?.touch36;
    const ui9 = gc.sprites?.ui9;
    const f2 = gc.sprites?.font2;
    const f3 = gc.sprites?.font3 || f2;
    const nowMs = gc.state.nowMs || 0;

    if (this.phase === 3 && this.resultStep >= 1) {
      ctx.fillStyle = "#34598b";
      ctx.fillRect(0, 0, W, H);
      const avg = this.goodMoves === 0 ? this.totalResponseMs : Math.floor(this.totalResponseMs / this.goodMoves);
      const sSec = `${Math.floor(avg / 1000)}.${Math.floor((avg % 1000) / 100)} ${safeStr(gc, 980, "SEC")}`;
      drawText(f3, ctx, safeStr(gc, 976, "GOOD MOVES").toUpperCase(), this.resultStep === 2 ? this.resultSlideX : 200, 30, 0, 3);
      drawText(f3, ctx, String(this.goodMoves), this.resultStep === 2 ? this.resultSlideX : 200, 49, 1, 3);
      if (this.resultStep >= 3) {
        drawText(f3, ctx, safeStr(gc, 977, "BAD MOVES").toUpperCase(), this.resultStep === 3 ? this.resultSlideX : 200, 80, 0, 3);
        drawText(f3, ctx, String(this.badMoves), this.resultStep === 3 ? this.resultSlideX : 200, 99, 1, 3);
      }
      if (this.resultStep >= 4) {
        drawText(f3, ctx, safeStr(gc, 978, "AVG RESPONSE").toUpperCase(), this.resultStep === 4 ? this.resultSlideX : 200, 130, 0, 3);
        drawText(f3, ctx, sSec.toUpperCase(), this.resultStep === 4 ? this.resultSlideX : 200, 149, 1, 3);
      }
      if (this.resultStep >= 5) {
        drawText(f3, ctx, safeStr(gc, 979, "BEST STREAK").toUpperCase(), this.resultSlideX, 180, 0, 3);
        drawText(f3, ctx, String(this.longestStreak), this.resultSlideX, 199, 1, 3);
        if (this.resultSlideX <= 200 && (nowMs & 256) !== 0) {
          drawText(f3, ctx, safeStr(gc, 38, "CONTINUE").toUpperCase(), 200, 228, 0, 33);
        }
      }
      return;
    }

    // Live Dancehall room
    gc.world?.updateAllScreenPos?.();
    gc.world?.render?.(ctx, gc);

    // 8-way touch36 radial pad at (320, 130) (f.java:13970-14010 at())
    drawAnim(touch36, ctx, 0, 0, 320, 130);
    for (let i = 0; i < 9; i++) {
      if (i === 4) continue;
      let anim = -1;
      if (this.padStates[i] === 2) anim = i > 3 ? i : i + 1;
      else if (this.padStates[i] === 4) anim = 28 + (i > 3 ? i - 1 : i);
      else if (this.padStates[i] === 5) anim = i > 3 ? i : i + 1;
      if (anim >= 0) {
        drawAnim(touch36, ctx, anim, this.padTicks[i], 320, 130);
      }
    }

    // Hype bar at (200, 10) using mg39 /7[39] (f.java:14031-14071 au())
    drawFrame(mg39, ctx, 36, 200, 10);
    drawFrame(mg39, ctx, this.arrowsForward ? 40 : 41, 200, 10);
    const barPx = clamp(qRound(this.meterQ8), 0, 152);
    if (barPx > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(124, 0, barPx, H);
      ctx.clip();
      drawFrame(mg39, ctx, 37, 200, 10);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(127, 0, 147, H);
    ctx.clip();
    const arrowFr = this.arrowsForward ? 42 : 43;
    for (let i = 0; i < 8; i++) {
      const ax = qRound(this.arrowOffsetsQ8[i]) + 9;
      drawFrame(mg39, ctx, arrowFr, ax, 10);
    }
    ctx.restore();

    // Reaction expression (mg39 anim 4..9) & bottom-left timer plaque (f.java:7354-7371)
    drawAnim(mg39, ctx, this._reactionAnimForMeter(), Math.floor(nowMs / 180) % 2, 34, 178);
    drawFrame(mg39, ctx, 38, 0, 200);
    const sec = Math.max(0, Math.floor(this.timeRemainingMs / 1000));
    drawFrame(ui9, ctx, 93, 19, 208);
    drawFrame(ui9, ctx, Math.floor(sec / 10) === 0 ? 92 : Math.floor(sec / 10) + 82, 24, 207);
    drawFrame(ui9, ctx, (sec % 10) === 0 ? 92 : (sec % 10) + 82, 32, 207);

    if (this.phase === 0) {
      drawFrame(ui9, ctx, 22, 200, 74);
      drawWrapped(f2, ctx, safeStr(gc, 961 + clamp(this.tutorialStep, 0, 6), "Follow the rhythm!"), 200, 56, 200, 0, 17);
      if (this.tutorialTimerMs > 1000 && (nowMs & 256) !== 0) {
        drawText(f3, ctx, safeStr(gc, 38, "CONTINUE").toUpperCase(), 200, 108, 0, 3);
      }
    }

    if (this.phase === 3 && this.resultStep === 0 && this.fadeAlpha > 0) {
      ctx.fillStyle = `rgba(52,89,139,${(this.fadeAlpha / 255).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Water Balloon Toss (F=24) — MinigameBalloon.cpp + f.java:14659, 15109
// ---------------------------------------------------------------------------
const BALLOON_G_Q8 = 500 << 8;
const BALLOON_LANE_Y = [50, 95];
const BALLOON_LANE_DIST = [300, 300];
const BALLOON_LANE_DEG = [22, 22];

export class BalloonMinigame {
  constructor() {
    this.rng = new JavaRandom(0);
    this.quickPlay = false;
    this.phase = 0; // 0=IntroCam, 1=Ready, 2=Playing, 3=OutroCam, 5=Result
    this.phaseTimerMs = 0;
    this.camOffsetX = 0;
    this.camOffsetY = 0;
    this.targetLane = 0;
    this.settledLane = 0;
    this.laneLerpMs = -1;
    this.curLaneOffY = 50;
    this.curLaneDist = 300;
    this.aimAngleDeg = 90;
    this.aimOffX = 0;
    this.aimOffY = 180;
    this.hits = 0;
    this.totalThrows = 0;
    this.targetsSpawned = 0;
    this.leftSpawnMs = 800;
    this.rightSpawnMs = 1100;
    this.targets = [];
    this.projectiles = [];
    this.resultStep = 0;
    this.resultSlideX = 320;
    this.fadeAlpha = 0;
    this.throwerX = 1070;
    this.throwerY = 230;
  }

  enter(gc, subState, opts = {}) {
    this.quickPlay = !!opts.quickPlay;
    this.rng = new JavaRandom((Date.now() ^ 0x24) >>> 0);
    this.phase = 0;
    this.phaseTimerMs = 0;
    this.camOffsetX = 0;
    this.camOffsetY = 0;
    this.targetLane = 0;
    this.settledLane = 0;
    this.laneLerpMs = -1;
    this.curLaneOffY = BALLOON_LANE_Y[0];
    this.curLaneDist = BALLOON_LANE_DIST[0];
    this.aimAngleDeg = 90;
    this.hits = 0;
    this.totalThrows = 0;
    this.targetsSpawned = 0;
    // f.java:15184-15185: q.a(750*(dr+1), 1350*(dr+1)), dr = 0 at start
    this.leftSpawnMs = this.rng.nextRange(750, 1350);
    this.rightSpawnMs = this.rng.nextRange(750, 1350);
    this.targets = [];
    this.projectiles = [];
    this.resultStep = 0;
    this.resultSlideX = 320;
    this.fadeAlpha = 0;

    const p = gc.world?.player;
    this.throwerX = p ? (p.xQ8 >> 8) : 1070;
    this.throwerY = p ? (p.yQ8 >> 8) : 230;
    this._recomputeAim(gc);
    gc.audio?.play(3, true);
  }

  _recomputeAim(gc) {
    const rad = (this.aimAngleDeg * Math.PI) / 180;
    const ang256 = Math.round((this.aimAngleDeg * 256) / 360);
    const cos = gc.packs?.cosQ8 ? gc.packs.cosQ8(ang256) : Math.round(Math.cos(rad) * 256);
    this.aimOffX = Math.trunc((this.curLaneDist * cos) >> 8);
    this.aimOffY = 290 + this.curLaneOffY;
  }

  _spawnTarget(fromLeft) {
    if (this.targetsSpawned >= 16) return;
    this.targetsSpawned++;
    const lane = fromLeft ? 0 : 1;
    const startX = fromLeft ? -272 : 188;
    const destX = startX + (fromLeft ? 472 : -472);
    const yOff = fromLeft ? 340 : 385;
    const pair = BALLOON_OUTFIT_POOL[this.rng.nextRange(0, BALLOON_OUTFIT_POOL.length)];
    this.targets.push({
      lane,
      state: 101, // Walking
      arch: pair[0],
      outfit: pair[1],
      xQ8: startX << 8,
      yQ8: yOff << 8,
      destXPx: destX,
      hitTimerMs: 0,
    });
  }

  _fire(gc) {
    if (this.projectiles.length >= 10) return;
    this.totalThrows++;
    const dy = this.aimOffY;
    const totalMs = gc.packs?.balloonFlightTimeMs
      ? gc.packs.balloonFlightTimeMs(BALLOON_G_Q8, dy)
      : Math.max(400, Math.round(Math.sqrt((2 * dy * 1000) / 500) * 35));
    this.projectiles.push({
      active: true,
      inFlight: true,
      hitFlag: false,
      lane: this.targetLane,
      elapsedMs: 0,
      totalMs: Math.max(350, totalMs),
      startXQ8: 0,
      startYQ8: 0,
      deltaXPx: this.aimOffX,
      deltaYPx: dy,
      curXQ8: 0,
      curYQ8: 0,
    });
    gc.audio?.play(11, false);
  }

  update(gc, dtMs) {
    const inp = gc.input;
    const confirm = inp.aP || inp.startP;

    if (this.phase === 0) {
      this.phaseTimerMs += dtMs;
      if (confirm || inp.pointerJustDown) this.phaseTimerMs = 2000;
      const frac = Math.min(256, Math.trunc((this.phaseTimerMs << 8) / 2000));
      this.camOffsetX = qRound(frac * 42);
      this.camOffsetY = qRound(frac * -310);
      if (this.phaseTimerMs >= 2000) {
        this.camOffsetX = 42;
        this.camOffsetY = -310;
        this.phase = 2;
        this.phaseTimerMs = 0;
        // No immediate spawn at intro end: original only sets ds/dt timers (f.java:15181-15186)
      }
      return;
    }

    if (this.phase === 2) {
      this.leftSpawnMs -= dtMs;
      this.rightSpawnMs -= dtMs;
      // Pool of 20 actors k[20], no cap of 4 concurrent walkers (f.java:15124, 15214-15238)
      if (this.targets.length < 20 && this.targetsSpawned < 16 && (this.leftSpawnMs <= 0 || this.rightSpawnMs <= 0)) {
        const left = this.leftSpawnMs <= 0;
        this._spawnTarget(left);
      }
      // Spawn timers scale with active walkers + 1 (f.java:15249-15253)
      if (this.leftSpawnMs <= 0) {
        this.leftSpawnMs = this.rng.nextRange(750 * (this.targets.length + 1), 1350 * (this.targets.length + 1));
      } else if (this.rightSpawnMs <= 0) {
        this.rightSpawnMs = this.rng.nextRange(750 * (this.targets.length + 1), 1350 * (this.targets.length + 1));
      }

      if (this.settledLane !== this.targetLane) {
        this.laneLerpMs -= dtMs;
        if (this.laneLerpMs <= 0) {
          this.laneLerpMs = -1;
          this.settledLane = this.targetLane;
          this.curLaneOffY = BALLOON_LANE_Y[this.targetLane];
          this.curLaneDist = BALLOON_LANE_DIST[this.targetLane];
        } else {
          const fromY = BALLOON_LANE_Y[this.settledLane];
          const toY = BALLOON_LANE_Y[this.targetLane];
          const frac = Math.trunc((this.laneLerpMs << 8) / 250);
          this.curLaneOffY = toY - qRound(frac * (toY - fromY));
        }
        this._recomputeAim(gc);
      }

      // Keyboard aim + lane switch
      const dtAim = Math.min(200, dtMs);
      const aimStep = (44 * dtAim) / 1000;
      if (inp.left) {
        this.aimAngleDeg = Math.min(90 + BALLOON_LANE_DEG[this.targetLane], this.aimAngleDeg + aimStep);
        this._recomputeAim(gc);
      }
      if (inp.right) {
        this.aimAngleDeg = Math.max(90 - BALLOON_LANE_DEG[this.targetLane], this.aimAngleDeg - aimStep);
        this._recomputeAim(gc);
      }
      if (inp.up && this.targetLane !== 0) {
        this.targetLane = 0;
        this.laneLerpMs = 250;
        this._recomputeAim(gc);
      }
      if (inp.down && this.targetLane !== 1) {
        this.targetLane = 1;
        this.laneLerpMs = 250;
        this._recomputeAim(gc);
      }

      // Pointer aim & tap fire
      if (inp.pointerJustDown || inp.pointerDown) {
        const wantLane = inp.pointerY < 135 ? 0 : 1;
        if (wantLane !== this.targetLane) {
          this.targetLane = wantLane;
          this.settledLane = wantLane;
          this.curLaneOffY = BALLOON_LANE_Y[wantLane];
        }
        const relX = clamp(inp.pointerX - 200, -140, 140);
        this.aimAngleDeg = 90 - (relX / 140) * 22;
        this._recomputeAim(gc);
        if (inp.pointerJustDown) {
          this._fire(gc);
        }
      } else if (inp.aP && this.targetLane === this.settledLane) {
        this._fire(gc);
      }

      // Move targets
      for (let i = this.targets.length - 1; i >= 0; i--) {
        const t = this.targets[i];
        if (t.state === 103) {
          t.hitTimerMs -= dtMs;
          // After the hit anim the pedestrian flees (state 102) instead of vanishing (f.java:15407-15409)
          if (t.hitTimerMs <= 0) t.state = 102;
          continue;
        }
        const spd = t.state === 102 ? 150 : 75;
        const stepQ8 = ((spd * dtMs) >> 10) << 8; // c.java:4273-4275: (spd * dt >> 10) << 8
        if (t.lane === 0) {
          t.xQ8 += stepQ8;
          if (qRound(t.xQ8) >= t.destXPx) this.targets.splice(i, 1);
        } else {
          t.xQ8 -= stepQ8;
          if (qRound(t.xQ8) <= t.destXPx) this.targets.splice(i, 1);
        }
      }

      // Move balloons & check impacts
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.elapsedMs = Math.min(p.totalMs, p.elapsedMs + Math.min(500, dtMs));
        if (!p.inFlight) {
          if (p.elapsedMs >= p.totalMs) this.projectiles.splice(i, 1);
          continue;
        }
        const tFracQ8 = Math.trunc((p.elapsedMs << 8) / p.totalMs);
        p.curXQ8 = Math.trunc((p.deltaXPx * tFracQ8));
        // Y follows the gravity arc f.a(j.a=500<<8, 300, t) = (300<<8)*t/1000 + q.c(128, g)*t/1000*t/1000 (c.java:4724-4726, f.java:5659-5661)
        const halfGQ8 = (128 * BALLOON_G_Q8 + 128) >> 8;
        p.curYQ8 = Math.trunc(((300 << 8) * p.elapsedMs) / 1000)
          + Math.trunc((Math.trunc((halfGQ8 * p.elapsedMs) / 1000) * p.elapsedMs) / 1000);
        if (p.elapsedMs >= p.totalMs) {
          // Snap to the end point when flight finishes (c.java:4727-4729)
          p.curXQ8 = p.deltaXPx << 8;
          p.curYQ8 = p.deltaYPx << 8;
          p.inFlight = false;
          p.hitFlag = true;
          p.elapsedMs = 0;
          p.totalMs = 800;
        }

        const bx = qRound(p.curXQ8), by = qRound(p.curYQ8);
        // f.java:15421 l[].a.a.a(c.f, 3, z, A, 0) — mg40 frame 3 (a[35]=a(40))
        const balloonBox = frameScreenBox(gc.sprites?.mg40, 3, bx, by, null);
        const nowMs = gc.state?.nowMs ?? 0;
        for (const t of this.targets) {
          if (t.state !== 101) continue;
          const tx = qRound(t.xQ8), ty = qRound(t.yQ8);
          // Lane guard + hit only while in flight (f.java:15426-15427, 15436)
          const laneOk = !((tx < t.destXPx && p.lane === 1) || (tx > t.destXPx && p.lane === 0));
          // f.java:15435 k[].a.a.a(c.e, anim.c, anim.d, z, A, 0) — walk anim 4/6
          const body = gc.sprites?.charBody?.(t.arch);
          const anim = t.lane === 0 ? 4 : 6;
          const af = Math.floor(nowMs / 120) % 6;
          const targetBox = animFrameScreenBox(body, anim, af, tx, ty, t.outfit);
          if (!balloonBox || !targetBox) continue;
          if (laneOk && p.inFlight && aabbOverlap(balloonBox, targetBox)) {
            this.hits++;
            t.state = 103;
            t.hitTimerMs = 450;
            p.hitFlag = true;
            p.inFlight = false;
            p.elapsedMs = 0;
            p.totalMs = 800;
            gc.audio?.play(11, false);
            break;
          }
          // Near-miss: horizontal bbox gap < 20; laneOk OR 1/4 random (f.java:15450-15453)
          if (!p.inFlight && p.hitFlag && aabbNearMissX(balloonBox, targetBox) && (laneOk || this.rng.nextRange(0, 3) === 0)) {
            t.state = 102;
          }
        }
        // Clear the landed/hit flag after scanning every target slot k[0..19] (f.java:15459-15461)
        p.hitFlag = false;
      }

      if (this.targetsSpawned >= 16 && this.targets.length === 0 && this.projectiles.length === 0) {
        this.phase = 5;
        this.resultStep = 0;
        this.fadeAlpha = 0;
        gc.audio?.play(this.hits >= 8 ? 7 : 5, false);
      }
      return;
    }

    if (this.phase === 5) {
      if (this.resultStep === 0) {
        this.fadeAlpha = Math.min(255, this.fadeAlpha + ((255 * dtMs) >> 10));
        if (this.fadeAlpha >= 255) {
          // Original does dB++ twice in case 0, so dB goes 0 -> 2 and the HITS slide-in is skipped (f.java:15473-15479)
          this.resultStep = 2;
          this.resultSlideX = 320;
        }
      } else if (this.resultStep < 3) {
        this.resultSlideX -= (250 * dtMs) >> 10;
        if (this.resultSlideX <= 200) {
          this.resultSlideX = 320;
          this.resultStep++;
        }
      } else {
        this.resultSlideX = Math.max(200, this.resultSlideX - ((250 * dtMs) >> 10));
        if (this.resultSlideX <= 200 && (confirm || inp.pointerJustDown)) {
          this.phase = 3;
          this.phaseTimerMs = 0;
        }
      }
      return;
    }

    if (this.phase === 3) {
      this.phaseTimerMs += dtMs;
      if (this.phaseTimerMs >= 800 || confirm || inp.pointerJustDown) {
        const misses = Math.max(0, this.totalThrows - this.hits);
        const acc = this.totalThrows > 0 ? Math.round((this.hits * 100) / this.totalThrows) : 0;
        gc.audio?.stopBgm?.();
        gc.finishMinigame({
          id: 4,
          subState: 24,
          score: this.hits,
          maxScore: 16,
          grade: this.hits >= 14 ? 0 : (this.hits >= 11 ? 1 : (this.hits >= 8 ? 2 : 3)),
          won: this.hits >= 8,
          rewardXp: this.hits * 6 + Math.floor(acc / 5),
          unlockAchievementId: -1,
          quickPlay: this.quickPlay,
        });
      }
    }
  }

  _relToScreen(rx, ry, gc = null) {
    const camX = gc?.world?.camera?.camX ?? 0;
    const camY = gc?.world?.camera?.camY ?? 0;
    return {
      x: this.throwerX + rx - camX,
      y: this.throwerY + ry - camY,
    };
  }

  render(ctx, gc) {
    const mg40 = gc.sprites?.mg40;
    const touch36 = gc.sprites?.touch36;
    const ui9 = gc.sprites?.ui9;
    const f3 = gc.sprites?.font3 || gc.sprites?.font2;
    const nowMs = gc.state.nowMs || 0;

    if (this.phase === 5 && this.resultStep >= 1) {
      ctx.fillStyle = "#00773c";
      ctx.fillRect(0, 0, W, H);
      const misses = Math.max(0, this.totalThrows - this.hits);
      const acc = this.totalThrows > 0 ? Math.floor((this.hits * 100) / this.totalThrows) : 0;
      drawText(f3, ctx, safeStr(gc, 976, "HITS").toUpperCase(), this.resultStep === 1 ? this.resultSlideX : 200, 100, 0, 3);
      drawText(f3, ctx, String(this.hits), this.resultStep === 1 ? this.resultSlideX : 200, 119, 1, 3);
      if (this.resultStep >= 2) {
        drawText(f3, ctx, safeStr(gc, 977, "MISSES").toUpperCase(), this.resultStep === 2 ? this.resultSlideX : 200, 140, 0, 3);
        drawText(f3, ctx, String(misses), this.resultStep === 2 ? this.resultSlideX : 200, 159, 1, 3);
      }
      if (this.resultStep >= 3) {
        drawText(f3, ctx, safeStr(gc, 981, "ACCURACY").toUpperCase(), this.resultSlideX, 180, 0, 3);
        drawText(f3, ctx, `${acc}%`, this.resultSlideX, 199, 1, 3);
        if (this.resultSlideX <= 200 && (nowMs & 256) !== 0) {
          drawText(f3, ctx, safeStr(gc, 38, "CONTINUE").toUpperCase(), 200, 228, 0, 33);
        }
      }
      return;
    }

    // Live Courtyard tilemap + entities scrolled from balcony down to sidewalk (world.camera)
    if (gc.world && gc.tilemap) {
      if (gc.world.questArrow) gc.world.questArrow.hidden = true;
      const targetCamX = clamp(this.throwerX - 200 + this.camOffsetX, 0, Math.max(0, gc.tilemap.pixelW - W));
      const targetCamY = clamp(this.throwerY - 120 - this.camOffsetY, 0, Math.max(0, gc.tilemap.pixelH - H));
      gc.world.camera.xQ8 = targetCamX << 8;
      gc.world.camera.yQ8 = targetCamY << 8;
      gc.world.updateAllScreenPos?.();
      gc.world.render(ctx, gc);
    }

    // Walking targets across lane 0 & lane 1
    for (let lane = 0; lane < 2; lane++) {
      for (const t of this.targets) {
        if (t.lane !== lane) continue;
        const pos = this._relToScreen(qRound(t.xQ8), qRound(t.yQ8), gc);
        const body = gc.sprites?.charBody?.(t.arch);
        if (t.state === 103) {
          drawAnim(mg40, ctx, 2, 0, pos.x, pos.y - 10);
        } else if (body) {
          const anim = lane === 0 ? 4 : 6;
          const af = Math.floor(nowMs / (t.state === 102 ? 70 : 120)) % 6;
          const pal = charPaletteForOutfit(t.arch, t.outfit);
          drawAnim(body, ctx, anim, af, pos.x, pos.y, pal, 0, t.outfit);
        }
      }
    }

    // Ground aiming reticle (mg40 anim 0)
    if (this.phase === 2) {
      const aimPos = this._relToScreen(this.aimOffX, this.aimOffY, gc);
      if (!drawAnim(mg40, ctx, 0, Math.floor(nowMs / 150) % 4, aimPos.x, aimPos.y)) {
        ctx.strokeStyle = "#ffd152";
        ctx.beginPath();
        ctx.arc(aimPos.x, aimPos.y, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Flying / splashing water balloons (mg40 /7[40] anim 1)
    for (const p of this.projectiles) {
      const tgtPos = this._relToScreen(p.deltaXPx, p.deltaYPx, gc);
      const tFrac = p.inFlight ? p.elapsedMs / p.totalMs : 1;
      const sx = 200 + (tgtPos.x - 200) * tFrac;
      const startY = this.throwerY - (gc.world?.camera?.camY ?? 0);
      const groundY = startY + (tgtPos.y - startY) * tFrac;
      const arcY = p.inFlight ? groundY - Math.sin(tFrac * Math.PI) * 56 : tgtPos.y;
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath();
      ctx.ellipse(sx, groundY, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!drawAnim(mg40, ctx, p.inFlight ? 1 : 2, 0, sx, arcY)) {
        ctx.fillStyle = "#56d6ff";
        ctx.beginPath();
        ctx.arc(sx, arcY, p.inFlight ? 6 : 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Top-right 16 balloon pips (f.java:14712-14734 ui9[73/74])
    let rx = 290, ry = 50;
    for (let i = 0; i < 16; i++) {
      if (i === 8) { rx = 290; ry += 25; }
      drawFrame(ui9, ctx, 73, rx, ry);
      if (this.hits > i) drawFrame(ui9, ctx, 74, rx, ry);
      rx -= 25;
    }

    if (this.phase === 5 && this.resultStep === 0 && this.fadeAlpha > 0) {
      ctx.fillStyle = `rgba(0,119,60,${(this.fadeAlpha / 255).toFixed(2)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Six-Queens Chess Puzzle (F=25) — MinigameQueens.cpp + f.java:7279, 14931
// ---------------------------------------------------------------------------
const QUEENS_TIME_LIMIT_MS = 60000;

export class QueensMinigame {
  constructor() {
    this.quickPlay = false;
    this.boardSize = 6;
    this.phase = 0; // 0=Intro, 1=Tutorial, 2=Playing, 5=Result
    this.cursorCol = 0;
    this.cursorRow = 0;
    this.pieces = [];
    this.won = false;
    this.celebrateMs = 0;
    this.elapsedMs = 0;
    this.phaseTimerMs = 0;
    this.promptStrId = 1490;
    this.cursorPulse = 0;
  }

  enter(gc, subState, opts = {}) {
    this.quickPlay = !!opts.quickPlay;
    this.boardSize = 6;
    this.phase = !this.quickPlay && opts.tutorial ? 1 : 2;
    this.cursorCol = 0;
    this.cursorRow = 0;
    this.won = false;
    this.celebrateMs = 0;
    this.elapsedMs = 0;
    this.phaseTimerMs = 0;
    this.promptStrId = 1490;
    this.cursorPulse = 0;
    this.pieces = Array.from({ length: this.boardSize }, () => ({ state: 0, col: -1, row: -1 }));
    gc.audio?.play(4, true);
  }

  _recomputeConflicts() {
    const n = this.boardSize;
    let placed = 0;
    let anyConflict = false;
    for (let i = 0; i < n; i++) {
      if (this.pieces[i].state === 0) continue;
      placed++;
      let bad = false;
      for (let j = 0; j < n; j++) {
        if (i === j || this.pieces[j].state === 0) continue;
        const dx = Math.abs(this.pieces[i].col - this.pieces[j].col);
        const dy = Math.abs(this.pieces[i].row - this.pieces[j].row);
        if (dx === 0 || dy === 0 || dx === dy) {
          bad = true;
          anyConflict = true;
          break;
        }
      }
      this.pieces[i].state = bad ? 2 : 1;
    }
    if (placed === n && !anyConflict) {
      this.won = true;
      this.celebrateMs = 3000; // f.java:15817-15819
      return true;
    }
    return false;
  }

  _toggleAt(gc, c, r) {
    for (let i = 0; i < this.boardSize; i++) {
      if (this.pieces[i].state !== 0 && this.pieces[i].col === c && this.pieces[i].row === r) {
        this.pieces[i].state = 0;
        this.pieces[i].col = -1;
        this.pieces[i].row = -1;
        gc.audio?.play(10, false);
        this._recomputeConflicts();
        return;
      }
    }
    for (let i = 0; i < this.boardSize; i++) {
      if (this.pieces[i].state === 0) {
        this.pieces[i].state = 1;
        this.pieces[i].col = c;
        this.pieces[i].row = r;
        gc.audio?.play(11, false);
        if (this._recomputeConflicts()) gc.audio?.play(7, false);
        return;
      }
    }
    gc.audio?.play(12, false);
  }

  update(gc, dtMs) {
    const inp = gc.input;
    this.cursorPulse = (this.cursorPulse + dtMs) % 512;

    if (this.phase === 1) {
      this.phaseTimerMs += dtMs;
      if (inp.aP || inp.startP || inp.pointerJustDown) {
        gc.audio?.play(11, false);
        this.promptStrId++;
        if (this.promptStrId > 1496) {
          this.phase = 2;
          this.phaseTimerMs = 0;
        }
      }
      return;
    }

    if (this.phase === 2) {
      if (this.celebrateMs > 0) {
        this.celebrateMs -= dtMs;
        if (this.celebrateMs <= 0) {
          this.celebrateMs = 0;
          this.phase = 5;
          this.phaseTimerMs = 0;
          gc.audio?.play(7, false);
        }
        return;
      }
      this.elapsedMs += dtMs;
      if (this.elapsedMs >= QUEENS_TIME_LIMIT_MS) {
        this.elapsedMs = QUEENS_TIME_LIMIT_MS;
        this.won = false;
        this.phase = 5;
        this.phaseTimerMs = 0;
        gc.audio?.play(5, false);
        return;
      }
      if (inp.leftP && this.cursorCol > 0) { this.cursorCol--; gc.audio?.play(10, false); }
      if (inp.rightP && this.cursorCol + 1 < this.boardSize) { this.cursorCol++; gc.audio?.play(10, false); }
      if (inp.upP && this.cursorRow > 0) { this.cursorRow--; gc.audio?.play(10, false); }
      if (inp.downP && this.cursorRow + 1 < this.boardSize) { this.cursorRow++; gc.audio?.play(10, false); }
      if (inp.aP) {
        this._toggleAt(gc, this.cursorCol, this.cursorRow);
      } else if (inp.bP) {
        for (const p of this.pieces) {
          if (p.state !== 0 && p.col === this.cursorCol && p.row === this.cursorRow) {
            this._toggleAt(gc, this.cursorCol, this.cursorRow);
            break;
          }
        }
      } else if (inp.pointerJustDown) {
        const tile = Math.floor(156 / this.boardSize);
        if (hitRect(inp.pointerX, inp.pointerY, 122, 40, tile * this.boardSize, tile * this.boardSize)) {
          this.cursorCol = clamp(Math.floor((inp.pointerX - 122) / tile), 0, this.boardSize - 1);
          this.cursorRow = clamp(Math.floor((inp.pointerY - 40) / tile), 0, this.boardSize - 1);
          this._toggleAt(gc, this.cursorCol, this.cursorRow);
        }
      }
      return;
    }

    if (this.phase === 5) {
      this.phaseTimerMs += dtMs;
      if (this.phaseTimerMs >= 450 && (inp.aP || inp.startP || inp.bP || inp.pointerJustDown)) {
        gc.audio?.stopBgm?.();
        gc.finishMinigame({
          id: 5,
          subState: 25,
          score: this.won ? 1 : 0,
          maxScore: 1,
          grade: this.won ? 0 : 5,
          won: this.won,
          rewardXp: this.won ? 75 : 15,
          unlockAchievementId: -1,
          quickPlay: this.quickPlay,
        });
      }
    }
  }

  render(ctx, gc) {
    const mg34 = gc.sprites?.mg34;
    const ui9 = gc.sprites?.ui9;
    const touch36 = gc.sprites?.touch36;
    const f2 = gc.sprites?.font2;
    const f3 = gc.sprites?.font3 || f2;
    const nowMs = gc.state.nowMs || 0;

    // Classroom desk & timer plaque (f.java:7282-7298)
    ctx.fillStyle = "#19261f";
    ctx.fillRect(0, 0, W, H);
    drawFrame(mg34, ctx, 12, 0, 0);
    drawFrame(mg34, ctx, 13, 0, 0);
    drawFrame(mg34, ctx, 14, 0, 0);
    drawFrame(mg34, ctx, 10, 98, 21);

    const remMs = Math.max(0, 60 - Math.floor(this.elapsedMs / 1000)) * 1000;
    const secs = Math.floor(remMs / 1000);
    drawText(f3, ctx, `0:${secs < 10 ? "0" : ""}${secs}`, 106, 22, remMs <= 10000 ? 1 : 0, 3);

    // 6x6 Checkerboard (f.java:14931-14965 aC(): (120,38,160,160), 26x26 squares at (122,40))
    const tile = Math.floor(156 / this.boardSize);
    ctx.fillStyle = "#000000";
    ctx.fillRect(120, 38, 160, 160);
    for (let r = 0; r < this.boardSize; r++) {
      for (let c = 0; c < this.boardSize; c++) {
        ctx.fillStyle = ((r + c) & 1) === 0 ? "#181822" : "#ffffff";
        ctx.fillRect(122 + c * tile, 40 + r * tile, tile, tile);
      }
    }

    // Active square cursor highlight (f.java:7299-7306)
    const cx = 122 + this.cursorCol * tile;
    const cy = 40 + this.cursorRow * tile;
    ctx.strokeStyle = this.cursorPulse < 256 ? "#00ff88" : "#88ffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 1, cy + 1, tile - 2, tile - 2);
    ctx.lineWidth = 1;

    // Queens on board & in reserve tray (f.java:14967-15002 aD() ui9[259, 260, 261])
    for (let i = 0; i < this.boardSize; i++) {
      const p = this.pieces[i];
      let fr = 260;
      if (this.won && (nowMs & 256) !== 0) fr = 261;
      else if (p.state === 2 && (nowMs & 256) !== 0) fr = 259;

      const qx = p.state === 0 ? (140 + i * 18) : (122 + p.col * tile + (tile >> 1));
      const qy = p.state === 0 ? 26 : (40 + p.row * tile + (tile >> 1));
      if (!drawFrame(ui9, ctx, fr, qx, qy)) {
        ctx.fillStyle = fr === 259 ? "#ff4e6a" : (fr === 261 ? "#56ff98" : "#ffd152");
        ctx.beginPath();
        ctx.arc(qx, qy, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (this.phase === 1) {
      drawFrame(ui9, ctx, 22, 200, 120);
      drawWrapped(f2, ctx, safeStr(gc, this.promptStrId, "Place 6 Queens without conflicts!"), 200, 90, 175, 0, 17);
      if ((nowMs & 256) !== 0) {
        drawText(f3, ctx, safeStr(gc, 38, "CONTINUE").toUpperCase(), 200, 202, 0, 3);
      }
    } else if (this.phase === 5) {
      drawFrame(ui9, ctx, 22, 200, 120);
      drawText(f2, ctx, safeStr(gc, this.won ? 1709 : 1710, this.won ? "SOLVED!" : "TIME UP!"), 200, 127, 0, 17);
      drawFrame(touch36, ctx, (nowMs & 256) !== 0 ? 37 : 38, 285, 190);
    }
  }
}

export class MinigamesB {
  constructor() {
    this.dance = new DanceMinigame();
    this.balloon = new BalloonMinigame();
    this.queens = new QueensMinigame();
    this.active = null;
  }

  start(gc, subState, opts = {}) {
    if (subState === 23) this.active = this.dance;
    else if (subState === 24) this.active = this.balloon;
    else if (subState === 25) this.active = this.queens;
    else return false;
    this.active.enter(gc, subState, opts);
    return true;
  }

  update(gc, dtMs) {
    this.active?.update(gc, dtMs);
  }

  render(ctx, gc) {
    this.active?.render(ctx, gc);
  }
}
