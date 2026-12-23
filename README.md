# High School Hook Ups — 1:1 HTML5 Web Port

Chơi trực tiếp trên GitHub Pages (`400×240` pixel-exact Canvas):
- **Play online:** https://epictalescoder.github.io/high-school-hook-ups-web/
- **Mã nguồn gốc J2ME dịch ngược & audit GBA:** https://github.com/EpicTalesCoder/high-school-hook-ups-gba

## Đặc điểm 1:1 so với game gốc J2ME
- **Asset & Font nhị phân gốc (`assets/bin/`):** Giải mã trực tiếp 64 gói nhị phân (`/1` bảng toán học, `/3` bitmap fonts + charmap, `/6` logo, `/7` toàn bộ UI/props/touch/minigames + `/8` module mappings, `/9` ảnh nền, `/TILESETS`, `/CHARACTERS` + `*_MM`, `/PORTRAITS` + `/13../26`, `/DIA`, `/EN`, 6 chương `/55../61` & 9 phòng `/45../53`).
- **Nhân vật chơi được chuẩn 1:1 (`2` nhân vật):** Lena Maddox (`arch=3, portrait=7`) và Ben Wright (`arch=2, portrait=0`), bàn phím nhập tên `4×7` (`A–Z`).
- **Thế giới & Kịch bản (`js/tilemap.js`, `js/world.js`, `js/narrative.js`):** Đầy đủ bản đồ Base + Overlay 16×16, A* pathfinding, AI NPC, hệ thống `DiaVm`, `ScriptVm` (bao gồm controller `type=3 E()` / `type=5 F()`), cutscenes, 6 chương truyện & 9 phòng (`Classrooms`, `Gym`, `Cafeteria`, `Campus`, `Auditorium`, `Library`, `Home`, `Garden`; `EN:1109-1118`).
- **Giao diện Menu & Pause (`js/ui_menus.js`):** Splash, Title, Loading tips, Main Menu, Character Select, Chapters, Mini-Games, Options, Help, About/Credits, Minimap thật, Pause 6 tab, Conversation meter & Level Up.
- **Đầy đủ 7 Minigames (`js/minigames_a.js`, `js/minigames_b.js`):** Math Quiz (`F=20`), Arcade Space Shooter (`F=21`), Basketball Challenge (`F=22`), Dance Rhythm (`F=23`), Water Balloon Toss (`F=24`), Six-Queens Chess (`F=25`), History Quiz (`F=26`).

## Điều khiển
- **Di chuyển / Chọn:** Phím mũi tên hoặc `WASD` (giữ `Shift` để chạy) / D-Pad cảm ứng
- **Xác nhận / Tương tác (`A`):** `Enter`, `Space` hoặc `Z` (hỗ trợ click chuột trực tiếp lên màn hình `400×240`)
- **Quay lại / Thoát (`B`):** `X`
- **Chuyển tab Menu (`L` / `R`):** `Q` / `E` hoặc `[` / `]`
- **Pause:** `Esc` hoặc `P` | **Bản đồ (`Map`):** `M` hoặc `Tab` | **Lưu:** `localStorage["HUHS_WEB_SAVE_V1"]`. CONTINUE chỉ hiện sau một lần lưu game thật, không phải sau hộp thoại âm thanh.

