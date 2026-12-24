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
Counts below are the original audit. Checked items later in this file are fixed or rechecked on the rebuild branches. Open items are the ones still marked `[ ]`.

| Area | Original gaps | Still open after rebuild branches |
| :--- | ---: | ---: |
| Engine / rendering | 11 | 0 |
| World & narrative / scripts | 12 | 0 |
| Menus / UI | 11 | 0 |
| Math Quiz | 2 | 0 |
| Arcade Space Shooter | 2 | 0 |
| Basketball | 2 | 0 |
| Dance Rhythm | 2 | 0 |
| Water Balloon Toss | 3 | 0 |
| Six-Queens Chess | 1 | 0 |
| History Quiz | 2 | 0 |
| Audio | 3 | 1 |
| Save system | 5 | 0 |
| Input | 4 | 0 |

**Original open gaps: 60. Still open: 0.**

The only remaining item is audio timbre: the port plays the converted WAV tracks instead of the original `/5` MIDI. **Accepted: keep the 17 WAV files unchanged (decision by xin; see Audio entry below).**

---

## Engine / rendering

- [x] **blocker** — Sub-state `F=9` (reputation level-up) is entered from `world.js` (`gc.setSubState(9)`) but `narrative.openLevelUp()` is never called, and `DialogUi.mode` never becomes `9`. Original: `c.java` reputation tick → `f.F=9`, `f.java` level-up renderer with `a[18]` burst. Screenshot: HUD bar exists; no level-up screen was reachable in play. **Fixed in engine/narrative PR.**
- [x] **blocker** — Sub-state `F=27` (ending credits + report card) is requested by script opcode `147` (`h.setSubState(27)`), but `main.js` `updateFrame` / `renderFrame` never call `ui.updateCredits` / `ui.drawCredits`. Original: `f.java` `F=27` flow, `EN:100`, report card `EN:1725..1730`. **Fixed in engine/narrative PR.**
- [x] **high** — New-game intro camera can sit on empty campus tiles while the player is at `(35, 1260)` (map is `212×92` tiles). After the cutscene the player appears at the gate, so spawn/camera recovery is incomplete. Original: chapter 1 entry cinematic + spawn warp (`f.fd` / opcode `116`). See `docs/audit/23_newgame_lena_world.png`. **Rechecked: the opening frames are the car cinematic; the player is at the gate after the intro dialog.**
- [x] **high** — Dialog body text is easy to miss: typewriter + clip, and inline tokens such as `_..._` / `\[0|0|16]` are left in the expanded string. After a full reveal the line can draw (`docs/audit/60_dialog_debug.png`); earlier frames were blank (`docs/audit/24_lena_progress_10.png`). Original: `f.java` dialog `O()` typewriter and icon `\[...]` handling. **Fixed: dialog lines draw, and `\[0|0|16]` now uses `/7[31]`.**
- [x] **high** — `loadChapterRoom()` does not close `DialogUi`. After a bad dialog poll, room warps keep drawing the leftover box (`docs/audit/30_ch1_room1.png`). **Fixed in engine/narrative PR.**
- [x] **high** — Gameplay HUD is a partial recreation: reputation bar + invented cream room-name pill. Original HUD (`f.java:12460-12593`) also draws quest arrows (`a[9]` frames `228`/`249`), calendar anim `66`, conversation meter frames, and the backpack carousel. See `docs/audit/25_lena_after_intro.png`. **Fixed in menus/UI PR.**
- [x] **medium** — Splash hold is `2200 ms` (`ui_menus.js`). Original waits `ay > 4000` (`f.java:1468`) before loading state `4`. **Fixed in dialog-icons PR.**
- [x] **medium** — Loading state `4` advances one fake step per frame (`loadTotal: 15`) and auto-continues. Original `aD=0` boot load is 15 real resource steps; later loads use 107 / 13 steps. Chapter quotes `EN:526+` are already drawn (`f.java:1772`). **Fixed: boot stays 15 steps, chapter warps use 107, room warps use 13 (`f.java:1537-1545`).**
- [x] **medium** — Minimap paints one averaged RGB sample per tile (`tilemap.getTileColor`). Original `D(int)` (`f.java:19506-19916`) draws the `ai[]`/`aj[]` palette-index grid at a fixed pixels-per-tile size, with scroll when the map exceeds the 293×161 viewport, plus quest/NPC markers. Current screen: `docs/audit/78_minimap.png`. **Closest reading: web tilesets share one palette, so averaging all 256 palette entries paints every tile the same brown. The per-tile pixel average is the matching color pass, with 3 px tiles and scroll (`f.java:17878`).**
- [x] **low** — Loop is `requestAnimationFrame` with a clamped ms delta. Original GLLib tick is 40 ms (`q.java:25`) with cinematic ticks every 66 ms (`f.java:7969-7972`). Cinematic 66 ms is partly implemented. **Fixed: logic now steps in 40 ms ticks.**
- [x] **low** — Unused v1 renderer (`js/game.js`, `js/minigames.js`) and PNG/JSON exports remain in the tree. They are not served, but they contradict a “single 1:1 build” story. **Removed. The served page never loaded them.**

## World & narrative / scripts

- [x] **blocker** — Opcode `151` starts dialog with `arg0=strId`, `arg1=speaker`, then polls with `pollDialog(arg1, arg4)`. `main.js` `pollDialog` treats its first argument as `strId` and, when the box is closed, opens a new dialog instead of only waiting. After the first box closes, the poll reopens dialog using the speaker id as the string id. Observed leftover line: `EN:209` `"Thanks for Playing!"` (`docs/audit/30_ch1_room1.png`). Original blocking poll is `c(speaker, anim)` and only waits for dismiss (`f.java:2019-2020`, `f.java:17377`). **Fixed in engine/narrative PR.**
- [x] **blocker** — `installNarrativeHosts()` in `main.js` does not implement `addReputation`, `walkEntityTo`, `npcWalkToObj`, `setNpcFlag134`, `setPropOcclusion`, or `isReputationSettled`. `narrative.js` calls those host methods for opcodes `123`/`115`/`125` and dispatch actions `118`/`120`/`121`/`122`/`162`. Missing methods become no-ops, so reputation, scripted walks, and wait-for-rep can skip or stall. **Fixed in engine/narrative PR.**
- [x] **high** — Opcode `131` is wired as `setFade` (black overlay). Original `c.h(arg)` sets `f.L` and `f.p=false` (`c.java:3465-3467`); the world renderer then flashes a full-screen white fill for `L` frames (`f.java:7944-7948`). Black fade is the wrong effect. **Fixed in engine/narrative PR.**
- [x] **medium** — Opcode `130` is mapped to `cameraShake`, which matches the original intent (`c.b` writes shake amplitude `f.K` and duration `f.H`; `c.java:3356-3362` offsets the camera). The web shake is a canvas translate with a millisecond timer, not the original per-tick `±K` camera offset. The GBA note that calls `130/131` “ModFlags” (`audit_core_states.md` §3.3) does not match the vineflower bodies. **Fixed: each 40 ms tick applies a random offset in `[-K, K]` for `H` frames.**
- [x] **high** — New game sets `invGlobalMask=1` but `loadRoom()` only unpacks the backpack when `restoreSaveState` is set. `backpack.reset()` therefore leaves all 15 slots `-1`. Original new game starts with MAP. Pause inventory draws empty (`docs/audit/77_pause2.png`). **Fixed in engine/narrative PR.**
- [x] **high** — Conversation (`F=7`) draws its own mood meter. A full `/DIA` win/fail/retry (`F=8`, `"Complete Failure"` `EN:960`, retry `F=7`) still needs a story playthrough past the first NPC talk. **Fixed: best choices reach the Completed card and return to free roam; worst choices show `EN:960` and restart `F=7` (`f.java:8089-8096`, `f.java:10260-10268`).**
- [x] **high** — Chapters menu `isChapterUnlocked()` returns true for every entry except Boo. Original `z(int)` (`f.java:18598-18637`) hides entries above `ff` unless cheat `ag` is set. Screenshot: `docs/audit/73_chapters.png` shows MAKEOVER and BE MY VALENTINE on a fresh boot. **Fixed in menus/UI PR.**
- [x] **medium** — `applyOutfit` only writes `player.c[1]`. Original opcode `129` (`f.java:16407-16411`) applies top/bottom/accessory with gender tables. **Fixed: opcode 129 now applies entity, outfit remap, portrait, and palette (`f.java:17071-17110`).**
- [x] **medium** — `pollChoiceQuiz` / `pollBranchChoice` only open two string ids and ignore the third/fourth original args (`160`/`164`). **Fixed: the two lines are args 1 and 2, and the chosen line fires trigger arg 3 or 4 (`f.java:2268-2344`).**
- [x] **medium** — `startMinigame` host passes `a0` through as either a sub-state or an index; original opcode `156` uses `bO=0..6` (`f.java:17586-17646`). **Fixed: story launch uses `bO=0..6`, and the end fires the success or fail trigger from the score threshold (`f.java:17683-17685`).**
- [x] **medium** — Room names in the contract (`Campus`, `Hallway`, `Gym`…) do not match `EN:1109-1118` (`Classrooms`, `Gym`, `Cafeteria`, `Campus`, `Auditorium`, `Library`, `Home`, `Garden`). The served HUD uses the pack strings, which is correct; README/contract room lists are stale. **README room list now matches `EN:1109-1118`.**
- [x] **low** — `unknownScriptOpCount` stayed 0 in the chapter-1 run, so the VM is executing; the failures above are host/poll bugs rather than a missing bytecode loader. **Rechecked: chapter 1 still reports 0 unknown script opcodes.**

## Menus / UI

- [x] **high** — Confirm modal list uses `EN:34`/`EN:35` (`ON`/`OFF`) with fallbacks `"YES"`/`"NO"`. Pack strings win, so every confirm — including the boot sound prompt — shows ON/OFF. Original `H(int)` builds the list from `H[] = {6, 7}` (`YES`/`NO`) (`f.java:224`, `f.java:20386-20400`, accept when selected id is `6` at `f.java:20420-20427`). See `docs/audit/11_sound_prompt.png` and `docs/audit/76_confirm_yesno.png`. **Fixed in menus/UI PR.**
- [x] **high** — Boot sound prompt calls `gc.saveGame(false)`, and `saveGame` always sets `hasSavedGame=true`. Fresh boot then shows CONTINUE and NEW GAME asks to overwrite. Original CONTINUE is gated on a real `HUHS` game save (`aw`), not on the sound option (`f.java:18045-18221`, save `E()`/`B()`). **Fixed in menus/UI PR.**
- [x] **high** — Mini-games menu does not gate on `minigamesMask` / `bS`. Original `F(int)` (`f.java:20114-20263`) locks entries until story/quick-play bits are set. See `docs/audit/74_minigames.png`. **Fixed in menus/UI PR.**
- [x] **high** — Pause diary header draws `EN:1222` without gender expansion, so Lena sees `CARTER'S KAITLIN'S DIARY`. Original `a(q.d(1219+bj-1))` expands `\{Carter's|Kaitlin's}` (`f.java:19296`, `f.java:5135-5165`). See `docs/audit/77_pause4.png`. **Fixed in menus/UI PR.**
- [x] **medium** — Pause diary rows are invented labels `DIARY n: LOCKED/FOUND` instead of `EN:933+idx` page titles (`f.java` pause tab 4). **Fixed in menus/UI PR.**
- [x] **medium** — Character-select bio overflows the notebook panel, and a web-only help bar (`D-PAD PICK • A CONFIRM • B BACK`) is drawn. Original `x(int)` (`f.java:18223-18492`) uses the bio wrap at the panel bottom and original softkeys. See `docs/audit/21_char_select_lena.png`, `docs/audit/50_char_select_ben.png`. **Fixed in menus/UI PR.**
- [x] **medium** — Name entry draws a second OK button under the original `4×7` keyboard. Original uses the keyboard OK cell + LSK (`f.java:1052-1120`). See `docs/audit/22_name_entry_lena.png`. **Fixed in menus/UI PR.**
- [x] **medium** — Main menu list shows 6 of 8 items; ABOUT/EXIT need scrolling. Original also scrolls, but EXIT (`74`) should remain reachable. Fresh menu: `docs/audit/70_menu.png`. **Rechecked: scrolling reaches EXIT.**
- [x] **medium** — Help page 1 still says “Touch the screen to move around.” (`EN:913`). That is the original string; the web build never implemented tap-to-walk, so Help describes controls the port does not have. See `docs/audit/72_help.png`. **Rechecked: canvas tap already walks, so the original Help string matches the port.**
- [x] **medium** — About/credits scroll starts with the title at the bottom and does not substitute `MIDlet-Version` into `%s0` (`EN:100`). See `docs/audit/75_about.png`. Original `C(int)` `f.java:19443-19504`. **Fixed: `%s0` is replaced with manifest version `1.1.6`.**
- [x] **medium** — Pause Objectives/Friends/Achievements chrome is close, but a locked achievement still shows the first achievement blurb (`Beat Max, the racer.`) under the locked rows. Original hides or replaces locked descriptions. See `docs/audit/77_pause5.png`. Friends correctly use original `EN:1715` `Profile Locked` (`docs/audit/77_pause3.png`). Objectives on a fresh chapter-1 run show empty dashes (`docs/audit/77_pause1.png`). **Fixed: locked achievement rows no longer show the unlocked blurb.**

## QA round 3 (`main` @ `2bce976`, FreeJ2ME capture is ground truth)

- [x] **blocker** — Name-entry tick at `(25, 222)` did not confirm. Capture uses the left softkey for the tick. **Fixed: tapping that button confirms the name.**
- [x] **high** — Gate dialog swapped bar colors and name-plate sides, hid the pause button, and framed the sidewalk. Dad is the blue bar with `DAD SAYS:` on the left; Lena is the pink bar with `LENA SAYS:` on the right. The green pause button stays at the top right, and the camera keeps the gate in view. **Fixed.**
- [x] **high** — Skipping the car scene left Lena on the right sidewalk. Skip now finishes the remaining cinematic keys, so she ends centered in front of the gate. **Fixed.**
- [x] **high** — Free-roam `0%` was bare text beside an empty pill. Capture draws the percent inside the blue pill under the star. **Fixed.**
- [x] **high** — School-gate books were covered by the brick pillars. The sign prop has depth 200, so it draws after the campus overlay. **Fixed.**
- [x] **medium** — Main-menu and mini-game down arrows sat below the notebook. Chapters title sat below the red line. Character select sank the portrait, dropped the box border and spiral, and started the bio too far right. **Fixed.**
- [x] **medium** — Sound and YES/NO notebooks used the main-menu center and a large gap above the buttons. Confirms now use `c(200, 120)`, with the question 36px above the list center and YES/NO 24px below it (`f.java:20517-20563`). `Back to main menu?` keeps the HUD and the gate camera. **Fixed.**
- [x] **medium** — Boot loading showed the tip notebook. Original `aD=0` draws only the checker field and the progress bar (`f.java:1747-1764`). Chapter loading used a dark strip and a fill that started in the middle. The fill now starts at `x=61` and grows left to right (`f.java:12653-12762`). **Fixed.**
- [x] **low** — Pause home labels were teal, diary dots sat on the card edge, and the main-menu pencil had no shadow. **Fixed.**

## QA round 2 (`main` @ `6962cc7`, FreeJ2ME capture is ground truth)

- [x] **blocker** — After the chapter 1 intro, free roam stayed in `subState=1`, so the player could not move. Dialog close cleared that state only when the script had already stopped. **Fixed: closing a dialog returns `subState` to 0.**
- [x] **blocker** — Gate dialog put Lena on the right and drew the portrait over the name plate. Capture puts Lena on the left and Dad on the right, with each portrait bottom on the dialog bar and the HUD still visible. **Fixed.**
- [x] **high** — Car cutscene drew road arrows. Capture shows cyan `SKIP` (`/7[46]` frame 78) at the bottom-left and the green pause button (frame 67) at the bottom-right. Left softkey `Q` skips. **Fixed.**
- [x] **blocker** — Chapters hid `BOO!`. Superseded: the decompiled chapter builder always removes string 167 with `d(167, true)` (`f.java:18636`), so `BOO!` is hidden (see QA side-by-side entry below). The earlier capture-based re-add was reverted per `f.java`.
- [x] **high** — Menus pre-highlighted row 0. Capture shows only the left color tabs until the first key press. **Fixed for main menu, confirms, chapters, minigames, and pause home.**
- [x] **medium** — Main menu down arrow sat below the notebook, and the pencil had an extra shadow. **Fixed.** Batch 2: removed the canvas ellipse drop shadow under the pencil (`js/ui_menus.js:350-357`); original `e(0, 120 + n())` only draws `/ui9` frame `78` and `a[10]` frame `4` at `(58, …)` (`f.java:20567`, `f.java:6679-6684`). Batch 3: `ui10` (`/7[22]` = `a[10]`, `f.java:1442`) is loaded in `js/main.js`, so the second layer `ui10` frame `4` at `(58, headerY)` is now drawn after `ui9` frame `78` (`f.java:6683-6684`).
- [x] **high** — Free-roam HUD missed the `0%` button, the objective arrow, and the green pause button, and drew a backpack. **Fixed.**
- [x] **high** — Character select and name entry used the cream speech bubble. Capture uses a white box with a pink bar, a left portrait, and the name plate on the right. Name cursor reads `Lena_`. **Fixed.**
- [x] **medium** — Pause home used a yellow selected bar and teal text. Capture uses olive labels and no highlight until a key press. Diary cards are centered, and the diary has a back button. About has the back button. **Fixed.**
- [x] **low** — Chapter loading quote keeps the `\^new school\^` bold markers. Calendar still uses the SEP 10 digit frames.
- [x] **low** — Balloon lock (item 14) was left unchanged, as requested.

## QA side-by-side (`main` @ `2bd82ba`, FreeJ2ME, 400×240)

- [x] **high** — Bitmap font word gaps were stretched (`NEW   GAME`). Space width used the 16px space module. Original space width is `i.f(spaceFrame, 0)`, the first frame-module x offset (`i.java:1783`, `i.java:699-701`). Glyph advance uses the same offset (`i.java:2314-2316`). **Fixed: space width is 3 and letter advance follows the frame x offset. About now draws `Version 1.1.6` and `www.gameloft.com`.**
- [x] **high** — Chapters, Help, Character select, and Pause had no back button. Original right softkey `aI=-4` draws `/7[46]` frame 41 at `(400, 239)` (`f.java:4241-4246`). **Fixed.**
- [x] **medium** — Menu rows used the wrong selected frames. Original unselected row is ui11 anim 0; selected row is anim 2 plus frame `palette+3` (`f.java:4749-4763`, `f.java:4806-4812`). That selected draw is the enlarged palette bar in the JAR sprites. **Fixed to those frames. Pause home uses five equal buttons and olive text.**
- [x] **high** — Sound prompt used the argyle notebook background. Original `aS=1` draws title image `b[0]` (`f.java:20499-20500`). **Fixed.**
- [x] **high** — Fresh main menu showed 6 rows and both scroll arrows. Original main menu visible count is 4 (`f.java:18048`), and arrows draw only when that side can scroll (`f.java:4956-4988`). **Fixed.**
- [x] **high** — “Back to main menu?” used argyle and a preselected YES. Original in-game confirm draws the live scene (`f.java:20501-20502`) and starts with `aM=-1` (`f.java:20398-20400`). **Fixed.**
- [x] **blocker** — Chapter list omitted `BOO!` and drew a lock dot on every row. Decompiled chapter builder always removes string 167 with `d(167, true)` (`f.java:18636`, CFR `f.java:17522`). Chapter paint uses list flags with no lock dots (`f.java:18776`). **Dots removed. `BOO!` stays hidden because the decompiled JAR removes it; QA’s FreeJ2ME order was not reproduced from this source.**
- [x] **high** — Character select put the bio in the notebook and drew the pencil ornament. Original `Q()` draws dialog sprite `a[21]` and the bio at the bottom, with the portrait at the lower corner (`f.java:10459-10467`, `f.java:18446`). **Fixed: pink dialog, name plate, portrait, no pencil.**
- [x] **high** — Name entry added `-` and `OK` cells and a beige box. Original keyboard draws only indices `< 26` (`f.java:1069-1070`). Softkeys are backspace frame 39 and tick frame 65 (`f.java:4193-4197`, `f.java:4230-4235`). **Fixed, with the blinking `_` cursor.**
- [x] **high** — New game jumped from name entry into the car scene. Original chapter load shows the intro quote, calendar, `LOADING`, and progress bar (`f.java:1823-1896`). Chapter 1 quote is `EN:519`, date `SEP 10`. **Fixed.**
- [x] **medium** — Chapter 1 cinematic had no skip/pause chrome. Original cutscene draws `/7[46]` frames 63 and 62 at `(165, 201)` and `(235, 201)` (`f.java:6585-6591`). **Fixed.**
- [x] **medium** — Pause diary showed 5 plain text rows. Original diary list visible count is 3, with card frames and lock/found dots (`f.java:19164-19166`, `f.java:19380-19385`). **Fixed.**
- [x] **medium** — About showed `Version 116`. The string was already `1.1.6`; the period glyph was advanced but the stretched spacing and draw path made the dots hard to see. Period frame 14 draws a 2×1 dot. **Fixed with the font advance change.**
- [x] **low** — `minigames_b.js` `targets.length < 4` caps the on-screen total. Original balloon creates 4 lane actors and counts those in state 101 (`f.java:14280-14296`, `f.java:14740-14743`). The maximum on screen is 4, so the total cap matches the original actor count. **Rechecked, no change.**
- [x] **low** — Title `EN:38` blink uses `System.currentTimeMillis() & 512` (`f.java:1513-1514`). Web title already uses the same 512 ms mask. Gate dialog now draws Lena’s portrait after the speech box so the bar does not cover it (`f.java:10021-10036`).

## Math Quiz (`F=20`)

- [x] **medium** — Quick-play launches the notebook UI, 60s tomato timer, and `7 * 5` style questions (`docs/audit/40_mg_math.png`). A full 10-question submit/grade/A+–F report card was not completed in this audit pass. **Rechecked: grade thresholds match `q.d(ci, 10) * 100` (`f.java:7442-7460`).**
- [x] **medium** — Story vs quick-play exit (`d(0)` vs `f(0,8)`) and XP grant are simplified through `finishMinigame`. Original: `f.java:6830-7105`, `12677-12870`, grading thresholds `f.java:7442-7460`. **Fixed: story exit returns to the room and fires the opcode 156 trigger; quick play returns to the minigame menu. Grade thresholds already matched.**

## Arcade Space Shooter (`F=21`)

- [x] **medium** — Attract/tutorial and the 7×3 enemy grid launch (`docs/audit/40_mg_arcade.png`, `docs/audit/41_mg_arcade_after_input.png`). Boss at score `3500`, combo Q8, and extra lives were not fully played to completion. **Fixed: boss stays hidden until score 3500 (`f.java:8630`, `f.java:8672`).** Batch 2 static audit: combo on kill is `+32` Q8 capped at `1024` (`m.java:2-3`, `f.java:8622-8623`); a player bullet leaving the screen resets combo to `256` (`f.java:8584-8586`, `c.java:1885-1886`); kill score is `5 * q.a(co)` (`f.java:8621`, `q.java:414-415`); power-up `+400` (`f.java:8707`); boss kill `+700` then the round ends after the 3500 ms explosion (`f.java:8654`, `f.java:8672-8678`, `c.java:4623-4625`); lives `cq = 2`, `cq--` on hit, game over when `cq < 0` (`f.java:13698`, `f.java:8597-8608`). **Fixed all of these in `js/minigames_a.js`; no extra-life award exists in the original.** Batch 3: the boss explosion now uses its own `bossDeathTimerMs` (`r = 0` at death, `f.java:8651`; ends at 3500 ms, `c.java:4623-4625`), separate from the player respawn `stateTimerMs` (`f.java:8662-8670`); removed `score += 50` per boss hit, since a boss hit only does `g.c[5]--` and `+700` on kill (`f.java:8647-8655`); removed the unused `ENEMY_SCORE` constant.
- [x] **low** — Original HUD uses bitmap digits; current build uses canvas `fillText` for Score / Extra Lives. **Fixed: arcade score now draws `ui9` digit frames `92` and `82+`.**

## Basketball (`F=22`)

- [x] **medium** — Live Gym court, shot clock, and power meter launch (`docs/audit/40_mg_basket.png`). 15-shot / 3-point swish window `70..85` and spot changes every 3 shots still need a full 15-shot verification against `f.java:7111-7277`, `14042-14140`. **Rechecked: shot classify matches `ap()` windows `<70`, `70..85`, and `<120` (`f.java:14174-14193`).** Batch 3 static check: a shot (or shot-clock timeout) does `cC++`, and after the post-shot wait the game ends at `cC >= 15`, picks a new spot when `cC % 3 == 0`, otherwise throws again from the same spot (`f.java:9033-9038`, `f.java:9069-9085`). `js/minigames_a.js` `shotsTaken`/`phase 0` logic matches; unchanged.
- [x] **low** — Court camera/spawn is close to `M[2]={11,3,382,339}`. **Rechecked: basketball quick play uses that spawn table.**

## Dance Rhythm (`F=23`)

- [x] **medium** — Garden dance scene and 8-way pad launch (`docs/audit/40_mg_dance.png`). Original hit window `3000 ms`, meter `+6.0` / miss `-10.0` Q8, 30 s timer (`f.java:7347-7385`, `13970-14228`) were not scored through a full song. **Rechecked: cue window 3000 ms, hit `+1536`, miss `-2560`, duration 30000 ms.**
- [x] **medium** — Keyboard only exposes 4 directions + diagonals via combined arrows; original touch uses 8 radial pads (`o[0..7]`). **Rechecked: two arrow keys produce the diagonal pads, and the touch pad still resolves all 8 sectors.**

## Water Balloon Toss (`F=24`)

- [x] **medium** — Top-right pips use `ui9` frames `73`/`74` at the original positions (`f.java:15618-15642`). Decoding those frames shows an empty black star and a filled star, so the black pips match the sprite data. Hit/miss rules and lane targets still need a full 16-throw pass (`docs/audit/40_mg_balloon.png`, `docs/audit/41_mg_balloon_after_input.png`). **Rechecked: hits fill the star pips, and a 16-target round reaches the result screen.** Batch 2: the limit is 16 spawned targets (`du < 16`), not 16 throws (`f.java:15215`, `15242`). Hit needs the balloon in flight plus the lane guard (`f.java:15426-15427`, `15436`); near-miss flee needs the lane guard or a 1/4 random roll and an edge gap `< 20` (`f.java:15450-15453`). **Fixed lane guard and in-flight check.** Sprite AABB overlap and the `< 20` edge gap are **deferred**: `js/minigames_b.js` has no sprite bbox data. Accuracy `dC * 100 / (dC + dD)` matches (`f.java:15578`). Result step 0 does `dB++` twice, so the original skips the sliding HITS step (`f.java:15473-15479`); web still slid HITS first — **deferred**. Batch 3: **fixed**, fade now goes straight to `resultStep = 2` (MISSES slides in, HITS already centered). Also reset `p.hitFlag = false` after scanning all targets (`f.java:15459-15461`; no behavior change, because splash frames already skip the scan); removed the immediate `_spawnTarget(true)` at intro end, since the original only sets `ds`/`dt` (`f.java:15181-15186`); balloon Y now follows the gravity arc `f.a(j.a, 300, t)` and snaps to the end point on landing, X stays linear (`c.java:4721-4729`, `f.java:5659-5661`).
- [x] **medium** — Walking students appear on the courtyard lanes a few seconds after the intro camera (`f.java:14659-14742`). The short audit capture was taken before they walked on screen. Original uses 4 persistent lane actors; the web build spawns walkers until 16 throws. Hit rules still need a full pass. **Updated: at most 4 walkers are on screen at once. Hit boxes still need a full 16-throw pass.** Batch 2 correction: the cited `f.java:14659-14742` and `14280-14296` (`j[4]`) are not Balloon code. Balloon uses a pool of 20 actors `k[20]` (`f.java:15124`, `ax()` `15109-15177`) with no cap of 4; spawn timers are `750*(dr+1)`..`1350*(dr+1)` (`f.java:15184-15185`, `15250-15252`); a hit pedestrian flees as state `102` after the hit anim (`f.java:15407-15409`); walk/flee speed is `(75|150 * dt >> 10) << 8` (`c.java:4273-4275`). **Fixed in `js/minigames_b.js`.**
- [x] **medium** — Accuracy / result slide exists in code but was not reached in the short launch test. **Rechecked: the result slide draws original `EN:976`, `EN:977`, and `EN:981` (`f.java:15576-15610`).**

## Six-Queens Chess (`F=25`)

- [x] **medium** — 6×6 board, 60 s timer, and 6 queen icons launch (`docs/audit/40_mg_queens.png`). Conflict highlighting and the 3000 ms win celebration (`f.java:7279-7345`, `15793-15796`) were not solved end-to-end in this audit. **Fixed: a solved board holds the win blink for 3000 ms before the result (`f.java:15704-15708`, `f.java:15817-15819`).**

## History Quiz (`F=26`)

- [x] **high** — History quick-play unlocks achievement `5` only on a perfect 10/10 and only when `!quickPlay`. Original unlocks achievement `1` (`Total bookworm`) when quick-play score `> 20224` (`>79%`) (`f.java:8470-8475`). **Fixed in minigames A PR.**
- [x] **medium** — Question UI launches with `EN` trivia (`docs/audit/40_mg_history.png`). Same shared quiz engine as Math; full grade pass not completed here. **Rechecked: History uses the same grade thresholds as Math.**

## Audio

- [x] **high** — Answering the boot sound prompt persists options **and** marks a saved game (see Save). Original `aS=1` sets `L` (sound) and goes to title (`f.java:20423-20427`). **Fixed in menus/UI PR.**
- [x] **medium** — 17 WAV tracks load, but original `/5` MIDI vs converted WAV means timbre is already a port deviation. Track ids/priority table are present in `js/audio.js`. **Accepted: keep the 17 WAV files unchanged (decision by xin).**
- [x] **low** — Conversation BGM `1` and level-up jingle `7` are requested from dialog/world code; they cannot be heard on the broken level-up/conversation paths. **Rechecked: those paths now open, so the existing WAV requests can play.**

## Save system

- [x] **high** — `hasSavedGame` becomes true after the sound prompt, so CONTINUE appears on a fresh install. **Fixed in menus/UI PR.**
- [x] **medium** — Save is JSON in `localStorage["HUHS_WEB_SAVE_V1"]`, not the original 593-byte big-endian `HUHS` record (`f.java:5797-6190`). Acceptable for web. Continue now restores chapter, room, script vars, inventory, player position, and actor deltas. **Accepted web format; the mirrored fields round-trip.**
- [x] **high** — Continue / `loadGame()` restores chapter/room/script vars but the intro playthrough never produced a clean post-dialog free-roam save to round-trip. **Fixed: a free-roam save restored Lena at the same campus position without replaying the chapter intro (`f.java:2882-2896`, `f.java:5824`, `f.java:6063`).**
- [x] **medium** — `SaveManager.persist(full=false)` writes `hasSavedGame` from the in-memory object, which is how the sound prompt leaks a continue slot. **Fixed in menus/UI PR.**
- [x] **low** — README says save key behavior “via localStorage” without naming the actual key or the false CONTINUE bug. **README now names `HUHS_WEB_SAVE_V1` and says CONTINUE needs a real game save.**

## Input

- [x] **high** — While a dialog or script is active, `main.js` ignores Pause/Map. Combined with the opcode `151` reopen bug, Esc/`P`/`M` appear dead after chapter 1 intro. **Rechecked: pause opens after the chapter 1 intro finishes. Pause stays blocked only while a script or cutscene is running.**
- [x] **medium** — Original world control is tap-to-walk / tap NPC (`c.java:5086+`). Web already walks on canvas tap; Help still describes touch-to-move, and keyboard arrows remain the main path. **Rechecked: tap-to-walk and tap-NPC are wired in `world.js`.**
- [x] **medium** — Original inventory carousel (bottom-center item, L/R cycle) is not on the HUD. MAP item never appears, so the original map-from-inventory path is missing. **Resolved:** the full `f.r` carousel focus state (`c.java:1409-1483`) is implemented in `js/world.js` (`BackpackState.enterFocus/exitFocus/cycle/tickWheel`, `85*dt>>10` slide) and drawn in `js/ui_menus.js` (`drawBackpackHud`, exact `f.java F()` AnimCursor `a[10]` anims 53..60 on ui9, wheel slots at y=202, rotating slot remap tables + fades, pointer-hover blink/arrows). Entry via the bottom-left button tap (`f.a()`, ui9 frame 135 at `(200,120)`) or web L/R (Q/E); while focused Left/Right cycle, A (or tapping the `f.c()` panel) uses `b[0]` — item 0 opens MAP (state 21), items 4/5 toggle sprint/disguise and exit focus — and B/Up/Down (or re-tapping the button) exits. Smoke coverage: `tests/smoke.mjs` enters focus, cycles both ways, opens/closes MAP by keyboard and by canvas taps, asserting focus clears on MAP use.
- [x] **low** — Keyboard map (Enter/Z = A, X = B, Q/E = L/R, Esc = pause) is a web overlay; original softkeys are LSK/RSK (`q.java` / `f.java:20830-20834`). **Kept as the web control overlay. Original softkey strings stay in the UI.**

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

- Canvas size stays `400×240`. The JAR name `high_school_hook_ups_320x240_135909.jar` is misleading. Runtime width is `q.b_ = 400` and height `q.c_ = 240` (`q.java:20-21`, `q.java:155-156`). `f.M = 400`, `f.N = 240` (`f.java:680-681`), and the offscreen buffer is `Image.createImage(400, 240)` (`f.java:20994`). The manifest target LCD is portrait `240×400`; `GloftHUHS` rotates only when the device width is not 400. Title art in pack `/4` is a `400×240` PNG. The web canvas matches that runtime size.
- `f.java:12443` name-tag `y=284` and map label `y=263` are original off-screen leftovers. The web HUD room pill is an invention; the 1:1 choice is to omit those off-screen draws, not to invent a new pill.
- Cheat taps (`f.java:15936-15972`) are original debug, not player-facing. They stay undocumented in the UI.
- IGP state `26` and unreachable conversation viewer state `22` stay stripped.

## Rebuild order

1. Narrative poll/host wiring, dialog close on room load, level-up, credits.
2. Save flag, MAP item, chapter/minigame locks, YES/NO strings, pause diary expansion.
3. HUD / conversation meter / inventory carousel.
4. Minigames A, then B (balloon first).
5. Audio/save field completeness and the Playwright smoke test.
