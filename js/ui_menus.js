// Exact 1:1 original Gameloft UI, Menus, Character Select, 6-Tab Pause, HUD, Minimap & Credits
// Drives real /7, /6, /4, /3, /CHARACTERS, and /PORTRAITS BSprites per WEB_1TO1_CONTRACT.md.

import { formatPlayTime } from "./playtime.js?v=__BUILD_VERSION__";

const W = 400;
const H = 240;

// f.java:87 m[i] panel animation offset table
const PANEL_ANIM_OFFSET = [
  0, 0, 0, 6, 6, 0, 0, 6, 0, 3, 0, 6, 6, 6, 6, 6, 0, 0, 0, 0, 3, 0, 0, 0, 6, 0,
];

// b.b (f.java:20997) panel clip rects: [yOff, height, headerHeight]
const PANEL_RECTS = [
  [-93, 160, 20],
  [-97, 160, 20],
  [-77, 114, 20],
  [-32, 10, 12],
  [-20, 13, 11],
];

// Exact menu ID tables from f.java:212-228 (excluding stripped IGP 64/68)
export const MAIN_MENU_IDS = [63, 95, 69, 70, 75, 187, 72, 74];
export const MINIGAMES_MENU_IDS = [190, 192, 189, 193, 191, 194, 188];
export const PAUSE_MENU_IDS = [96, 69, 70, 61, 74];
export const OPTIONS_MENU_IDS = [29, 87, 86, 206];
export const PAUSE_OPTIONS_IDS = [29, 87, 206];
export const CHAPTERS_MENU_IDS = [156, 157, 167, 158, 159, 160, 161, 162, 163, 164, 165, 166];
export const FRIEND_STR_IDS = [563, 564, 565, 566, 567, 568, 569, 570, 571, 572, 573, 574, 575];
export const ACHIEVEMENT_STR_IDS = [
  1224, 1226, 1228, 1230, 1232, 1234, 1236, 1238, 1240, 1242, 1244,
  1246, 1248, 1250, 1252, 1254, 1256, 1258, 1260, 1262, 1264,
];

// f.java:167 D[7][2] {monthIdxFromSep, day}
export const CHAPTER_DATES = [
  [0, 10], [5, 13], [6, 21], [6, 25], [7, 20], [9, 10], [1, 30],
];

// f.java:90-160 bar gradient colors (rep bar = o[1])
const REP_BAR_COLORS = [
  "#16ac00", "#79de00", "#9eff3c", "#79de00", "#55c400", "#16ac00",
];

// f.java:20180-20194 menu ID -> minigame bO index (0..6)
export function mgMenuIdToIndex(strId) {
  switch (strId) {
    case 188: return 0; // Math
    case 190: return 1; // Arcade
    case 189: return 2; // Basketball
    case 191: return 3; // Dance
    case 192: return 4; // Water Balloon
    case 193: return 5; // Queens Chess
    case 194: return 6; // History
    default: return 0;
  }
}

export function chapterMenuToTarget(menuIdx) {
  switch (menuIdx) {
    case 0: return { chapterP: 11, side: false, slot: 0 };
    case 1: return { chapterP: 11, side: true, sideIdx: 0, slot: 1 };
    case 2: return { chapterP: 17, side: false, slot: 2 };
    case 3: return { chapterP: 12, side: false, slot: 3 };
    case 4: return { chapterP: 12, side: true, sideIdx: 1, slot: 4 };
    case 5: return { chapterP: 13, side: false, slot: 5 };
    case 6: return { chapterP: 13, side: true, sideIdx: 2, slot: 6 };
    case 7: return { chapterP: 14, side: false, slot: 7 };
    case 8: return { chapterP: 14, side: true, sideIdx: 3, slot: 8 };
    case 9: return { chapterP: 15, side: false, slot: 9 };
    case 10: return { chapterP: 15, side: true, sideIdx: 4, slot: 10 };
    case 11: return { chapterP: 16, side: false, slot: 11 };
    default: return { chapterP: 11, side: false, slot: 0 };
  }
}

export function getItemStrId(itemId) {
  if (itemId < 0) return 0;
  const grp = Math.floor(itemId / 100);
  const sub = itemId % 100;
  const bases = [785, 803, 815, 821, 833, 845, 863];
  return (bases[grp] ?? 785) + sub * 3;
}

const REP_THRESHOLDS = [
  100, 200, 300, 400, 500, 600, 700, 800, 900, 1000,
  1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 9999,
];

function computeRepPct(xp, level) {
  const idx = Math.max(0, Math.min(20, level | 0));
  const prev = idx > 0 ? REP_THRESHOLDS[idx - 1] : 0;
  const span = Math.max(1, REP_THRESHOLDS[idx] - prev);
  return Math.max(0, Math.min(100, Math.round(((xp - prev) / span) * 100)));
}

function hitRect(px, py, x, y, w, h) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

function safeStr(gc, id, fallback = "") {
  try {
    const s = gc.packs?.getString?.(id);
    if (s !== undefined && s !== null && s !== "") return String(s);
  } catch {}
  return fallback;
}

function expandSimple(raw, gc) {
  if (!raw) return "";
  const g = gc.state.playerGender | 0;
  const name = gc.state.playerName || (g === 0 ? "Lena" : "Ben");
  let s = String(raw);
  for (let i = 0; i < 2; i++) {
    s = s.replace(/\\\{([^|{}]+)\|([^|{}]+)\}/g, (_, a, b) => (g === 0 ? a : b));
    s = s.replace(/\{([^|{}]+)\|([^|{}]+)\}/g, (_, a, b) => (g === 0 ? a : b));
  }
  s = s.replace(/%l/g, g === 0 ? name : "Lena");
  s = s.replace(/%b/g, g === 1 ? name : "Ben");
  s = s.replace(/\\n/g, "\n");
  // About text substitutes MIDlet-Version (f.java:19447-19449). Manifest version is 1.1.6.
  s = s.replace(/%s0/g, "1.1.6");
  return s;
}

function drawSpriteFrame(spr, ctx, frame, x, y, pal = 0, tf = 0, mm = null) {
  if (!spr) return false;
  try {
    if (typeof spr.drawFrame === "function") {
      spr.drawFrame(ctx, frame, x, y, pal, tf, mm);
      return true;
    }
  } catch {}
  return false;
}

function drawSpriteAnim(spr, ctx, anim, aframe, x, y, pal = 0, tf = 0, mm = null) {
  if (!spr) return false;
  try {
    if (typeof spr.drawAnimFrame === "function") {
      spr.drawAnimFrame(ctx, anim, aframe, x, y, pal, tf, mm);
      return true;
    }
  } catch {}
  return false;
}

function drawBitmapText(font, ctx, text, x, y, pal = 0, anchor = 3, opts = null) {
  if (!font) {
    ctx.save();
    ctx.fillStyle = pal === 0 ? "#ffffff" : (pal === 2 ? "#ffd152" : "#222233");
    ctx.font = "bold 11px monospace";
    ctx.textAlign = (anchor & 1) ? "center" : ((anchor & 8) ? "right" : "left");
    ctx.textBaseline = (anchor & 2) ? "middle" : "top";
    ctx.fillText(String(text).replace(/\\\^|\\_|\\[0-9]/g, ""), x, y);
    ctx.restore();
    return;
  }
  try {
    font.drawString(ctx, String(text), x, y, pal, anchor, opts || undefined);
  } catch {
    ctx.save();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px monospace";
    ctx.fillText(String(text), x, y);
    ctx.restore();
  }
}

export class UiMenus {
  constructor() {
    this.menuBgCanvas = null;
    this.titleCanvas = null;
    this.cursor = 0;
    this.scroll = 0;
    this.toggleCursor = 0;
    this.confirmCursor = 0;
    this.confirmKind = 1; // aS=1..6
    this.optionKind = 1;  // 1=Sound, 2=Vibration, 4=Tips
    this.helpCaller = 6;  // 6 MainMenu or 12 PauseMenu
    this.helpPage = 0;
    this.aboutScrollY = H;
    this.creditsScrollY = H;
    this.creditsPhase = 0; // fm 0..4
    this.creditsCardX = -240;
    this.creditsSlideX = 180;
    this.creditsSlideY = 120;
    this.creditsShowReport = false;
    this.charIdx = 0;      // strictly 0..1 (Lena / Ben)
    this.kbOpen = false;
    this.kbCursor = 27;    // 0..25 letters, 26 DEL, 27 OK
    this.nameBuf = "Lena";
    this.pauseTab = 0;     // 0..5
    this.pauseCursor = 0;
    this.pauseInspectFriend = false;
    this.pauseFriendIdx = 0;
    this.pauseFriendPage = 0;
    this.minimapCamX = 0;
    this.minimapCamY = 0;
    this.minimapZoom = 2;
    this.panelAnimMs = 0;
    this.lastState = -1;
    this.loadStep = 0;
    this.loadTotal = 15;
    this.loadQuoteIdx = 0;
    this.loadMode = 0;
    this.loadTarget = 25;
    this.loadTipText = "";
    this.pendingLoad = null;
    this.alertText = "";
    // Backpack AnimCursor a[10] (ui9) state, f.java F(): anims 53..60.
    this.bpAnim = -1;
    this.bpAnimFrame = 0;
    this.bpAnimTimerMs = 0;
    this.bpAnimLoopsLeft = -1;
    this.bpAnimFinished = false;
    this.bpAnimGender = -1;
    this.bpAnimLastNowMs = -1;
  }

  ensureBgCache(gc) {
    if (!this.menuBgCanvas && gc.sprites?.ui9) {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const bctx = c.getContext("2d");
      bctx.imageSmoothingEnabled = false;
      bctx.fillStyle = "#1d1438";
      bctx.fillRect(0, 0, W, H);
      drawSpriteFrame(gc.sprites.ui9, bctx, 80, 0, 0, 0, 0);
      this.menuBgCanvas = c;
    }
    if (!this.titleCanvas && gc.packs?.decodeImg04) {
      const img = gc.packs.decodeImg04("img_04_0");
      if (img && img.rgba) {
        const c = document.createElement("canvas");
        c.width = img.w;
        c.height = img.h;
        const tctx = c.getContext("2d");
        const id = new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h);
        tctx.putImageData(id, 0, 0);
        this.titleCanvas = c;
      }
    }
  }

  onEnterState(gc, st, opts = {}) {
    this.lastState = st;
    this.panelAnimMs = 0;
    if (st === 6 || st === 8 || st === 13 || st === 9 || st === 23) {
      this.cursor = -1;
      this.scroll = 0;
    } else if (st === 7) {
      this.charIdx = 0;
      this.kbOpen = false;
      this.kbCursor = 27;
      this.nameBuf = safeStr(gc, 560, "Lena");
      gc.state.playerGender = 0;
    } else if (st === 11 || st === 14) {
      this.optionKind = opts.optionKind ?? this.optionKind;
      if (this.optionKind === 1) this.toggleCursor = gc.save?.soundOn ? 0 : 1;
      else if (this.optionKind === 2) this.toggleCursor = gc.save?.vibrationOn ? 0 : 1;
      else this.toggleCursor = gc.save?.tipsOff ? 1 : 0;
    } else if (st === 12) {
      this.pauseTab = opts.tab ?? 0;
      this.pauseCursor = -1;
      this.pauseInspectFriend = false;
      this.pauseFriendPage = 0;
    } else if (st === 16) {
      this.aboutScrollY = H;
    } else if (st === 24) {
      this.helpPage = 0;
      if (opts.caller) this.helpCaller = opts.caller;
    } else if (st === 25) {
      this.confirmKind = opts.confirmKind ?? this.confirmKind;
      this.confirmCursor = this.confirmKind === 6 ? 1 : -1;
    } else if (st === 21) {
      const mw = gc.tilemap?.width || 60;
      const mh = gc.tilemap?.height || 40;
      this.minimapZoom = mw > 120 ? 2 : 3;
      const px = gc.world?.getPlayerTileX?.() ?? Math.floor(mw / 2);
      const py = gc.world?.getPlayerTileY?.() ?? Math.floor(mh / 2);
      const viewW = 293, viewH = 161;
      const maxX = Math.max(0, mw - viewW / this.minimapZoom);
      const maxY = Math.max(0, mh - viewH / this.minimapZoom);
      this.minimapCamX = Math.max(0, Math.min(maxX, px - viewW / (2 * this.minimapZoom)));
      this.minimapCamY = Math.max(0, Math.min(maxY, py - viewH / (2 * this.minimapZoom)));
    } else if (st === 4) {
      this.loadMode = opts.loadMode ?? 0;
      this.loadTarget = opts.loadTarget ?? 6;
      this.loadTotal = opts.loadTotal ?? 15;
      this.loadStep = 0;
      this.loadQuoteIdx = Math.floor(Math.random() * 33);
      this.loadTipText = expandSimple(safeStr(gc, 526 + this.loadQuoteIdx, "Loading..."), gc);
    }
  }

  enterCredits() {
    this.creditsShowReport = false;
    this.creditsScrollY = H;
    this.creditsPhase = 0;
    this.creditsCardX = -240;
    this.creditsSlideX = 180;
    this.creditsSlideY = 120;
  }

  getMainMenuItems(gc) {
    const hasSave = !!(gc.save?.hasSavedGame);
    return MAIN_MENU_IDS.filter((id) => id !== 95 || hasSave);
  }

  getPanelRect(st) {
    const idx = PANEL_ANIM_OFFSET[st] || 0;
    if (idx === 6) return PANEL_RECTS[1];
    if (idx === 3) return PANEL_RECTS[2];
    return PANEL_RECTS[0];
  }

  drawBackButton(gc, ctx) {
    // Right softkey aI=-4 draws /7[46] frame 41 at (400, 239) (f.java:4241-4246).
    drawSpriteFrame(gc.sprites?.touch36, ctx, 41, 400, 239, 0, 0);
  }

  backButtonHit(inp) {
    return !!(inp?.pointerJustDown && inp.pointerX >= 348 && inp.pointerX <= 400 && inp.pointerY >= 204 && inp.pointerY <= 240);
  }

  drawMenuShell(gc, ctx, st, cy, titleStr, showOrnament = true) {
    this.ensureBgCache(gc);
    const confirmOverScene = st === 25 && (this.confirmKind === 1 || this.confirmKind === 3 || this.confirmKind === 4);
    if (!confirmOverScene) {
      if (this.menuBgCanvas) {
        ctx.drawImage(this.menuBgCanvas, 0, 0);
      } else {
        ctx.fillStyle = "#1d1438";
        ctx.fillRect(0, 0, W, H);
      }
    }

    const ui9 = gc.sprites?.ui9;
    const ui10 = gc.sprites?.ui10;
    const mOff = PANEL_ANIM_OFFSET[st] || 0;
    const animId = 8 + mOff;
    const animCnt = Math.max(1, ui9?.anims?.[animId]?.count || 1);
    const aframe = Math.floor(this.panelAnimMs / 120) % animCnt;
    if (!drawSpriteAnim(ui9, ctx, animId, aframe, 200, cy, 0, 0)) {
      ctx.fillStyle = "rgba(32,24,62,0.92)";
      ctx.fillRect(90, cy - 92, 220, 184);
      ctx.strokeStyle = "#f04da3";
      ctx.lineWidth = 2;
      ctx.strokeRect(90, cy - 92, 220, 184);
    }

    const rect = this.getPanelRect(st);
    const headerY = cy + rect[0] + (rect[2] >> 1);
    const clipTop = cy + rect[0] + rect[2];
    const clipH = rect[1];
    const listCenterY = clipTop + (clipH >> 1);

    // Original side ornament (e(0, headerY) at f.java:6318-6324)
    if (showOrnament) {
      drawSpriteFrame(ui9, ctx, 78, 58, headerY, 0, 0);
      // Second layer: a[10] (/7[22] = ui10) frame 4 at (58, headerY) (f.java:6684)
      drawSpriteFrame(ui10, ctx, 4, 58, headerY, 0, 0);
    }

    if (titleStr) {
      drawBitmapText(gc.sprites?.font3 || gc.sprites?.font2, ctx, titleStr.toUpperCase(), 200, headerY, 0, 3);
    }
    return { headerY, clipTop, clipH, listCenterY };
  }

  drawMenuList(gc, ctx, items, labels, cursor, scroll, centerY, clipTop, clipH, rowStep = 28, lockedFn = null, visibleCap = 0, showLockDots = true) {
    const ui11 = gc.sprites?.ui11;
    const ui9 = gc.sprites?.ui9;
    const font2 = gc.sprites?.font2;
    const visible = visibleCap > 0 ? visibleCap : Math.max(1, Math.floor(clipH / rowStep));
    const maxScroll = Math.max(0, items.length - visible);
    const sc = Math.max(0, Math.min(maxScroll, scroll));
    const startY = centerY - ((Math.min(items.length, visible) - 1) * rowStep) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(86, clipTop, 228, clipH);
    ctx.clip();

    const isPause = gc.state.gameState === 12;
    const pauseBarBase = 8 + (Math.max(0, this.pauseTab - 1) << 1);

    for (let i = 0; i < visible && sc + i < items.length; i++) {
      const idx = sc + i;
      const y = Math.round(startY + i * rowStep);
      const isSel = cursor >= 0 && idx === cursor;
      const isLocked = lockedFn ? lockedFn(idx, items[idx]) : false;
      const pal = idx % 5;

      if (ui11) {
        if (isPause) {
          // Pause home uses equal bars; selection is the colored tab only (f.java:19301-19305, f.java:4774-4781).
          drawSpriteFrame(ui11, ctx, pauseBarBase, 200, y, 0, 0);
          if (isSel) drawSpriteFrame(ui11, ctx, pauseBarBase + 1, 200, y, 0, 0);
        } else {
          // Unselected anim 0 is the gray bar. Selected anim 2 draws the enlarged bar, then frame pal+3 (f.java:4749-4763, f.java:4806-4812).
          if (isSel) {
            drawSpriteAnim(ui11, ctx, 2, 0, 200, y, pal, 0);
            drawSpriteFrame(ui11, ctx, pal + 3, 200, y, 0, 0);
          } else {
            drawSpriteAnim(ui11, ctx, 0, 0, 200, y, pal, 0);
          }
        }
      } else {
        ctx.fillStyle = "rgba(62,48,108,0.85)";
        ctx.fillRect(108, y - 11, 184, 22);
      }

      const textPal = isPause ? 6 : (isLocked ? 2 : (isSel ? 0 : 1));
      const txt = String(labels[idx]).toUpperCase();
      drawBitmapText(font2, ctx, txt, 200, y, textPal, 3);
      if (isLocked && ui9 && showLockDots) {
        drawSpriteFrame(ui9, ctx, 11, 122, y, 0, 0);
      }
    }
    ctx.restore();

    if (sc > 0) {
      // Up arrow sits 17px above the first visible row (f.java:4958-4971).
      drawSpriteFrame(gc.sprites?.touch36, ctx, 70, 200, Math.round(startY) - 17, 0, 0);
    }
    if (sc + visible < items.length) {
      // Down arrow sits 17px below the last visible row (f.java:4974-4988).
      const shown = Math.min(visible, items.length - sc);
      drawSpriteFrame(gc.sprites?.touch36, ctx, 72, 200, Math.round(startY + (shown - 1) * rowStep) + 17, 0, 0);
    }
  }

  // ---------- Input Updates ----------
  update(gc, dtMs) {
    this.panelAnimMs += dtMs;
    const st = gc.state.gameState;
    const inp = gc.input;

    if (st === 2) {
      // Splash Logo (State 2)
      if (this.panelAnimMs >= 4000 || inp.aP || inp.startP || inp.pointerJustDown) {
        gc.transitionTo(4, { loadMode: 0, loadTarget: 25, loadTotal: 15, confirmKind: 1 });
      }
      return;
    }

    if (st === 3) {
      // Title Screen (State 3)
      if (inp.aP || inp.startP || inp.pointerJustDown) {
        gc.audio?.play(11, false);
        gc.transitionTo(6);
      }
      return;
    }

    if (st === 4) {
      // Loading Screen (State 4)
      this.loadStep = Math.min(this.loadTotal, this.loadStep + 1);
      if (this.loadStep >= this.loadTotal) {
        if (this.loadMode === 0) {
          gc.transitionTo(25, { confirmKind: 1 });
        } else if (this.pendingLoad) {
          const pending = this.pendingLoad;
          this.pendingLoad = null;
          gc.loadChapterRoom(pending.chapterP, pending.roomQ, pending.opts || {});
          gc.transitionTo(this.loadTarget || 15);
        } else {
          gc.transitionTo(this.loadTarget);
        }
      }
      return;
    }

    if (st === 6) {
      // Main Menu (State 6)
      const items = this.getMainMenuItems(gc);
      const pick = this.handleListNav(gc, items.length, 200, 115, 30, 4);
      if (pick >= 0) {
        this.activateMainMenu(gc, items[pick]);
      }
      return;
    }

    if (st === 7) {
      // Character Select (State 7) — EXACTLY 2 playable characters
      this.updateCharSelect(gc);
      return;
    }

    if (st === 8 || st === 13) {
      const fromPause = st === 13;
      const items = fromPause ? PAUSE_OPTIONS_IDS : OPTIONS_MENU_IDS;
      const pick = this.handleListNav(gc, items.length, 200, 115, 28, 4);
      if (inp.bP) {
        gc.audio?.play(10, false);
        gc.transitionTo(fromPause ? 12 : 6);
        return;
      }
      if (pick >= 0) {
        const id = items[pick];
        gc.audio?.play(11, false);
        if (id === 29) gc.transitionTo(fromPause ? 14 : 11, { optionKind: 1 });
        else if (id === 87) gc.transitionTo(fromPause ? 14 : 11, { optionKind: 2 });
        else if (id === 206) gc.transitionTo(fromPause ? 14 : 11, { optionKind: 4 });
        else if (id === 86 && !fromPause) gc.transitionTo(25, { confirmKind: 5 });
      }
      return;
    }

    if (st === 11 || st === 14) {
      const fromPause = st === 14;
      if (inp.upP || inp.downP) {
        this.toggleCursor = this.toggleCursor === 0 ? 1 : 0;
        gc.audio?.play(10, false);
      }
      if (inp.bP) {
        gc.audio?.play(10, false);
        gc.transitionTo(fromPause ? 13 : 8);
        return;
      }
      if (inp.pointerJustDown) {
        if (hitRect(inp.pointerX, inp.pointerY, 108, 92, 184, 24)) this.toggleCursor = 0;
        else if (hitRect(inp.pointerX, inp.pointerY, 108, 122, 184, 24)) this.toggleCursor = 1;
        else return;
      } else if (!inp.aP && !inp.startP) {
        return;
      }
      const on = this.toggleCursor === 0;
      if (this.optionKind === 1) {
        gc.save.soundOn = on;
        gc.audio?.setEnabled(on);
        if (on) {
          const bgm = fromPause ? (gc.world?.getRoomBgmTrack?.() ?? 0) : 0;
          if (bgm >= 0) gc.audio?.play(bgm, true);
        }
      } else if (this.optionKind === 2) {
        gc.save.vibrationOn = on;
      } else {
        gc.save.tipsOff = !on;
      }
      gc.saveGame(false);
      gc.audio?.play(11, false);
      gc.transitionTo(fromPause ? 13 : 8);
      return;
    }

    if (st === 9) {
      const ids = this.visibleChapterIds();
      const pick = this.handleListNav(gc, ids.length, 200, 115, 30, 4);
      if (inp.bP || this.backButtonHit(inp)) { gc.audio?.play(10, false); gc.transitionTo(6); return; }
      if (pick >= 0) {
        const unlocked = this.isChapterUnlocked(gc, pick);
        if (unlocked) {
          const fullIdx = CHAPTERS_MENU_IDS.indexOf(ids[pick]);
          const tgt = chapterMenuToTarget(fullIdx);
          gc.audio?.play(11, false);
          gc.loadChapterRoom(tgt.chapterP, -1, { newChapter: true, side: tgt.side });
        } else {
          gc.audio?.play(12, false);
        }
      }
      return;
    }

    if (st === 23) {
      const pick = this.handleListNav(gc, MINIGAMES_MENU_IDS.length, 200, 115, 30, 4);
      if (inp.bP) { gc.audio?.play(10, false); gc.transitionTo(6); return; }
      if (pick >= 0) {
        if (!this.isMinigameUnlocked(gc, pick)) {
          gc.audio?.play(12, false);
          return;
        }
        const mgId = mgMenuIdToIndex(MINIGAMES_MENU_IDS[pick]);
        gc.audio?.play(11, false);
        gc.startMinigame(mgId, { quickPlay: true, returnState: 23 });
      }
      return;
    }

    if (st === 12) {
      this.updatePause(gc);
      return;
    }

    if (st === 16) {
      if (inp.bP || inp.aP || inp.startP || this.backButtonHit(inp)) {
        gc.audio?.play(10, false);
        gc.transitionTo(6);
        return;
      }
      const speed = inp.down ? 3 : (inp.up ? -2 : 1);
      this.aboutScrollY -= (speed * dtMs) / 36;
      if (this.aboutScrollY < -950) this.aboutScrollY = H;
      return;
    }

    if (st === 24) {
      if (inp.bP || inp.startP || this.backButtonHit(inp)) {
        gc.audio?.play(10, false);
        gc.transitionTo(this.helpCaller === 12 ? 12 : 6);
        return;
      }
      if ((inp.leftP || inp.lP) && this.helpPage > 0) {
        this.helpPage--;
        gc.audio?.play(10, false);
      } else if ((inp.rightP || inp.rP) && this.helpPage < 10) {
        this.helpPage++;
        gc.audio?.play(10, false);
      } else if (inp.pointerJustDown) {
        if (hitRect(inp.pointerX, inp.pointerY, 96, 150, 64, 52) && this.helpPage > 0) {
          this.helpPage--;
          gc.audio?.play(10, false);
        } else if (hitRect(inp.pointerX, inp.pointerY, 240, 150, 64, 52) && this.helpPage < 10) {
          this.helpPage++;
          gc.audio?.play(10, false);
        } else {
          gc.audio?.play(10, false);
          gc.transitionTo(this.helpCaller === 12 ? 12 : 6);
        }
      }
      return;
    }

    if (st === 25) {
      this.updateConfirm(gc);
      return;
    }

    if (st === 21) {
      if (inp.bP || inp.startP || inp.selectP || inp.pointerJustDown) {
        gc.audio?.play(10, false);
        gc.transitionTo(15);
        return;
      }
      if (inp.lP || inp.rP) {
        this.minimapZoom = this.minimapZoom === 2 ? 3 : 2;
      }
      const step = 4;
      if (inp.left) this.minimapCamX = Math.max(0, this.minimapCamX - step);
      if (inp.right) this.minimapCamX = Math.min(Math.max(0, (gc.tilemap?.width || 40) - 20), this.minimapCamX + step);
      if (inp.up) this.minimapCamY = Math.max(0, this.minimapCamY - step);
      if (inp.down) this.minimapCamY = Math.min(Math.max(0, (gc.tilemap?.height || 40) - 20), this.minimapCamY + step);
    }
  }

  handleListNav(gc, count, cx, cy, rowStep, visibleHint) {
    const inp = gc.input;
    const rect = this.getPanelRect(gc.state.gameState === 9 || gc.state.gameState === 25 ? 6 : gc.state.gameState);
    const clipTop = cy + rect[0] + rect[2];
    const clipH = rect[1];
    const visible = Math.min(visibleHint, Math.max(1, Math.floor(clipH / rowStep)));
    if (this.cursor >= count) this.cursor = -1;

    if (inp.upP || inp.downP) {
      if (this.cursor < 0) this.cursor = 0;
      else if (inp.upP) this.cursor = (this.cursor + count - 1) % count;
      else this.cursor = (this.cursor + 1) % count;
      gc.audio?.play(10, false);
    }

    if (this.cursor >= 0) {
      if (this.cursor < this.scroll) this.scroll = this.cursor;
      if (this.cursor >= this.scroll + visible) this.scroll = this.cursor - visible + 1;
    }

    if (inp.pointerJustDown) {
      const centerY = clipTop + (clipH >> 1);
      const startY = centerY - ((Math.min(count, visible) - 1) * rowStep) / 2;
      for (let i = 0; i < visible && this.scroll + i < count; i++) {
        const y = startY + i * rowStep;
        if (hitRect(inp.pointerX, inp.pointerY, cx - 96, y - rowStep / 2, 192, rowStep)) {
          this.cursor = this.scroll + i;
          return this.cursor;
        }
      }
      return -1;
    }

    if (inp.aP || inp.startP) {
      if (this.cursor < 0) {
        this.cursor = 0;
        return -1;
      }
      return this.cursor;
    }
    return -1;
  }

  activateMainMenu(gc, id) {
    gc.audio?.play(11, false);
    switch (id) {
      case 95: // CONTINUE
        if (gc.loadGame()) gc.transitionTo(15);
        break;
      case 63: // NEW GAME
        if (gc.save?.hasSavedGame) gc.transitionTo(25, { confirmKind: 6 });
        else gc.transitionTo(7);
        break;
      case 69: gc.transitionTo(8); break;
      case 70: gc.transitionTo(24, { caller: 6 }); break;
      case 75: gc.transitionTo(9); break;
      case 187: gc.transitionTo(23); break;
      case 72: gc.transitionTo(16); break;
      case 74: gc.transitionTo(25, { confirmKind: 2 }); break;
      default: break;
    }
  }

  chapterUnlockLevel(gc) {
    return gc.save?.chapterUnlockFf | 0;
  }

  visibleChapterIds() {
    // Chapter builder always removes string 167 (BOO!) with d(167, true) (f.java:18636, d at f.java:4343-4360).
    return CHAPTERS_MENU_IDS.filter((id) => id !== 167);
  }

  isChapterUnlocked(gc, idx) {
    const ids = this.visibleChapterIds();
    const id = ids[idx];
    if (id == null) return false;
    const ff = this.chapterUnlockLevel(gc);
    // Capture keeps FIRST DAY grey on a save that has only reached the chapter 1 campus.
    const lockFrom = {
      156: 1, 157: 1, 167: 2, 158: 3, 159: 4, 160: 5, 161: 6, 162: 7, 163: 8, 164: 9, 165: 10, 166: 11,
    };
    const need = lockFrom[id];
    if (need == null) return false;
    if (id === 166) return ff >= 11 && !!gc.save?.gameCompleted;
    return ff > need;
  }

  isMinigameUnlocked(gc, menuIdx) {
    const strId = MINIGAMES_MENU_IDS[menuIdx];
    const bitByStr = { 188: 0, 190: 1, 189: 2, 191: 3, 192: 4, 193: 5, 194: 6 };
    const bit = bitByStr[strId];
    if (bit == null) return false;
    return (((gc.save?.minigamesMask | 0) >> bit) & 1) === 1;
  }

  updateCharSelect(gc) {
    const inp = gc.input;
    if (!this.kbOpen) {
      if (inp.leftP || inp.rightP || inp.lP || inp.rP) {
        this.charIdx = this.charIdx === 0 ? 1 : 0; // EXACTLY 2 playable characters
        gc.state.playerGender = this.charIdx;
        this.nameBuf = safeStr(gc, this.charIdx === 0 ? 560 : 559, this.charIdx === 0 ? "Lena" : "Ben");
        gc.audio?.play(10, false);
      }
      if (inp.bP || this.backButtonHit(inp)) {
        gc.audio?.play(10, false);
        gc.transitionTo(6);
        return;
      }
      if (inp.pointerJustDown) {
        if (hitRect(inp.pointerX, inp.pointerY, 108, 48, 88, 104)) {
          if (this.charIdx === 0) { this.kbOpen = true; this.kbCursor = 27; }
          else { this.charIdx = 0; gc.state.playerGender = 0; this.nameBuf = safeStr(gc, 560, "Lena"); }
          gc.audio?.play(11, false);
        } else if (hitRect(inp.pointerX, inp.pointerY, 204, 48, 88, 104)) {
          if (this.charIdx === 1) { this.kbOpen = true; this.kbCursor = 27; }
          else { this.charIdx = 1; gc.state.playerGender = 1; this.nameBuf = safeStr(gc, 559, "Ben"); }
          gc.audio?.play(11, false);
        }
        return;
      }
      if (inp.aP || inp.startP) {
        this.kbOpen = true;
        this.kbCursor = 0;
        this.kbMoved = false;
        gc.audio?.play(11, false);
      }
      return;
    }

    // 4x7 A-Z keyboard + direct keyboard typing
    if (inp.typedChar && /^[a-zA-Z]$/.test(inp.typedChar) && this.nameBuf.length < 8) {
      const ch = this.nameBuf.length === 0 ? inp.typedChar.toUpperCase() : inp.typedChar.toLowerCase();
      this.nameBuf += ch;
      gc.audio?.play(10, false);
      return;
    }
    if (inp.backspaceP) {
      if (this.nameBuf.length > 0) this.nameBuf = this.nameBuf.slice(0, -1);
      else this.kbOpen = false;
      return;
    }

    const r = Math.floor(this.kbCursor / 7);
    const c = this.kbCursor % 7;
    if (inp.leftP) { this.kbCursor = r * 7 + ((c + 6) % 7); this.kbMoved = true; gc.audio?.play(10, false); }
    if (inp.rightP) { this.kbCursor = r * 7 + ((c + 1) % 7); gc.audio?.play(10, false); }
    if (inp.upP) { this.kbCursor = ((r + 3) % 4) * 7 + c; gc.audio?.play(10, false); }
    if (inp.downP) { this.kbCursor = ((r + 1) % 4) * 7 + c; gc.audio?.play(10, false); }

    if (inp.bP) {
      if (this.nameBuf.length > 0) this.nameBuf = this.nameBuf.slice(0, -1);
      else this.kbOpen = false;
      return;
    }

    if (inp.pointerJustDown) {
      const kbX = this.charIdx === 0 ? 93 : 5;
      const cellW = 43;
      const cellH = 40;
      for (let i = 0; i < 26; i++) {
        const rr = Math.floor(i / 7);
        const cc = i % 7;
        const x = kbX + cc * cellW;
        const y = rr * cellH;
        if (hitRect(inp.pointerX, inp.pointerY, x, y, cellW - 2, cellH - 2)) {
          this.kbCursor = i;
          this.pressKbCell(gc, i);
          return;
        }
      }
      // Capture: tick is the left softkey at about (25, 222). Backspace is the right softkey.
      if (hitRect(inp.pointerX, inp.pointerY, 3, 197, 60, 40) && this.nameBuf.length >= 2) {
        this.confirmNewCharacter(gc);
        return;
      }
      if (hitRect(inp.pointerX, inp.pointerY, 337, 197, 60, 40)) {
        if (this.nameBuf.length > 0) this.nameBuf = this.nameBuf.slice(0, -1);
        else this.kbOpen = false;
        return;
      }
      return;
    }

    if ((inp.startP || inp.lP) && this.nameBuf.length >= 2) {
      this.confirmNewCharacter(gc);
      return;
    }
    if (inp.aP) {
      if (this.nameBuf.length >= 2 && !this.kbMoved) this.confirmNewCharacter(gc);
      else this.pressKbCell(gc, this.kbCursor);
    }
  }

  pressKbCell(gc, idx) {
    if (idx < 26) {
      if (this.nameBuf.length < 8) {
        const ch = String.fromCharCode((this.nameBuf.length === 0 ? 65 : 97) + idx);
        this.nameBuf += ch;
        gc.audio?.play(10, false);
      }
    } else if (idx === 26) {
      this.nameBuf = this.nameBuf.slice(0, -1);
      gc.audio?.play(10, false);
    } else if (this.nameBuf.length >= 2) {
      this.confirmNewCharacter(gc);
    }
  }

  confirmNewCharacter(gc) {
    gc.state.playerGender = this.charIdx;
    gc.state.playerName = this.nameBuf.trim() || (this.charIdx === 0 ? "Lena" : "Ben");
    gc.save.gender = this.charIdx;
    gc.save.playerName = gc.state.playerName;
    gc.save.chapterP = 11;
    gc.save.roomQ = 5;
    gc.save.hasSavedGame = true;
    gc.audio?.play(11, false);
    this.pendingLoad = { chapterP: 11, roomQ: -1, opts: { newGame: true } };
    gc.transitionTo(4, { loadMode: 1, loadTarget: 15, loadTotal: 24 });
  }

  updatePause(gc) {
    const inp = gc.input;
    if (this.pauseInspectFriend) {
      if (inp.bP || inp.pointerJustDown) { this.pauseInspectFriend = false; return; }
      if (inp.aP || inp.rightP) {
        if (++this.pauseFriendPage >= 3) { this.pauseInspectFriend = false; this.pauseFriendPage = 0; }
      }
      if (inp.leftP && this.pauseFriendPage > 0) this.pauseFriendPage--;
      return;
    }

    if (inp.leftP || inp.lP) {
      this.pauseTab = (this.pauseTab + 5) % 6;
      this.pauseCursor = 0;
      gc.audio?.play(10, false);
      return;
    }
    if (inp.rightP || inp.rP) {
      this.pauseTab = (this.pauseTab + 1) % 6;
      this.pauseCursor = 0;
      gc.audio?.play(10, false);
      return;
    }
    if (inp.bP || this.backButtonHit(inp)) {
      gc.audio?.play(10, false);
      gc.transitionTo(15);
      return;
    }

    const tabCounts = [PAUSE_MENU_IDS.length, 3, 15, 13, 15, ACHIEVEMENT_STR_IDS.length];
    const cnt = tabCounts[this.pauseTab] || 1;
    if (inp.upP || inp.downP) {
      if (this.pauseCursor < 0) this.pauseCursor = 0;
      else if (inp.upP) this.pauseCursor = (this.pauseCursor + cnt - 1) % cnt;
      else this.pauseCursor = (this.pauseCursor + 1) % cnt;
      gc.audio?.play(10, false);
    }

    if (inp.pointerJustDown) {
      // Top tab click zones
      if (inp.pointerY >= 0 && inp.pointerY <= 34) {
        const ti = Math.floor((inp.pointerX - 40) / 53);
        if (ti >= 0 && ti < 6) {
          this.pauseTab = ti;
          this.pauseCursor = 0;
          gc.audio?.play(10, false);
          return;
        }
      }
      if (this.pauseTab !== 0 && !this.pauseInspectFriend) {
        // touch36 57/59/55 nav cluster anchored at (325, 110)
        if (hitRect(inp.pointerX, inp.pointerY, 310, 82, 42, 44)) {
          this.pauseCursor = this.pauseCursor < 0 ? 0 : (this.pauseCursor + cnt - 1) % cnt;
          gc.audio?.play(10, false);
          return;
        }
        if (hitRect(inp.pointerX, inp.pointerY, 310, 132, 42, 44)) {
          this.pauseCursor = this.pauseCursor < 0 ? 0 : (this.pauseCursor + 1) % cnt;
          gc.audio?.play(10, false);
          return;
        }
        if (this.pauseTab === 3 && hitRect(inp.pointerX, inp.pointerY, 260, 165, 52, 42)) {
          const own = gc.state.playerGender === 0 ? 7 : 0;
          if (this.pauseCursor !== own && ((gc.save.friendProfilesMask >> this.pauseCursor) & 1)) {
            this.pauseInspectFriend = true;
            this.pauseFriendIdx = this.pauseCursor;
            this.pauseFriendPage = 0;
            gc.audio?.play(11, false);
          }
          return;
        }
      }
      if (this.pauseTab === 0) {
        for (let i = 0; i < PAUSE_MENU_IDS.length; i++) {
          if (hitRect(inp.pointerX, inp.pointerY, 108, 52 + i * 29, 184, 25)) {
            this.pauseCursor = i;
            this.activatePauseMenu(gc, PAUSE_MENU_IDS[i]);
            return;
          }
        }
      }
      return;
    }

    if (inp.aP || inp.startP) {
      if (this.pauseCursor < 0) {
        this.pauseCursor = 0;
        return;
      }
      if (this.pauseTab === 0) {
        this.activatePauseMenu(gc, PAUSE_MENU_IDS[this.pauseCursor]);
      } else if (this.pauseTab === 3) {
        const own = gc.state.playerGender === 0 ? 7 : 0;
        if (this.pauseCursor !== own && ((gc.save.friendProfilesMask >> this.pauseCursor) & 1)) {
          this.pauseInspectFriend = true;
          this.pauseFriendIdx = this.pauseCursor;
          this.pauseFriendPage = 0;
        }
      }
    }
  }

  activatePauseMenu(gc, id) {
    gc.audio?.play(11, false);
    if (id === 96) gc.transitionTo(15);
    else if (id === 69) gc.transitionTo(13);
    else if (id === 70) gc.transitionTo(24, { caller: 12 });
    else if (id === 61) gc.transitionTo(25, { confirmKind: 4 });
    else if (id === 74) gc.transitionTo(25, { confirmKind: 3 });
  }

  updateConfirm(gc) {
    const inp = gc.input;
    if (inp.upP || inp.downP || inp.leftP || inp.rightP) {
      this.confirmCursor = this.confirmCursor === 0 ? 1 : 0;
      gc.audio?.play(10, false);
    }
    if (inp.bP && this.confirmKind !== 1) {
      gc.audio?.play(10, false);
      if (this.confirmKind === 5) gc.transitionTo(8);
      else if (this.confirmKind === 3 || this.confirmKind === 4) gc.transitionTo(12);
      else gc.transitionTo(6);
      return;
    }
    if (inp.pointerJustDown) {
      if (hitRect(inp.pointerX, inp.pointerY, 108, 128, 184, 26)) this.confirmCursor = 0;
      else if (hitRect(inp.pointerX, inp.pointerY, 108, 158, 184, 26)) this.confirmCursor = 1;
      else return;
    } else if (!inp.aP && !inp.startP) {
      return;
    }
    if (this.confirmCursor < 0) return;

    const yes = this.confirmCursor === 0;
    gc.audio?.play(11, false);
    switch (this.confirmKind) {
      case 1: // BootSoundPrompt
        gc.save.soundOn = yes;
        gc.audio?.setEnabled(yes);
        gc.saveGame(false);
        gc.transitionTo(3);
        break;
      case 2: // ExitToTitle
        if (yes) gc.transitionTo(3);
        else gc.transitionTo(6);
        break;
      case 3: // SaveAndExitToTitle
        if (yes) { gc.saveGame(true); gc.transitionTo(3); }
        else gc.transitionTo(12);
        break;
      case 4: // SaveAndMainMenu
        if (yes) { gc.saveGame(true); gc.transitionTo(6); }
        else gc.transitionTo(12);
        break;
      case 5: // ResetGame
        if (yes) { gc.resetGame(); gc.showToast("Game Reset!"); }
        gc.transitionTo(8);
        break;
      case 6: // OverwriteNewGame
        if (yes) gc.transitionTo(7);
        else gc.transitionTo(6);
        break;
      default:
        gc.transitionTo(6);
        break;
    }
  }

  updateCredits(gc, dtMs) {
    const inp = gc.input;
    if (!this.creditsShowReport) {
      if (inp.aP || inp.startP || inp.pointerJustDown) {
        this.creditsShowReport = true;
        return false;
      }
      const speed = inp.down ? 4 : (inp.up ? -2 : 2);
      this.creditsScrollY -= (speed * dtMs) / 36;
      if (this.creditsScrollY < -950) this.creditsShowReport = true;
      return false;
    }
    if (this.creditsPhase === 0) {
      this.creditsCardX += (dtMs * 160) >> 10;
      if (this.creditsCardX >= 0) { this.creditsCardX = 0; this.creditsPhase = 1; }
    } else if (this.creditsPhase === 1) {
      this.creditsSlideX -= (dtMs * 75) >> 10;
      if (this.creditsSlideX <= -50) {
        const lv = gc.world?.reputation?.level ?? 0;
        const bq = lv >= 18 ? 5 : lv >= 16 ? 4 : lv >= 14 ? 3 : lv >= 12 ? 2 : lv >= 8 ? 1 : 0;
        this.creditsSlideY = 197 - 24 * bq;
        this.creditsPhase = 2;
      }
    } else if (this.creditsPhase === 2) {
      this.creditsSlideX += (dtMs * 75) >> 10;
      const lv = gc.world?.reputation?.level ?? 0;
      const bq = lv >= 18 ? 5 : lv >= 16 ? 4 : lv >= 14 ? 3 : lv >= 12 ? 2 : lv >= 8 ? 1 : 0;
      if (this.creditsSlideX >= 18 + (5 - bq) * 40) this.creditsPhase = 3;
    } else if (this.creditsPhase === 3) {
      this.creditsPhase = 4;
    } else if (inp.aP || inp.startP || inp.pointerJustDown) {
      return true;
    }
    return false;
  }

  // ---------- Renderers (1:1 Gameloft sprites) ----------
  render(gc, ctx) {
    const st = gc.state.gameState;
    if (st === 1) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
    } else if (st === 2) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      if (!drawSpriteFrame(gc.sprites?.logo6, ctx, 0, 106, 95, 0, 0)) {
        ctx.fillStyle = "#111";
        ctx.font = "bold 24px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("gameloft", 200, 126);
        ctx.textAlign = "left";
      }
    } else if (st === 3) {
      this.ensureBgCache(gc);
      if (this.titleCanvas) {
        ctx.drawImage(this.titleCanvas, 0, 0, W, H);
      } else {
        ctx.fillStyle = "#181036";
        ctx.fillRect(0, 0, W, H);
      }
      if ((Math.floor(gc.state.nowMs) & 512) !== 0) {
        drawBitmapText(
          gc.sprites?.font3 || gc.sprites?.font2,
          ctx,
          safeStr(gc, 38, "PRESS TO START").toUpperCase(),
          200, 202, 0, 3
        );
      }
      drawSpriteFrame(gc.sprites?.touch36, ctx, 86, 200, 230, 0, 0);
    } else if (st === 4) {
      this.drawLoading(gc, ctx);
    } else if (st === 6) {
      const items = this.getMainMenuItems(gc);
      const labels = items.map((id) => safeStr(gc, id, `MENU ${id}`));
      const shell = this.drawMenuShell(gc, ctx, 6, 115, safeStr(gc, 61, "MAIN MENU"));
      this.drawMenuList(gc, ctx, items, labels, this.cursor, this.scroll, shell.listCenterY, shell.clipTop, shell.clipH, 30, null, 4);
    } else if (st === 7) {
      this.drawCharSelect(gc, ctx);
    } else if (st === 8 || st === 13) {
      const items = st === 13 ? PAUSE_OPTIONS_IDS : OPTIONS_MENU_IDS;
      const labels = items.map((id) => safeStr(gc, id, `OPT ${id}`));
      const shell = this.drawMenuShell(gc, ctx, st, 115, safeStr(gc, 69, "OPTIONS"));
      this.drawMenuList(gc, ctx, items, labels, this.cursor, 0, shell.listCenterY, shell.clipTop, shell.clipH, 28);
    } else if (st === 11 || st === 14) {
      const titleId = this.optionKind === 1 ? 29 : (this.optionKind === 2 ? 87 : 206);
      const shell = this.drawMenuShell(gc, ctx, st, 115, safeStr(gc, titleId, "SETTING"));
      this.drawMenuList(gc, ctx, [34, 35], [safeStr(gc, 34, "ON"), safeStr(gc, 35, "OFF")], this.toggleCursor, 0, shell.listCenterY, shell.clipTop, shell.clipH, 30);
    } else if (st === 9) {
      const ids = this.visibleChapterIds();
      const labels = ids.map((id) => safeStr(gc, id, `CH ${id}`));
      const shell = this.drawMenuShell(gc, ctx, 6, 115, safeStr(gc, 75, "CHAPTERS"));
      this.drawMenuList(gc, ctx, ids, labels, this.cursor, this.scroll, shell.listCenterY, shell.clipTop, shell.clipH, 30, (i) => !this.isChapterUnlocked(gc, i), 4, false);
      this.drawBackButton(gc, ctx);
    } else if (st === 23) {
      const labels = MINIGAMES_MENU_IDS.map((id) => safeStr(gc, id, `MG ${id}`));
      const shell = this.drawMenuShell(gc, ctx, 23, 115, safeStr(gc, 187, "MINI-GAMES"));
      this.drawMenuList(gc, ctx, MINIGAMES_MENU_IDS, labels, this.cursor, this.scroll, shell.listCenterY, shell.clipTop, shell.clipH, 30, (i) => !this.isMinigameUnlocked(gc, i), 4);
      this.drawBackButton(gc, ctx);
    } else if (st === 12) {
      this.drawPauseMenu(gc, ctx);
    } else if (st === 16) {
      this.ensureBgCache(gc);
      if (this.menuBgCanvas) ctx.drawImage(this.menuBgCanvas, 0, 0);
      const txt = expandSimple(safeStr(gc, 100, "High School Hook Ups"), gc);
      this.drawWrappedLines(gc.sprites?.font2, ctx, txt, 200, this.aboutScrollY, 340, 0, 17);
      this.drawBackButton(gc, ctx);
    } else if (st === 24) {
      this.drawHelp(gc, ctx);
    } else if (st === 25) {
      this.drawConfirm(gc, ctx);
    } else if (st === 21) {
      this.drawMinimap(gc, ctx);
    }
  }

  drawWrappedLines(font, ctx, text, x, y, maxW, pal, anchor, clipRect = null) {
    const lines = font?.wrapText ? font.wrapText(text, maxW) : String(text).split("\n");
    const lh = font?.lineStep ? font.lineStep() : (font?.lineHeight ? font.lineHeight() : 14);
    if (clipRect) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(...clipRect);
      ctx.clip();
    }
    for (let i = 0; i < lines.length; i++) {
      const ly = y + i * lh;
      if (ly < -20 || ly > H + 20) continue;
      const lineTxt = typeof lines[i] === "string" ? lines[i] : (lines[i]?.text ?? "");
      drawBitmapText(font, ctx, lineTxt, x, ly, pal, anchor);
    }
    if (clipRect) ctx.restore();
  }

  drawLoadBar(ctx, ui9, pct, drawFrame = true) {
    // Loading fill starts at x=61, y=222, width 283, ten gradient rows (f.java:90-99, f.java:12653-12762).
    if (drawFrame) drawSpriteFrame(ui9, ctx, 164, 200, 240, 0, 0);
    const fillW = Math.round(283 * Math.max(0, Math.min(1, pct)));
    if (fillW <= 0) return;
    const rows = ["#ffe65b", "#ffe65b", "#ffe65b", "#ffe65b", "#ffe65b", "#ffbb4f", "#ffa500", "#ffa500", "#ffa500", "#ffbb4f"];
    for (let r = 0; r < rows.length; r++) {
      ctx.fillStyle = rows[r];
      ctx.fillRect(61, 222 + r, fillW, 1);
    }
  }

  drawLoading(gc, ctx) {
    const ui9 = gc.sprites?.ui9;
    const pct = this.loadTotal > 0 ? Math.min(1, this.loadStep / this.loadTotal) : 1;
    if (this.loadMode === 0) {
      // Boot load after the splash is the checker field and the yellow bar only (f.java:1747-1764).
      this.ensureBgCache(gc);
      if (this.menuBgCanvas) ctx.drawImage(this.menuBgCanvas, 0, 0);
      this.drawLoadBar(ctx, ui9, pct);
      return;
    }
    if (this.loadMode === 1) {
      // Chapter load: hallway plate, calendar, intro quote, LOADING, progress (f.java:1823-1896).
      this.ensureBgCache(gc);
      if (this.menuBgCanvas) ctx.drawImage(this.menuBgCanvas, 0, 0);
      const chapterIdx = Math.max(0, (this.pendingLoad?.chapterP || gc.state.chapterP || 11) - 11);
      const date = CHAPTER_DATES[Math.min(chapterIdx, CHAPTER_DATES.length - 1)] || [0, 10];
      drawSpriteAnim(ui9, ctx, 66, 0, 350, 177, 0, 0);
      const tens = Math.floor(date[1] / 10);
      const ones = date[1] % 10;
      drawSpriteFrame(ui9, ctx, 237 + tens, 347, 203, 0, 0);
      drawSpriteFrame(ui9, ctx, 237 + ones, 359, 203, 0, 0);
      drawBitmapText(gc.sprites?.font1 || gc.sprites?.font2, ctx, safeStr(gc, 196 + date[0], "SEP"), 353, 193, 0, 33);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 160, 400, 2);
      ctx.fillRect(0, 215, 400, 2);
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(0, 162, 400, 53);
      const quote = expandSimple(safeStr(gc, 519 + chapterIdx, this.loadTipText), gc);
      this.drawWrappedLines(gc.sprites?.font2, ctx, quote, 10, 185, 310, 0, 16);
      drawBitmapText(gc.sprites?.font3 || gc.sprites?.font2, ctx, safeStr(gc, 36, "LOADING...").toUpperCase(), 200, 145, 0, 3);
      this.drawLoadBar(ctx, ui9, pct);
      return;
    }
    const shell = this.drawMenuShell(gc, ctx, 4, 115, safeStr(gc, 36, "LOADING..."));
    this.drawWrappedLines(gc.sprites?.font2, ctx, this.loadTipText, 200, Math.max(shell.clipTop + 6, 65), 175, 0, 17);

    // Original loading plaque & mascot (ui9 frame 160 + anim 26 at (200, 240))
    drawSpriteFrame(ui9, ctx, 160, 200, 240, 0, 0);
    this.drawLoadBar(ctx, ui9, pct, false);
    const anim26Cnt = Math.max(1, ui9?.anims?.[26]?.count || 1);
    drawSpriteAnim(ui9, ctx, 26, Math.floor(this.panelAnimMs / 90) % anim26Cnt, 200, 240, 0, 0);
  }

  drawCharPortrait(gc, ctx, barTop = 158) {
    const pIdx = this.charIdx === 0 ? 7 : 0;
    const port = gc.sprites?.portrait?.(pIdx);
    const portSpr = port?.sprite || port;
    if (!portSpr) return;
    const mm = portSpr.mmSlots && portSpr.mmSlots[1] ? 1 : (port?.mm ?? null);
    const bounds = portSpr.getFrameBounds ? portSpr.getFrameBounds(0, 0, mm) : null;
    // Portrait stands on the pink strip, above the dialog box.
    const py = bounds ? barTop - bounds.maxY : barTop;
    drawSpriteFrame(portSpr, ctx, 0, this.charIdx === 0 ? 0 : 400, py, 0, 0, mm);
  }

  drawNamePlateBox(gc, ctx, bio, nameMode) {
    const ui9 = gc.sprites?.ui9;
    // Character select and name entry use the open dialog box (f.java:18254, f.java:18446).
    const animId = this.charIdx === 0 ? 4 : 1;
    if (!drawSpriteAnim(ui9, ctx, animId, 0, 200, 130, 0, 0)) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(4, 158, 392, 76);
      ctx.strokeStyle = "#000000";
      ctx.strokeRect(4.5, 158.5, 391, 75);
      ctx.fillStyle = this.charIdx === 0 ? "#f4a0c8" : "#7ec8f0";
      ctx.fillRect(4, 158, 392, 16);
    }
    if (!nameMode) {
      const plate = safeStr(gc, this.charIdx === 0 ? 560 : 559, this.charIdx === 0 ? "LENA" : "BEN").toUpperCase();
      drawBitmapText(gc.sprites?.font3 || gc.sprites?.font2, ctx, plate, 392, 164, 0, 10);
    }
    this.drawCharPortrait(gc, ctx, 158);
    if (!nameMode && bio) {
      this.drawWrappedLines(gc.sprites?.font1 || gc.sprites?.font2, ctx, bio, 8, 184, 300, 0, 20);
    }
  }

  drawCharSelect(gc, ctx) {
    this.ensureBgCache(gc);
    if (this.menuBgCanvas) ctx.drawImage(this.menuBgCanvas, 0, 0);
    const ui9 = gc.sprites?.ui9;
    const f2 = gc.sprites?.font2;
    const f1 = gc.sprites?.font1 || f2;
    const f3 = gc.sprites?.font3 || f2;

    if (!this.kbOpen) {
      // Same notebook as the main menu, including the spiral binding.
      this.drawMenuShell(gc, ctx, 6, 102, safeStr(gc, 155, "SELECT CHARACTER"), false);
      // Selection arrow over active character (f.java:17151-17154)
      const anim27Cnt = Math.max(1, ui9?.anims?.[27]?.count || 1);
      drawSpriteAnim(ui9, ctx, 27, Math.floor(this.panelAnimMs / 100) % anim27Cnt, this.charIdx === 0 ? 152 : 248, 68, 0, 0);

      // EXACTLY 2 playable characters: Lena (arch=3, mm=12, x=152) & Ben (arch=2, mm=11, x=248)
      const frame = Math.floor(this.panelAnimMs / 120) % 6;
      const lena = gc.sprites?.charBody?.(3);
      const ben = gc.sprites?.charBody?.(2);
      const lenaSpr = lena?.sprite || lena;
      const benSpr = ben?.sprite || ben;
      if (lenaSpr) drawSpriteAnim(lenaSpr, ctx, 1, frame, 152, 134, 0, 0, 12);
      if (benSpr) drawSpriteAnim(benSpr, ctx, 1, frame, 248, 134, 0, 0, 11);

      const bio = expandSimple(safeStr(gc, this.charIdx === 0 ? 1119 : 1120, ""), gc);
      this.drawNamePlateBox(gc, ctx, bio, false);
      this.drawBackButton(gc, ctx);
    }

    if (this.kbOpen) {
      this.drawNamePlateBox(gc, ctx, "", true);
    } else {
      this.drawCharPortrait(gc, ctx);
    }

    if (this.kbOpen) {
      // Exact 4x7 A-Z keyboard from /7[47] (f.java:943-979)
      const kb37 = gc.sprites?.kb37;
      const kbX = this.charIdx === 0 ? 93 : 5;
      for (let i = 0; i < 26; i++) {
        const rr = Math.floor(i / 7);
        const cc = i % 7;
        const x = kbX + cc * 43 + 5;
        const y = rr * 40 + 5;
        const sel = i === this.kbCursor;
        if (kb37) drawSpriteFrame(kb37, ctx, i * 2 + (sel ? 1 : 0), x, y, 0, 0);
      }

      const prefix = safeStr(gc, 1721, "Enter your name: ") + this.nameBuf;
      drawBitmapText(f2, ctx, prefix, 78, 206, 0, 6);
      // Font frame for '_' is empty, so the cursor is a short underscore after the name.
      const nameW = f2?.measureWidth ? f2.measureWidth(prefix) : prefix.length * 7;
      if ((Math.floor(gc.state.nowMs) & 256) !== 0 || this.nameBuf.length > 0) {
        ctx.fillStyle = "#000000";
        ctx.fillRect(78 + nameW + 1, 214, 7, 2);
      }
      // Capture: tick on the left, backspace on the right. Portrait stays above the tick.
      drawSpriteFrame(gc.sprites?.touch36, ctx, 39, 2, 238, 0, 0);
      if (this.nameBuf.length >= 2) drawSpriteFrame(gc.sprites?.touch36, ctx, 65, 400, 239, 0, 0);
    }
  }

  drawPauseMenu(gc, ctx) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, W, H);
    const ui9 = gc.sprites?.ui9;
    const f1 = gc.sprites?.font1;
    const f2 = gc.sprites?.font2;
    const f3 = gc.sprites?.font3 || f2;

    // Exact original 6-tab binder frames: 215 + (bj << 1) at (200, 120)
    drawSpriteFrame(ui9, ctx, 215 + (this.pauseTab << 1), 200, 120, 0, 0);
    if (this.pauseTab !== 0) {
      drawBitmapText(f3, ctx, expandSimple(safeStr(gc, 1219 + this.pauseTab - 1, "PAUSE"), gc).toUpperCase(), 200, 40, 0, 3);
    }

    if (this.pauseTab === 0) {
      const labels = PAUSE_MENU_IDS.map((id) => safeStr(gc, id, `M ${id}`));
      this.drawMenuList(gc, ctx, PAUSE_MENU_IDS, labels, this.pauseCursor, 0, 125, 48, 175, 33, null, 5);
      this.drawBackButton(gc, ctx);
    } else if (this.pauseTab === 1) {
      const qs = gc.narrative?.quests || [];
      let y = 63;
      for (let i = 0; i < 3; i++) {
        const sid = qs[i]?.[0] ?? 0;
        const txt = sid > 0 ? "- " + expandSimple(safeStr(gc, sid, ""), gc) : "-";
        this.drawWrappedLines(f2, ctx, txt, 65, y, 270, sid > 0 ? 0 : 2, 20);
        y += 36;
      }
    } else if (this.pauseTab === 2) {
      const items = gc.world?.backpack?.items || [];
      for (let i = 0; i < 5; i++) {
        const idx = Math.floor(this.pauseCursor / 5) * 5 + i;
        if (idx >= 15) break;
        const itemId = items[idx] ?? -1;
        const y = 66 + i * 21;
        const txt = itemId >= 0 ? safeStr(gc, getItemStrId(itemId), `ITEM ${itemId}`) : "-";
        // Inventory list uses palette 4 for selected and unselected rows (f.java:19342, var4=89128960).
        drawBitmapText(f1 || f2, ctx, txt, 50, y, 4, 20);
      }
      const selId = items[this.pauseCursor] ?? -1;
      if (selId >= 0) {
        const iconSpr = selId < 100 ? gc.sprites?.itemGlobal7 : gc.sprites?.itemChapter?.(gc.state.chapterP);
        drawSpriteFrame(iconSpr, ctx, selId % 100, 320, 195, 0, 0);
        this.drawWrappedLines(f1 || f2, ctx, safeStr(gc, getItemStrId(selId) + 1, ""), 50, 175, 195, 0, 20);
      }
    } else if (this.pauseTab === 3) {
      const own = gc.state.playerGender === 0 ? 7 : 0;
      const mask = gc.save?.friendProfilesMask || 0;
      if (this.pauseInspectFriend) {
        const p = gc.sprites?.portrait?.(this.pauseFriendIdx);
        const pSpr = p?.sprite || p;
        if (pSpr) {
          const mm = pSpr.mmSlots && pSpr.mmSlots[1] ? 1 : (p?.mm ?? null);
          const flip = this.pauseFriendIdx === 7 ? 0 : 1;
          drawSpriteFrame(pSpr, ctx, 0, 0, 201, 0, flip, mm);
        }
        const base = 1128 + (this.pauseFriendIdx === 13 ? 12 : this.pauseFriendIdx) * 7;
        drawBitmapText(f2, ctx, expandSimple(safeStr(gc, base, ""), gc), 130, 68, 0, 20);
        const friendTextClip = [118, 92, 188, 82];
        this.drawWrappedLines(f1 || f2, ctx, expandSimple(safeStr(gc, base + 1 + this.pauseFriendPage * 2, ""), gc), 130, 96, 180, 0, 20, friendTextClip);
        this.drawWrappedLines(f1 || f2, ctx, expandSimple(safeStr(gc, base + 2 + this.pauseFriendPage * 2, ""), gc), 130, 136, 180, 0, 20, friendTextClip);
      } else {
        const visibleRows = 5;
        const start = Math.max(0, Math.min(13 - visibleRows, this.pauseCursor - 4));
        ctx.save();
        ctx.beginPath();
        ctx.rect(42, 61, 316, 102);
        ctx.clip();
        for (let i = 0; i < visibleRows && start + i < 13; i++) {
          const idx = start + i;
          const got = idx !== own && ((mask >> idx) & 1);
          // Friends list palettes: locked rows use 2, unlocked rows use 4, selected or not (f.java:19361, var4=89141248; f.java:4690-4695, 4711-4714).
          const label = got ? expandSimple(safeStr(gc, FRIEND_STR_IDS[idx], ""), gc) : safeStr(gc, 1715, "???");
          drawBitmapText(f2, ctx, label, 65, 68 + i * 20, got ? 4 : 2, 20);
        }
        ctx.restore();
      }
    } else if (this.pauseTab === 4) {
      // Diary list: 3 visible cards, blue dot, selected card uses the larger frame (f.java:19164-19166, f.java:19380-19385).
      const mask = gc.save?.collectibles?.[0] || 0;
      const ui11 = gc.sprites?.ui11;
      const start = Math.max(0, Math.min(this.pauseCursor, 12));
      const scroll = Math.max(0, Math.min(12, this.pauseCursor - 1));
      for (let i = 0; i < 3 && scroll + i < 15; i++) {
        const idx = scroll + i;
        const found = (mask >> idx) & 1;
        const sel = idx === this.pauseCursor;
        const y = 78 + i * 35;
        drawSpriteFrame(ui11, ctx, sel ? 15 : 14, 200, y, 0, 0);
        const cardLeft = sel ? 99 : 121;
        drawSpriteFrame(ui9, ctx, found ? 10 : 11, cardLeft + 16, y, 0, 0);
        const page = safeStr(gc, 948, "Diary Page %i").replace("%i", String(idx + 1));
        drawBitmapText(f2, ctx, page, cardLeft + 28, y, found ? (sel ? 0 : 1) : 2, 6);
      }
      if ((mask >> this.pauseCursor) & 1) {
        this.drawWrappedLines(
          f1 || f2, ctx, expandSimple(safeStr(gc, 933 + this.pauseCursor, ""), gc),
          50, 190, 210, 0, 16, [42, 174, 316, 32],
        );
      }
    } else {
      const mask = gc.save?.achievementsMask || 0;
      const start = Math.max(0, this.pauseCursor - 4);
      for (let i = 0; i < 5 && start + i < ACHIEVEMENT_STR_IDS.length; i++) {
        const idx = start + i;
        const got = (mask >> idx) & 1;
        drawBitmapText(f2, ctx, safeStr(gc, got ? ACHIEVEMENT_STR_IDS[idx] : 1266, "LOCKED"), 65, 68 + i * 19, idx === this.pauseCursor ? 0 : (got ? 1 : 2), 20);
      }
      if ((mask >> this.pauseCursor) & 1) {
        this.drawWrappedLines(f1 || f2, ctx, safeStr(gc, 1225 + (this.pauseCursor << 1), ""), 50, 190, 284, 0, 20);
      }
    }

    drawBitmapText(f1 || f2, ctx, formatPlayTime(gc.save?.playTimeMs), 200, 218, 0, 3);
    if (this.pauseTab !== 0) this.drawBackButton(gc, ctx);

    if (this.pauseTab !== 0 && this.pauseTab !== 1 && !this.pauseInspectFriend) {
      drawSpriteFrame(gc.sprites?.touch36, ctx, 57, 325, 110, 0, 0);
      drawSpriteFrame(gc.sprites?.touch36, ctx, 59, 325, 110, 0, 0);
      if (this.pauseTab === 3) {
        const own = gc.state.playerGender === 0 ? 7 : 0;
        const mask = gc.save?.friendProfilesMask || 0;
        if (this.pauseCursor !== own && ((mask >> this.pauseCursor) & 1)) {
          drawSpriteFrame(gc.sprites?.touch36, ctx, 55, 325, 110, 0, 0);
        }
      }
    }
  }

  drawHelp(gc, ctx) {
    const shell = this.drawMenuShell(gc, ctx, 24, 120, safeStr(gc, 70, "HELP"));
    this.drawWrappedLines(
      gc.sprites?.font2 || gc.sprites?.font1,
      ctx,
      expandSimple(safeStr(gc, 913 + this.helpPage, ""), gc),
      113, shell.clipTop + 4, 175, 0, 20
    );
    drawBitmapText(gc.sprites?.font2, ctx, `${this.helpPage + 1}/11`, 200, 174, 0, 17);
    if (this.helpPage > 0) drawSpriteFrame(gc.sprites?.touch36, ctx, 63, 128, 181, 0, 0);
    if (this.helpPage < 10) drawSpriteFrame(gc.sprites?.touch36, ctx, 61, 272, 181, 0, 0);
    this.drawBackButton(gc, ctx);
  }

  drawConfirm(gc, ctx) {
    const pairs = {
      1: [29, 28],
      2: [74, 39],
      3: [74, 39],
      4: [61, 98],
      5: [86, 89],
      6: [63, 42],
    };
    const [tId, bId] = pairs[this.confirmKind] || [29, 28];
    this.ensureBgCache(gc);
    // Sound prompt sits on the title hallway (f.java:20499-20500). In-game confirms draw over the live scene (f.java:20501-20502).
    if (this.confirmKind === 1 && this.titleCanvas) {
      ctx.drawImage(this.titleCanvas, 0, 0, W, H);
    } else if ((this.confirmKind === 3 || this.confirmKind === 4) && gc.world?.render) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, W, H);
      gc.world.render(ctx, gc);
      // Confirm init sets right softkey aI=-1 with a(-1, -1, false) (f.java:20396), so no pause button is drawn (f.java:4228).
      this.drawHud(gc, ctx, false);
    }
    // Confirm notebook is centered at y=120. Question sits 36px above the list center; YES/NO sit 24px below it (f.java:20517-20563).
    const shell = this.drawMenuShell(gc, ctx, 25, 120, safeStr(gc, tId, "CONFIRM"));
    this.drawWrappedLines(gc.sprites?.font2, ctx, safeStr(gc, bId, "Are you sure?"), 200, shell.listCenterY - 36, 175, 0, 17);
    this.drawMenuList(gc, ctx, [6, 7], [safeStr(gc, 6, "YES"), safeStr(gc, 7, "NO")], this.confirmCursor, 0, shell.listCenterY + 24, shell.clipTop, shell.clipH, 30, null, 2);
  }

  drawMinimap(gc, ctx) {
    this.ensureBgCache(gc);
    if (this.menuBgCanvas) ctx.drawImage(this.menuBgCanvas, 0, 0);
    else { ctx.fillStyle = "#120c26"; ctx.fillRect(0, 0, W, H); }

    const tm = gc.tilemap;
    if (!tm) return;
    const ui9 = gc.sprites?.ui9;
    const mw = tm.width || 60;
    const mh = tm.height || 40;
    const viewX = 54, viewY = 23, viewW = 293, viewH = 161;
    // Original minimap is 3 px per tile inside the 293×161 viewport, scrolled when the map is larger (f.java:17878, f.java:19529-19551).
    const sc = this.minimapZoom;
    const maxScrollX = Math.max(0, mw - viewW / sc);
    const maxScrollY = Math.max(0, mh - viewH / sc);
    const scrollX = Math.max(0, Math.min(maxScrollX, this.minimapCamX));
    const scrollY = Math.max(0, Math.min(maxScrollY, this.minimapCamY));
    const ox = viewX + (maxScrollX === 0 ? (viewW - mw * sc) / 2 : -scrollX * sc);
    const oy = viewY + (maxScrollY === 0 ? (viewH - mh * sc) / 2 : -scrollY * sc);

    ctx.fillStyle = "#000000";
    ctx.fillRect(viewX, viewY, viewW, viewH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(viewX, viewY, viewW, viewH);
    ctx.clip();

    for (let ty = 0; ty < mh; ty++) {
      for (let tx = 0; tx < mw; tx++) {
        ctx.fillStyle = tm.getTileColor ? tm.getTileColor(tx, ty) : "#2d4c84";
        ctx.fillRect(ox + tx * sc, oy + ty * sc, Math.ceil(sc), Math.ceil(sc));
        if (tm.isSolidTile?.(tx, ty)) {
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.fillRect(ox + tx * sc, oy + ty * sc, Math.ceil(sc), Math.ceil(sc));
        }
      }
    }

    // NPC and quest markers from original minimap (ui9[68], ui9[62], ui9[70])
    const entities = gc.world?.entities || [...(gc.world?.entitiesById?.values() || [])];
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (!e || e.type !== 4 || e.hidden || e.c?.[17] !== 1) continue;
      const nx = ox + ((e.xQ8 >> 8) / 16) * sc;
      const ny = oy + ((e.yQ8 >> 8) / 16) * sc;
      if (!drawSpriteFrame(ui9, ctx, 68, nx, ny, 0, 0)) {
        ctx.fillStyle = "#56d6ff";
        ctx.fillRect(nx - 2, ny - 2, 4, 4);
      }
    }

    const px = ox + (gc.world?.getPlayerTileX?.() ?? 0) * sc;
    const py = oy + (gc.world?.getPlayerTileY?.() ?? 0) * sc;
    if (!drawSpriteFrame(ui9, ctx, 70, px, py, 0, 0)) {
      ctx.fillStyle = "#ff4ea6";
      ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
    }
    ctx.restore();

    drawSpriteFrame(ui9, ctx, 67, 200, 120, 0, 0);
    drawBitmapText(gc.sprites?.font3 || gc.sprites?.font2, ctx, safeStr(gc, 785, "MAP").toUpperCase(), 200, 6, 0, 17);
    drawBitmapText(gc.sprites?.font3 || gc.sprites?.font2, ctx, safeStr(gc, 1109 + (gc.state.roomQ - 1), `ROOM ${gc.state.roomQ}`).toUpperCase(), 200, 214, 0, 3);
  }

  // Backpack button + carousel wheel, f.java F() (6373-6678) + h.java
  // AnimCursor a[10] on a[9]=ui9 at (200,120) (f.java:3080). Unfocused:
  // gender0 anim57 idle frame140, gender1 anim53 idle frame135; entering
  // focus plays anim60/56 once then holds anim59/55; leaving focus plays
  // anim58/54 once then holds anim57/53. Empty backpack (c.b()) instead
  // blinks frame140<->264 (gender0) / 135<->263 (gender1) every 64ms on
  // anim57/53, or shows touch36 arrows at frame145/138 offsets on anim59/55.
  // Focused draws ui9 frame12 at (200,120), wheel items at y=202, touch36
  // arrows, and a time-blinked touch36 label (80/81) when the pointer hovers
  // the panel rect (f.c()). Rotating slides the old wheel by c.r (0..85)px
  // fading the outgoing slot (100*(85-r)/85) and incoming slot (remainder).
  _bpSetAnim(anim, loops) {
    if (this.bpAnimFinished || anim !== this.bpAnim) {
      this.bpAnim = anim;
      this.bpAnimFrame = 0;
      this.bpAnimTimerMs = 0;
      this.bpAnimLoopsLeft = loops;
      this.bpAnimFinished = false;
    }
  }

  _bpAdvance(spr, dtMs) {
    // h.java b(dt): while timer >= frameDur advance; loopsLeft==0 finishes.
    if (!spr || this.bpAnimFinished || this.bpAnim < 0 || dtMs <= 0) return;
    const fc = spr.getAnimFrameCount?.(this.bpAnim) || 0;
    if (fc <= 0) { this.bpAnimFinished = true; return; }
    let dur = spr.getAnimFrameDurationMs?.(this.bpAnim, this.bpAnimFrame) || 0;
    while (dur > 0 && this.bpAnimTimerMs >= dur) {
      this.bpAnimTimerMs -= dur;
      if (this.bpAnimFrame < fc - 1) {
        this.bpAnimFrame++;
      } else {
        if (this.bpAnimLoopsLeft === 0) { this.bpAnimFinished = true; return; }
        if (this.bpAnimLoopsLeft > 0) this.bpAnimLoopsLeft--;
        this.bpAnimFrame = 0;
      }
      dur = spr.getAnimFrameDurationMs?.(this.bpAnim, this.bpAnimFrame) || 0;
    }
    this.bpAnimTimerMs += dtMs;
  }

  drawBackpackHud(gc, ctx, ui9) {
    const bp = gc.world?.backpack;
    if (!bp || !ui9) return;
    const gender = (gc.state?.playerGender | 0) === 1 ? 1 : 0; // c.f
    if (this.bpAnimGender !== gender) {
      this.bpAnim = -1;
      this.bpAnimGender = gender;
      this._bpSetAnim(gender === 0 ? 57 : 53, -1);
      this.bpAnimLastNowMs = -1;
    }
    const nowMs = Math.floor(gc.state?.nowMs || 0);
    let dtMs = 0;
    if (this.bpAnimLastNowMs >= 0) dtMs = Math.max(0, Math.min(1000, nowMs - this.bpAnimLastNowMs));
    this.bpAnimLastNowMs = nowMs;
    this._bpAdvance(ui9, dtMs);

    const empty = typeof bp.isEmpty === "function" ? bp.isEmpty() : bp.count() === 0;
    const frameOx = (fr) => ui9.getFrame?.(fr)?.bx ?? ui9.getFrameBounds?.(fr, 0, null)?.ox ?? 0;
    const frameOy = (fr) => ui9.getFrame?.(fr)?.by ?? ui9.getFrameBounds?.(fr, 0, null)?.oy ?? 0;
    const touch36 = gc.sprites?.touch36;
    if (empty) return; // f.java F(): whole body is inside if (!c.b())

    if (!empty) {
      if (!bp.focused) {
        if (gender === 0) {
          if (this.bpAnim - 57 >= 2) this._bpSetAnim(58, 1);
          else if (this.bpAnim - 57 === 1 && this.bpAnimFinished) this._bpSetAnim(57, -1);
        } else {
          if (this.bpAnim - 53 >= 2) this._bpSetAnim(54, 1);
          else if (this.bpAnim - 53 === 1 && this.bpAnimFinished) this._bpSetAnim(53, -1);
        }
      } else {
        drawSpriteFrame(ui9, ctx, 12, 200, 120, 0, 0);
        const inp = gc.input;
        const px = inp?.pointerX ?? -1, py = inp?.pointerY ?? -1;
        const panelSize = (() => { try { return ui9.getFrameBounds?.(12, 0, null)?.h || 62; } catch { return 62; } })();
        const panelX = (400 - panelSize) >> 1, panelY = 240 - panelSize - 20;
        if (px >= panelX && px <= panelX + panelSize && py >= panelY && py <= panelY + panelSize) {
          drawSpriteFrame(touch36, ctx, (nowMs & 64) !== 0 ? 81 : 80, 200, 120 + frameOy(12), 0, 0);
        }
        const drawItem = (id, x, alpha) => {
          if (id < 0) return;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          drawSpriteFrame(id < 100 ? gc.sprites?.itemGlobal7 : gc.sprites?.itemChapter?.(gc.state.chapterP), ctx, id % 100, x, 202, 0, 0);
          ctx.restore();
        };
        const n = bp.count();
        if (!bp.rotatingLeft && !bp.rotatingRight) {
          drawItem(bp.wheel[0], 200, 1);
          if (n > 1) {
            drawItem(bp.wheel[1], 285, 1);
            if (n > 2) drawItem(bp.wheel[6], 115, 1);
            if (n > 3) {
              drawItem(bp.wheel[2], 370, 1);
              if (n > 4) drawItem(bp.wheel[5], 30, 1);
            }
          }
          if (n > 1) {
            drawSpriteFrame(touch36, ctx, 61, 235, 201, 0, 0);
            drawSpriteFrame(touch36, ctx, 63, 165, 201, 0, 0);
          }
        } else {
          // Exact f.java:6476-6600 slot remap tables (c.h=left, c.i=right).
          const r = Math.max(0, Math.min(85, bp.wheelTimerMs | 0));
          const fadeOut = Math.floor((100 * (85 - r)) / 85) / 100;
          const fadeIn = 1 - fadeOut;
          const off = bp.rotatingRight ? -r : r;
          let var6 = 0, var7 = 0, var8 = 0;
          if (bp.rotatingRight) {
            if (n >= 5) { var7 = 3; var6 = 5; var8 = 3; }
            if (n === 2) { var7 = 2; var8 = 0; var6 = 0; }
            else if (n === 3) { var7 = 2; var6 = 6; var8 = 6; }
            else if (n === 4) { var7 = 3; var6 = 6; var8 = 6; }
            else if (n === 5) { var8 = 5; }
          } else {
            if (n >= 5) { var6 = 2; var7 = 4; var8 = 4; }
            if (n === 2) { var6 = 1; var7 = 6; var8 = 1; }
            else if (n === 3) { var6 = 1; var7 = 5; var8 = 1; }
            else if (n === 4) { var6 = 2; var7 = 5; var8 = 2; }
            else if (n === 5) { var8 = 2; }
            else if (n === 6) { var8 = 3; }
          }
          for (let slot = 0; slot < 7; slot++) {
            if ((slot === 3 && bp.rotatingLeft) || (slot === 4 && bp.rotatingRight)) continue;
            const baseX = slot <= 3 ? 200 + slot * 85 : 200 - (7 - slot) * 85;
            if (bp.wheel[slot] > -1 || slot === var7) {
              if (slot === var7) drawItem(bp.wheel[var8], baseX + off, fadeIn);
              else drawItem(bp.wheel[slot], baseX + off, slot === var6 ? fadeOut : 1);
            }
          }
          if (bp.rotatingRight) {
            drawSpriteFrame(touch36, ctx, 62, 235, 201, 0, 0);
            drawSpriteFrame(touch36, ctx, 63, 165, 201, 0, 0);
          } else {
            drawSpriteFrame(touch36, ctx, 61, 235, 201, 0, 0);
            drawSpriteFrame(touch36, ctx, 64, 165, 201, 0, 0);
          }
        }
        if (gender === 0) {
          if (this.bpAnim - 57 < 2) this._bpSetAnim(60, 1);
          else if (this.bpAnim - 57 === 3 && this.bpAnimFinished) this._bpSetAnim(59, -1);
        } else {
          if (this.bpAnim - 53 < 2) this._bpSetAnim(56, 1);
          else if (this.bpAnim - 53 === 3 && this.bpAnimFinished) this._bpSetAnim(55, -1);
        }
      }
    }
    // f.java:6625-6674 tail (still inside !c.b()): b() is the pointer-over-
    // button test (f.java:1138-1153, rect of f.a()). Hovering swaps the cursor
    // for a 64ms blink (anim57/53) or touch36 arrows (anim59/55); while
    // hovering during a transition anim nothing is drawn in the tail.
    const inp0 = gc.input;
    const px0 = inp0?.pointerX ?? -1, py0 = inp0?.pointerY ?? -1;
    let bw135 = 33, bh135 = 39;
    try { const bb = ui9.getFrameBounds?.(135, 0, null); if (bb && bb.w > 0 && bb.h > 0) { bw135 = bb.w; bh135 = bb.h; } } catch {}
    const overButton = px0 >= 0 && px0 <= bw135 + Math.floor(bw135 / 2) + 5 && py0 >= 240 - bh135 && py0 <= 240 - bh135 + bh135 + Math.floor(bh135 / 2);
    if (overButton) {
      if (gender === 0) {
        if (this.bpAnim - 57 === 0) { drawSpriteFrame(ui9, ctx, (nowMs & 64) !== 0 ? 140 : 264, 200, 120, 0, 0); return; }
        if (this.bpAnim - 57 === 2) { drawSpriteFrame(touch36, ctx, (nowMs & 64) !== 0 ? 84 : 85, 200 + frameOx(145), 120 + frameOy(145), 0, 0); return; }
      } else {
        if (this.bpAnim - 53 === 0) { drawSpriteFrame(ui9, ctx, (nowMs & 64) !== 0 ? 135 : 263, 200, 120, 0, 0); return; }
        if (this.bpAnim - 53 === 2) { drawSpriteFrame(touch36, ctx, (nowMs & 64) !== 0 ? 82 : 83, 200 + frameOx(138), 120 + frameOy(138), 0, 0); return; }
      }
      return;
    }
    if (this.bpAnim >= 0) drawSpriteAnim(ui9, ctx, this.bpAnim, this.bpAnimFrame, 200, 120, 0, 0);
  }

  drawHud(gc, ctx, showPause = true) {
    const ui9 = gc.sprites?.ui9;
    // Exact f.java:11747, 11887, 12087-12155 HUD reputation bar anchored at (200, 120)
    drawSpriteFrame(ui9, ctx, 96, 200, 120, 0, 0);
    const rep = gc.world?.reputation;
    if (rep) {
      const pct = computeRepPct(rep.xpDisplay ?? 0, rep.level ?? 0);
      const fillW = Math.round((137 * pct) / 100);
      if (fillW > 0) {
        const rows = [
          "#16ac00", "#79de00", "#9effbc", "#79de00", "#79de00",
          "#79de00", "#79de00", "#79de00", "#55c300", "#16ac00",
        ];
        for (let r = 0; r < 10; r++) {
          ctx.fillStyle = rows[r];
          ctx.fillRect(21, 14 + r, fillW, 1);
        }
      }
      const tipX = Math.max(21 + fillW, 12);
      drawSpriteFrame(ui9, ctx, 97, tipX, 120, 0, 0);
      const lv = Math.max(0, rep.level ?? 0);
      const d10 = Math.floor(lv / 10);
      const d1 = lv % 10;
      if (d10 > 0) {
        drawSpriteFrame(ui9, ctx, 112 + d10, 13, 120, 0, 0);
        drawSpriteFrame(ui9, ctx, 112 + d1, 18, 120, 0, 0);
      } else {
        drawSpriteFrame(ui9, ctx, 112 + d1, 17, 120, 0, 0);
      }
    }
    // Capture: blue pill with the percent sits under the star, not in the middle of the bar.
    const pct = computeRepPct(rep?.xpDisplay ?? 0, rep?.level ?? 0);
    const ax = 20;
    const ay = 120;
    drawSpriteFrame(ui9, ctx, 100, ax, ay, 0, 0);
    const tens = Math.floor(pct / 10);
    const ones = pct % 10;
    if (tens > 0) drawSpriteFrame(ui9, ctx, 101 + tens, ax - 6, ay, 0, 0);
    drawSpriteFrame(ui9, ctx, 101 + ones, ax + (tens > 0 ? 2 : 0), ay, 0, 0);
    drawSpriteFrame(ui9, ctx, 111, ax + (tens > 0 ? 8 : 4), ay, 0, 0);
    this.drawBackpackHud(gc, ctx, ui9);
    const dialogOpen = (gc.narrative?.dialogUi?.mode ?? 0) === 1;
    // During dialog the pause button moves to the top-right (f.java:844-847).
    if (showPause) drawSpriteFrame(gc.sprites?.touch36, ctx, 67, 400, dialogOpen ? 43 : 240, 0, 0);
  }

  drawCredits(gc, ctx) {
    this.ensureBgCache(gc);
    if (this.menuBgCanvas) ctx.drawImage(this.menuBgCanvas, 0, 0);
    if (!this.creditsShowReport) {
      this.drawWrappedLines(gc.sprites?.font2, ctx, expandSimple(safeStr(gc, 100, ""), gc), 200, this.creditsScrollY, 340, 0, 17);
      return;
    }
    drawSpriteFrame(gc.sprites?.ui9, ctx, 258, this.creditsCardX, -30, 0, 0);
    const grades = [1725, 1726, 1727, 1728, 1729, 1730];
    for (let i = 0; i < 6; i++) {
      drawBitmapText(gc.sprites?.font2, ctx, safeStr(gc, grades[i], ""), 33 + i * 39 + this.creditsCardX, 64 + i * 25, 0, 3);
    }
    if (this.creditsPhase >= 4) {
      drawBitmapText(gc.sprites?.font2, ctx, safeStr(gc, 209, "PRESS A TO FINISH"), 200, 42, 0, 3);
    }
  }
}
