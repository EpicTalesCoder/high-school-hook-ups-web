// All 7 faithful High School Hook Ups minigames ported from f.java / audit_core_states.md §4.2
// Rendered directly on the 400x240 native canvas with keyboard + mouse/touch support.

export const MINIGAME_META = [
  { id: 0, name: "MATH QUIZ",      sub: "10 Problems / 60s" },
  { id: 1, name: "HOOK UPS SPACE", sub: "Arcade Shooter" },
  { id: 2, name: "BASKETBALL",     sub: "15 Shots / Swish 70-85" },
  { id: 3, name: "DANCE",          sub: "8-Way Pad / 30s" },
  { id: 4, name: "WATER BALLOON",  sub: "2 Lanes / 16 Targets" },
  { id: 5, name: "QUEENS CHESS",   sub: "6x6 Puzzle / 60s" },
  { id: 6, name: "HISTORY QUIZ",   sub: "10 Trivia / 60s" },
];

const W = 400;
const H = 240;

function stripRich(str) {
  if (!str) return "";
  return String(str)
    .replace(/\\\^/g, "")
    .replace(/\\_/g, "")
    .replace(/\\[0-9]/g, "")
    .replace(/\\n/g, " ")
    .replace(/_\[[^\]]*\]/g, "")
    .replace(/\{([^|{}]+)\|([^|{}]+)\}/g, "$1")
    .trim();
}

function wrapText(ctx, text, maxW) {
  const words = stripRich(text).split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}

function quizGrade(correct) {
  const g = Math.floor(((correct << 8) / 10) * 100);
  if (g > 22784) return "A+";
  if (g > 20224) return "A";
  if (g > 17664) return "B";
  if (g > 15104) return "C";
  if (g > 12544) return "D";
  return "F";
}

function getStr(strings, id, fallback = "") {
  if (!strings) return fallback;
  const v = strings[String(id)] ?? strings[id];
  return v !== undefined ? String(v) : fallback;
}

function makeMathQuestion() {
  const ops = ["+", "-", "*", "/"];
  const opIdx = Math.floor(Math.random() * 4);
  let a = 0;
  let b = 0;
  let ans = 0;
  if (opIdx === 0) {
    a = 1 + Math.floor(Math.random() * 98);
    b = 1 + Math.floor(Math.random() * 99);
    ans = a + b;
  } else if (opIdx === 1) {
    a = 2 + Math.floor(Math.random() * 98);
    b = 1 + Math.floor(Math.random() * (a - 1));
    ans = a - b;
  } else if (opIdx === 2) {
    a = 2 + Math.floor(Math.random() * 11);
    b = 2 + Math.floor(Math.random() * 11);
    ans = a * b;
  } else {
    b = 2 + Math.floor(Math.random() * 11);
    ans = 2 + Math.floor(Math.random() * 12);
    a = b * ans;
  }
  const choices = [ans];
  while (choices.length < 4) {
    const d = Math.floor(ans / 10) * 10 + 1 + Math.floor(Math.random() * 9);
    const cand = d !== ans ? d : ans + choices.length * 2;
    if (!choices.includes(cand)) choices.push(cand);
  }
  shuffle(choices);
  return {
    prompt: `${a} ${ops[opIdx]} ${b} = ?`,
    answer: String(ans),
    choices: choices.map(String),
  };
}

function makeHistoryQuestions(strings) {
  const qs = [];
  for (let i = 0; i < 10; i++) {
    const base = 1295 + i * 5;
    const prompt = stripRich(getStr(strings, base, `History question ${i + 1}`));
    const ans = stripRich(getStr(strings, base + 1, "1900"));
    const choices = [
      ans,
      stripRich(getStr(strings, base + 2, "1910")),
      stripRich(getStr(strings, base + 3, "1920")),
      stripRich(getStr(strings, base + 4, "1930")),
    ];
    shuffle(choices);
    qs.push({ prompt, answer: ans, choices });
  }
  return shuffle(qs);
}

class QuizGame {
  constructor(id, strings, audio) {
    this.id = id;
    this.isHistory = id === 6;
    this.audio = audio;
    this.questions = this.isHistory
      ? makeHistoryQuestions(strings)
      : Array.from({ length: 10 }, makeMathQuestion);
    this.selected = new Array(10).fill(-1);
    this.cur = 0;
    this.cursor = 0;
    this.elapsedMs = 0;
    this.phase = "play"; // play | done
    this.correct = 0;
    this.grade = "F";
    this.totalScore = 0;
    this.audio.playTrack(4, true);
  }

  finish() {
    this.phase = "done";
    this.correct = 0;
    for (let i = 0; i < 10; i++) {
      const pick = this.selected[i];
      if (pick >= 0 && this.questions[i].choices[pick] === this.questions[i].answer) {
        this.correct++;
      }
    }
    this.grade = quizGrade(this.correct);
    const secsLeft = Math.max(0, 60 - Math.floor(this.elapsedMs / 1000));
    this.totalScore = this.correct * 1000 + Math.floor(((secsLeft * 1000) / 10) * 10 * this.correct / 100);
    this.audio.playTrack(this.correct >= 8 ? 7 : 5, false);
  }

  update(dtMs, input) {
    if (this.phase === "done") {
      if (input.aPressed || input.bPressed) {
        return { done: true, score: this.totalScore, grade: this.grade, won: this.correct >= 6 };
      }
      return null;
    }
    this.elapsedMs += dtMs;
    if (this.elapsedMs >= 60000) {
      this.finish();
      return null;
    }
    if (input.upPressed) { this.cursor = (this.cursor + 3) % 4; this.audio.playTrack(10, false); }
    if (input.downPressed) { this.cursor = (this.cursor + 1) % 4; this.audio.playTrack(10, false); }
    if (input.leftPressed && this.cur > 0) { this.cur--; this.audio.playTrack(10, false); }
    if (input.rightPressed && this.cur < 9) { this.cur++; this.audio.playTrack(10, false); }
    if (input.aPressed) {
      this.selected[this.cur] = this.cursor;
      this.audio.playTrack(11, false);
      if (this.cur < 9) {
        this.cur++;
        this.cursor = this.selected[this.cur] >= 0 ? this.selected[this.cur] : 0;
      } else {
        this.finish();
      }
    }
    if (input.bPressed) {
      return { done: true, score: 0, grade: "—", won: false, cancelled: true };
    }
    return null;
  }

  onClick(x, y) {
    if (this.phase === "done") {
      return { done: true, score: this.totalScore, grade: this.grade, won: this.correct >= 6 };
    }
    // Choice boxes
    for (let i = 0; i < 4; i++) {
      const bx = 24;
      const by = 92 + i * 31;
      if (x >= bx && x <= bx + 352 && y >= by && y <= by + 26) {
        this.cursor = i;
        this.selected[this.cur] = i;
        this.audio.playTrack(11, false);
        if (this.cur < 9) {
          this.cur++;
        } else {
          this.finish();
        }
        return null;
      }
    }
    // Prev/Next/Submit footer
    if (y >= 216 && y <= 236) {
      if (x >= 16 && x <= 84 && this.cur > 0) this.cur--;
      else if (x >= 96 && x <= 164 && this.cur < 9) this.cur++;
      else if (x >= 304 && x <= 384) this.finish();
    }
    return null;
  }

  render(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, this.isHistory ? "#2c1e4a" : "#152b4f");
    grad.addColorStop(1, "#121024");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, W, 26);
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#ffd152";
    ctx.fillText(this.isHistory ? "HISTORY QUIZ" : "MATH QUIZ", 12, 17);
    const secs = Math.max(0, 60 - Math.floor(this.elapsedMs / 1000));
    ctx.fillStyle = secs <= 10 ? "#ff5c7c" : "#ffffff";
    ctx.fillText(`Q ${this.cur + 1}/10`, 178, 17);
    ctx.fillText(`TIME: ${secs}s`, 322, 17);

    if (this.phase === "done") {
      roundRect(ctx, 56, 46, 288, 152, 10, "#241f46", "#ffd152");
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd152";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(`GRADE: ${this.grade}`, 200, 88);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 13px monospace";
      ctx.fillText(`CORRECT: ${this.correct} / 10`, 200, 120);
      ctx.fillStyle = "#57d8ff";
      ctx.fillText(`SCORE: ${this.totalScore}`, 200, 144);
      ctx.fillStyle = "#ff8dc7";
      ctx.font = "11px monospace";
      ctx.fillText("PRESS A OR CLICK TO RETURN", 200, 176);
      ctx.textAlign = "left";
      return;
    }

    const q = this.questions[this.cur];
    roundRect(ctx, 16, 34, 368, 50, 8, "rgba(255,255,255,0.08)", "#6258a8");
    ctx.fillStyle = "#ffffff";
    ctx.font = this.isHistory ? "bold 11px sans-serif" : "bold 18px monospace";
    const lines = wrapText(ctx, q.prompt, 346);
    lines.slice(0, 3).forEach((ln, idx) => {
      ctx.fillText(ln, 28, (this.isHistory ? 52 : 64) + idx * 14);
    });

    for (let i = 0; i < 4; i++) {
      const y = 92 + i * 31;
      const isCur = i === this.cursor;
      const isPicked = this.selected[this.cur] === i;
      roundRect(
        ctx, 24, y, 352, 26, 6,
        isCur ? "#f04da3" : (isPicked ? "#3e367a" : "#1e1a3a"),
        isCur ? "#ffd152" : "#564c94"
      );
      ctx.fillStyle = isCur ? "#fff" : "#e8e2ff";
      ctx.font = "bold 12px monospace";
      ctx.fillText(`${String.fromCharCode(65 + i)}) ${q.choices[i]}`, 36, y + 17);
    }

    roundRect(ctx, 16, 217, 68, 18, 4, "#282252", "#6258a8");
    roundRect(ctx, 96, 217, 68, 18, 4, "#282252", "#6258a8");
    roundRect(ctx, 304, 217, 80, 18, 4, "#4e285c", "#f04da3");
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#fff";
    ctx.fillText("< PREV", 28, 229);
    ctx.fillText("NEXT >", 108, 229);
    ctx.fillText("SUBMIT", 324, 229);
  }
}

class ArcadeGame {
  constructor(audio) {
    this.audio = audio;
    this.px = 200;
    this.lives = 2;
    this.invulnMs = 4000;
    this.fireCd = 0;
    this.score = 0;
    this.comboQ8 = 256; // 1.0x..4.0x
    this.bullets = [];
    this.eBullets = [];
    this.enemies = [];
    this.boss = null;
    this.powerup = null;
    this.waveDir = 1;
    this.waveTimer = 0;
    this.phase = "play";
    this.stars = Array.from({ length: 28 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 1 + Math.random() * 2,
    }));
    this.spawnWave();
    this.audio.playTrack(4, true);
  }

  spawnWave() {
    this.enemies = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 7; c++) {
        this.enemies.push({ x: 86 + c * 38, y: 38 + r * 24, alive: true, row: r });
      }
    }
  }

  update(dtMs, input) {
    if (this.phase === "done") {
      if (input.aPressed || input.bPressed) {
        return { done: true, score: this.score, grade: this.score >= 3500 ? "A+" : "B", won: this.score >= 500 };
      }
      return null;
    }
    if (input.bPressed) return { done: true, score: this.score, grade: "—", won: false, cancelled: true };

    const dt = dtMs / 1000;
    for (const s of this.stars) {
      s.y += s.s * 30 * dt;
      if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
    }

    if (this.invulnMs > 0) this.invulnMs -= dtMs;
    if (this.fireCd > 0) this.fireCd -= dtMs;

    const speed = 220;
    if (input.left) this.px = Math.max(16, this.px - speed * dt);
    if (input.right) this.px = Math.min(384, this.px + speed * dt);
    if ((input.aHeld || input.aPressed) && this.fireCd <= 0) {
      this.bullets.push({ x: this.px, y: 196 });
      this.fireCd = 340;
      this.audio.playTrack(11, false);
    }

    // Move wave
    this.waveTimer += dtMs;
    const alive = this.enemies.filter((e) => e.alive);
    if (alive.length > 0) {
      let edgeHit = false;
      for (const e of alive) {
        e.x += this.waveDir * 44 * dt;
        if (e.x < 24 || e.x > 376) edgeHit = true;
      }
      if (edgeHit) {
        this.waveDir = -this.waveDir;
        for (const e of alive) e.y = Math.min(165, e.y + 8);
      }
      if (this.waveTimer > 950) {
        this.waveTimer = 0;
        const shooter = alive[Math.floor(Math.random() * alive.length)];
        this.eBullets.push({ x: shooter.x, y: shooter.y + 8 });
      }
    } else if (!this.boss && this.score >= 3500) {
      this.boss = { x: 200, y: 54, hp: 30, dir: 1, cd: 600 };
    } else if (!this.boss) {
      this.spawnWave();
    }

    if (this.boss) {
      this.boss.x += this.boss.dir * 82 * dt;
      if (this.boss.x < 48 || this.boss.x > 352) this.boss.dir = -this.boss.dir;
      this.boss.cd -= dtMs;
      if (this.boss.cd <= 0) {
        this.boss.cd = 650;
        this.eBullets.push({ x: this.boss.x - 16, y: this.boss.y + 18 });
        this.eBullets.push({ x: this.boss.x + 16, y: this.boss.y + 18 });
      }
    }

    if (this.powerup) {
      this.powerup.y += 75 * dt;
      if (Math.abs(this.powerup.x - this.px) < 22 && Math.abs(this.powerup.y - 208) < 22) {
        this.score += 400;
        this.powerup = null;
        this.audio.playTrack(9, false);
      } else if (this.powerup.y > H + 16) {
        this.powerup = null;
      }
    }

    for (const b of this.bullets) b.y -= 280 * dt;
    this.bullets = this.bullets.filter((b) => {
      if (b.y < -10) {
        this.comboQ8 = 256;
        return false;
      }
      if (this.boss && Math.abs(b.x - this.boss.x) < 32 && Math.abs(b.y - this.boss.y) < 22) {
        this.boss.hp--;
        if (!this.powerup && this.boss.hp === 15) this.powerup = { x: this.boss.x, y: this.boss.y };
        if (this.boss.hp <= 0) {
          this.score += 700;
          this.boss = null;
          this.phase = "done";
          this.audio.playTrack(7, false);
        }
        return false;
      }
      for (const e of this.enemies) {
        if (e.alive && Math.abs(b.x - e.x) < 15 && Math.abs(b.y - e.y) < 11) {
          e.alive = false;
          this.score += 5 * Math.round(this.comboQ8 / 256) * 10;
          this.comboQ8 = Math.min(1024, this.comboQ8 + 32);
          return false;
        }
      }
      return true;
    });

    for (const eb of this.eBullets) eb.y += 125 * dt;
    this.eBullets = this.eBullets.filter((eb) => {
      if (eb.y > H + 10) return false;
      if (this.invulnMs <= 0 && Math.abs(eb.x - this.px) < 14 && Math.abs(eb.y - 208) < 14) {
        this.lives--;
        this.comboQ8 = 256;
        this.invulnMs = 2200;
        this.audio.playTrack(12, false);
        if (this.lives < 0) {
          this.phase = "done";
          this.audio.playTrack(5, false);
        }
        return false;
      }
      return true;
    });
    return null;
  }

  onClick(x, y) {
    if (this.phase === "done") return { done: true, score: this.score, grade: this.score >= 3500 ? "A+" : "B", won: this.score >= 500 };
    this.px = Math.max(16, Math.min(384, x));
    if (this.fireCd <= 0) {
      this.bullets.push({ x: this.px, y: 196 });
      this.fireCd = 260;
      this.audio.playTrack(11, false);
    }
    return null;
  }

  render(ctx) {
    ctx.fillStyle = "#08061a";
    ctx.fillRect(0, 0, W, H);
    for (const s of this.stars) {
      ctx.fillStyle = s.s > 2 ? "#ffd152" : "#7885cc";
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }

    // Enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = ["#ff5c9f", "#7e5cff", "#4be2ff"][e.row];
      ctx.fillRect(e.x - 11, e.y - 7, 22, 14);
      ctx.fillStyle = "#08061a";
      ctx.fillRect(e.x - 6, e.y - 2, 4, 4);
      ctx.fillRect(e.x + 2, e.y - 2, 4, 4);
    }

    if (this.boss) {
      roundRect(ctx, this.boss.x - 32, this.boss.y - 20, 64, 40, 8, "#ff3c78", "#ffd152");
      ctx.fillStyle = "#220";
      ctx.fillRect(this.boss.x - 28, this.boss.y - 28, 56, 5);
      ctx.fillStyle = "#4dff88";
      ctx.fillRect(this.boss.x - 28, this.boss.y - 28, (56 * this.boss.hp) / 30, 5);
    }

    if (this.powerup) {
      roundRect(ctx, this.powerup.x - 9, this.powerup.y - 9, 18, 18, 5, "#ffd152", "#fff");
      ctx.fillStyle = "#111";
      ctx.font = "bold 10px monospace";
      ctx.fillText("+", this.powerup.x - 3, this.powerup.y + 4);
    }

    // Bullets
    ctx.fillStyle = "#57d8ff";
    for (const b of this.bullets) ctx.fillRect(b.x - 2, b.y - 6, 4, 10);
    ctx.fillStyle = "#ff8552";
    for (const eb of this.eBullets) ctx.fillRect(eb.x - 2, eb.y - 4, 4, 8);

    // Player ship
    if (this.invulnMs <= 0 || Math.floor(this.invulnMs / 90) % 2 === 0) {
      ctx.fillStyle = "#ffd152";
      ctx.beginPath();
      ctx.moveTo(this.px, 194);
      ctx.lineTo(this.px - 14, 218);
      ctx.lineTo(this.px + 14, 218);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f04da3";
      ctx.fillRect(this.px - 4, 206, 8, 8);
    }

    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 0, W, 20);
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#ffd152";
    ctx.fillText(`SCORE ${this.score}`, 10, 14);
    ctx.fillStyle = "#57d8ff";
    ctx.fillText(`x${(this.comboQ8 / 256).toFixed(2)}`, 166, 14);
    ctx.fillStyle = "#ff68a8";
    ctx.fillText(`LIVES ${Math.max(0, this.lives)}`, 326, 14);

    if (this.phase === "done") {
      roundRect(ctx, 84, 76, 232, 86, 10, "rgba(24,18,48,0.94)", "#ffd152");
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd152";
      ctx.font = "bold 16px monospace";
      ctx.fillText(this.lives < 0 ? "GAME OVER" : "BOSS DEFEATED!", 200, 108);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px monospace";
      ctx.fillText(`SCORE: ${this.score}`, 200, 130);
      ctx.fillStyle = "#ff8dc7";
      ctx.font = "10px monospace";
      ctx.fillText("PRESS A / CLICK TO RETURN", 200, 150);
      ctx.textAlign = "left";
    }
  }
}

class BasketballGame {
  constructor(audio) {
    this.audio = audio;
    this.shots = 0;
    this.score = 0;
    this.clockMs = 8999;
    this.cy = 0;
    this.dir = 1;
    this.phase = "aim"; // aim | flight | done
    this.ball = { x: 200, y: 196, t: 0, dur: 800, sx: 200, sy: 196, tx: 200, ty: 66, outcome: "swish" };
    this.msg = "";
    this.msgTimer = 0;
    this.spots = [200, 120, 280, 90, 310];
    this.audio.playTrack(4, true);
  }

  shoot() {
    const meter = Math.floor((110 * this.cy) / 1000);
    let outcome = "long";
    if (meter < 60) outcome = "short";
    else if (meter < 70) outcome = "rim";
    else if (meter <= 85) outcome = "swish";
    else if (meter < 105) outcome = "board";
    const sx = this.spots[Math.floor(this.shots / 3) % this.spots.length];
    this.ball = {
      x: sx, y: 190, sx, sy: 190,
      tx: outcome === "swish" ? 200 : (outcome === "short" ? sx : 200 + (outcome === "rim" ? -16 : 22)),
      ty: outcome === "swish" ? 68 : 74,
      t: 0, dur: 700, outcome, meter,
    };
    this.phase = "flight";
    this.audio.playTrack(11, false);
  }

  update(dtMs, input) {
    if (this.phase === "done") {
      if (input.aPressed || input.bPressed) {
        return { done: true, score: this.score, grade: this.score >= 30 ? "A+" : (this.score >= 18 ? "B" : "C"), won: this.score >= 15 };
      }
      return null;
    }
    if (input.bPressed) return { done: true, score: this.score, grade: "—", won: false, cancelled: true };
    if (this.msgTimer > 0) this.msgTimer -= dtMs;

    if (this.phase === "aim") {
      this.clockMs -= dtMs;
      this.cy += this.dir * dtMs * 0.9;
      if (this.cy >= 1000) { this.cy = 1000; this.dir = -1; }
      if (this.cy <= 0) { this.cy = 0; this.dir = 1; }
      if (input.aPressed || this.clockMs <= 0) this.shoot();
    } else if (this.phase === "flight") {
      this.ball.t += dtMs;
      if (this.ball.t >= this.ball.dur) {
        this.shots++;
        if (this.ball.outcome === "swish") {
          this.score += 3;
          this.msg = "SWISH! +3";
          this.audio.playTrack(7, false);
        } else if (this.ball.outcome === "rim") {
          this.msg = "RIM BOUNCE";
          this.audio.playTrack(12, false);
        } else {
          this.msg = "MISS";
          this.audio.playTrack(12, false);
        }
        this.msgTimer = 900;
        if (this.shots >= 15) {
          this.phase = "done";
        } else {
          this.phase = "aim";
          this.clockMs = 8999;
          this.cy = 0;
          this.dir = 1;
        }
      }
    }
    return null;
  }

  onClick() {
    if (this.phase === "done") return { done: true, score: this.score, grade: this.score >= 30 ? "A+" : "B", won: this.score >= 15 };
    if (this.phase === "aim") this.shoot();
    return null;
  }

  render(ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#3a251a");
    grad.addColorStop(0.5, "#6b4228");
    grad.addColorStop(1, "#c88d52");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Backboard & hoop
    roundRect(ctx, 160, 26, 80, 48, 4, "#fff", "#222");
    roundRect(ctx, 182, 46, 36, 22, 2, null, "#e83030");
    ctx.fillStyle = "#ff5522";
    ctx.fillRect(178, 66, 44, 5);
    ctx.strokeStyle = "#f2f2f2";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(182 + i * 9, 71);
      ctx.lineTo(186 + i * 7, 94);
      ctx.stroke();
    }

    // Shooter spot
    const sx = this.spots[Math.floor(Math.min(this.shots, 14) / 3) % this.spots.length];
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(sx, 206, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f04da3";
    ctx.fillRect(sx - 10, 174, 20, 30);
    ctx.fillStyle = "#ffe0c2";
    ctx.beginPath();
    ctx.arc(sx, 165, 9, 0, Math.PI * 2);
    ctx.fill();

    // Ball
    let bx = sx;
    let by = 186;
    if (this.phase === "flight") {
      const p = Math.min(1, this.ball.t / this.ball.dur);
      bx = this.ball.sx + (this.ball.tx - this.ball.sx) * p;
      by = this.ball.sy + (this.ball.ty - this.ball.sy) * p - Math.sin(p * Math.PI) * 90;
    }
    ctx.fillStyle = "#ff7a20";
    ctx.beginPath();
    ctx.arc(bx, by, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#331800";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Right power meter (cy 0..1000 -> meter 0..110; swish 70..85)
    roundRect(ctx, 358, 34, 22, 166, 6, "#18142e", "#fff");
    const swTop = 34 + 166 * (1 - 85 / 110);
    const swH = 166 * ((85 - 70) / 110);
    ctx.fillStyle = "#3ee87b";
    ctx.fillRect(360, swTop, 18, swH);
    const meter = Math.floor((110 * this.cy) / 1000);
    const my = 34 + 166 * (1 - Math.min(110, meter) / 110);
    ctx.fillStyle = "#ffd152";
    ctx.fillRect(354, my - 3, 30, 6);

    // HUD
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, W, 22);
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#ffd152";
    ctx.fillText(`SCORE ${this.score}/45`, 10, 15);
    ctx.fillStyle = "#fff";
    ctx.fillText(`SHOT ${this.shots}/15`, 160, 15);
    ctx.fillStyle = "#57d8ff";
    ctx.fillText(`${Math.ceil(this.clockMs / 1000)}s`, 326, 15);

    if (this.msgTimer > 0) {
      ctx.textAlign = "center";
      ctx.fillStyle = this.msg.includes("SWISH") ? "#3ee87b" : "#ffd152";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(this.msg, 200, 128);
      ctx.textAlign = "left";
    }
    if (this.phase === "done") {
      roundRect(ctx, 90, 78, 220, 84, 10, "rgba(24,18,48,0.94)", "#ffd152");
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd152";
      ctx.font = "bold 16px monospace";
      ctx.fillText(`FINAL: ${this.score} / 45`, 200, 112);
      ctx.fillStyle = "#ff8dc7";
      ctx.font = "11px monospace";
      ctx.fillText("PRESS A / CLICK TO RETURN", 200, 140);
      ctx.textAlign = "left";
    }
  }
}

const PAD_OFFSETS = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0],           [1, 0],
  [-1, 1],  [0, 1],  [1, 1],
];

class DanceGame {
  constructor(audio) {
    this.audio = audio;
    this.timeLeftMs = 30000;
    this.meterQ8 = 19456; // start ~half
    this.maxMeterQ8 = 43776;
    this.litPad = Math.floor(Math.random() * 8);
    this.padTimerMs = 2800;
    this.coolMs = 0;
    this.combo = 0;
    this.hits = 0;
    this.misses = 0;
    this.phase = "play";
    this.dancerPose = 0;
    this.audio.playTrack(8, true);
  }

  pressPad(idx) {
    if (idx === this.litPad) {
      this.meterQ8 = Math.min(this.maxMeterQ8, this.meterQ8 + 1536);
      this.combo++;
      this.hits++;
      this.dancerPose = idx + 1;
      this.audio.playTrack(11, false);
    } else {
      this.meterQ8 = Math.max(0, this.meterQ8 - 2560);
      this.combo = 0;
      this.misses++;
      this.audio.playTrack(12, false);
    }
    this.coolMs = 380;
    this.litPad = -1;
  }

  update(dtMs, input) {
    if (this.phase === "done") {
      if (input.aPressed || input.bPressed) {
        const px = Math.round(this.meterQ8 / 256);
        return { done: true, score: px, grade: px >= 120 ? "A+" : (px >= 75 ? "B" : "C"), won: px >= 60 };
      }
      return null;
    }
    if (input.bPressed) return { done: true, score: 0, grade: "—", won: false, cancelled: true };

    this.timeLeftMs -= dtMs;
    this.meterQ8 = Math.max(0, this.meterQ8 - ((dtMs * 768) >> 10));
    if (this.timeLeftMs <= 0) {
      this.timeLeftMs = 0;
      this.phase = "done";
      this.audio.playTrack(this.meterQ8 >= 19456 ? 7 : 5, false);
      return null;
    }

    if (this.coolMs > 0) {
      this.coolMs -= dtMs;
      if (this.coolMs <= 0) {
        this.litPad = Math.floor(Math.random() * 8);
        this.padTimerMs = 2800;
      }
    } else {
      this.padTimerMs -= dtMs;
      if (this.padTimerMs <= 0) {
        this.meterQ8 = Math.max(0, this.meterQ8 - 2560);
        this.combo = 0;
        this.misses++;
        this.coolMs = 350;
        this.litPad = -1;
        this.audio.playTrack(12, false);
      } else {
        const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        if ((dx !== 0 || dy !== 0) && (input.upPressed || input.downPressed || input.leftPressed || input.rightPressed)) {
          const hit = PAD_OFFSETS.findIndex(([ox, oy]) => ox === dx && oy === dy);
          if (hit >= 0) this.pressPad(hit);
        }
      }
    }
    return null;
  }

  onClick(x, y) {
    if (this.phase === "done") {
      const px = Math.round(this.meterQ8 / 256);
      return { done: true, score: px, grade: px >= 120 ? "A+" : "B", won: px >= 60 };
    }
    if (this.litPad < 0) return null;
    for (let i = 0; i < 8; i++) {
      const [ox, oy] = PAD_OFFSETS[i];
      const cx = 290 + ox * 40;
      const cy = 112 + oy * 40;
      if (Math.hypot(x - cx, y - cy) <= 18) {
        this.pressPad(i);
        break;
      }
    }
    return null;
  }

  render(ctx) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#240a3d");
    grad.addColorStop(1, "#0f1940");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Dance floor spotlight
    ctx.fillStyle = "rgba(240,77,163,0.22)";
    ctx.beginPath();
    ctx.ellipse(112, 168, 72, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stylized dancer
    const bob = Math.sin(performance.now() * 0.01) * 4;
    const lean = this.dancerPose % 2 === 0 ? -6 : 6;
    ctx.fillStyle = "#ffe0c2";
    ctx.beginPath();
    ctx.arc(112 + lean * 0.5, 92 + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f04da3";
    roundRect(ctx, 96, 108 + bob, 32, 42, 6, "#f04da3", "#ffd152");
    ctx.strokeStyle = "#ffd152";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(98, 118 + bob);
    ctx.lineTo(74, 104 + lean);
    ctx.moveTo(126, 118 + bob);
    ctx.lineTo(150, 104 - lean);
    ctx.stroke();

    // 8-way radial pad
    for (let i = 0; i < 8; i++) {
      const [ox, oy] = PAD_OFFSETS[i];
      const cx = 290 + ox * 40;
      const cy = 112 + oy * 40;
      const lit = i === this.litPad;
      ctx.beginPath();
      ctx.arc(cx, cy, lit ? 19 : 15, 0, Math.PI * 2);
      ctx.fillStyle = lit ? "#ffd152" : "#2e245c";
      ctx.fill();
      ctx.strokeStyle = lit ? "#ffffff" : "#806cd4";
      ctx.lineWidth = lit ? 3 : 1.5;
      ctx.stroke();
      ctx.fillStyle = lit ? "#111" : "#ddd";
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(["UL","U","UR","L","R","DL","D","DR"][i], cx, cy + 4);
      ctx.textAlign = "left";
    }

    // Hype gauge
    roundRect(ctx, 28, 198, 344, 18, 6, "#141028", "#fff");
    const pct = this.meterQ8 / this.maxMeterQ8;
    ctx.fillStyle = pct > 0.65 ? "#4dff88" : (pct > 0.35 ? "#ffd152" : "#ff4d7e");
    ctx.fillRect(30, 200, 340 * pct, 14);
    ctx.font = "bold 10px monospace";
    ctx.fillStyle = "#fff";
    ctx.fillText("HYPE", 36, 211);

    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, W, 22);
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#ffd152";
    ctx.fillText(`COMBO ${this.combo}`, 12, 15);
    ctx.fillStyle = "#57d8ff";
    ctx.fillText(`HITS ${this.hits}`, 168, 15);
    ctx.fillStyle = "#fff";
    ctx.fillText(`${Math.ceil(this.timeLeftMs / 1000)}s`, 356, 15);

    if (this.phase === "done") {
      roundRect(ctx, 84, 72, 232, 92, 10, "rgba(24,18,48,0.95)", "#ffd152");
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd152";
      ctx.font = "bold 16px monospace";
      ctx.fillText(`SCORE: ${Math.round(this.meterQ8 / 256)}`, 200, 106);
      ctx.fillStyle = "#fff";
      ctx.font = "12px monospace";
      ctx.fillText(`HITS ${this.hits}  MISS ${this.misses}`, 200, 128);
      ctx.fillStyle = "#ff8dc7";
      ctx.font = "10px monospace";
      ctx.fillText("PRESS A / CLICK TO RETURN", 200, 150);
      ctx.textAlign = "left";
    }
  }
}

class BalloonGame {
  constructor(audio) {
    this.audio = audio;
    this.aimDeg = 90;
    this.lane = 0;
    this.spawned = 0;
    this.hits = 0;
    this.throws = 0;
    this.targets = [];
    this.projectiles = [];
    this.spawnTimer = 300;
    this.phase = "play";
    this.audio.playTrack(4, true);
  }

  throwBalloon() {
    if (this.projectiles.length >= 10) return;
    this.throws++;
    const rad = ((this.aimDeg - 90) * Math.PI) / 180;
    this.projectiles.push({
      x: 200,
      y: 210,
      tx: 200 + Math.sin(rad) * 145,
      ty: this.lane === 0 ? 118 : 74,
      t: 0,
      dur: this.lane === 0 ? 520 : 680,
      lane: this.lane,
    });
    this.audio.playTrack(11, false);
  }

  update(dtMs, input) {
    if (this.phase === "done") {
      if (input.aPressed || input.bPressed) {
        return { done: true, score: this.hits * 100, grade: this.hits >= 12 ? "A+" : (this.hits >= 8 ? "B" : "C"), won: this.hits >= 6 };
      }
      return null;
    }
    if (input.bPressed) return { done: true, score: this.hits * 100, grade: "—", won: false, cancelled: true };

    const dt = dtMs / 1000;
    if (input.left) this.aimDeg = Math.max(68, this.aimDeg - 52 * dt);
    if (input.right) this.aimDeg = Math.min(112, this.aimDeg + 52 * dt);
    if (input.upPressed) this.lane = 1;
    if (input.downPressed) this.lane = 0;
    if (input.aPressed) this.throwBalloon();

    this.spawnTimer -= dtMs;
    if (this.spawnTimer <= 0 && this.spawned < 16) {
      this.spawnTimer = 1150;
      const lane = this.spawned % 2;
      const fromLeft = this.spawned % 4 < 2;
      this.targets.push({
        x: fromLeft ? -16 : W + 16,
        y: lane === 0 ? 118 : 74,
        vx: (fromLeft ? 1 : -1) * (62 + lane * 20),
        lane,
        hit: false,
      });
      this.spawned++;
    }

    for (const tg of this.targets) tg.x += tg.vx * dt;
    this.targets = this.targets.filter((tg) => !tg.hit && tg.x > -32 && tg.x < W + 32);

    for (const p of this.projectiles) p.t += dtMs;
    this.projectiles = this.projectiles.filter((p) => {
      if (p.t >= p.dur) {
        const hitTg = this.targets.find((tg) => tg.lane === p.lane && Math.abs(tg.x - p.tx) < 26);
        if (hitTg) {
          hitTg.hit = true;
          this.hits++;
          this.audio.playTrack(9, false);
        } else {
          this.audio.playTrack(12, false);
        }
        return false;
      }
      return true;
    });

    if (this.spawned >= 16 && this.targets.length === 0 && this.projectiles.length === 0) {
      this.phase = "done";
      this.audio.playTrack(this.hits >= 8 ? 7 : 5, false);
    }
    return null;
  }

  onClick(x, y) {
    if (this.phase === "done") return { done: true, score: this.hits * 100, grade: this.hits >= 12 ? "A+" : "B", won: this.hits >= 6 };
    this.lane = y < 96 ? 1 : 0;
    const dx = Math.max(-145, Math.min(145, x - 200));
    this.aimDeg = 90 + (Math.asin(dx / 145) * 180) / Math.PI;
    this.throwBalloon();
    return null;
  }

  render(ctx) {
    ctx.fillStyle = "#50b8e8";
    ctx.fillRect(0, 0, W, 62);
    ctx.fillStyle = "#5eb858";
    ctx.fillRect(0, 62, W, 178);
    ctx.fillStyle = "#d9c298";
    ctx.fillRect(0, 66, W, 22);
    ctx.fillRect(0, 108, W, 24);

    // Targets
    for (const tg of this.targets) {
      ctx.fillStyle = tg.lane === 0 ? "#f04da3" : "#7e5cff";
      roundRect(ctx, tg.x - 10, tg.y - 18, 20, 22, 4, tg.lane === 0 ? "#f04da3" : "#7e5cff", "#fff");
      ctx.fillStyle = "#ffe0c2";
      ctx.beginPath();
      ctx.arc(tg.x, tg.y - 24, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crosshair preview
    const rad = ((this.aimDeg - 90) * Math.PI) / 180;
    const ax = 200 + Math.sin(rad) * 145;
    const ay = this.lane === 0 ? 118 : 74;
    ctx.strokeStyle = "#ffd152";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 10, 0, Math.PI * 2);
    ctx.stroke();

    // Balloons in flight
    for (const p of this.projectiles) {
      const k = Math.min(1, p.t / p.dur);
      const bx = p.x + (p.tx - p.x) * k;
      const by = p.y + (p.ty - p.y) * k - Math.sin(k * Math.PI) * 58;
      ctx.fillStyle = "#3ad8ff";
      ctx.beginPath();
      ctx.arc(bx, by, 7 * (1 - k * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, W, 22);
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#ffd152";
    ctx.fillText(`HITS ${this.hits}/16`, 12, 15);
    const acc = this.throws > 0 ? Math.round((this.hits * 100) / this.throws) : 100;
    ctx.fillStyle = "#57d8ff";
    ctx.fillText(`ACC ${acc}%`, 164, 15);
    ctx.fillStyle = "#fff";
    ctx.fillText(`LANE ${this.lane + 1}`, 326, 15);

    if (this.phase === "done") {
      roundRect(ctx, 84, 76, 232, 86, 10, "rgba(24,18,48,0.94)", "#ffd152");
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd152";
      ctx.font = "bold 16px monospace";
      ctx.fillText(`HITS: ${this.hits} / 16 (${acc}%)`, 200, 112);
      ctx.fillStyle = "#ff8dc7";
      ctx.font = "10px monospace";
      ctx.fillText("PRESS A / CLICK TO RETURN", 200, 140);
      ctx.textAlign = "left";
    }
  }
}

class QueensGame {
  constructor(audio) {
    this.audio = audio;
    this.n = 6;
    this.board = Array.from({ length: 6 }, () => Array(6).fill(false));
    this.cx = 0;
    this.cy = 0;
    this.elapsedMs = 0;
    this.phase = "play";
    this.won = false;
    this.audio.playTrack(4, true);
  }

  countQueens() {
    let cnt = 0;
    for (let r = 0; r < this.n; r++) for (let c = 0; c < this.n; c++) if (this.board[r][c]) cnt++;
    return cnt;
  }

  hasConflictAt(r, c) {
    if (!this.board[r][c]) return false;
    for (let y = 0; y < this.n; y++) {
      for (let x = 0; x < this.n; x++) {
        if ((y === r && x === c) || !this.board[y][x]) continue;
        if (y === r || x === c || x + y === r + c || x - y === c - r) return true;
      }
    }
    return false;
  }

  toggle(r, c) {
    if (this.board[r][c]) {
      this.board[r][c] = false;
      this.audio.playTrack(10, false);
    } else if (this.countQueens() < this.n) {
      this.board[r][c] = true;
      this.audio.playTrack(this.hasConflictAt(r, c) ? 12 : 11, false);
    }
    if (this.countQueens() === this.n) {
      let bad = false;
      for (let y = 0; y < this.n; y++) {
        for (let x = 0; x < this.n; x++) if (this.hasConflictAt(y, x)) bad = true;
      }
      if (!bad) {
        this.won = true;
        this.phase = "done";
        this.audio.playTrack(7, false);
      }
    }
  }

  update(dtMs, input) {
    if (this.phase === "done") {
      if (input.aPressed || input.bPressed) {
        return { done: true, score: this.won ? 1000 : 0, grade: this.won ? "A+" : "F", won: this.won };
      }
      return null;
    }
    if (input.bPressed) return { done: true, score: 0, grade: "—", won: false, cancelled: true };

    this.elapsedMs += dtMs;
    if (this.elapsedMs >= 60000) {
      this.phase = "done";
      this.won = false;
      this.audio.playTrack(5, false);
      return null;
    }
    if (input.leftPressed) this.cx = (this.cx + 5) % 6;
    if (input.rightPressed) this.cx = (this.cx + 1) % 6;
    if (input.upPressed) this.cy = (this.cy + 5) % 6;
    if (input.downPressed) this.cy = (this.cy + 1) % 6;
    if (input.aPressed) this.toggle(this.cy, this.cx);
    return null;
  }

  onClick(x, y) {
    if (this.phase === "done") return { done: true, score: this.won ? 1000 : 0, grade: this.won ? "A+" : "F", won: this.won };
    const bx = Math.floor((x - 104) / 32);
    const by = Math.floor((y - 34) / 32);
    if (bx >= 0 && bx < 6 && by >= 0 && by < 6) {
      this.cx = bx;
      this.cy = by;
      this.toggle(by, bx);
    }
    return null;
  }

  render(ctx) {
    ctx.fillStyle = "#1b1433";
    ctx.fillRect(0, 0, W, H);
    const ox = 104;
    const oy = 34;
    const ts = 32;
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#dfd2f8" : "#6c529e";
        ctx.fillRect(ox + c * ts, oy + r * ts, ts, ts);
        if (this.board[r][c]) {
          const bad = this.hasConflictAt(r, c);
          if (bad) {
            ctx.fillStyle = "rgba(255,40,70,0.55)";
            ctx.fillRect(ox + c * ts, oy + r * ts, ts, ts);
          }
          ctx.fillStyle = bad ? "#fff" : "#1f113d";
          ctx.font = "bold 20px serif";
          ctx.textAlign = "center";
          ctx.fillText("Q", ox + c * ts + 16, oy + r * ts + 23);
          ctx.textAlign = "left";
        }
        if (c === this.cx && r === this.cy) {
          ctx.strokeStyle = "#ffd152";
          ctx.lineWidth = 3;
          ctx.strokeRect(ox + c * ts + 1.5, oy + r * ts + 1.5, ts - 3, ts - 3);
        }
      }
    }

    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, W, 24);
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#ffd152";
    ctx.fillText("6-QUEENS CHALLENGE", 12, 16);
    ctx.fillStyle = "#57d8ff";
    ctx.fillText(`Q ${this.countQueens()}/6`, 238, 16);
    const secs = Math.max(0, 60 - Math.floor(this.elapsedMs / 1000));
    ctx.fillStyle = secs <= 10 ? "#ff5c7c" : "#fff";
    ctx.fillText(`${secs}s`, 356, 16);

    if (this.phase === "done") {
      roundRect(ctx, 84, 78, 232, 84, 10, "rgba(24,18,48,0.95)", "#ffd152");
      ctx.textAlign = "center";
      ctx.fillStyle = this.won ? "#4dff88" : "#ff5c7c";
      ctx.font = "bold 16px monospace";
      ctx.fillText(this.won ? "PUZZLE SOLVED!" : "TIME UP!", 200, 114);
      ctx.fillStyle = "#ff8dc7";
      ctx.font = "10px monospace";
      ctx.fillText("PRESS A / CLICK TO RETURN", 200, 140);
      ctx.textAlign = "left";
    }
  }
}

export function createMinigame(id, strings, audio) {
  switch (id) {
    case 0:
    case 6:
      return new QuizGame(id, strings, audio);
    case 1:
      return new ArcadeGame(audio);
    case 2:
      return new BasketballGame(audio);
    case 3:
      return new DanceGame(audio);
    case 4:
      return new BalloonGame(audio);
    case 5:
      return new QueensGame(audio);
    default:
      return new QuizGame(0, strings, audio);
  }
}
