// Foreign Language classroom quizzes (currently "Lớp Tiếng Trung" — Toà Ngoại Ngữ, 2F)
// for High School Hook Ups Web.
//
// Uses the game's native visual language throughout:
// - Teacher introduction uses the standard NPC DialogUi sprite frame (ui9 DIALOG_BOX_ANIMS,
//   teacher portrait, nameplate, and blinking touch36 continue arrow) over the live classroom.
// - The quiz, answer feedback, and final report card reuse the native History/Math
//   QuizMinigame visual kit (mg34 chalkboard/desk/pencil/grade stamp, ui9 frame 151, radio
//   bubbles 10/11, check/cross stamps 152/153, tick 76, touch36 highlight 43, and expressive
//   player portrait).
// - Pure ASCII labels use native bitmap fonts (font2/font3), while Hanzi, Pinyin, and
//   Vietnamese copy render via crisp Canvas 2D text inside each sprite's safe bounds.
// - Progress stays in gc.save.chineseProgress (bestScore, stars, plays) via SaveManager.

const W = 400;
const H = 240;

// Exact f.java:161 dialog box animation IDs (side 0 = NPC, boxState 2 = open idle).
const NPC_DIALOG_OPEN_ANIM = 1;
const QUIZ_TIME_LIMIT_MS = 60000;
const FEEDBACK_DURATION_MS = 1000;

export const CHINESE_QUESTIONS = [
  {
    hanzi: "你好",
    pinyin: "nǐ hǎo",
    prompt: "Từ này nghĩa là gì?",
    options: ["Tạm biệt", "Xin chào", "Cảm ơn", "Vâng ạ"],
    correct: 1,
  },
  {
    hanzi: "谢谢",
    pinyin: "xiè xie",
    prompt: "Từ này nghĩa là gì?",
    options: ["Xin chào", "Tạm biệt", "Cảm ơn", "Xin lỗi"],
    correct: 2,
  },
  {
    hanzi: "朋友",
    pinyin: "péng you",
    prompt: "Từ này nghĩa là gì?",
    options: ["Học sinh", "Bạn bè", "Trường học", "Quyển sách"],
    correct: 1,
  },
  {
    hanzi: "学生",
    pinyin: "xué shēng",
    prompt: "Từ này nghĩa là gì?",
    options: ["Giáo viên", "Bạn bè", "Lớp học", "Học sinh"],
    correct: 3,
  },
  {
    hanzi: "中国",
    pinyin: "Zhōng guó",
    prompt: "Từ này nghĩa là gì?",
    options: ["Việt Nam", "Nhật Bản", "Trung Quốc", "Nước Mỹ"],
    correct: 2,
  },
];

// Extensible registry so future foreign-language classes share this exact native UI.
export const LANGUAGE_COURSES = {
  chinese: {
    id: "chinese",
    titleAscii: "CHINESE QUIZ",
    toastPrefix: "Chinese Quiz",
    teacherName: "Cô Lan:",
    teacherPortraitId: 3,
    saveKey: "chineseProgress",
    xpPerCorrect: 20,
    introPages: [
      {
        kind: "lines",
        lines: [
          "Chào mừng em đến với lớp Tiếng Trung (Tầng 2)!",
          "Cô là giáo viên phụ trách câu lạc bộ Ngoại ngữ.",
          "Cùng ôn nhanh 5 từ cơ bản rồi làm bài kiểm tra nhé!",
        ],
      },
      {
        kind: "vocab",
        items: [
          "你好 (nǐ hǎo): Xin chào",
          "谢谢 (xiè xie): Cảm ơn",
          "朋友 (péng you): Bạn bè",
          "学生 (xué shēng): Học sinh",
          "中国 (Zhōng guó): Trung Quốc",
        ],
      },
      {
        kind: "lines",
        lines: [
          "Bài kiểm tra gồm 5 câu trắc nghiệm trên bảng lớp.",
          "Dùng phím ↑/↓ hoặc chạm chọn đáp án, Enter trả lời, X thoát.",
          "Trả lời đúng càng nhiều, hạng càng cao và nhận thêm XP!",
        ],
      },
    ],
    questions: CHINESE_QUESTIONS,
  },
};

const UNICODE_FONT_FAMILY = "system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans CJK SC', 'Segoe UI', sans-serif";

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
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

function getAnimLen(spr, anim) {
  if (!spr || typeof spr.getAnimFrameCount !== "function") return 1;
  return Math.max(1, spr.getAnimFrameCount(anim) | 0);
}

function drawBitmapText(font, ctx, text, x, y, pal = 0, anchor = 3) {
  const txt = String(text ?? "");
  if (font && typeof font.drawString === "function") {
    try {
      font.drawString(ctx, txt, x, y, pal, anchor);
      return true;
    } catch {}
  }
  ctx.save();
  ctx.fillStyle = pal === 1 ? "#ffd84f" : "#ffffff";
  ctx.font = `bold 11px ${UNICODE_FONT_FAMILY}`;
  ctx.textAlign = (anchor & 1) ? "center" : ((anchor & 8) ? "right" : "left");
  ctx.textBaseline = (anchor & 2) ? "middle" : ((anchor & 32) ? "bottom" : "top");
  ctx.fillText(txt, x, y);
  ctx.restore();
  return false;
}

function drawShadowText(ctx, text, x, y, {
  font,
  fill = "#ffffff",
  shadow = "rgba(8, 16, 12, 0.85)",
  align = "left",
  baseline = "middle",
  dx = 1,
  dy = 1,
} = {}) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (shadow) {
    ctx.fillStyle = shadow;
    ctx.fillText(text, Math.round(x) + dx, Math.round(y) + dy);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}

function gradeFromScoreRatio(num, den) {
  const safeDen = Math.max(1, den | 0);
  const scaled = Math.trunc((num / safeDen) * 100 * 256);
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

function calcStars(score, total) {
  return score >= total ? 3 : score >= total - 1 ? 2 : score >= 2 ? 1 : 0;
}

export function defaultChineseProgress() {
  return { bestScore: 0, stars: 0, plays: 0 };
}

export class ForeignLanguageQuiz {
  constructor(course = LANGUAGE_COURSES.chinese) {
    this.course = course || LANGUAGE_COURSES.chinese;
    this.active = false;
    this.phase = "intro"; // intro | quiz | feedback | done
    this.introPage = 0;
    this.questions = [];
    this.qIndex = 0;
    this.selected = 0;
    this.score = 0;
    this.lastCorrect = false;
    this.feedbackMs = 0;
    this.elapsedMs = 0;
    this.boxAnimTimer = 0;
    this.boxAFrame = 0;
    this.pencilAnim = 0;
    this.pencilAFrame = 0;
    this.pencilFrameMs = 0;
    this.optionRects = [];
    this.earnedXp = 0;
    this._gc = null;
  }

  isActive() { return this.active; }

  getProgress(gc) {
    const key = this.course.saveKey || "chineseProgress";
    const p = gc?.save?.[key];
    if (p && typeof p === "object") {
      return {
        bestScore: p.bestScore | 0,
        stars: p.stars | 0,
        plays: p.plays | 0,
      };
    }
    return defaultChineseProgress();
  }

  currentQuestion() {
    return this.phase === "quiz" || this.phase === "feedback"
      ? this.questions[this.qIndex] || null
      : null;
  }

  getCorrectIndex() {
    const q = this.currentQuestion();
    return q ? q.correct : -1;
  }

  start(gc, courseOverride = null) {
    if (this.active || !gc) return false;
    if (courseOverride) this.course = courseOverride;
    this._gc = gc;
    this.active = true;
    this.phase = "intro";
    this.introPage = 0;
    this.qIndex = 0;
    this.selected = 0;
    this.score = 0;
    this.lastCorrect = false;
    this.feedbackMs = 0;
    this.elapsedMs = 0;
    this.boxAnimTimer = 0;
    this.boxAFrame = 0;
    this.pencilAnim = 0;
    this.pencilAFrame = 0;
    this.pencilFrameMs = 0;
    this.earnedXp = 0;
    const sourceQuestions = this.course.questions || CHINESE_QUESTIONS;
    if (!Array.isArray(sourceQuestions) || sourceQuestions.length === 0) {
      this.active = false;
      this._gc = null;
      return false;
    }
    this.questions = sourceQuestions.map((q) => {
      const order = shuffle(q.options.map((_, i) => i));
      return {
        hanzi: q.hanzi,
        pinyin: q.pinyin,
        prompt: q.prompt,
        options: order.map((i) => q.options[i]),
        correct: order.indexOf(q.correct),
      };
    });
    gc.setSubState?.(1);
    const bgmId = gc.world?.getRoomBgmTrack?.();
    if (bgmId >= 0) gc.audio?.play?.(bgmId, true);
    gc.audio?.play?.(11, false);
    return true;
  }

  close() {
    this.active = false;
    this.phase = "intro";
    this.introPage = 0;
    this.qIndex = 0;
    this.optionRects = [];
    this._gc?.setSubState?.(0);
    this._gc = null;
  }

  _previewEarnedXp(gc) {
    const prev = this.getProgress(gc);
    const perQ = this.course.xpPerCorrect ?? 20;
    return Math.max(0, this.score * perQ - (prev.bestScore || 0) * perQ);
  }

  _finish(gc) {
    const total = this.questions.length || (this.course.questions || CHINESE_QUESTIONS).length;
    const prev = this.getProgress(gc);
    const stars = calcStars(this.score, total);
    const grade = gradeLabelFromId(gradeFromScoreRatio(this.score, total));
    // XP only awards gains above previous bestScore so players cannot farm infinitely.
    this.earnedXp = this._previewEarnedXp(gc);
    if (this.earnedXp > 0) gc.world?.reputation?.addXp?.(this.earnedXp);
    const key = this.course.saveKey || "chineseProgress";
    if (!gc.save[key] || typeof gc.save[key] !== "object") {
      gc.save[key] = defaultChineseProgress();
    }
    gc.save[key].bestScore = Math.max(prev.bestScore, this.score);
    gc.save[key].stars = Math.max(prev.stars, stars);
    gc.save[key].plays = (prev.plays || 0) + 1;
    gc.audio?.play?.(this.score >= 3 ? 9 : 12, false);
    gc.saveGame?.(true);
    const prefix = this.course.toastPrefix || "Chinese Quiz";
    gc.showToast?.(
      `${prefix}: ${this.score}/${total} (${grade})` +
        (this.earnedXp > 0 ? `\n+${this.earnedXp} XP` : "\nBest score kept"),
      3200,
    );
    this.close();
  }

  _answer(gc) {
    const q = this.currentQuestion();
    if (!q) return;
    this.lastCorrect = this.selected === q.correct;
    if (this.lastCorrect) this.score++;
    this.pencilAnim = 1;
    this.pencilAFrame = 0;
    this.pencilFrameMs = 0;
    this.phase = "feedback";
    this.feedbackMs = FEEDBACK_DURATION_MS;
    gc.audio?.play?.(this.lastCorrect ? 11 : 12, false);
  }

  _nextAfterFeedback() {
    if (this.qIndex + 1 >= this.questions.length) {
      this.phase = "done";
    } else {
      this.qIndex++;
      this.selected = 0;
      this.pencilAnim = 0;
      this.pencilAFrame = 0;
      this.pencilFrameMs = 0;
      this.phase = "quiz";
    }
  }

  _tickSprites(gc, dtMs) {
    if (this.phase === "intro") {
      const ui9 = gc?.sprites?.ui9;
      this.boxAnimTimer += dtMs;
      if (this.boxAnimTimer >= 66) {
        this.boxAnimTimer %= 66;
        this.boxAFrame = (this.boxAFrame + 1) % getAnimLen(ui9, NPC_DIALOG_OPEN_ANIM);
      }
      return;
    }
    const mg34 = gc?.sprites?.mg34;
    if (mg34) {
      this.pencilFrameMs += dtMs;
      const len = getAnimLen(mg34, this.pencilAnim);
      const dur = (mg34.getAnimFrameDurationMs ? mg34.getAnimFrameDurationMs(this.pencilAnim, this.pencilAFrame) : 120) || 120;
      if (this.pencilFrameMs >= dur) {
        this.pencilFrameMs -= dur;
        this.pencilAFrame++;
        if (this.pencilAFrame >= len) {
          this.pencilAFrame = 0;
          if (this.pencilAnim === 1) this.pencilAnim = 0;
        }
      }
    }
  }

  update(gc, dtMs) {
    if (!this.active) return;
    this._tickSprites(gc, dtMs);
    const inp = gc?.input || {};
    const confirm = !!(inp.aP || inp.startP);
    const px = inp.pointerX ?? -1;
    const py = inp.pointerY ?? -1;

    if (this.phase === "feedback") {
      this.elapsedMs = Math.min(QUIZ_TIME_LIMIT_MS, this.elapsedMs + dtMs);
      if (this.elapsedMs >= QUIZ_TIME_LIMIT_MS) {
        this.phase = "done";
        return;
      }
      this.feedbackMs -= dtMs;
      if (this.feedbackMs <= 0) this._nextAfterFeedback();
      return;
    }

    if (inp.bP) {
      this.close();
      return;
    }

    if (this.phase === "intro") {
      const pages = this.course.introPages || [];
      if (confirm || inp.pointerJustDown) {
        if (this.introPage + 1 < pages.length) {
          this.introPage++;
          gc.audio?.play?.(10, false);
        } else {
          this.phase = "quiz";
          this.qIndex = 0;
          this.selected = 0;
          this.elapsedMs = 0;
          gc.audio?.play?.(10, false);
        }
      }
      return;
    }

    if (this.phase === "quiz") {
      this.elapsedMs = Math.min(QUIZ_TIME_LIMIT_MS, this.elapsedMs + dtMs);
      if (this.elapsedMs >= QUIZ_TIME_LIMIT_MS) {
        this.phase = "done";
        return;
      }
      const q = this.currentQuestion();
      if (!q) return;
      if (inp.upP) {
        this.selected = (this.selected + q.options.length - 1) % q.options.length;
        gc.audio?.play?.(10, false);
      }
      if (inp.downP) {
        this.selected = (this.selected + 1) % q.options.length;
        gc.audio?.play?.(10, false);
      }
      if (inp.pointerJustDown) {
        for (let i = 0; i < this.optionRects.length; i++) {
          const r = this.optionRects[i];
          if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
            this.selected = i;
            this._answer(gc);
            return;
          }
        }
      }
      if (confirm) this._answer(gc);
      return;
    }

    if (this.phase === "done") {
      if (confirm || inp.pointerJustDown) this._finish(gc);
    }
  }

  _resolveTeacherPortrait() {
    // Use the course's curated native portrait (portrait #3 matches Cô Lan's brunette sprite;
    // the NPC's fallback overworld portraitIdx 8 is the bald principal).
    return { portraitId: this.course.teacherPortraitId ?? 3, mmRaw: null };
  }

  _drawTeacherPortrait(ctx, gc, expr = 0) {
    if (!gc?.sprites?.portrait) return;
    const { portraitId, mmRaw } = this._resolveTeacherPortrait();
    const pSpr = gc.sprites.portrait(portraitId);
    if (!pSpr) return;
    const flip = portraitId === 7 ? 1 : 0; // NPC on right faces left (DialogUi parity)
    let mm = mmRaw;
    if (mm !== null && pSpr.mmSlots && !pSpr.mmSlots[mm]) mm = null;
    const spr = pSpr.sprite || pSpr;
    const bounds = spr?.getFrameBounds ? spr.getFrameBounds(Math.max(0, expr | 0), 0, null) : null;
    const barTop = 158;
    const py = bounds ? barTop - bounds.maxY : barTop;
    drawFrame(pSpr, ctx, Math.max(0, expr | 0), W, py, 0, flip, mm);
  }

  _drawPlayerPortrait(ctx, gc, expr) {
    const g = gc?.state?.playerGender || 0;
    const port = gc?.sprites?.portrait?.(g === 0 ? 7 : 0);
    if (!port) return;
    const mm = port.mmSlots && port.mmSlots[1] ? 1 : null;
    drawFrame(port, ctx, expr, 0, 204, 0, g === 0 ? 0 : 1, mm);
  }

  _renderIntroDialog(ctx, gc) {
    const ui9 = gc?.sprites?.ui9;
    const touch36 = gc?.sprites?.touch36;
    const font2 = gc?.sprites?.font2;
    const nowMs = gc?.state?.nowMs ?? 0;
    const pages = this.course.introPages || [];
    const page = pages[this.introPage] || { kind: "lines", lines: [] };

    // Native /7[21] NPC dialog bar (exact DialogUi.drawDialog anchor 200, 130).
    if (!drawAnim(ui9, ctx, NPC_DIALOG_OPEN_ANIM, this.boxAFrame, 200, 130, 0, 0)) {
      ctx.fillStyle = "rgba(32,24,64,0.92)";
      ctx.fillRect(4, 158, 392, 76);
      ctx.strokeStyle = "#ffffff";
      ctx.strokeRect(4.5, 158.5, 391, 75);
    }

    // Teacher portrait resting on top of the right edge of the dialog bar.
    const expr = this.introPage === 1 ? 1 : 0;
    this._drawTeacherPortrait(ctx, gc, expr);

    // Speaker nameplate (left tab opposite the right-side NPC portrait, y=153).
    drawShadowText(ctx, this.course.teacherName || "Cô Lan:", 10, 153, {
      font: `bold 11px ${UNICODE_FONT_FAMILY}`,
      fill: "#ffffff",
      shadow: "rgba(12, 22, 46, 0.9)",
      align: "left",
      baseline: "middle",
    });

    // Body text clipped strictly to DialogUi safe interior (8, 166, 368, 58).
    ctx.save();
    ctx.beginPath();
    ctx.rect(8, 166, 368, 58);
    ctx.clip();

    if (page.kind === "vocab") {
      const items = page.items || [];
      const colX = [12, 198];
      for (let i = 0; i < items.length; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        drawShadowText(ctx, items[i], colX[col], 175 + row * 18, {
          font: `bold 10.5px ${UNICODE_FONT_FAMILY}`,
          fill: "#182238",
          shadow: null,
          align: "left",
          baseline: "middle",
        });
      }
    } else {
      const lines = page.lines || [];
      for (let i = 0; i < lines.length; i++) {
        drawShadowText(ctx, lines[i], 12, 175 + i * 17, {
          font: `600 10.5px ${UNICODE_FONT_FAMILY}`,
          fill: "#182238",
          shadow: null,
          align: "left",
          baseline: "middle",
        });
      }
    }
    ctx.restore();

    // Page counter + native blinking touch36 advance arrow at (380, 215).
    drawBitmapText(font2, ctx, `${this.introPage + 1}/${Math.max(1, pages.length)}`, 364, 216, 0, 10);
    drawFrame(touch36, ctx, (nowMs & 256) !== 0 ? 37 : 38, 380, 215, 0, 0);
  }

  _renderQuizBackdrop(ctx, gc) {
    const mg34 = gc?.sprites?.mg34;
    const ui9 = gc?.sprites?.ui9;
    const f3 = gc?.sprites?.font3 || gc?.sprites?.font2;

    // Exact QuizMinigame desk & chalkboard sprite stack (f.java:6832-6845).
    ctx.fillStyle = "#19261f";
    ctx.fillRect(0, 0, W, H);
    drawFrame(mg34, ctx, 12, 0, 0);
    drawFrame(mg34, ctx, 13, 0, 0);
    drawFrame(mg34, ctx, 14, 0, 0);
    drawFrame(ui9, ctx, 151, 200, 140);
    drawFrame(mg34, ctx, 10, 98, 21);

    const remMs = Math.max(0, Math.floor((QUIZ_TIME_LIMIT_MS - this.elapsedMs) / 1000)) * 1000;
    const mins = Math.floor(remMs / 60000);
    const secs = Math.floor((remMs - mins * 60000) / 1000);
    drawBitmapText(f3, ctx, `${mins}:${secs < 10 ? "0" : ""}${secs}`, 106, 22, remMs <= 10000 ? 1 : 0, 3);
    drawBitmapText(f3, ctx, this.course.titleAscii || "QUIZ", 296, 31, 0, 10);
  }

  _renderQuizAndFeedback(ctx, gc) {
    const mg34 = gc?.sprites?.mg34;
    const ui9 = gc?.sprites?.ui9;
    const touch36 = gc?.sprites?.touch36;
    const f3 = gc?.sprites?.font3 || gc?.sprites?.font2;
    const q = this.currentQuestion();
    if (!q) return;

    this._renderQuizBackdrop(ctx, gc);

    const total = this.questions.length || 1;
    const isFeedback = this.phase === "feedback";

    // Question counter in native History Quiz slot (126, 62).
    drawBitmapText(f3, ctx, `${this.qIndex + 1}/${total}`, 126, 62, 0, 10);

    // Question prompt centered in the upper white lined notebook zone (y = 48..108).
    drawShadowText(ctx, q.hanzi, 218, 63, {
      font: `bold 24px ${UNICODE_FONT_FAMILY}`,
      fill: "#12203a",
      shadow: null,
      align: "center",
      baseline: "middle",
    });
    drawShadowText(ctx, q.pinyin, 218, 84, {
      font: `bold 11.5px ${UNICODE_FONT_FAMILY}`,
      fill: "#9c3214",
      shadow: null,
      align: "center",
      baseline: "middle",
    });
    drawShadowText(ctx, q.prompt, 218, 99, {
      font: `600 10.5px ${UNICODE_FONT_FAMILY}`,
      fill: "#2d3b52",
      shadow: null,
      align: "center",
      baseline: "middle",
    });

    // 4 Answer choices matching exact QuizMinigame vertical rhythm (y = 123, 147, 171, 195).
    for (let i = 0; i < q.options.length; i++) {
      const cy = 123 + i * 24;
      const isSelected = i === this.selected;
      const isCorrect = i === q.correct;

      // Full-row clickable hitbox safely inside the notebook sheet and well above desk footer.
      this.optionRects.push({ x: 144, y: cy - 11, w: 156, h: 22 });

      if (!isFeedback && isSelected) {
        drawFrame(touch36, ctx, 43, 224, cy);
      }
      drawFrame(ui9, ctx, isSelected ? 10 : 11, 162, cy);

      let fill = "#18243a";
      if (isFeedback && isCorrect) fill = "#0a6b2b";
      else if (isFeedback && isSelected && !isCorrect) fill = "#b81d1d";
      else if (isSelected) fill = "#081833";

      drawShadowText(ctx, q.options[i], 174, cy, {
        font: `bold 11.5px ${UNICODE_FONT_FAMILY}`,
        fill,
        shadow: null,
        align: "left",
        baseline: "middle",
      });

      if (isFeedback && isCorrect) {
        drawFrame(ui9, ctx, 76, 162, cy);
      }
    }

    if (!isFeedback) {
      // Native animated QuizMinigame pencil aligned with the active choice row.
      drawAnim(mg34, ctx, this.pencilAnim, this.pencilAFrame, 162, 123 + this.selected * 24);
      drawShadowText(ctx, "↑↓ Chọn • Enter Trả lời • X Thoát", 200, 226, {
        font: `600 10px ${UNICODE_FONT_FAMILY}`,
        fill: "#f7eed6",
        shadow: "rgba(24, 14, 6, 0.9)",
        align: "center",
        baseline: "middle",
      });
    } else {
      // Native QuizMinigame grading feedback: expressive player portrait + stamp.
      this._drawPlayerPortrait(ctx, gc, this.lastCorrect ? 5 : 2);
      drawFrame(ui9, ctx, this.lastCorrect ? 152 : 153, 132, 75);
      const msg = this.lastCorrect
        ? `Chính xác! (${this.score}/${total})`
        : `Đáp án đúng: ${q.options[q.correct]}`;
      drawShadowText(ctx, msg, 226, 226, {
        font: `bold 11px ${UNICODE_FONT_FAMILY}`,
        fill: this.lastCorrect ? "#a4ffb8" : "#ffb0a6",
        shadow: "rgba(24, 14, 6, 0.95)",
        align: "center",
        baseline: "middle",
      });
    }
  }

  _renderReportCard(ctx, gc) {
    const mg34 = gc?.sprites?.mg34;
    const f3 = gc?.sprites?.font3 || gc?.sprites?.font2;
    const nowMs = gc?.state?.nowMs ?? 0;

    this._renderQuizBackdrop(ctx, gc);

    const total = this.questions.length || (this.course.questions || CHINESE_QUESTIONS).length;
    const progress = this.getProgress(gc);
    const best = Math.max(progress.bestScore, this.score);
    const stars = calcStars(this.score, total);
    const gradeId = gradeFromScoreRatio(this.score, total);
    const gradeLabel = gradeLabelFromId(gradeId);
    const expr = [5, 1, 0, 2, 2, 3][gradeId] ?? 3;
    const previewXp = this._previewEarnedXp(gc);

    // Exact QuizMinigame Report Card layout (minigames_a.js:651-677).
    drawBitmapText(f3, ctx, "CORRECT", 138, 62, 0, 6);
    drawBitmapText(f3, ctx, `${this.score}/${total}`, 295, 62, 0, 10);

    drawBitmapText(f3, ctx, "GRADE", 138, 94, 0, 6);
    drawFrame(mg34, ctx, 5, 275, 94);
    drawBitmapText(f3, ctx, gradeLabel, 275, 94, 0, 3);

    drawBitmapText(f3, ctx, "BEST", 138, 126, 0, 6);
    drawBitmapText(f3, ctx, `${best}/${total}`, 295, 126, 0, 10);

    drawBitmapText(f3, ctx, "STARS", 138, 158, 0, 6);
    drawShadowText(ctx, "★".repeat(stars) + "☆".repeat(3 - stars), 295, 158, {
      font: `bold 16px ${UNICODE_FONT_FAMILY}`,
      fill: "#f5b800",
      shadow: "rgba(68, 42, 0, 0.85)",
      align: "right",
      baseline: "middle",
    });

    drawBitmapText(f3, ctx, "BONUS XP", 138, 190, 0, 6);
    drawBitmapText(f3, ctx, previewXp > 0 ? `+${previewXp}` : "0", 295, 190, previewXp > 0 ? 1 : 0, 10);

    this._drawPlayerPortrait(ctx, gc, expr);

    if ((nowMs & 256) !== 0) {
      drawBitmapText(f3, ctx, "CONTINUE", 200, 224, 0, 3);
    }
  }

  render(ctx, gc) {
    if (!this.active) return;
    this.optionRects = [];
    ctx.save();
    if (this.phase === "intro") {
      this._renderIntroDialog(ctx, gc);
    } else if (this.phase === "quiz" || this.phase === "feedback") {
      this._renderQuizAndFeedback(ctx, gc);
    } else if (this.phase === "done") {
      this._renderReportCard(ctx, gc);
    }
    ctx.restore();
  }
}

export class ChineseClass extends ForeignLanguageQuiz {
  constructor() {
    super(LANGUAGE_COURSES.chinese);
  }
}
