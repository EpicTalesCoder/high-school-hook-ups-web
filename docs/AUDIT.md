# Audit: gaps vs original J2ME

Honest playthrough and source comparison of the HTML5 build currently served from `index.html` → `js/main.js` (commit `781f795`). The last commit message claims a complete 1:1 port. That claim is not accurate.

**Served entry point:** GitHub Pages and this repo both serve `index.html`, which loads `js/main.js`. `v2.html` is gone. Leftover v1 files (`js/game.js`, `js/minigames.js`, `assets/data/*.json`, `assets/img/*.png`) are unused by the served page.

**Source of truth:** decompiled J2ME in `EpicTalesCoder/high-school-hook-ups-gba` (`decompiled_java/src_vineflower/f.java` and related classes) plus the original packs under `assets/bin/`.

**How this was checked:** local `400×240` canvas in headless Chromium, keyboard playthrough of splash → title → menus → Lena/Ben new game → chapter 1 intro → rooms/chapters → all 7 minigames, plus code comparison against `f.java` state handlers, script opcodes, and `WEB_1TO1_CONTRACT.md`. No console errors were observed during boot or the playthrough. Absence of console errors does **not** mean the port is complete.

Severity:

- **blocker** — prevents a full playthrough or shows the wrong story text
- **high** — wrong original behavior on a required screen or system
- **medium** — visible fidelity or progression mismatch
- **low** — leftover, timing, or polish

Checkboxes stay open until a later rebuild PR actually fixes the item.

---

## Summary

| Area | Gaps | Worst item |
| :--- | ---: | :--- |
| Engine / rendering | 11 | Level-up (`F=9`) and ending credits (`F=27`) never open |
| World & narrative / scripts | 12 | Opcode `151` poll reopens dialog with the speaker id as the string id |
| Menus / UI | 11 | Confirm modals show ON/OFF instead of YES/NO; chapter/minigame locks ignored |
| Math Quiz | 2 | Story vs quick-play reward/unlock path incomplete |
| Arcade Space Shooter | 2 | Needs full original scoring/boss verification after launch |
| Basketball | 2 | Live-court flow launches; shot rules not fully verified against `f.java` |
| Dance Rhythm | 2 | 8-way pad vs keyboard mapping incomplete |
| Water Balloon Toss | 3 | Lane walkers use a simplified spawn model; hit rules unverified |
| Six-Queens Chess | 1 | Board launches; original conflict/win celebration needs a full solve pass |
| History Quiz | 2 | Achievement unlock uses the wrong id and condition |
| Audio | 3 | Boot sound prompt writes a fake “saved game”; track priority only partly applied |
| Save system | 5 | Sound prompt sets `hasSavedGame`; backpack starts empty (no MAP) |
| Input | 4 | Original tap-to-walk / inventory carousel not wired; pause blocked by stuck dialog |

**Total open gaps: 60**

Worst blockers for a full playthrough:

1. Dialog opcode `151` starts the line, then `pollDialog` reopens it when the box closes. The poll is passed the speaker id, so the reopened line is the wrong string (`Thanks for Playing!` is `EN:209`). Original poll `c(speaker, anim)` only waits for dismiss (`f.java:2019-2020`, `f.java:17377`).
2. Several `ScriptHost` methods used by story opcodes are missing (`addReputation`, `walkEntityTo`, `npcWalkToObj`, `setNpcFlag134`, `setPropOcclusion`, `isReputationSettled`).
3. Reputation level-up sets `subState=9` but never calls `narrative.openLevelUp`.
4. Ending opcode `147` sets `subState=27`, but `main.js` never updates or draws credits.
5. First-chapter intro can leave the camera on an empty stretch of campus with the player off-screen.

---

## Engine / rendering

- [x] **blocker** — Sub-state `F=9` (reputation level-up) is entered from `world.js` (`gc.setSubState(9)`) but `narrative.openLevelUp()` is never called, and `DialogUi.mode` never becomes `9`. Original: `c.java` reputation tick → `f.F=9`, `f.java` level-up renderer with `a[18]` burst. Screenshot: HUD bar exists; no level-up screen was reachable in play. **Fixed in engine/narrative PR.**
- [x] **blocker** — Sub-state `F=27` (ending credits + report card) is requested by script opcode `147` (`h.setSubState(27)`), but `main.js` `updateFrame` / `renderFrame` never call `ui.updateCredits` / `ui.drawCredits`. Original: `f.java` `F=27` flow, `EN:100`, report card `EN:1725..1730`. **Fixed in engine/narrative PR.**
- [x] **high** — New-game intro camera can sit on empty campus tiles while the player is at `(35, 1260)` (map is `212×92` tiles). After the cutscene the player appears at the gate, so spawn/camera recovery is incomplete. Original: chapter 1 entry cinematic + spawn warp (`f.fd` / opcode `116`). See `docs/audit/23_newgame_lena_world.png`. **Rechecked: the opening frames are the car cinematic; the player is at the gate after the intro dialog.**
- [x] **high** — Dialog body text is easy to miss: typewriter + clip, and inline tokens such as `_..._` / `\[0|0|16]` are left in the expanded string. After a full reveal the line can draw (`docs/audit/60_dialog_debug.png`); earlier frames were blank (`docs/audit/24_lena_progress_10.png`). Original: `f.java` dialog `O()` typewriter and icon `\[...]` handling. **Fixed: dialog lines draw, and `\[0|0|16]` now uses `/7[31]`.**
- [x] **high** — `loadChapterRoom()` does not close `DialogUi`. After a bad dialog poll, room warps keep drawing the leftover box (`docs/audit/30_ch1_room1.png`). **Fixed in engine/narrative PR.**
- [x] **high** — Gameplay HUD is a partial recreation: reputation bar + invented cream room-name pill. Original HUD (`f.java:12460-12593`) also draws quest arrows (`a[9]` frames `228`/`249`), calendar anim `66`, conversation meter frames, and the backpack carousel. See `docs/audit/25_lena_after_intro.png`. **Fixed in menus/UI PR.**
- [x] **medium** — Splash hold is `2200 ms` (`ui_menus.js`). Original waits `ay > 4000` (`f.java:1468`) before loading state `4`. **Fixed in dialog-icons PR.**
- [ ] **medium** — Loading state `4` advances one fake step per frame (`loadTotal: 15`) and auto-continues. Original `aD=0` boot load is 15 real resource steps; later loads use 107 / 13 steps and chapter quotes (`f.java:1527-1900`).
- [ ] **medium** — Minimap paints one averaged RGB sample per tile (`tilemap.getTileColor`). Original `D(int)` (`f.java:19506-19916`) draws the `ai[]`/`aj[]` palette-index grid at a fixed pixels-per-tile size, with scroll when the map exceeds the 293×161 viewport, plus quest/NPC markers. Current screen: `docs/audit/78_minimap.png`.
- [ ] **low** — Loop is `requestAnimationFrame` with a clamped ms delta. Original GLLib tick is 40 ms (`q.java:25`) with cinematic ticks every 66 ms (`f.java:7969-7972`). Cinematic 66 ms is partly implemented.
- [ ] **low** — Unused v1 renderer (`js/game.js`, `js/minigames.js`) and PNG/JSON exports remain in the tree. They are not served, but they contradict a “single 1:1 build” story.

## World & narrative / scripts

- [x] **blocker** — Opcode `151` starts dialog with `arg0=strId`, `arg1=speaker`, then polls with `pollDialog(arg1, arg4)`. `main.js` `pollDialog` treats its first argument as `strId` and, when the box is closed, opens a new dialog instead of only waiting. After the first box closes, the poll reopens dialog using the speaker id as the string id. Observed leftover line: `EN:209` `"Thanks for Playing!"` (`docs/audit/30_ch1_room1.png`). Original blocking poll is `c(speaker, anim)` and only waits for dismiss (`f.java:2019-2020`, `f.java:17377`). **Fixed in engine/narrative PR.**
- [x] **blocker** — `installNarrativeHosts()` in `main.js` does not implement `addReputation`, `walkEntityTo`, `npcWalkToObj`, `setNpcFlag134`, `setPropOcclusion`, or `isReputationSettled`. `narrative.js` calls those host methods for opcodes `123`/`115`/`125` and dispatch actions `118`/`120`/`121`/`122`/`162`. Missing methods become no-ops, so reputation, scripted walks, and wait-for-rep can skip or stall. **Fixed in engine/narrative PR.**
- [x] **high** — Opcode `131` is wired as `setFade` (black overlay). Original `c.h(arg)` sets `f.L` and `f.p=false` (`c.java:3465-3467`); the world renderer then flashes a full-screen white fill for `L` frames (`f.java:7944-7948`). Black fade is the wrong effect. **Fixed in engine/narrative PR.**
- [ ] **medium** — Opcode `130` is mapped to `cameraShake`, which matches the original intent (`c.b` writes shake amplitude `f.K` and duration `f.H`; `c.java:3356-3362` offsets the camera). The web shake is a canvas translate with a millisecond timer, not the original per-tick `±K` camera offset. The GBA note that calls `130/131` “ModFlags” (`audit_core_states.md` §3.3) does not match the vineflower bodies.
- [x] **high** — New game sets `invGlobalMask=1` but `loadRoom()` only unpacks the backpack when `restoreSaveState` is set. `backpack.reset()` therefore leaves all 15 slots `-1`. Original new game starts with MAP. Pause inventory draws empty (`docs/audit/77_pause2.png`). **Fixed in engine/narrative PR.**
- [ ] **high** — Conversation (`F=7`) draws its own mood meter. A full `/DIA` win/fail/retry (`F=8`, `"Complete Failure"` `EN:960`, retry `F=7`) still needs a story playthrough past the first NPC talk.
- [x] **high** — Chapters menu `isChapterUnlocked()` returns true for every entry except Boo. Original `z(int)` (`f.java:18598-18637`) hides entries above `ff` unless cheat `ag` is set. Screenshot: `docs/audit/73_chapters.png` shows MAKEOVER and BE MY VALENTINE on a fresh boot. **Fixed in menus/UI PR.**
- [ ] **medium** — `applyOutfit` only writes `player.c[1]`. Original opcode `129` (`f.java:16407-16411`) applies top/bottom/accessory with gender tables.
- [ ] **medium** — `pollChoiceQuiz` / `pollBranchChoice` only open two string ids and ignore the third/fourth original args (`160`/`164`).
- [ ] **medium** — `startMinigame` host passes `a0` through as either a sub-state or an index; original opcode `156` uses `bO=0..6` (`f.java:17586-17646`).
- [ ] **medium** — Room names in the contract (`Campus`, `Hallway`, `Gym`…) do not match `EN:1109-1118` (`Classrooms`, `Gym`, `Cafeteria`, `Campus`, `Auditorium`, `Library`, `Home`, `Garden`). The served HUD uses the pack strings, which is correct; README/contract room lists are stale.
- [ ] **low** — `unknownScriptOpCount` stayed 0 in the chapter-1 run, so the VM is executing; the failures above are host/poll bugs rather than a missing bytecode loader.

## Menus / UI

- [x] **high** — Confirm modal list uses `EN:34`/`EN:35` (`ON`/`OFF`) with fallbacks `"YES"`/`"NO"`. Pack strings win, so every confirm — including the boot sound prompt — shows ON/OFF. Original `H(int)` builds the list from `H[] = {6, 7}` (`YES`/`NO`) (`f.java:224`, `f.java:20386-20400`, accept when selected id is `6` at `f.java:20420-20427`). See `docs/audit/11_sound_prompt.png` and `docs/audit/76_confirm_yesno.png`. **Fixed in menus/UI PR.**
- [x] **high** — Boot sound prompt calls `gc.saveGame(false)`, and `saveGame` always sets `hasSavedGame=true`. Fresh boot then shows CONTINUE and NEW GAME asks to overwrite. Original CONTINUE is gated on a real `HUHS` game save (`aw`), not on the sound option (`f.java:18045-18221`, save `E()`/`B()`). **Fixed in menus/UI PR.**
- [x] **high** — Mini-games menu does not gate on `minigamesMask` / `bS`. Original `F(int)` (`f.java:20114-20263`) locks entries until story/quick-play bits are set. See `docs/audit/74_minigames.png`. **Fixed in menus/UI PR.**
- [x] **high** — Pause diary header draws `EN:1222` without gender expansion, so Lena sees `CARTER'S KAITLIN'S DIARY`. Original `a(q.d(1219+bj-1))` expands `\{Carter's|Kaitlin's}` (`f.java:19296`, `f.java:5135-5165`). See `docs/audit/77_pause4.png`. **Fixed in menus/UI PR.**
- [x] **medium** — Pause diary rows are invented labels `DIARY n: LOCKED/FOUND` instead of `EN:933+idx` page titles (`f.java` pause tab 4). **Fixed in menus/UI PR.**
- [x] **medium** — Character-select bio overflows the notebook panel, and a web-only help bar (`D-PAD PICK • A CONFIRM • B BACK`) is drawn. Original `x(int)` (`f.java:18223-18492`) uses the bio wrap at the panel bottom and original softkeys. See `docs/audit/21_char_select_lena.png`, `docs/audit/50_char_select_ben.png`. **Fixed in menus/UI PR.**
- [x] **medium** — Name entry draws a second OK button under the original `4×7` keyboard. Original uses the keyboard OK cell + LSK (`f.java:1052-1120`). See `docs/audit/22_name_entry_lena.png`. **Fixed in menus/UI PR.**
- [ ] **medium** — Main menu list shows 6 of 8 items; ABOUT/EXIT need scrolling. Original also scrolls, but EXIT (`74`) should remain reachable. Fresh menu: `docs/audit/70_menu.png`.
- [ ] **medium** — Help page 1 still says “Touch the screen to move around.” (`EN:913`). That is the original string; the web build never implemented tap-to-walk, so Help describes controls the port does not have. See `docs/audit/72_help.png`.
- [ ] **medium** — About/credits scroll starts with the title at the bottom and does not substitute `MIDlet-Version` into `%s0` (`EN:100`). See `docs/audit/75_about.png`. Original `C(int)` `f.java:19443-19504`.
- [ ] **medium** — Pause Objectives/Friends/Achievements chrome is close, but a locked achievement still shows the first achievement blurb (`Beat Max, the racer.`) under the locked rows. Original hides or replaces locked descriptions. See `docs/audit/77_pause5.png`. Friends correctly use original `EN:1715` `Profile Locked` (`docs/audit/77_pause3.png`). Objectives on a fresh chapter-1 run show empty dashes (`docs/audit/77_pause1.png`).

## Math Quiz (`F=20`)

- [ ] **medium** — Quick-play launches the notebook UI, 60s tomato timer, and `7 * 5` style questions (`docs/audit/40_mg_math.png`). A full 10-question submit/grade/A+–F report card was not completed in this audit pass.
- [ ] **medium** — Story vs quick-play exit (`d(0)` vs `f(0,8)`) and XP grant are simplified through `finishMinigame`. Original: `f.java:6830-7105`, `12677-12870`, grading thresholds `f.java:7442-7460`.

## Arcade Space Shooter (`F=21`)

- [ ] **medium** — Attract/tutorial and the 7×3 enemy grid launch (`docs/audit/40_mg_arcade.png`, `docs/audit/41_mg_arcade_after_input.png`). Boss at score `3500`, combo Q8, and extra lives were not fully played to completion.
- [ ] **low** — Original HUD uses bitmap digits; current build uses canvas `fillText` for Score / Extra Lives.

## Basketball (`F=22`)

- [ ] **medium** — Live Gym court, shot clock, and power meter launch (`docs/audit/40_mg_basket.png`). 15-shot / 3-point swish window `70..85` and spot changes every 3 shots still need a full 15-shot verification against `f.java:7111-7277`, `14042-14140`.
- [ ] **low** — Court camera/spawn is close to `M[2]={11,3,382,339}`.

## Dance Rhythm (`F=23`)

- [ ] **medium** — Garden dance scene and 8-way pad launch (`docs/audit/40_mg_dance.png`). Original hit window `3000 ms`, meter `+6.0` / miss `-10.0` Q8, 30 s timer (`f.java:7347-7385`, `13970-14228`) were not scored through a full song.
- [ ] **medium** — Keyboard only exposes 4 directions + diagonals via combined arrows; original touch uses 8 radial pads (`o[0..7]`).

## Water Balloon Toss (`F=24`)

- [ ] **medium** — Top-right pips use `ui9` frames `73`/`74` at the original positions (`f.java:15618-15642`). Decoding those frames shows an empty black star and a filled star, so the black pips match the sprite data. Hit/miss rules and lane targets still need a full 16-throw pass (`docs/audit/40_mg_balloon.png`, `docs/audit/41_mg_balloon_after_input.png`).
- [ ] **medium** — Walking students appear on the courtyard lanes a few seconds after the intro camera (`f.java:14659-14742`). The short audit capture was taken before they walked on screen. Original uses 4 persistent lane actors; the web build spawns walkers until 16 throws. Hit rules still need a full pass.
- [ ] **medium** — Accuracy / result slide exists in code but was not reached in the short launch test.

## Six-Queens Chess (`F=25`)

- [ ] **medium** — 6×6 board, 60 s timer, and 6 queen icons launch (`docs/audit/40_mg_queens.png`). Conflict highlighting and the 3000 ms win celebration (`f.java:7279-7345`, `15793-15796`) were not solved end-to-end in this audit.

## History Quiz (`F=26`)

- [x] **high** — History quick-play unlocks achievement `5` only on a perfect 10/10 and only when `!quickPlay`. Original unlocks achievement `1` (`Total bookworm`) when quick-play score `> 20224` (`>79%`) (`f.java:8470-8475`). **Fixed in minigames A PR.**
- [ ] **medium** — Question UI launches with `EN` trivia (`docs/audit/40_mg_history.png`). Same shared quiz engine as Math; full grade pass not completed here.

## Audio

- [x] **high** — Answering the boot sound prompt persists options **and** marks a saved game (see Save). Original `aS=1` sets `L` (sound) and goes to title (`f.java:20423-20427`). **Fixed in menus/UI PR.**
- [ ] **medium** — 17 WAV tracks load, but original `/5` MIDI vs converted WAV means timbre is already a port deviation. Track ids/priority table are present in `js/audio.js`.
- [ ] **low** — Conversation BGM `1` and level-up jingle `7` are requested from dialog/world code; they cannot be heard on the broken level-up/conversation paths.

## Save system

- [x] **high** — `hasSavedGame` becomes true after the sound prompt, so CONTINUE appears on a fresh install. **Fixed in menus/UI PR.**
- [ ] **high** — Save is JSON in `localStorage["HUHS_WEB_SAVE_V1"]`, not the original 593-byte big-endian `HUHS` record (`f.java:5797-6190`). Acceptable for web if every field is mirrored. New game now starts with MAP, and `ff` / `minigamesMask` are stored; continue still needs a full round-trip check.
- [ ] **high** — Continue / `loadGame()` restores chapter/room/script vars but the intro playthrough never produced a clean post-dialog free-roam save to round-trip.
- [x] **medium** — `SaveManager.persist(full=false)` writes `hasSavedGame` from the in-memory object, which is how the sound prompt leaks a continue slot. **Fixed in menus/UI PR.**
- [ ] **low** — README says save key behavior “via localStorage” without naming the actual key or the false CONTINUE bug.

## Input

- [x] **high** — While a dialog or script is active, `main.js` ignores Pause/Map. Combined with the opcode `151` reopen bug, Esc/`P`/`M` appear dead after chapter 1 intro. **Rechecked: pause opens after the chapter 1 intro finishes. Pause stays blocked only while a script or cutscene is running.**
- [ ] **medium** — Original world control is tap-to-walk / tap NPC (`c.java:5086+`). Web already walks on canvas tap; Help still describes touch-to-move, and keyboard arrows remain the main path.
- [x] **medium** — Original inventory carousel (bottom-center item, L/R cycle) is not on the HUD. MAP item never appears, so the original map-from-inventory path is missing. **Rechecked: new game shows the backpack icon after the intro. L/R cycle still needs a dedicated pass.**
- [ ] **low** — Keyboard map (Enter/Z = A, X = B, Q/E = L/R, Esc = pause) is a web overlay; original softkeys are LSK/RSK (`q.java` / `f.java:20830-20834`).

## Screenshots

Splash and title match the original key art:

![Gameloft splash](audit/00_boot.png)

![Title screen](audit/12_title.png)

Fresh boot shows CONTINUE after the sound prompt, and Yes/No confirms render as ON/OFF:

![Main menu with CONTINUE on a fresh boot](audit/13_main_menu_fresh.png)

![Sound prompt showing ON/OFF](audit/11_sound_prompt.png)

![New-game confirm showing ON/OFF](audit/76_confirm_yesno.png)

Chapter and minigame lists ignore original locks. Character bios overflow the notebook:

![Chapters unlocked on a fresh boot](audit/73_chapters.png)

![Minigames unlocked on a fresh boot](audit/74_minigames.png)

![Lena character select](audit/21_char_select_lena.png)

Chapter 1 intro can leave the camera on empty campus. Dialog text can be blank, then later reopen as the wrong line. Room warps keep a leftover box:

![New game camera on empty campus](audit/23_newgame_lena_world.png)

![Blank dialog during intro](audit/24_lena_progress_10.png)

![Intro line after debug reveal](audit/60_dialog_debug.png)

![Leftover Thanks for Playing dialog in classrooms](audit/30_ch1_room1.png)

Pause binder is close; diary header is unexpanded and inventory is empty:

![Pause diary tab](audit/77_pause4.png)

![Pause inventory tab](audit/77_pause2.png)

![Pause achievements tab](audit/77_pause5.png)

All seven minigames launch. Balloon pips are black stars:

![Math Quiz](audit/40_mg_math.png)

![Arcade shooter](audit/40_mg_arcade.png)

![Basketball](audit/40_mg_basket.png)

![Dance](audit/40_mg_dance.png)

![Water Balloon Toss](audit/40_mg_balloon.png)

![Six-Queens Chess](audit/40_mg_queens.png)

![History Quiz](audit/40_mg_history.png)

## What already works

These are real, observed, and should stay:

- `index.html` serves the v2 module build, not v1 `game.js`.
- Binary packs load (`64/64`); splash, title art, notebook menus, pause binder frames, and several minigame backgrounds use original sprites.
- Exactly two playable characters, Lena Maddox and Ben Wright, with original bios `EN:1119`/`EN:1120`.
- Tilemaps for the 9 rooms decode; campus/classrooms/home render with original tilesets.
- Splash Gameloft logo, title art, and blinking `EN:38` match the original key art (`docs/audit/00_boot.png`, `docs/audit/12_title.png`).
- Pause tab 0 chrome is the closest 1:1 screen in the build (`docs/audit/77_pause0.png`). Friends locked rows use original `EN:1715`.
- No page-level console errors during the audit playthrough.

## Ambiguities / closest readings

- Original JAR is landscape `400×240` even though the filename says `320x240` (`audit_core_states.md` §1.1). The web canvas size is correct.
- `f.java:12443` name-tag `y=284` and map label `y=263` are original off-screen leftovers. The web HUD room pill is an invention; the 1:1 choice is to omit those off-screen draws, not to invent a new pill.
- Cheat taps (`f.java:15936-15972`) are original debug, not player-facing. They stay undocumented in the UI.
- IGP state `26` and unreachable conversation viewer state `22` stay stripped.

## Rebuild order

1. Narrative poll/host wiring, dialog close on room load, level-up, credits.
2. Save flag, MAP item, chapter/minigame locks, YES/NO strings, pause diary expansion.
3. HUD / conversation meter / inventory carousel.
4. Minigames A, then B (balloon first).
5. Audio/save field completeness and the Playwright smoke test.
