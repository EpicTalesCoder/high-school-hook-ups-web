// Chinese classroom lesson ("Lớp Tiếng Trung" — Toà Ngoại Ngữ, 2F) for High School Hook Ups Web.
//
// Custom feature event, styled after the game's classroom rhythm (meet the teacher,
// short intro, quiz, XP reward). Pure ASCII is NOT required here: this module draws
// with the canvas 2D text API so Vietnamese diacritics and Hanzi render correctly at
// the native 400x240 resolution. Gameplay state (best score / stars / plays) lives in
// gc.save.chineseProgress and is persisted by the normal SaveManager path.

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

const INTRO_PAGES = [
  [
    "Chào mừng em đến với lớp Tiếng Trung",
    "trên tầng 2 của Toà Ngoại Ngữ!",
    "",
    "Cô là giáo viên phụ trách câu lạc bộ",
    "ngoại ngữ. Học tiếng Trung không khó —",
    "chúng ta bắt đầu từ những từ đầu tiên nhé.",
  ],
  [
    "你好  nǐ hǎo      — Xin chào",
    "谢谢  xiè xie     — Cảm ơn",
    "朋友  péng you    — Bạn bè",
    "学生  xué shēng   — Học sinh",
    "中国  Zhōng guó   — Trung Quốc",
  ],
  [
    "Cách chơi:",
    "• Phím ↑ / ↓ để chọn đáp án",
    "• Phím Enter (A) để trả lời",
    "• Phím X (B) để rời lớp học",
    "",
    "Trả lời đúng càng nhiều,",
    "em nhận càng nhiều XP nhé!",
  ],
];

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const rawLine of String(text).split("\n")) {
    const words = rawLine.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(""); continue; }
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = line + " " + words[i];
      if (ctx.measureText(test).width > maxW) { out.push(line); line = words[i]; }
      else line = test;
    }
    out.push(line);
  }
  return out;
}

export function defaultChineseProgress() {
  return { bestScore: 0, stars: 0, plays: 0 };
}

export class ChineseClass {
  constructor() {
    this.active = false;
    this.phase = "intro"; // intro | quiz | feedback | done
    this.introPage = 0;
    this.questions = [];
    this.qIndex = 0;
    this.selected = 0;
    this.score = 0;
    this.lastCorrect = false;
    this.feedbackMs = 0;
    this.optionRects = [];
    this.earnedXp = 0;
    this._gc = null;
  }

  isActive() { return this.active; }

  getProgress(gc) {
    const p = gc?.save?.chineseProgress;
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

  start(gc) {
    if (this.active || !gc) return false;
    this._gc = gc;
    this.active = true;
    this.phase = "intro";
    this.introPage = 0;
    this.qIndex = 0;
    this.selected = 0;
    this.score = 0;
    this.lastCorrect = false;
    this.feedbackMs = 0;
    this.earnedXp = 0;
    this.questions = CHINESE_QUESTIONS.map((q) => {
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

  _finish(gc) {
    const total = this.questions.length || CHINESE_QUESTIONS.length;
    const prev = this.getProgress(gc);
    const stars = this.score >= total ? 3 : this.score >= total - 1 ? 2 : this.score >= 2 ? 1 : 0;
    // XP chỉ thưởng phần vượt kỷ lục trước đó để người chơi không farm vô hạn.
    const rawXp = this.score * 20;
    const prevBestXp = (prev.bestScore || 0) * 20;
    this.earnedXp = Math.max(0, rawXp - prevBestXp);
    if (this.earnedXp > 0) gc.world?.reputation?.addXp?.(this.earnedXp);
    if (!gc.save.chineseProgress || typeof gc.save.chineseProgress !== "object") {
      gc.save.chineseProgress = defaultChineseProgress();
    }
    gc.save.chineseProgress.bestScore = Math.max(prev.bestScore, this.score);
    gc.save.chineseProgress.stars = Math.max(prev.stars, stars);
    gc.save.chineseProgress.plays = (prev.plays || 0) + 1;
    gc.audio?.play?.(this.score >= 3 ? 9 : 12, false);
    gc.saveGame?.(true);
    gc.showToast?.(
      `Tiếng Trung: ${this.score}/${total} câu — ${"★".repeat(stars)}${"☆".repeat(3 - stars)}` +
        (this.earnedXp > 0 ? `\n+${this.earnedXp} XP` : "\n(Kỷ lục cũ vẫn cao hơn!)"),
      3200,
    );
    this.close();
  }

  _answer(gc) {
    const q = this.currentQuestion();
    if (!q) return;
    this.lastCorrect = this.selected === q.correct;
    if (this.lastCorrect) this.score++;
    this.phase = "feedback";
    this.feedbackMs = 1000;
    gc.audio?.play?.(this.lastCorrect ? 11 : 12, false);
  }

  _nextAfterFeedback() {
    if (this.qIndex + 1 >= this.questions.length) {
      this.phase = "done";
    } else {
      this.qIndex++;
      this.selected = 0;
      this.phase = "quiz";
    }
  }

  update(gc, dtMs) {
    if (!this.active) return;
    const inp = gc?.input || {};
    const confirm = !!inp.aP;
    const px = inp.pointerX ?? -1;
    const py = inp.pointerY ?? -1;

    if (this.phase === "feedback") {
      this.feedbackMs -= dtMs;
      if (this.feedbackMs <= 0) this._nextAfterFeedback();
      return;
    }

    if (inp.bP) { this.close(); return; }

    if (this.phase === "intro") {
      const tapped = !!inp.pointerJustDown;
      if (confirm || tapped) {
        if (this.introPage + 1 < INTRO_PAGES.length) {
          this.introPage++;
          gc.audio?.play?.(10, false);
        } else {
          this.phase = "quiz";
          this.qIndex = 0;
          this.selected = 0;
          gc.audio?.play?.(10, false);
        }
      }
      return;
    }

    if (this.phase === "quiz") {
      const q = this.currentQuestion();
      if (!q) return;
      if (inp.upP) { this.selected = (this.selected + q.options.length - 1) % q.options.length; gc.audio?.play?.(10, false); }
      if (inp.downP) { this.selected = (this.selected + 1) % q.options.length; gc.audio?.play?.(10, false); }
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

  render(ctx, gc) {
    if (!this.active) return;
    this.optionRects = [];
    const progress = this.getProgress(gc);
    ctx.save();

    // Dim the world behind the lesson panel.
    ctx.fillStyle = "rgba(10,12,28,0.72)";
    ctx.fillRect(0, 0, 400, 240);

    const x = 24, y = 26, w = 352, h = 188;
    ctx.fillStyle = "#1c2340";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#e8c15a";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

    // Header band
    ctx.fillStyle = "#b03a2e";
    ctx.fillRect(x + 2, y + 2, w - 4, 34);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("LOP TIENG TRUNG — TOA NGOAI NGU 2F", x + 12, y + 20);
    ctx.font = "bold 17px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("中文课", x + w - 12, y + 20);
    ctx.textAlign = "left";

    if (this.phase === "intro") {
      const lines = INTRO_PAGES[this.introPage] || [];
      ctx.font = "13px sans-serif";
      ctx.fillStyle = "#f2ecd8";
      lines.forEach((line, i) => ctx.fillText(line, x + 18, y + 58 + i * 19));
      ctx.font = "11px sans-serif";
      ctx.fillStyle = "#9fb4d8";
      const hint = this.introPage + 1 < INTRO_PAGES.length
        ? "Enter / chạm: trang tiếp theo"
        : "Enter / chạm: bắt đầu bài kiểm tra";
      ctx.fillText(hint, x + 18, y + h - 14);
      ctx.textAlign = "right";
      ctx.fillText(`${this.introPage + 1}/${INTRO_PAGES.length}`, x + w - 18, y + h - 14);
      ctx.textAlign = "left";
    } else if (this.phase === "quiz" || this.phase === "feedback") {
      const q = this.currentQuestion();
      if (q) {
        // Progress dots
        for (let i = 0; i < this.questions.length; i++) {
          ctx.beginPath();
          ctx.arc(x + w - 16 - i * 16, y + 50, 5, 0, Math.PI * 2);
          ctx.fillStyle = i < this.score ? "#e8c15a" : i === this.qIndex ? "#ffffff" : "#4a5878";
          ctx.fill();
        }
        ctx.font = "bold 34px sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.fillText(q.hanzi, x + w / 2, y + 72);
        ctx.font = "13px sans-serif";
        ctx.fillStyle = "#e8c15a";
        ctx.fillText(q.pinyin, x + w / 2, y + 98);
        ctx.fillStyle = "#f2ecd8";
        ctx.fillText(q.prompt, x + w / 2, y + 116);
        ctx.textAlign = "left";

        q.options.forEach((opt, i) => {
          const ox = x + 56, oy = y + 128 + i * 15, ow = w - 112, oh = 13;
          this.optionRects.push({ x: ox, y: oy, w: ow, h: oh });
          const isSel = i === this.selected;
          const isCorrectOpt = q.correct === i;
          if (this.phase === "feedback" && isCorrectOpt) ctx.fillStyle = "#2e7d46";
          else if (this.phase === "feedback" && isSel && !isCorrectOpt) ctx.fillStyle = "#a33b3b";
          else if (isSel) ctx.fillStyle = "#3b4a78";
          else ctx.fillStyle = "#232c4e";
          ctx.fillRect(ox, oy, ow, oh);
          ctx.font = "12px sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText((isSel ? "▶ " : "  ") + opt, ox + 8, oy + 8);
        });

        if (this.phase === "feedback") {
          ctx.font = "bold 13px sans-serif";
          ctx.fillStyle = this.lastCorrect ? "#8be09a" : "#ff9a8a";
          ctx.textAlign = "center";
          const msg = this.lastCorrect
            ? `Đúng rồi! (${this.score}/${this.questions.length})`
            : `Chưa đúng — đáp án: ${q.options[q.correct]}`;
          ctx.fillText(msg, x + w / 2, y + h - 12);
          ctx.textAlign = "left";
        }
      }
    } else if (this.phase === "done") {
      const total = this.questions.length || CHINESE_QUESTIONS.length;
      const stars = this.score >= total ? 3 : this.score >= total - 1 ? 2 : this.score >= 2 ? 1 : 0;
      ctx.textAlign = "center";
      ctx.font = "bold 16px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("KẾT QUẢ BÀI HỌC", x + w / 2, y + 62);
      ctx.font = "34px sans-serif";
      ctx.fillStyle = "#e8c15a";
      ctx.fillText("★".repeat(stars) + "☆".repeat(3 - stars), x + w / 2, y + 94);
      ctx.font = "14px sans-serif";
      ctx.fillStyle = "#f2ecd8";
      ctx.fillText(`Đúng ${this.score}/${total} câu`, x + w / 2, y + 124);
      const best = Math.max(progress.bestScore, this.score);
      ctx.fillText(`Kỷ lục: ${best}/${total} câu`, x + w / 2, y + 146);
      ctx.font = "11px sans-serif";
      ctx.fillStyle = "#9fb4d8";
      ctx.fillText("Enter / chạm để về lớp học", x + w / 2, y + h - 14);
      ctx.textAlign = "left";
    }

    // Footer hint (quiz)
    if (this.phase === "quiz") {
      ctx.font = "10px sans-serif";
      ctx.fillStyle = "#9fb4d8";
      ctx.fillText("↑↓ chọn • Enter trả lời • X rời lớp", x + 18, y + h - 10);
    }

    ctx.restore();
  }
}
