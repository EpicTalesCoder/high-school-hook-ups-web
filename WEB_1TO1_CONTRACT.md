# High School Hook Ups — 1:1 HTML5 Web Port Contract

> **Native canvas:** `400 × 240` px (`imageSmoothingEnabled = false`, scaled cleanly in CSS).
> **Data source:** Real original Gameloft binary packs under `assets/bin/` (loaded via `PackStore` in `js/pack_loader.js`), full ARGB1555 colors (zero 4bpp loss).
> **Zero invention:** Exact `2` playable characters (`Lena Maddox = 0`, `Ben Wright = 1`), `18` reachable `GameState`s (`26` IGP stripped, `22` dev viewer excluded), `17` `SubState`s (`f.F`), `6` chapters (`P = 11..16`), `9` rooms (`Q = 1..9`, `11` tilemaps `/33..43`), `25` `/DIA` graphs (`slot 24` unused 25B stub), `7` minigames, `4,266` UTF-8 strings (`/EN`+`/EN.1`), `17` audio tracks (`track_00..16.wav`).

---

## 1. Exact Pack -> Sprite Slot Map (`f.a[]` from `f.java`)

| Java Slot | Binary Pack & Entry | Purpose |
| :--- | :--- | :--- |
| `f.a[0]` (Splash) | `/6[0]` | Gameloft boot logo (`State 2`) |
| `f.b[0]` | `/4[0]` (`img_04_0.bin`, `400×240`) | Title Screen key art (`State 3`) |
| `f.b[2]` | `/4[1]` (`img_04_1.bin`, `42×14`) | Small badge UI image |
| `f.a[1]` | `/3[1]` + charmap `/3[0]` | Small bitmap font (body, descriptions, HUD) |
| `f.a[2]` | `/3[2]` + charmap `/3[0]` | Medium/Bold bitmap font (menus, dialogs; `5` pals `0..4`, `31` pal masks loaded!) |
| `f.a[3]` | `/3[3]` + charmap `/3[0]` | Large display font (screen headers, `"PRESS START"`, `3` pals) |
| `f.a[7]` | `/7[23]` | Global inventory icons (`itemId < 100`) |
| `f.a[8]` | `/7[24 + (P - 11)]` (`24..29`) | Chapter-scoped inventory icons (`itemId >= 100`) |
| `f.a[9]` | `/7[21]` | **Master UI sprite**: menu backdrop (frame `80`), animated menu/dialog panels (anims `7..16`), pause tabs (`215 + bj*2`), side accent (`78`), arrow (`11`), HUD bar (`96`), conv meter (`154..157`), quest arrows (`228`, `249`), calendar anim (`66`), char select arrow (anim `27`), check/lock icons |
| `f.a[10]` | `/7[22]` | HUD controls & corner softkeys (`frame 4`, anims `53..60`, frame `135` touch menu button) |
| `f.a[14]` | `/7[30]` | FX / hearts / burst particles |
| `f.a[15]` | `/7[31]` | Secondary world UI/FX |
| `f.a[16]` | `/7[32]` | Animated menu button bars (`5` palettes `0..4` for row cycling!) |
| `f.a[17]` | `/7[33]` | World props & interactive icons |
| `f.a[18]` | `/7[41]` | Level-up / celebration burst |
| `f.a[20]` | `/7[43]` | Objective ticker / banner sprite |
| `f.a[21]` | `/7[44]` | Secondary UI overlays / highlights |
| `f.a[23]` | `/7[45]` | Conversation meter FX sparkles |
| `f.a[36]` | `/7[46]` | Touch arrows/buttons (`55..60`, `63`, `70`, `76`, `86` title copyright/badge, `39` anim) |
| `f.a[37]` | `/7[47]` | **4×7 A–Z on-screen keyboard** (`2*idx` normal / `2*idx+1` pressed for `idx = 0..25`) |
| `f.a` / `f.b` (chars) | `/CHARACTERS[3]` + `/SKINNYGIRL_MM` (Lena `0`), `/CHARACTERS[2]` + `/SKINNYGUY_MM` (Ben `1`), `[4]` ChubbyGirl, `[5]` StrongGuy, `[6]` GiantGuy | Full-body modular sprites (`55`-slot MM remap, `f.a[]` + `f.d[]` slot counts) |
| `f.c` / `f.d` (portraits) | `/PORTRAITS[7]` + `/20` (Lena `0`), `/PORTRAITS[0]` + `/13` (Ben `1`), `/PORTRAITS[0..13]` + `/13../26` | Modular portraits (`f.b[]` + `f.e[]`, apply slots `0,1,3,4` skipping `2`!) |
| **Minigame sprites (`f.java:13390-13457`):** | | |
| `f.a[32], f.a[33]` | `/7[34]`, `/7[36]` (+ `/7[35]` pal map) | **Math (`F=20`), Queens (`F=25`), History (`F=26`)** |
| `f.a[30], f.a[31]` | `/7[37]`, `/7[38]` | **Arcade (`F=21`)** — player ship, 3 enemy rows, boss, bullets, power-up |
| *(world)* | `/7[24+P-11]` + `/7[21]` | **Basketball (`F=22`)** — uses live Gym scene (`Q=3`), hoop, court spots & meter |
| `f.a[34]` | `/7[39]` (+ `/7[46]` pad) | **Dance (`F=23`)** — dancer, crowd, 8-way radial pad, hype gauge |
| `f.a[35]` | `/7[40]` | **Water Balloon (`F=24`)** — target lanes, balloons, splash |

---

## 2. Exact Per-Screen Coordinates, Frames & Layout (`400 × 240`)

### State 2 — Splash Logo (`f.java:1423-1492`)
- Fill `#FFFFFF` (`400×240`).
- Draw `/6[0]` frame `0` centered at `((400 - w) / 2, (240 - h) / 2)`.
- Hold `2500 ms` (or skip on click/Enter/Space) -> `Loading(Boot)` -> `ConfirmModal(BootSoundPrompt)` -> `Title`.

### State 3 — Title Screen (`f.java:1493-1526`)
- Draw `/4[0]` (`400×240`) at `(0, 0)`.
- Blinking `(nowMs & 512) != 0`: `a[3]` (`EN:38` uppercase, `"PRESS ANY KEY"`/`"TOUCH TO START"`), pal `0`, centered at `(200, 202)` (`anchor=3`).
- Bottom badge: `a[36]` (`pack_7[46]`) frame `86` at `(200, 230)`.

### Shared Menu Shell (`w/y/z/F/H`, `f.java:4562-4780, 6679-6685`)
- **Background:** `a[9]` (`pack_7[21]`) frame `80` at `(0, 0)` (cached to offscreen canvas for 60 FPS).
- **Panel (`c(200, cy)`):** `AnimCursor` on `a[9]` at `(200, cy)` (`cy=115` Menus, `cy=120` Confirm, `cy=90` CharSelect). Anim: `7 + m[state]` enter, `8 + m[state]` idle, `9 + m[state]` exit (`m[i] = {0,0,0,6,6,0,0,6,0,3,0,6,6,6,6,6,0,0,0,0,3,0,0,0,6,0}`).
- **Clip rect `y[panelIdx - 17]`** (from `b.b`!): `{{-93, 160, 20}, {-97, 160, 20}, {-77, 114, 20}, {-32, 10, 12}, {-20, 13, 11}}`.
  - `headerY = cy + y[0] + y[2]/2`
  - `clipTop = cy + y[0] + y[2]`, `clipH = y[1]` (x=`103`, w=`195`)
  - `listCenterY = clipTop + y[1]/2`
- **Header:** `a[3]` pal `0` uppercase centered at `(200, headerY)` (`anchor=3`).
- **List Items (`d(listCenterY, 1)`):** `a[11]` (`pack_7[32]`) bar cycling palettes `0..4`, step `30` px, `a[2]` bold text centered (`pal 0` selected, `1` normal, `2` locked).
- **Side ornament (`e(0, headerY)`):** `a[9]` frame `78` + `a[10]` frame `4` at `(58, headerY)`.
- **Main Menu items (`f.x` minus IGP `64`/`68`):** `[63 NEW GAME, 95 CONTINUE (hidden if !hasSave), 69 OPTIONS, 70 HELP, 75 CHAPTERS, 187 MINI-GAMES, 72 ABOUT, 74 EXIT]`.

### State 7 — Character Select (`f.java:18223-18492`)
- BG: `a[9]` frame `80`; panel `a[0]` at `(200, 90)`; header `EN:155` at `(200, 90 + n())`.
- **EXACTLY 2 playable characters:**
  - **Lena (`0`):** `a[13]` (`/CHARACTERS[3]` + `/SKINNYGIRL_MM`, anim `1`) at `(152, 124)`; portrait `/PORTRAITS[7]` + `/20` (slot `1`); bio `EN:1119`; arrow `a[9]` anim `27` at `(152, 56)`.
  - **Ben (`1`):** `a[12]` (`/CHARACTERS[2]` + `/SKINNYGUY_MM`, anim `1`) at `(248, 124)`; portrait `/PORTRAITS[0]` + `/13` (slot `1`); bio `EN:1120`; arrow `a[9]` anim `27` at `(248, 56)`.
- **Bio text:** `a[2]` wrapped `360×57` px below characters (`y=154..211`).
- **Name Entry (`ak = true`):** `EN:1721 + playerName` (`2..8` ASCII chars) at `(6, 194)` + `a[37]` (`pack_7[47]`) `4×7` A–Z keyboard (`xStart = 93` Lena / `5` Ben, spacing `+5` px, `2*idx` normal / `2*idx+1` pressed).

### State 8 / 11 / 9 / 23 / 16 / 24 / 25
- **Options (`8`)**: `f.J = [29 SOUND, 87 VIBRATION, 86 RESET GAME, 206 TIPS]`; **PauseOptions (`13`)**: `[29, 87, 206]`.
- **OptionsToggle (`11`/`14`)**: `[34 ON, 35 OFF]`.
- **Chapters (`9`)**: `f.F = [156, 157, 167(Boo! locked), 158..166]` gated by `maxChapterUnlocked` & `gameCompleted`.
- **Mini-Games (`23`)**: `f.y = [190, 192, 189, 193, 191, 194, 188]` (all playable or unlockable by `minigamesMask`).
- **About (`16`)**: scrolling `EN:100` on `a[9]` frame `80`.
- **Help (`24`)**: `11` pages `EN:913..923` with left/right arrows (`a[36]` frames `57..60`).
- **ConfirmModal (`25`)**: `a[0]` at `(200, 120)` + `EN` title/body (`aS = 1..6`: `[29/28, 74/39, 74/39, 61/98, 86/89, 63/42]`) + `YES/NO`.

### State 12 — 6-Tab Pause Menu (`f.java:19285-19439`)
- Black fill + **`a[9]` frame `215 + (tab * 2)` at `(200, 120)`** (`215`=Menu, `217`=Objectives, `219`=Inventory, `221`=Friends, `223`=Diary, `225`=Achievements).
- Tab header: `a[3]` pal `0` `EN:(1219 + tab - 1)` uppercase at `(200, 40)` (`tab > 0`).
- Nav buttons: `a[36]` frames `57/58` (prev), `59/60` (next), `55/56` (view profile on Tab `3`).
- Tab `0` Menu: `[96 RESUME, 69 OPTIONS, 70 HELP, 61 MAIN MENU, 74 EXIT]`.
- Tab `1` Objectives: `quests[0..2][0]` at `(65, 63)`, `maxW = 270`.
- Tab `2` Inventory: `15` slots + item icon `a[7]` (`<100`) or `a[8]` (`>=100`) at `(320, 195)` + desc at `(50, 175)`.
- Tab `3` Friends: `13` slots (excl. own gender bit `7`/`0`), bio card view on confirm.
- Tab `4` Diary: `15` pages (`EN:933 + idx`).
- Tab `5` Achievements: `21` items (`EN:1224 + idx*2` / desc `1225 + idx*2`).

### State 15 — Gameplay HUD (`F=0`, `f.java:12460-12593`)
- Rep HUD badge: `a[9]` frame `96` + HSV gradient bar (`f.o[1]`).
- Conversation meter (`F=7`): `a[9]` frames `154, 155, 157` (target tick `c.J`), `156` (fill), marker `97`, FX `a[23]`.
- Quest target arrows: `a[9]` frames `228`, `249` + room label `EN:(1109 + Q - 1)`.
- Corner menu/backpack button: `a[10]` AnimCursor on `a[9]` (`pack_7[21]`) at `(200, 120)`, anims `53..60` by gender (idle `57`/`53`, exit `58`/`54`, focused-hold `59`/`55`, enter `60`/`56`; pointer-hover blink frames `140`/`264`, `135`/`263` and touch36 arrows at frame `145`/`138` offsets), tap rect `f.a()` from frame `135` size. Focused (`f.r`) carousel: ui9 frame `12` panel, wheel `b[0..6]` at `y=202`, `85*dt>>10` slide with slot remap/fades, touch36 arrows `61..64`.
- Objective ticker banner: `a[20]` (`pack_7[43]`) at `(200, 217)`.
- Chapter calendar date banner: `a[9]` anim `66` at `(350, 177)`.

### State 21 — Minimap & SubState 27 — Credits
- **Minimap (`21`)**: rendered tile color grid + walls + door markers + quest icons + player blip (`D-Pad` pan / zoom toggle).
- **Credits (`F=27`)**: `a[9]` frame `80` + scrolling `EN:100`, then report card (`EN:1725..1730`, player rank slide `bq=0..5`, returns to `MainMenu`).

---

## 3. Shared `GameContext` Object Contract (`js/main.js` <-> Modules)

Every module receives `gc` (`GameContext`) — zero circular imports:

```js
// GameContext passed to ui_menus, world, narrative, minigames_a, minigames_b
{
  width: 400,
  height: 240,
  packs,          // PackStore (js/pack_loader.js)
  audio,          // GameAudio (js/audio.js)
  sprites,        // SpriteBank: { ui9, ui10, ui11, fx14, fx15, props17, burst18, ticker20, fx21, spark23, touch36, kb37, itemGlobal7, itemChapter(P), charBody(2..6), portrait(0..13), mgSprites(id), logo6, font1, font2, font3 }
  tilemap,        // TilemapEngine (js/tilemap.js)
  world,          // WorldEngine (js/world.js) — entities, player, NPCs, triggers, warps, A*, camera, particles, rep, backpack
  narrative,      // NarrativeEngine (js/narrative.js) — DiaVm, ScriptVm, DialogUi, Cinematics
  ui,             // UiMenus (js/ui_menus.js) — all menu states, HUD, 6-tab pause, minimap, credits
  save,           // SaveState object mirrored in localStorage "HUHS_WEB_SAVE_V1" + HUHSOD entity deltas
  state: {
    gameState,    // exact integer f.i: 1,2,3,4,6,7,8,9,11,12,13,14,15,16,21,23,24,25
    subState,     // exact integer f.F: 0,1,2,3,5,6,7,8,9,20..27
    chapterP,     // 11..16
    roomQ,        // 1..9
    variantR,     // 0..5
    storyO,       // int32
    playerGender, // 0 = Lena, 1 = Ben
    playerName,   // 2..8 ASCII chars
    nowMs,
  },
  input: {        // Unified keyboard + touch + pointer snapshot per tick
    up, down, left, right,
    upP, downP, leftP, rightP,
    a, aP, b, bP, startP, selectP, lP, rP, shift,
    pointerX, pointerY, pointerDown, pointerJustDown, pointerJustUp,
    typedChar, backspaceP,
  },
  // Control callbacks owned by main.js
  transitionTo(gameState, opts),
  setSubState(subState, opts),
  loadChapterRoom(chapterP, roomQ, opts),
  startMinigame(mgId, opts), // 0=Math,1=Arcade,2=Basket,3=Dance,4=Balloon,5=Queens,6=History
  finishMinigame(result),
  saveGame(full),
  loadGame(),
  resetGame(),
  showToast(strOrId, ms),
}
```

---

## 4. Parallel Worker Ownership (`high_school_hook_ups_web/`)

| Owner | Files |
| :--- | :--- |
| `decomp-audit` | `assets/bin/*`, `js/pack_loader.js`, `js/audio.js` |
| `audit-entities-gfx` | `js/bsprite.js`, `js/tilemap.js` |
| `world-entity` | `js/world.js` (entities, player, NPC/bird AI, collision, A\*, camera, particles, rep, backpack, `HUHS`/`HUHSOD` save) |
| `narrative-script` | `js/narrative.js` (`DiaVm`, `ScriptVm`, cine tracks, quests, `DialogUi` using real `/7` & `/PORTRAITS` & `/3[1..3]`) |
| `minigames-a` | `js/minigames_a.js` (`F=20,21,22,26` with real `/7[34..38]` sprites) |
| `minigames-b` | `js/minigames_b.js` (`F=23,24,25` with real `/7[34..36,39,40,46]` sprites) |
| `audit-core` | `WEB_1TO1_CONTRACT.md`, `js/ui_menus.js`, `js/main.js`, `index.html`, `style.css` |
