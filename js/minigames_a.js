// High School Hook Ups — 1:1 HTML5 Web Port: Minigames Part A
// - F=20 Math Quiz & F=26 History Quiz (MinigameQuiz.cpp + f.java:6830-7105, 12677-12870)
// - F=21 Arcade Space Shooter (MinigameArcade.cpp + f.java:12873-13020 + c.java:466-502, 2081-2146)
// - F=22 Basketball Free-Throw Challenge (MinigameBasketball.cpp + f.java:7111-7277, 8500-8645, 13051-13350)

import { JavaRandom } from "./pack_loader.js?v=__BUILD_VERSION__";

const W = 400;
const H = 240;

// f.java pause home E when i==12 / bj==0 (ui_menus PAUSE_MENU_IDS)
const ARCADE_PAUSE_IDS = [96, 69, 70, 61, 74];

const MATH_OPS = ["+", "-", "*", "/"];
const MATH_RANGE_A = [
  [1, 99],
  [2, 100],
  [2, 50],
  [4, 100],
];
const MATH_RANGE_B = [
  [1, 100],
  [1, -1],
  [2, 100],
  [2, -1],
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function qRound(v) {
  return (v + 128) >> 8;
}

function qMul(a, b) {
  return ((a * b) + 128) >> 8;
}

function safeStr(gc, id, fallback = "") {
  const s = gc?.packs?.getString?.(id);
  return s && s.length ? s : fallback;
}

function hitRect(px, py, x, y, w, h) {
  return px >= x && px < x + w && py >= y && py < y + h;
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
  ctx.fillStyle = pal === 1 ? "#ffd84f" : (pal === 2 ? "#7fd8ff" : (pal === 4 ? "#ffffff" : "#ffffff"));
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

function gradeFromScoreRatio(num, den) {
  const scaled = Math.trunc((num / den) * 100 * 256); // matches q.d(ci, 10) * 100 in f.java:7016
  if (scaled > 22784) return 0; // A+
  if (scaled > 20224) return 1; // A
  if (scaled > 17664) return 2; // B
  if (scaled > 15104) return 3; // C
  if (scaled > 12544) return 4; // D
  return 5; // F
}

function gradeLabelFromId(id) {
  return ["A+", "A", "B", "C", "D", "F"][id] || "F";
}

// ---------------------------------------------------------------------------
// 1. Quiz Minigame (F=20 Math, F=26 History) — exact MinigameQuiz.cpp + f.java
// ---------------------------------------------------------------------------
const QUIZ_TIME_LIMIT_MS = 60000;
const QUIZ_WARN_START_MS = 50000;
const QUIZ_WARN_END_MS = 53000;
const QUIZ_FADE_MS = 500;
const QUIZ_ADVANCE_MS = 500;
const QUIZ_GRADE_INTRO_MS = 1500;
const QUIZ_GRADE_REVEAL_MS = 500;
const QUIZ_GRADE_NEXT_MS = 1000;
const QUIZ_REPORT_COUNT_START_MS = 500;
const QUIZ_REPORT_STAMP_START_MS = 750;
const QUIZ_REPORT_READY_MS = 3850;
const MASK_VALUE = 0x000fffff;
const MASK_SELECTED = 0x00800000;
const MASK_CORRECT = 0x08000000;
const MASK_HIDDEN = 0x80000000;

export class QuizMinigame {
  constructor() {
    this.rng = new JavaRandom(0);
    this.isHistory = false;
    this.quickPlay = false;
    this.phase = 0; // 0=IntroFade, 1=IntroDialog, 2=Answering, 3=Review, 4=Grading, 5=Report, 6=Done
    this.questions = [];
    this.curQ = 0;
    this.cursor = 0;
    this.answeredCount = 0;
    this.correctCount = 0;
    this.elapsedMs = 0;
    this.stateTimerMs = 0;
    this.fadeMs = 0;
    this.ambientMs = 0;
    this.gradeTimerMs = 0;
    this.advanceDelayMs = 0;
    this.advancing = false;
    this.revealFlag = false;
    this.lastCorrect = false;
    this.reportSfxPlayed = false;
    this.introStrId = 1481;
    this.pencilAFrame = 0;
    this.pencilAnim = 0;
    this.pencilFrameMs = 0;
    this.portraitMood = 4;
  }

  enter(gc, subState, opts = {}) {
    this.isHistory = subState === 26 || opts.mgId === 6;
    this.quickPlay = !!opts.quickPlay;
    this.rng = new JavaRandom((Date.now() ^ (this.isHistory ? 0x26 : 0x20)) >>> 0);
    const hasTut = !!opts.tutorial;
    this.phase = hasTut ? 0 : 2;
    this.curQ = 0;
    this.cursor = 0;
    this.answeredCount = 0;
    this.correctCount = 0;
    this.elapsedMs = 0;
    this.stateTimerMs = 0;
    this.fadeMs = hasTut ? 0 : QUIZ_FADE_MS;
    this.ambientMs = 0;
    this.gradeTimerMs = 0;
    this.advanceDelayMs = 0;
    this.advancing = false;
    this.revealFlag = false;
    this.lastCorrect = false;
    this.reportSfxPlayed = false;
    this.introStrId = hasTut ? 1481 : 1487;
    this.pencilAnim = 0;
    this.pencilAFrame = 0;
    this.pencilFrameMs = 0;
    this.portraitMood = 4;
    this._generateQuestions();
    gc.audio?.play(4, true);
  }

  _generateQuestions() {
    this.questions = [];
    let usedHistoryMask = 0;
    for (let i = 0; i < 10; i++) {
      const q = new Int32Array(8);
      let ans = 0;
      let histId = 0;
      if (this.isHistory) {
        do {
          histId = this.rng.nextRange(0, 10); // f.java:12690 q.a(0, 10) -> 0..9
        } while ((usedHistoryMask & (1 << histId)) !== 0);
        usedHistoryMask |= 1 << histId;
        ans = 1296 + histId * 5;
        q[1] = histId;
        q[3] = ans;
      } else {
        let op = this.rng.nextRange(0, 4);
        while (i > 0 && op === this.questions[i - 1][1]) {
          op = this.rng.nextRange(0, 4);
        }
        let a = this.rng.nextRange(0, MATH_RANGE_A[op][1] - MATH_RANGE_A[op][0]) + MATH_RANGE_A[op][0];
        let b = -1;
        if (op === 0) {
          b = this.rng.nextRange(0, MATH_RANGE_B[0][1] - a - MATH_RANGE_B[0][0]) + MATH_RANGE_B[0][0];
          ans = a + b;
          if (this.rng.nextRange(0, 2) === 0) [a, b] = [b, a];
        } else if (op === 1) {
          b = this.rng.nextRange(0, a - MATH_RANGE_B[1][0]) + MATH_RANGE_B[1][0];
          ans = a - b;
        } else if (op === 2) {
          b = this.rng.nextRange(0, Math.floor(MATH_RANGE_B[2][1] / a) - MATH_RANGE_B[2][0]) + MATH_RANGE_B[2][0];
          ans = a * b;
          if (this.rng.nextRange(0, 2) === 0) [a, b] = [b, a];
        } else {
          const divs = [];
          for (let d = 1; d <= a; d++) if (a % d === 0) divs.push(d);
          b = divs[this.rng.nextRange(0, divs.length)];
          ans = Math.floor(a / b);
        }
        q[0] = a;
        q[1] = op;
        q[2] = b;
        q[3] = ans;
      }

      if (i > 0 && (q[3] & MASK_VALUE) === (this.questions[i - 1][3] & MASK_VALUE)) {
        i--;
        continue;
      }

      q[3] |= MASK_HIDDEN;
      const correctSlot = this.rng.nextRange(4, 8);
      q[correctSlot] = (ans & MASK_VALUE) | MASK_CORRECT;

      let c = 4;
      let guard = 0;
      while (c < 8) {
        if (c === correctSlot) {
          c++;
          continue;
        }
        const cand = this.isHistory
          ? (1297 + histId * 5 + this.rng.nextRange(0, 3))
          : (Math.floor(ans / 10) * 10 + this.rng.nextRange(1, 10));
        let dup = false;
        for (let k = 4; k < 8; k++) {
          if (k !== c && (q[k] & MASK_VALUE) === cand) dup = true;
        }
        if (dup && guard++ < 40) continue;
        q[c] = cand | 0;
        guard = 0;
        c++;
      }
      this.questions.push(q);
    }
  }

  _countAnswered() {
    let n = 0;
    for (let i = 0; i < 10; i++) {
      const d = this.questions[i];
      if (((d[4] | d[5] | d[6] | d[7]) & MASK_SELECTED) !== 0) n++;
    }
    this.answeredCount = n;
  }

  _gradeCurrent() {
    this.lastCorrect = false;
    const d = this.questions[this.curQ];
    if (!d) return;
    for (let i = 0; i < 4; i++) {
      if ((d[4 + i] & MASK_SELECTED) !== 0 && (d[4 + i] & MASK_CORRECT) !== 0) {
        this.lastCorrect = true;
        this.correctCount++;
        return;
      }
    }
  }

  _finish(gc) {
    gc.audio?.stopBgm?.();
    const grade = gradeFromScoreRatio(this.correctCount, 10);
    gc.finishMinigame({
      id: this.isHistory ? 6 : 0,
      subState: this.isHistory ? 26 : 20,
      score: this.correctCount,
      maxScore: 10,
      grade,
      won: grade <= 3,
      rewardXp: this.correctCount * 10,
      unlockAchievementId: this.isHistory && this.quickPlay && Math.trunc((this.correctCount / 10) * 100 * 256) > 20224 ? 1 : -1,
      quickPlay: this.quickPlay,
    });
  }

  update(gc, dtMs) {
    let step = dtMs;
    const inp = gc.input;

    // Advance mg34 pencil animation
    const mg34 = gc.sprites?.mg34;
    if (mg34) {
      this.pencilFrameMs += dtMs;
      const len = mg34.getAnimFrameCount ? Math.max(1, mg34.getAnimFrameCount(this.pencilAnim)) : 4;
      const dur = (mg34.getAnimFrameDurationMs ? mg34.getAnimFrameDurationMs(this.pencilAnim, this.pencilAFrame) : 120) || 120;
      if (this.pencilFrameMs >= dur) {
        this.pencilFrameMs -= dur;
        this.pencilAFrame++;
        if (this.pencilAFrame >= len) {
          this.pencilAFrame = 0;
          if (this.pencilAnim === 1) {
            this.pencilAnim = 0;
          }
        }
      }
    }

    if (this.phase === 0) {
      if (this.fadeMs >= QUIZ_FADE_MS) {
        this.phase = 1;
        this.stateTimerMs = 0;
        this.introStrId = 1481;
      }
      this.elapsedMs = 0;
      this.fadeMs += step;
      this.stateTimerMs += step;
      this.ambientMs += step;
      return;
    }

    if (this.phase === 1) {
      if (this.introStrId >= 1487) {
        this.phase = 2;
        this.curQ = 0;
        this.cursor = 0;
        this.fadeMs = 0;
        this.elapsedMs = 0;
        this.stateTimerMs = 0;
        step = 0;
      } else if (inp.aP || inp.startP || inp.pointerJustDown) {
        gc.audio?.play(11, false);
        this.introStrId++;
        if (this.introStrId >= 1487) {
          this.phase = 2;
          this.curQ = 0;
          this.cursor = 0;
          this.fadeMs = 0;
          this.elapsedMs = 0;
          this.stateTimerMs = 0;
          step = 0;
        }
      }
      this.elapsedMs = 0;
      this.ambientMs = (this.ambientMs + step) % 9000;
      this.stateTimerMs += step;
      this.fadeMs += step;
      return;
    }

    if (this.phase === 2) {
      if (this.elapsedMs >= QUIZ_TIME_LIMIT_MS) {
        this.elapsedMs = QUIZ_TIME_LIMIT_MS;
        this.phase = 4;
        this.stateTimerMs = 0;
        this.cursor = 0;
        this.fadeMs = QUIZ_FADE_MS;
        this.gradeTimerMs = 0;
        this.curQ = -1;
        this.revealFlag = false;
        step = 0;
      } else if (!this.advancing && this.fadeMs >= QUIZ_FADE_MS) {
        if (inp.leftP || inp.lP) {
          if (this.curQ > 0) {
            this.curQ--;
            this.cursor = 0;
            this.fadeMs = 0;
            gc.audio?.play(10, false);
          }
        } else if (inp.rightP || inp.rP) {
          if (this.curQ < 9) {
            this.curQ++;
            this.cursor = 0;
            this.fadeMs = 0;
            gc.audio?.play(10, false);
          } else {
            this._countAnswered();
            this.phase = 3;
            this.cursor = 0;
            this.fadeMs = 0;
            this.stateTimerMs = 0;
            step = 0;
          }
        } else if (inp.startP || inp.selectP) {
          gc.audio?.play(11, false);
          this._countAnswered();
          this.phase = 3;
          this.cursor = 0;
          this.fadeMs = 0;
          this.stateTimerMs = 0;
          step = 0;
        } else if (inp.upP) {
          if (this.cursor > 0) { this.cursor--; gc.audio?.play(10, false); }
        } else if (inp.downP) {
          if (this.cursor < 3) { this.cursor++; gc.audio?.play(10, false); }
        } else if (inp.pointerJustDown) {
          // Left/Right arrows at (60,120) / (340,120) + 4 choice pills y=123+i*24
          if (this.curQ > 0 && hitRect(inp.pointerX, inp.pointerY, 32, 92, 56, 56)) {
            this.curQ--;
            this.cursor = 0;
            this.fadeMs = 0;
            gc.audio?.play(10, false);
          } else if (hitRect(inp.pointerX, inp.pointerY, 312, 92, 56, 56)) {
            gc.audio?.play(10, false);
            if (this.curQ < 9) { this.curQ++; this.cursor = 0; this.fadeMs = 0; }
            else { this._countAnswered(); this.phase = 3; this.cursor = 0; this.fadeMs = 0; }
          } else if (hitRect(inp.pointerX, inp.pointerY, 250, 198, 92, 34)) {
            gc.audio?.play(11, false);
            this._countAnswered();
            this.phase = 3;
            this.cursor = 0;
            this.fadeMs = 0;
          } else {
            for (let i = 0; i < 4; i++) {
              const cy = 123 + i * 24;
              if (hitRect(inp.pointerX, inp.pointerY, 175, cy - 11, 130, 22)) {
                this.cursor = i;
                this._selectChoice(gc, i);
                break;
              }
            }
          }
        } else if (inp.aP) {
          this._selectChoice(gc, this.cursor);
        }
      } else if (this.advancing) {
        this.advanceDelayMs -= step;
        if (this.advanceDelayMs <= 0) {
          this.advancing = false;
          this.advanceDelayMs = 0;
          if (this.curQ < 9) {
            this.curQ++;
            this.cursor = 0;
            this.fadeMs = 0;
          } else {
            this._countAnswered();
            this.phase = 3;
            this.cursor = 0;
            this.fadeMs = 0;
            this.stateTimerMs = 0;
            step = 0;
          }
        }
      }
      if (this.elapsedMs >= QUIZ_WARN_START_MS && this.elapsedMs <= QUIZ_WARN_END_MS) {
        this.introStrId = 1488;
      }
    } else if (this.phase === 3) {
      if (this.elapsedMs >= QUIZ_TIME_LIMIT_MS) {
        this.elapsedMs = QUIZ_TIME_LIMIT_MS;
        this.phase = 4;
        this.cursor = 0;
        this.fadeMs = QUIZ_FADE_MS;
        this.gradeTimerMs = 0;
        this.curQ = -1;
        this.revealFlag = false;
        step = 0;
      } else if (inp.leftP || inp.lP) {
        this.phase = 2;
        this.curQ = 9;
        this.cursor = 0;
        this.fadeMs = 0;
        step = 0;
      } else if (inp.upP && this.cursor > 0) {
        this.cursor--;
        gc.audio?.play(10, false);
      } else if (inp.downP && this.cursor < 1) {
        this.cursor++;
        gc.audio?.play(10, false);
      } else if (inp.pointerJustDown) {
        if (this.curQ >= 0 && hitRect(inp.pointerX, inp.pointerY, 32, 92, 56, 56)) {
          this.phase = 2; this.curQ = 9; this.cursor = 0; this.fadeMs = 0;
        } else if (hitRect(inp.pointerX, inp.pointerY, 110, 108, 180, 30)) {
          this.cursor = 0;
          this._confirmReview(gc);
        } else if (hitRect(inp.pointerX, inp.pointerY, 110, 152, 180, 30)) {
          this.cursor = 1;
          this._confirmReview(gc);
        }
      } else if (inp.aP || inp.startP) {
        this._confirmReview(gc);
      }
    } else if (this.phase === 4) {
      if (inp.startP || inp.bP || (inp.pointerJustDown && this.gradeTimerMs > 400)) {
        if (this.curQ === -1) this.curQ = 0;
        if (this.revealFlag) this.curQ++;
        while (this.curQ < 10) {
          this._gradeCurrent();
          this.curQ++;
        }
        this.phase = 5;
        this.answeredCount = 0;
        this.stateTimerMs = 0;
        this.revealFlag = false;
        this.gradeTimerMs = 0;
        gc.audio?.play(11, false);
        gc.audio?.stopBgm?.();
        step = 0;
      } else if (this.curQ === -1) {
        if (this.gradeTimerMs >= QUIZ_GRADE_INTRO_MS) {
          this.gradeTimerMs = 0;
          this.fadeMs = 0;
          this.curQ = 0;
        }
      } else if (this.gradeTimerMs >= QUIZ_GRADE_NEXT_MS) {
        this.fadeMs = 0;
        this.gradeTimerMs = 0;
        this.revealFlag = false;
        if (this.curQ < 9) {
          this.curQ++;
        } else {
          gc.audio?.stopBgm?.();
          this.phase = 5;
          this.answeredCount = 0;
          this.stateTimerMs = 0;
        }
      } else if (this.gradeTimerMs >= QUIZ_GRADE_REVEAL_MS) {
        if (!this.revealFlag) {
          this._gradeCurrent();
          this.revealFlag = true;
          gc.audio?.play(this.lastCorrect ? 11 : 12, false);
        }
      }
      this.gradeTimerMs += step;
      step = 0;
    } else if (this.phase === 5) {
      if (this.gradeTimerMs >= QUIZ_REPORT_STAMP_START_MS && !this.reportSfxPlayed) {
        this.reportSfxPlayed = true;
        const g = gradeFromScoreRatio(this.correctCount, 10);
        gc.audio?.play(g > 1 ? 5 : 7, false);
      }
      if (this.gradeTimerMs >= QUIZ_REPORT_READY_MS) {
        if (inp.aP || inp.startP || inp.pointerJustDown) {
          this.phase = 6;
          this._finish(gc);
          return;
        }
      } else if (this.gradeTimerMs >= QUIZ_REPORT_COUNT_START_MS) {
        if (this.answeredCount < this.correctCount) {
          this.answeredCount = this.correctCount;
        }
      }
      this.gradeTimerMs += step;
      step = 0;
    }

    this.stateTimerMs += step;
    if (this.phase === 2 || this.phase === 3) {
      this.elapsedMs = Math.min(QUIZ_TIME_LIMIT_MS, this.elapsedMs + step);
    }
    this.fadeMs = Math.min(QUIZ_FADE_MS, this.fadeMs + step);
    this.ambientMs = (this.ambientMs + step) % 9000;
  }

  _selectChoice(gc, choiceIdx) {
    gc.audio?.play(11, false);
    const d = this.questions[this.curQ];
    if (!d) return;
    for (let i = 0; i < 4; i++) d[4 + i] &= ~MASK_SELECTED;
    d[4 + choiceIdx] |= MASK_SELECTED;
    this.pencilAnim = 1;
    this.pencilAFrame = 0;
    this.pencilFrameMs = 0;
    this.advancing = true;
    this.advanceDelayMs = QUIZ_ADVANCE_MS;
  }

  _confirmReview(gc) {
    gc.audio?.play(11, false);
    if (this.cursor === 0) {
      this.phase = 2;
      this.curQ = 0;
      this.cursor = 0;
      this.fadeMs = 0;
    } else {
      this.phase = 4;
      this.fadeMs = QUIZ_FADE_MS;
      this.gradeTimerMs = 0;
      this.curQ = -1;
      this.revealFlag = false;
    }
  }

  _formatQuestion(qIdx, reveal) {
    const d = this.questions[qIdx];
    if (!d) return "";
    if (this.isHistory) return "";
    const rhs = (d[3] & MASK_HIDDEN) !== 0 && !reveal ? "??" : String(d[3] & MASK_VALUE);
    return `${d[0] & MASK_VALUE} ${MATH_OPS[d[1] & 3]} ${d[2] & MASK_VALUE} = ${rhs}`;
  }

  render(ctx, gc) {
    const mg34 = gc.sprites?.mg34;
    const ui9 = gc.sprites?.ui9;
    const ui11 = gc.sprites?.ui11;
    const touch36 = gc.sprites?.touch36;
    const f2 = gc.sprites?.font2;
    const f3 = gc.sprites?.font3 || f2;
    const fMath = gc.sprites?.fontMath || f3;
    const nowMs = gc.state.nowMs || 0;

    ctx.fillStyle = "#19261f";
    ctx.fillRect(0, 0, W, H);
    // Exact f.java:6832-6845 desk & blackboard
    drawFrame(mg34, ctx, 12, 0, 0);
    drawFrame(mg34, ctx, 13, 0, 0);
    drawFrame(mg34, ctx, 14, 0, 0);
    drawFrame(ui9, ctx, 151, 200, 140);
    drawFrame(mg34, ctx, 10, 98, 21);

    const remMs = Math.max(0, 60 - Math.floor(this.elapsedMs / 1000)) * 1000;
    const mins = Math.floor(remMs / 60000);
    const secs = Math.floor((remMs - mins * 60000) / 1000);
    drawText(f3, ctx, `${mins}:${secs < 10 ? "0" : ""}${secs}`, 106, 22, remMs <= 10000 ? 1 : 0, 3);
    drawText(f3, ctx, safeStr(gc, 179, "QUIZ"), 296, 31, 0, 10);

    if (this.phase === 1) {
      const msg = safeStr(gc, this.introStrId, "Get ready for your test.");
      drawWrapped(f2, ctx, msg, 212, 72, 152, 0, 17);
      if (this.introStrId <= 1485 && (nowMs & 256) !== 0) {
        drawText(f3, ctx, safeStr(gc, 38, "CONTINUE").toUpperCase(), 200, 202, 0, 3);
      }
      return;
    }

    if (this.phase === 2 || (this.phase === 4 && this.curQ >= 0)) {
      const isGrading = this.phase === 4;
      const showReveal = isGrading && this.revealFlag;
      const d = this.questions[this.curQ];

      if (!isGrading) {
        if (this.curQ > 0) drawFrame(touch36, ctx, 63, 60, 120);
        if (this.curQ < 9) drawFrame(touch36, ctx, 61, 340, 120);
      }

      drawText(f3, ctx, `${this.curQ + 1})`, 125, this.isHistory ? 62 : 70, 0, 10);
      if (this.isHistory) {
        const qTxt = safeStr(gc, 1295 + 5 * d[1], "History question");
        drawWrapped(f2, ctx, qTxt, 218, 60, 156, 0, 17);
      } else {
        drawText(fMath, ctx, this._formatQuestion(this.curQ, showReveal), 218, 85, 0, 3);
      }

      for (let i = 0; i < 4; i++) {
        const cy = 123 + i * 24;
        const entry = d[4 + i];
        const selected = (entry & MASK_SELECTED) !== 0;
        const isCorrect = (entry & MASK_CORRECT) !== 0;
        if (!isGrading && i === this.cursor) {
          drawFrame(touch36, ctx, 43, 220, cy);
        }
        drawFrame(ui9, ctx, selected ? 10 : 11, 210, cy);
        const cTxt = this.isHistory ? safeStr(gc, entry & MASK_VALUE, "?") : String(entry & MASK_VALUE);
        drawText(f3, ctx, cTxt, 220, cy, selected ? 1 : 0, 6);
        if (showReveal && isCorrect) {
          drawFrame(ui9, ctx, 76, 200, cy);
        }
      }

      if (!isGrading) {
        drawAnim(mg34, ctx, this.pencilAnim, this.pencilAFrame, 210, 123 + this.cursor * 24);
        if (this.curQ > 0) drawFrame(mg34, ctx, 8, 103, 215);
        drawFrame(mg34, ctx, 9, 296, 215);
        if (this.elapsedMs >= QUIZ_WARN_START_MS && this.elapsedMs <= QUIZ_WARN_END_MS) {
          drawWrapped(f2, ctx, safeStr(gc, 1488, "10 seconds left!"), 200, 196, 200, 1, 17);
        }
      } else {
        this._drawQuizPortrait(ctx, gc, showReveal ? (this.lastCorrect ? 5 : 2) : 4);
        if (showReveal) {
          drawFrame(ui9, ctx, this.lastCorrect ? 152 : 153, 132, 75);
        }
      }
      return;
    }

    if (this.phase === 3) {
      if (this.curQ >= 0) drawFrame(touch36, ctx, 63, 60, 120);
      drawFrame(ui11, ctx, this.cursor === 0 ? 17 : 9, 200, 123);
      drawText(f3, ctx, safeStr(gc, 175, "REVIEW ANSWERS").toUpperCase(), 200, 123, 0, 3);
      drawFrame(ui11, ctx, this.cursor === 1 ? 17 : 9, 200, 167);
      drawText(f3, ctx, safeStr(gc, 174, "SUBMIT").toUpperCase(), 200, 167, 0, 3);
      drawFrame(mg34, ctx, 8, 103, 215);
      return;
    }

    if (this.phase === 4 && this.curQ === -1) {
      this._drawQuizPortrait(ctx, gc, 4);
      drawWrapped(f2, ctx, safeStr(gc, 1489, "Pencils down! Time for grading!"), 200, 100, 175, 0, 17);
      return;
    }

    if (this.phase >= 5) {
      const grade = gradeFromScoreRatio(this.correctCount, 10);
      const expr = [5, 1, 0, 2, 2, 3][grade] ?? 3;
      const bonus = Math.floor((remMs / 10) * (10 * this.correctCount) / 100);
      drawText(f3, ctx, safeStr(gc, 173, "CORRECT").toUpperCase(), 138, 62, 0, 6);
      drawText(f3, ctx, `${this.correctCount}/10`, 295, 62, 0, 10);

      if (this.gradeTimerMs >= QUIZ_REPORT_STAMP_START_MS || this.phase === 6) {
        drawText(f3, ctx, safeStr(gc, 1718, "GRADE").toUpperCase(), 138, 94, 0, 6);
        drawFrame(mg34, ctx, 5, 275, 94);
        drawText(f3, ctx, safeStr(gc, 1725 + grade, gradeLabelFromId(grade)), 275, 94, 0, 3);
      }
      if (this.gradeTimerMs >= 1650 || this.phase === 6) {
        drawText(f3, ctx, safeStr(gc, 182, "SCORE").toUpperCase(), 138, 126, 0, 6);
        drawText(f3, ctx, String(this.correctCount * 1000), 295, 126, 0, 10);
      }
      if (this.gradeTimerMs >= 2150 || this.phase === 6) {
        drawText(f3, ctx, safeStr(gc, 1719, "BONUS").toUpperCase(), 138, 158, 0, 6);
        drawText(f3, ctx, String(bonus), 290, 158, 0, 10);
      }
      if (this.gradeTimerMs >= 2650 || this.phase === 6) {
        drawText(f3, ctx, safeStr(gc, 1720, "TOTAL").toUpperCase(), 138, 190, 0, 6);
        drawText(f3, ctx, String(this.correctCount * 1000 + bonus), 290, 190, 0, 10);
      }
      this._drawQuizPortrait(ctx, gc, expr);
      if (this.gradeTimerMs >= QUIZ_REPORT_READY_MS && (nowMs & 256) !== 0) {
        drawText(f3, ctx, safeStr(gc, 38, "CONTINUE").toUpperCase(), 200, 220, 0, 3);
      }
    }
  }

  _drawQuizPortrait(ctx, gc, expr) {
    const g = gc.state.playerGender || 0;
    const port = gc.sprites?.portrait?.(g === 0 ? 7 : 0);
    if (!port) return;
    const mm = port.mmSlots && port.mmSlots[1] ? 1 : null;
    drawFrame(port, ctx, expr, 0, 204, 0, g === 0 ? 0 : 1, mm);
  }
}

// ---------------------------------------------------------------------------
// 2. Arcade Space Shooter (F=21) — exact MinigameArcade.cpp + f.java + c.java
// ---------------------------------------------------------------------------
const ARCADE_WAYPOINTS = [
  112, 32, 372, 165, 360, 192, 40, 192, 28, 165, 288, 32,
  112, 32, 28, 165, 288, 32, 372, 165,
];

export class ArcadeMinigame {
  constructor() {
    this.rng = new JavaRandom(0);
    this.quickPlay = false;
    this.phase = 0; // 0=IntroFade, 1=TitleWait, 2=WaveWarmup, 3=Playing, 4=GameOver, 5=Done
    this.stateTimerMs = 0;
    this.fireCooldownMs = 0;
    this.invulnMs = 0;
    this.powerupMs = 0;
    this.powerupBlinkStep = 0;
    this.playerFlashStep = 0;
    this.bossFlashStep = 0;
    this.bossDeathTimerMs = 0;
    this.score = 0;
    this.comboQ8 = 256;
    this.extraLives = 2;
    this.bossState = 0;
    this.waypointIdx = 0;
    this.retrySelected = true;
    this.isReplay = false;
    this.paused = false;
    this.pauseCursor = 0;
    this.playerRespawning = false;
    this.player = null;
    this.boss = null;
    this.powerup = null;
    this.colOpen = new Array(7).fill(false);
    this.enemies = [];
    this.bullets = [];
    this.stars = [];
    this.animMs = 0;
  }

  enter(gc, subState, opts = {}) {
    this.quickPlay = !!opts.quickPlay;
    this.rng = new JavaRandom((Date.now() ^ 0x21) >>> 0);
    this.phase = 0;
    this.isReplay = false;
    this._initRound();
    gc.audio?.play(4, true);
  }

  _initRound() {
    this.stateTimerMs = 0;
    this.fireCooldownMs = 0;
    this.invulnMs = 0;
    this.powerupMs = 0;
    this.powerupBlinkStep = 0;
    this.playerFlashStep = 0;
    this.bossFlashStep = 0;
    this.bossDeathTimerMs = 0;
    this.score = 0;
    this.comboQ8 = 256;
    this.extraLives = 2;
    this.bossState = 0;
    this.waypointIdx = 0;
    this.retrySelected = true;
    this.paused = false;
    this.pauseCursor = 0;
    this.playerRespawning = false;
    this.colOpen.fill(false);
    this.bullets = [];

    this.stars = [];
    for (let i = 0; i < 15; i++) {
      this.stars.push({
        xQ8: this.rng.nextRange(1, 400) << 8,
        yQ8: this.rng.nextRange(1, 240) << 8,
        layer: i < 10 ? 0 : 1,
      });
    }

    const sx = ARCADE_WAYPOINTS[0];
    const sy = ARCADE_WAYPOINTS[1];
    this.player = {
      active: true,
      id: -101,
      alive: 1,
      xQ8: sx << 8,
      yQ8: (sy + 205) << 8,
      animId: 5,
      colorIdx: 0,
    };

    const nx = ARCADE_WAYPOINTS[2];
    const ny = ARCADE_WAYPOINTS[3];
    this.boss = {
      active: false, // original boss appears at score 3500 (f.java:8630, f.java:8672)
      id: -102,
      alive: 1,
      xQ8: sx << 8,
      yQ8: sy << 8,
      txQ8: nx << 8,
      tyQ8: ny << 8,
      durMs: 800,
      hp: 30,
      state: 0,
      fireCdMs: 1200,
    };
    this.waypointIdx = 1;

    this.powerup = { active: false, xQ8: 0, yQ8: 0, txQ8: 0, tyQ8: 0, durMs: 0 };

    this.enemies = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 7; c++) {
        this.enemies.push({
          active: true,
          id: r * 7 + c,
          col: c,
          row: r,
          alive: 1,
          colorIdx: this.rng.nextRange(0, 4),
          xQ8: (116 + c * 28) << 8,
          yQ8: (-84 + r * 28) << 8,
          homeXQ8: (116 + c * 28) << 8,
          homeYQ8: (36 + r * 24) << 8,
          txQ8: (116 + c * 28) << 8,
          tyQ8: (36 + r * 24) << 8,
          durMs: 1200,
          inPlace: false,
          diving: false,
          deathTimerMs: 0,
          fireCdMs: 800 + this.rng.nextRange(0, 2600),
        });
      }
    }
  }

  _spawnBullet(xQ8, yQ8, fromPlayer, colorIdx = 0, vxQ8 = 0) {
    if (this.bullets.length >= 30) return;
    this.bullets.push({
      active: true,
      fromPlayer,
      colorIdx,
      xQ8,
      yQ8,
      vxQ8,
      vyQ8: fromPlayer ? (-240 << 8) : (240 << 8),
      durMs: fromPlayer ? 900 : 1400,
    });
  }

  _moveToward(ent, dtMs) {
    if (!ent.durMs) return true;
    const dx = ent.txQ8 - ent.xQ8;
    const dy = ent.tyQ8 - ent.yQ8;
    const frac = Math.min(256, Math.trunc((dtMs << 8) / ent.durMs));
    ent.xQ8 += qMul(frac, dx);
    ent.yQ8 += qMul(frac, dy);
    return Math.abs(ent.txQ8 - ent.xQ8) < (3 << 8) && Math.abs(ent.tyQ8 - ent.yQ8) < (3 << 8);
  }

  _hit(a, ahw, ahh, b, bhw, bhh) {
    const ax = qRound(a.xQ8), ay = qRound(a.yQ8);
    const bx = qRound(b.xQ8), by = qRound(b.yQ8);
    return Math.abs(ax - bx) <= ahw + bhw && Math.abs(ay - by) <= ahh + bhh;
  }

  update(gc, dtMs) {
    const inp = gc.input;

    // Pause is Java i==12 (f.java:2526-2530, 19289-19306), not the o==5 EXIT/YES/NO sheet.
    if (this.paused) {
      const n = ARCADE_PAUSE_IDS.length;
      const row = 33;
      const startY = 125 - (n - 1) * (row >> 1);
      if (inp.startP || inp.bP) {
        this.paused = false;
        gc.audio?.play(10, false);
        return;
      }
      if (inp.upP) { this.pauseCursor = (this.pauseCursor + n - 1) % n; gc.audio?.play(10, false); }
      if (inp.downP) { this.pauseCursor = (this.pauseCursor + 1) % n; gc.audio?.play(10, false); }
      if (inp.pointerJustDown) {
        for (let i = 0; i < n; i++) {
          if (hitRect(inp.pointerX, inp.pointerY, 86, startY + i * row - 16, 228, row)) {
            this.pauseCursor = i;
            this._confirmPauseAction(gc);
            return;
          }
        }
      } else if (inp.aP) {
        this._confirmPauseAction(gc);
      }
      return;
    }
    // Start advances the Java/GBA tutorial prompt; during gameplay it pauses.
    if (inp.startP && this.phase !== 1) {
      this.paused = true;
      this.pauseCursor = 0;
      gc.audio?.play(10, false);
      return;
    }

    this.animMs += dtMs;

    // Parallax stars update every phase
    for (const s of this.stars) {
      const div = s.layer === 0 ? 3000 : 1600;
      s.yQ8 += Math.trunc(((dtMs << 8) / div) * 240);
      if (qRound(s.yQ8) - (s.layer === 0 ? 6 : 8) > H) {
        s.xQ8 = this.rng.nextRange(1, 400) << 8;
        s.yQ8 = this.rng.nextRange(-24, -1) << 8;
      }
    }

    if (this.phase === 0) {
      this.stateTimerMs += dtMs;
      if (this.stateTimerMs >= 450) {
        this.phase = 1;
        this.stateTimerMs = 0;
      }
      return;
    }

    if (this.phase === 1) {
      this.stateTimerMs += dtMs;
      if (inp.aP || inp.startP || inp.pointerJustDown) {
        gc.audio?.play(11, false);
        this.phase = 2;
        this.stateTimerMs = 0;
      }
      return;
    }

    if (this.phase === 4) {
      if (inp.leftP || inp.upP) { this.retrySelected = true; gc.audio?.play(10, false); }
      if (inp.rightP || inp.downP) { this.retrySelected = false; gc.audio?.play(10, false); }
      if (inp.pointerJustDown) {
        if (hitRect(inp.pointerX, inp.pointerY, 96, 148, 92, 34)) { this.retrySelected = true; this._confirmOver(gc); }
        else if (hitRect(inp.pointerX, inp.pointerY, 212, 148, 92, 34)) { this.retrySelected = false; this._confirmOver(gc); }
      } else if (inp.aP || inp.bP) {
        if (inp.bP) this.retrySelected = false;
        this._confirmOver(gc);
      }
      return;
    }

    // Power-up countdown
    if (this.powerupMs > 0) {
      this.powerupMs -= dtMs;
      this.powerupBlinkStep = (this.powerupBlinkStep + 1) % 4;
      if (this.powerupMs <= 0) this.powerupMs = 0;
    }

    // WaveWarmup: slide enemies into grid
    if (this.phase === 2) {
      let allReady = true;
      for (const e of this.enemies) {
        if (!e.inPlace) {
          e.xQ8 += Math.trunc((e.homeXQ8 - e.xQ8) * Math.min(1, dtMs / 240));
          e.yQ8 += Math.trunc((e.homeYQ8 - e.yQ8) * Math.min(1, dtMs / 240));
          if (Math.abs(e.yQ8 - e.homeYQ8) < (2 << 8)) {
            e.xQ8 = e.homeXQ8;
            e.yQ8 = e.homeYQ8;
            e.inPlace = true;
          } else {
            allReady = false;
          }
        }
      }
      this.stateTimerMs += dtMs;
      if (allReady || this.stateTimerMs >= 1600) {
        this.phase = 3;
        this.stateTimerMs = 0;
      }
      return;
    }

    // Phase 3: Playing
    if (this.playerRespawning) {
      this.stateTimerMs += dtMs;
      this.playerFlashStep = (this.playerFlashStep + 1) & 1;
      if (this.stateTimerMs >= 900) {
        this.playerRespawning = false;
        if (this.extraLives < 0) {
          this.extraLives = 0;
          this.phase = 4;
          this.stateTimerMs = 0;
          gc.audio?.play(5, false);
          return;
        }
        this.player.alive = 1;
        this.invulnMs = 2000;
      }
    } else {
      // Steering (Keyboard or touch left/right side / drag)
      const stepX = Math.trunc(((150 * dtMs) / 1000) * 256);
      let move = 0;
      if (inp.left || (inp.pointerDown && inp.pointerX < 140 && inp.pointerY < 210)) move = -1;
      else if (inp.right || (inp.pointerDown && inp.pointerX > 260 && inp.pointerY < 210)) move = 1;

      if (move < 0) {
        this.player.xQ8 = Math.max(16 << 8, this.player.xQ8 - stepX);
        this.player.animId = this.player.xQ8 === (16 << 8) ? 5 : 4;
      } else if (move > 0) {
        this.player.xQ8 = Math.min(384 << 8, this.player.xQ8 + stepX);
        this.player.animId = this.player.xQ8 === (384 << 8) ? 5 : 6;
      } else {
        this.player.animId = 5;
      }

      const wantFire = inp.a || inp.aP || (inp.pointerDown && (inp.pointerX >= 140 && inp.pointerX <= 260 || inp.pointerY >= 170));
      const cd = this.powerupMs > 0 ? 110 : 200;
      if (wantFire && this.fireCooldownMs <= 0) {
        this.fireCooldownMs = cd;
        this._spawnBullet(this.player.xQ8, this.player.yQ8 - (12 << 8), 1, 0, 0);
        if (this.powerupMs > 0) {
          this._spawnBullet(this.player.xQ8 - (8 << 8), this.player.yQ8 - (8 << 8), 1, 0, -40 << 8);
          this._spawnBullet(this.player.xQ8 + (8 << 8), this.player.yQ8 - (8 << 8), 1, 0, 40 << 8);
        }
        gc.audio?.play(11, false);
      }
    }

    // Power-up capsule motion
    if (this.powerup.active) {
      this.powerup.yQ8 += Math.trunc(((75 * dtMs) / 1000) * 256);
      if (this._hit(this.player, 12, 12, this.powerup, 10, 10)) {
        this.powerup.active = false;
        this.powerupMs = 7000;
        this.score += 400; // f.java:8707
        gc.audio?.play(7, false);
      } else if (qRound(this.powerup.yQ8) > H + 16) {
        this.powerup.active = false;
      }
    }

    // Enemies update & firing
    const sway = Math.round(Math.sin(this.animMs * 0.0022) * 24) << 8;
    let activeEnemies = 0;
    for (const e of this.enemies) {
      if (!e.active) continue;
      activeEnemies++;
      if (e.alive === 0) {
        e.deathTimerMs -= dtMs;
        if (e.deathTimerMs <= 0) {
          e.active = false;
        }
        continue;
      }
      if (e.diving) {
        const done = this._moveToward(e, dtMs);
        if (done) {
          if (qRound(e.yQ8) > H + 20) {
            e.xQ8 = e.homeXQ8 + sway;
            e.yQ8 = -20 << 8;
            e.txQ8 = e.homeXQ8 + sway;
            e.tyQ8 = e.homeYQ8;
            e.durMs = 900;
            e.diving = false;
          } else {
            e.txQ8 = this.player.xQ8;
            e.tyQ8 = (H + 30) << 8;
            e.durMs = 1500;
          }
        }
      } else {
        e.xQ8 = e.homeXQ8 + sway;
        e.yQ8 = e.homeYQ8;
        if (this.rng.nextRange(0, 600) === 0 && e.row === 2) {
          e.diving = true;
          e.txQ8 = this.player.xQ8;
          e.tyQ8 = 180 << 8;
          e.durMs = 1600;
        }
      }

      e.fireCdMs -= dtMs;
      if (e.fireCdMs <= 0) {
        e.fireCdMs = 1800 + this.rng.nextRange(0, 2600);
        if (this.rng.nextRange(0, 3) === 0) {
          this._spawnBullet(e.xQ8, e.yQ8 + (8 << 8), 0, e.colorIdx);
        }
      }
      if (!this.playerRespawning && this.invulnMs <= 0 && this._hit(this.player, 10, 10, e, 10, 8)) {
        this._hurtPlayer(gc);
      }
    }

    // Respawn next wave if cleared
    if (activeEnemies === 0) {
      for (const e of this.enemies) {
        e.active = true;
        e.alive = 1;
        e.colorIdx = this.rng.nextRange(0, 4);
        e.xQ8 = e.homeXQ8;
        e.yQ8 = (-84 + e.row * 28) << 8;
        e.inPlace = false;
        e.diving = false;
      }
      this.phase = 2;
      this.stateTimerMs = 0;
    }

    // Boss appears at score 3500 (f.java:8630, f.java:8672)
    if (!this.boss.active && this.score >= 3500) this.boss.active = true;
    if (this.boss.active) {
      if (this.boss.alive === 0) {
        this.bossFlashStep++;
        // Boss explosion timer is the boss actor's own c[10] (r = 0 at death, f.java:8651),
        // independent of the player respawn timer stateTimerMs (f.java:8662-8670)
        this.bossDeathTimerMs += dtMs;
        // Boss explosion lasts 3500 ms, then the round ends (f.java:8672-8678, c.java:4623-4625)
        if (this.bossDeathTimerMs >= 3500) {
          this.boss.active = false;
          this.phase = 4;
          this.stateTimerMs = 0;
          return;
        }
      } else {
        if (this._moveToward(this.boss, dtMs)) {
          this.waypointIdx = (this.waypointIdx + 1) % (ARCADE_WAYPOINTS.length / 2);
          this.boss.txQ8 = ARCADE_WAYPOINTS[this.waypointIdx * 2] << 8;
          this.boss.tyQ8 = ARCADE_WAYPOINTS[this.waypointIdx * 2 + 1] << 8;
          this.boss.durMs = 1300;
        }
        if (this.score >= 3500) {
          this.boss.fireCdMs -= dtMs;
          if (this.boss.fireCdMs <= 0) {
            this.boss.fireCdMs = 1500;
            this._spawnBullet(this.boss.xQ8, this.boss.yQ8 + (14 << 8), 0, 1, -40 << 8);
            this._spawnBullet(this.boss.xQ8, this.boss.yQ8 + (14 << 8), 0, 1, 40 << 8);
          }
        }
      }
    }

    // Bullets update & collisions
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.xQ8 += Math.trunc(((dtMs << 8) / b.durMs) * b.vxQ8) >> 8;
      b.yQ8 += Math.trunc(((dtMs << 8) / b.durMs) * b.vyQ8) >> 8;
      const by = qRound(b.yQ8);
      if (by < -16 || by > H + 16) {
        if (b.fromPlayer) this.comboQ8 = 256; // f.java:8584-8586, c.java:1885-1886
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.fromPlayer) {
        let hitSomething = false;
        for (const e of this.enemies) {
          if (e.active && e.alive === 1 && this._hit(e, 11, 9, b, 4, 6)) {
            e.alive = 0;
            e.deathTimerMs = 280;
            // f.java:8621-8623, m.java:2-3
            this.score += 5 * qRound(this.comboQ8);
            this.comboQ8 = Math.min(1024, this.comboQ8 + 32);
            if (!this.powerup.active && this.powerupMs <= 0 && this.rng.nextRange(0, 7) === 0) {
              this.powerup = { active: true, xQ8: e.xQ8, yQ8: e.yQ8 };
            }
            gc.audio?.play(11, false);
            hitSomething = true;
            break;
          }
        }
        if (!hitSomething && this.boss.active && this.boss.alive === 1 && this.score >= 3500 && this._hit(this.boss, 24, 16, b, 4, 6)) {
          this.boss.hp--; // no score per boss hit; only +700 on kill (f.java:8647-8655)
          if (this.boss.hp <= 0) {
            this.boss.alive = 0;
            this.score += 700; // f.java:8654
            this.bossDeathTimerMs = 0; // r = 0 (f.java:8651)
            gc.audio?.play(7, false);
          }
          hitSomething = true;
        }
        if (hitSomething) {
          this.bullets.splice(i, 1);
        }
      } else if (!this.playerRespawning && this.invulnMs <= 0 && this._hit(this.player, 9, 9, b, 4, 5)) {
        this.bullets.splice(i, 1);
        this._hurtPlayer(gc);
      }
    }

    this.invulnMs = Math.max(0, this.invulnMs - dtMs);
    this.fireCooldownMs = Math.max(0, this.fireCooldownMs - dtMs);
  }

  _hurtPlayer(gc) {
    this.player.alive = 0;
    this.extraLives--; // cq-- immediately on hit (f.java:8597)
    if (this.extraLives < 0) {
      // Last life lost: go straight to game over (f.java:8604-8608)
      this.extraLives = 0;
      this.playerRespawning = false;
      this.phase = 4;
      this.stateTimerMs = 0;
      this.comboQ8 = 256;
      this.powerupMs = 0;
      gc.audio?.play(5, false);
      return;
    }
    this.playerRespawning = true;
    this.stateTimerMs = 0;
    this.comboQ8 = 256;
    this.powerupMs = 0;
    gc.audio?.play(12, false);
  }

  _confirmPauseAction(gc) {
    const id = ARCADE_PAUSE_IDS[this.pauseCursor] | 0;
    if (id !== 74) {
      this.paused = false;
      gc.audio?.play(10, false);
      return;
    }
    this.paused = false;
    gc.audio?.stopBgm?.();
    const grade = gradeFromScoreRatio(Math.min(10, Math.floor(this.score / 800)), 10);
    gc.finishMinigame({
      id: 1,
      subState: 21,
      score: this.score,
      maxScore: 9999,
      grade,
      won: false,
      rewardXp: 0,
      unlockAchievementId: -1,
      quickPlay: this.quickPlay,
    });
  }

  _confirmOver(gc) {
    if (this.retrySelected) {
      gc.audio?.play(11, false);
      this.isReplay = true;
      this._initRound();
      this.phase = 2;
      return;
    }
    gc.audio?.stopBgm?.();
    const grade = gradeFromScoreRatio(Math.min(10, Math.floor(this.score / 800)), 10);
    gc.finishMinigame({
      id: 1,
      subState: 21,
      score: this.score,
      maxScore: 9999,
      grade,
      won: this.score >= 2500,
      rewardXp: Math.min(150, Math.floor(this.score / 60)),
      unlockAchievementId: -1,
      quickPlay: this.quickPlay,
    });
  }

  render(ctx, gc) {
    const mg37 = gc.sprites?.mg37;
    const mg38 = gc.sprites?.mg38;
    const touch36 = gc.sprites?.touch36;
    const ui9 = gc.sprites?.ui9;
    const ui11 = gc.sprites?.ui11;
    const f2 = gc.sprites?.font2;
    const f3 = gc.sprites?.font3 || f2;
    const nowMs = gc.state.nowMs || 0;

    // Space backdrop (#100b31) + scrolling 2-layer starfield (c.java:2140-2146)
    ctx.fillStyle = "#100b31";
    ctx.fillRect(0, 0, W, H);
    for (const s of this.stars) {
      ctx.fillStyle = s.layer === 0 ? "#808080" : "#c0c0c0";
      const sz = s.layer === 0 ? 1 : 2;
      ctx.fillRect(qRound(s.xQ8), qRound(s.yQ8), sz, sz);
    }

    if (this.phase >= 2 && this.phase <= 4) {
      // Enemies (/7[38] anim 0..3 alive, 4..7 explosion)
      for (const e of this.enemies) {
        if (!e.active) continue;
        const ex = qRound(e.xQ8), ey = qRound(e.yQ8);
        const pal = e.colorIdx & 3;
        const anim = e.alive ? pal : pal + 4;
        const af = e.alive ? Math.floor(this.animMs / 150) % Math.max(1, mg38?.getAnimFrameCount?.(anim) || 2) : 0;
        drawAnim(mg38, ctx, anim, af, ex, ey, pal);
      }

      // Boss (/7[37] anim 1)
      if (this.boss.active) {
        const bx = qRound(this.boss.xQ8), by = qRound(this.boss.yQ8);
        if (this.boss.alive) {
          drawAnim(mg37, ctx, 1, Math.floor(this.animMs / 140) % Math.max(1, mg37?.getAnimFrameCount?.(1) || 2), bx, by, 0);
          if (this.score >= 3500 && this.boss.hp > 0) {
            ctx.fillStyle = "rgba(0,0,0,0.6)";
            ctx.fillRect(bx - 22, by - 22, 44, 5);
            ctx.fillStyle = "#ff4e8e";
            ctx.fillRect(bx - 21, by - 21, Math.round((42 * this.boss.hp) / 35), 3);
          }
        } else {
          drawAnim(mg37, ctx, [7, 1, 4][this.bossFlashStep % 3], 0, bx, by, 0);
        }
      }

      // Power-up (/7[37] anim 2)
      if (this.powerup.active) {
        drawAnim(mg37, ctx, 2, Math.floor(this.animMs / 120) % Math.max(1, mg37?.getAnimFrameCount?.(2) || 2), qRound(this.powerup.xQ8), qRound(this.powerup.yQ8));
      }

      // Bullets
      for (const b of this.bullets) {
        const bx = qRound(b.xQ8), by = qRound(b.yQ8);
        if (b.fromPlayer) drawAnim(mg37, ctx, 7, 0, bx, by);
        else drawAnim(mg38, ctx, 4, 0, bx, by, b.colorIdx & 3);
      }

      // Player ship (/7[37] anim 4/5/6)
      const vis = this.playerRespawning ? ((this.playerFlashStep & 1) !== 0) : (this.invulnMs <= 0 || (nowMs & 256) === 0);
      if (vis) {
        const anim = this.playerRespawning ? 7 : this.player.animId;
        drawAnim(mg37, ctx, anim, Math.floor(this.animMs / 120) % Math.max(1, mg37?.getAnimFrameCount?.(anim) || 2), qRound(this.player.xQ8), qRound(this.player.yQ8));
      }

      // Touch guides on playfield (f.java:12960-12987)
      if (this.phase === 3) {
        drawAnim(touch36, ctx, 21, gc.input.left ? 1 : 0, 0, 120);
        drawAnim(touch36, ctx, 22, gc.input.right ? 1 : 0, 400, 120);
        drawAnim(touch36, ctx, 23, gc.input.a ? 1 : 0, 25, 200);
      }
    }

    if (this.phase === 1) {
      drawWrapped(f2, ctx, safeStr(gc, 212, "LEFT / RIGHT TO MOVE"), 200, 80, 300, 4, 17);
      drawText(f2, ctx, safeStr(gc, 180, "HIGH SCHOOL SHOOTOUT"), 200, 118, 4, 3);
      drawText(f2, ctx, safeStr(gc, 213, "SPACE / A TO SHOOT"), 200, 134, 4, 3);
      if ((nowMs & 256) !== 0) {
        drawText(f2, ctx, safeStr(gc, 183, "PRESS A TO START"), 200, 165, 4, 3);
      }
    }

    if (this.paused) {
      // f.java:19289-19306 i==12: black fill + a[9] frame 215+(bj<<1); bj==0 list at y=125.
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);
      const bj = 0;
      drawFrame(ui9, ctx, 215 + (bj << 1), 200, 120);
      const n = ARCADE_PAUSE_IDS.length;
      const row = 33;
      let y = 125 - (n - 1) * (row >> 1);
      for (let i = 0; i < n; i++) {
        drawFrame(ui11, ctx, 8, 200, y);
        if (i === this.pauseCursor) drawFrame(ui11, ctx, 9, 200, y);
        const label = (safeStr(gc, ARCADE_PAUSE_IDS[i], "") || `M ${ARCADE_PAUSE_IDS[i]}`).toUpperCase();
        drawText(f2, ctx, label, 200, y, 6, 3);
        y += row;
      }
    } else if (this.phase === 4) {
      drawFrame(ui9, ctx, 19, 200, 120);
      drawText(f3, ctx, safeStr(gc, 40, "GAME OVER").toUpperCase(), 200, 53, 0, 3);
      drawWrapped(f2, ctx, safeStr(gc, 99, "PLAY AGAIN?"), 200, 82, 175, 0, 17);
      // f.java:224, 8708-8713, 13817: H = {6, 7} (YES / NO), not G = {34, 35} (ON / OFF)
      const yesTxt = safeStr(gc, 6, "YES").toUpperCase();
      const noTxt = safeStr(gc, 7, "NO").toUpperCase();
      drawText(f3, ctx, yesTxt, 142, 165, this.retrySelected ? 1 : 0, 3);
      drawText(f3, ctx, noTxt, 258, 165, !this.retrySelected ? 1 : 0, 3);
    }

    // HUD top & bottom (f.java:13821-13842; skipped when paused i == 12)
    if (!this.paused) {
      drawText(f2, ctx, safeStr(gc, 182, "SCORE"), 10, 5, 4, 20);
      const scoreTxt = String(this.score);
      for (let i = 0; i < scoreTxt.length; i++) {
        const d = scoreTxt.charCodeAt(i) - 48;
        drawFrame(ui9, ctx, d === 0 ? 92 : d + 82, 10 + i * 8, 20);
      }
      drawText(f2, ctx, safeStr(gc, 1708, "LIVES"), 390, 5, 4, 24);
      for (let i = 0; i < this.extraLives; i++) {
        if (!drawFrame(mg37, ctx, 11, 340 + i * 16, 26)) {
          ctx.fillStyle = "#ff4ea6";
          ctx.fillRect(340 + i * 16, 22, 8, 8);
        }
      }
      drawText(f2, ctx, `${safeStr(gc, 181, "MULTI: ")}x${qRound(this.comboQ8)}`, 10, 235, 4, 36);
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Basketball Challenge (F=22) — MinigameBasketball.cpp + f.java:7111, 8500
// ---------------------------------------------------------------------------
const BB_DEFAULT_SPOTS = [
  { x: 382, y: 315 },
  { x: 332, y: 295 },
  { x: 432, y: 295 },
  { x: 382, y: 268 },
  { x: 350, y: 255 },
];

export class BasketballMinigame {
  constructor() {
    this.quickPlay = false;
    this.phase = 0; // 0=PickSpot, 1=WalkToSpot, 2=Ready, 3=Sweep, 4=Flight, 5=PostShot, 6=DoneCard
    this.spots = [];
    this.activeSpot = 0;
    this.hoopEntity = null;
    this.hoopX = 382;
    this.hoopY = 230;
    this.shotClockMs = 0;
    this.facing = 1;
    this.powerCy = 0;
    this.sweepDir = 0;
    this.sweepStarted = false;
    this.powerMeter = 0;
    this.outcome = 0;
    this.score = 0;
    this.shotsTaken = 0;
    this.bounceIdx = 0;
    this.bounceTimerMs = 0;
    this.progressL = 0;
    this.postShotWaitMs = 0;
    this.confettiMs = 0;
    this.startTargetX = 0;
    this.startTargetY = 0;
    this.endTargetX = 0;
    this.endTargetY = 0;
    this.ballStartX = 0;
    this.ballStartY = 0;
    this.ballTargetX = 0;
    this.ballTargetY = 0;
    this.ballX = 0;
    this.ballY = 0;
    this.ballGroundY = 0;
    this.ballReleased = false;
    this.behindHoop = false;
    this.readyTimerMs = 0;
    this.hoopSwishMs = 0;
  }

  enter(gc, subState, opts = {}) {
    this.quickPlay = !!opts.quickPlay;
    this.phase = 0;
    this.score = 0;
    this.shotsTaken = 0;
    this.confettiMs = 0;
    this.hoopSwishMs = 0;
    this.powerCy = 0;
    this.sweepDir = 0;
    this.spots = [];
    this.hoopEntity = gc.world?.findById?.(10012) || null;

    // Gather exact map spot & hoop entities (type=24) in Gym (Q=3)
    const ents = gc.world?.entities || [];
    for (const e of ents) {
      if (e.type === 24) {
        if (e.c[0] === 0 && !this.hoopEntity) this.hoopEntity = e;
        if (e.c[0] === 1) {
          e.c[1] = 0;
          this.spots.push({ entity: e, x: e.xQ8 >> 8, y: e.yQ8 >> 8 });
        }
      }
    }
    if (this.spots.length === 0) {
      this.spots = BB_DEFAULT_SPOTS.map((p) => ({ entity: null, x: p.x, y: p.y }));
    }
    if (this.hoopEntity) {
      this.hoopX = this.hoopEntity.xQ8 >> 8;
      this.hoopY = (this.hoopEntity.yQ8 >> 8) - 24;
    }
    gc.audio?.play(2, true);
  }

  _beginNextSpot(gc) {
    const unused = this.spots.filter((s) => !s.entity || s.entity.c[1] === 0);
    const pick = unused[0] || this.spots[this.activeSpot % this.spots.length];
    if (pick.entity) pick.entity.c[1] = 1;
    this.activeSpot = (this.activeSpot + 1) % this.spots.length;
    const p = gc.world?.player;
    if (p && gc.world?.moveActorTo) {
      gc.world.moveActorTo(p.id, pick.x << 8, pick.y << 8);
    } else if (p) {
      p.xQ8 = pick.x << 8;
      p.yQ8 = pick.y << 8;
    }
    this.phase = 1;
  }

  _prepareThrow(gc) {
    const p = gc.world?.player;
    const px = p ? (p.xQ8 >> 8) : 382;
    const py = p ? (p.yQ8 >> 8) : 315;
    let nearestHoop = this.hoopEntity;
    let bestDist = 1e9;
    for (const e of gc.world?.entities || []) {
      if (e.type === 24 && e.c[0] === 0) {
        const d = Math.hypot((e.xQ8 >> 8) - px, (e.yQ8 >> 8) - py);
        if (d < bestDist) {
          bestDist = d;
          nearestHoop = e;
        }
      }
    }
    if (nearestHoop) {
      this.hoopEntity = nearestHoop;
      this.hoopX = nearestHoop.xQ8 >> 8;
      this.hoopY = (nearestHoop.yQ8 >> 8) - 24;
    }
    const deg = (Math.atan2(this.hoopY + 24 - py, this.hoopX - px) * 180 / Math.PI + 360) % 360;
    this.facing = deg > 45 && deg <= 135 ? 0 : (deg > 135 && deg <= 225 ? 3 : (deg > 225 && deg <= 315 ? 1 : 2));
    if (p) p.dir = this.facing;
    this.startTargetX = px + Math.trunc((this.hoopX - px) / 2);
    this.startTargetY = py + Math.trunc((this.hoopY + 24 - py) / 2);
    this.endTargetX = this.hoopX + Math.trunc((this.hoopX - px) / 2);
    this.endTargetY = this.hoopY + 24 + Math.trunc((this.hoopY + 24 - py) / 2);
    this.powerCy = 0;
    this.sweepDir = 0;
    this.sweepStarted = false;
    this.readyTimerMs = 0;
    this.shotClockMs = 8999;
    this.phase = 2;
  }

  _classify() {
    this.powerMeter = Math.trunc((110 * this.powerCy) / 1000);
    if (this.powerMeter < 70) {
      this.outcome = this.powerMeter > 60 ? 99 : 0;
    } else if (this.powerMeter <= 85) {
      this.outcome = 2; // Swish!
    } else if (this.powerMeter < 120 && (this.facing === 3 || this.facing === 2)) {
      this.outcome = this.powerMeter < 97 ? 97 : 98;
    } else {
      this.outcome = 1;
    }
    this.ballTargetX = this.outcome === 2
      ? this.hoopX
      : Math.trunc(this.startTargetX + ((this.endTargetX - this.startTargetX) * this.powerCy) / 1000);
    this.ballTargetY = this.outcome === 2
      ? this.hoopY + 24
      : Math.trunc(this.startTargetY + ((this.endTargetY - this.startTargetY) * this.powerCy) / 1000);
  }

  update(gc, dtMs) {
    const inp = gc.input;
    this.confettiMs = Math.max(0, this.confettiMs - dtMs);
    this.hoopSwishMs = Math.max(0, this.hoopSwishMs - dtMs);

    if (this.phase === 0) {
      this._beginNextSpot(gc);
      return;
    }

    if (this.phase === 1) {
      const p = gc.world?.player;
      const done = !p || !p.moving || Math.hypot((p.xQ8 >> 8) - (p.destXQ8 >> 8), (p.yQ8 >> 8) - (p.destYQ8 >> 8)) < 3;
      if (done) this._prepareThrow(gc);
      return;
    }

    if (this.phase === 2) {
      this.readyTimerMs += dtMs;
      if (this.readyTimerMs > 250 || inp.aP || inp.startP || inp.pointerJustDown) {
        this.phase = 3;
        this.powerCy = 0;
        this.sweepDir = 0;
        this.shotClockMs = 8999;
      }
      return;
    }

    if (this.phase === 3) {
      this.shotClockMs = Math.max(0, this.shotClockMs - dtMs);
      if (this.sweepDir === 0) {
        this.powerCy += dtMs;
        if (this.powerCy >= 1000) { this.powerCy = 1000; this.sweepDir = 1; }
      } else {
        this.powerCy -= dtMs;
        if (this.powerCy <= 0) { this.powerCy = 0; this.sweepDir = 0; }
      }
      this._classify();

      const shoot = inp.aP || inp.startP || (inp.pointerJustDown && inp.pointerX >= 310);
      if (shoot) {
        const p = gc.world?.player;
        this.ballStartX = p ? (p.xQ8 >> 8) : 382;
        this.ballStartY = p ? ((p.yQ8 >> 8) - 24) : 290;
        this.ballX = this.ballStartX;
        this.ballY = this.ballStartY;
        this.bounceIdx = 0;
        this.bounceTimerMs = 0;
        this.progressL = 0;
        this.behindHoop = false;
        this.ballReleased = true;
        this.phase = 4;
        gc.audio?.play(11, false);
      } else if (this.shotClockMs <= 0) {
        this.postShotWaitMs = 400;
        this.shotsTaken++;
        this.outcome = -1;
        this.phase = 5;
        gc.audio?.play(12, false);
      }
      return;
    }

    if (this.phase === 4) {
      const distTotal = 400 >> this.bounceIdx;
      const durMs = 2000 >> this.bounceIdx;
      this.bounceTimerMs += dtMs;
      this.progressL = Math.trunc((distTotal * this.bounceTimerMs) / durMs);
      let bx = Math.trunc(this.ballStartX + ((this.ballTargetX - this.ballStartX) * this.progressL) / distTotal);
      let by = Math.trunc(this.ballStartY + ((this.ballTargetY - this.ballStartY) * this.progressL) / distTotal);
      const r = 400 >> (this.bounceIdx + 1);
      this.ballGroundY = by;
      if (this.bounceIdx < 3) {
        by -= qRound(r * r - (r - this.progressL) * (r - this.progressL));
      }

      if (this.bounceIdx === 0) {
        if (this.progressL > 200) this.behindHoop = true;
        if (this.progressL > 345) {
          if (this.outcome === 2 && this.confettiMs <= 0) {
            this.confettiMs = 2300;
            this.hoopSwishMs = 600;
            this.score += 3;
            gc.audio?.play(7, false);
            this.ballStartX = bx;
            this.ballStartY = this.ballGroundY;
            this.ballTargetX = bx;
            this.ballTargetY = this.ballGroundY;
          }
        }
        if (this.progressL > 340 && this.outcome === 99) {
          this.ballStartX = this.ballTargetX - ((this.ballTargetX - this.ballStartX) >> 3);
          this.ballStartY = this.ballTargetY - ((this.ballTargetY - this.ballStartY) >> 3);
          this.ballTargetX = (this.ballTargetX + bx) >> 1;
          this.ballTargetY = (this.ballTargetY + by) >> 1;
          this.bounceTimerMs = durMs - this.bounceTimerMs + 20;
          this.outcome = 0;
        } else if (this.outcome === 98 && this.progressL > 340) {
          this.ballStartX = this.hoopX - (this.ballStartX - this.hoopX);
          this.ballTargetX = this.hoopX - (this.ballTargetX - this.hoopX);
          this.outcome = 1;
        }
      }

      this.ballX = bx;
      this.ballY = by;
      if (this.bounceTimerMs >= durMs) {
        if (this.bounceIdx < 4) {
          this.bounceIdx++;
          this.ballTargetX += (this.ballTargetX - this.ballStartX) >> 1;
          this.ballTargetY += (this.ballTargetY - this.ballStartY) >> 1;
          this.ballStartX = bx;
          this.ballStartY = by;
          this.progressL = 0;
          this.bounceTimerMs = 0;
        } else {
          this.ballReleased = false;
          this.shotsTaken++;
          this.postShotWaitMs = 200;
          this.phase = 5;
        }
      }
      return;
    }

    if (this.phase === 5) {
      this.postShotWaitMs -= dtMs;
      if (this.postShotWaitMs <= 0) {
        if (this.shotsTaken < 15) {
          if (this.shotsTaken % 3 === 0) this.phase = 0;
          else this._prepareThrow(gc);
        } else {
          this.phase = 6;
          gc.audio?.play(this.score >= 21 ? 7 : 5, false);
        }
      }
      return;
    }

    if (this.phase === 6) {
      if (inp.aP || inp.startP || inp.pointerJustDown) {
        gc.audio?.stopBgm?.();
        const grade = gradeFromScoreRatio(Math.min(45, this.score), 45);
        gc.finishMinigame({
          id: 2,
          subState: 22,
          score: this.score,
          maxScore: 45,
          grade,
          won: this.score >= 18,
          rewardXp: this.score * 3,
          unlockAchievementId: -1,
          quickPlay: this.quickPlay,
        });
      }
    }
  }

  render(ctx, gc) {
    const ui9 = gc.sprites?.ui9;
    const ui10 = gc.sprites?.ui10;
    const touch36 = gc.sprites?.touch36;
    const sbSpr = gc.world?.propSprites?.[8] || gc.sprites?.itemChapter?.(gc.state.chapterP);
    const f2 = gc.sprites?.font2;
    const nowMs = gc.state.nowMs || 0;
    const p = gc.world?.player;
    if (gc.world?.questArrow) gc.world.questArrow.hidden = true;
    if (p && gc.world?.camera && gc.tilemap) {
      gc.world.camera.activeZoneIdx = -1;
      gc.world.camera.fallbackZoneIdx = -1;
      gc.world.camera.overrideZoneIdx = -1;
      const focusX = (p.xQ8 + ((this.hoopX | 0) << 8)) >> 1;
      const focusY = (p.yQ8 + (((this.hoopY + 24) | 0) << 8)) >> 1;
      gc.world.camera.snapTo(focusX, focusY, false, gc.tilemap.pixelW, gc.tilemap.pixelH, []);
    }
    gc.world?.updateAllScreenPos?.();
    const camX = gc.world?.camera?.camX ?? gc.world?.camX ?? 0;
    const camY = gc.world?.camera?.camY ?? gc.world?.camY ?? 0;

    // 1. Live Gym room + entities behind everything
    gc.world?.render?.(ctx, gc);

    // 2. Aiming parabola dots (f.java:13125-13170 ak()) during Sweep
    if (this.phase === 3) {
      const sx0 = p ? (p.xQ8 >> 8) - camX : 200;
      const sy0 = p ? (p.yQ8 >> 8) - 24 - camY : 160;
      const tx0 = this.ballTargetX - camX;
      const ty0 = this.ballTargetY - camY;
      for (let d = 70, idx = 0; d < 400; d += 10, idx++) {
        const dx = Math.trunc(sx0 + ((tx0 - sx0) * d) / 400);
        let dy = Math.trunc(sy0 + ((ty0 - sy0) * d) / 400);
        dy -= qRound(200 * 200 - (200 - d) * (200 - d));
        const g = Math.min(255, Math.floor((idx < 16 ? idx : 33 - idx) * 16));
        ctx.fillStyle = `rgb(255,${g},80)`;
        ctx.beginPath();
        ctx.arc(dx, dy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Ball in flight (ui10[1])
    if (this.phase === 4 && this.ballReleased) {
      const bsx = this.ballX - camX;
      const bsy = this.ballY - camY;
      const gsY = this.ballGroundY - camY;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(bsx, gsY, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!drawFrame(ui10, ctx, 1, bsx, bsy)) {
        ctx.fillStyle = "#e86a17";
        ctx.beginPath();
        ctx.arc(bsx, bsy, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Power meter (f.java:13187-13196 am())
    if (this.phase >= 2 && this.phase <= 5) {
      const sliderX = 255 - Math.trunc((110 * this.powerCy) / 1000);
      drawFrame(ui9, ctx, 133, 200, 200);
      drawFrame(ui9, ctx, 134, sliderX, 200);
    }

    // 5. Scoreboard & digits (f.java:7208-7274 c.a[8] frame 17)
    drawFrame(sbSpr, ctx, 17, 360, 80);
    const s10 = Math.floor(this.score / 10);
    const s1 = this.score % 10;
    drawFrame(ui9, ctx, s10 === 0 ? 92 : s10 + 82, 370, 84);
    drawFrame(ui9, ctx, s1 === 0 ? 92 : s1 + 82, 378, 84);

    const k10 = Math.floor(this.shotsTaken / 10);
    const k1 = this.shotsTaken % 10;
    if (k10 > 0) drawFrame(ui9, ctx, k10 + 82, 331, 84);
    drawFrame(ui9, ctx, k1 === 0 ? 92 : k1 + 82, 335, 84);
    drawFrame(ui9, ctx, 169, 342, 84);
    drawFrame(ui9, ctx, 83, 347, 84);
    drawFrame(ui9, ctx, 87, 352, 84);

    const sec = Math.floor(this.shotClockMs / 1000);
    drawFrame(ui9, ctx, 92, 346, 62);
    drawFrame(ui9, ctx, 93, 354, 63);
    drawFrame(ui9, ctx, Math.floor(sec / 10) === 0 ? 92 : Math.floor(sec / 10) + 82, 359, 62);
    drawFrame(ui9, ctx, (sec % 10) === 0 ? 92 : (sec % 10) + 82, 367, 62);

    drawFrame(touch36, ctx, (nowMs & 256) !== 0 ? 35 : 36, 360, 145);
    drawAnim(touch36, ctx, 24, gc.input.a ? 1 : 0, 360, 160);

    // 6. Final card
    if (this.phase === 6) {
      drawFrame(ui9, ctx, 22, 200, 120);
      const txt = `${safeStr(gc, 185, "FINAL SCORE:")} ${this.score} ${safeStr(gc, 186, "OF")} 45`;
      drawText(f2, ctx, txt, 200, 127, 0, 17);
      drawFrame(touch36, ctx, (nowMs & 256) !== 0 ? 37 : 38, 285, 190);
    }
  }
}

export class MinigamesA {
  constructor() {
    this.quiz = new QuizMinigame();
    this.arcade = new ArcadeMinigame();
    this.basketball = new BasketballMinigame();
    this.active = null;
  }

  start(gc, subState, opts = {}) {
    if (subState === 20 || subState === 26) this.active = this.quiz;
    else if (subState === 21) this.active = this.arcade;
    else if (subState === 22) this.active = this.basketball;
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
