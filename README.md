# High School Hook Ups — Web Port (WIP)

Chơi online qua GitHub Pages:
- Bản v1 (chơi được toàn bộ luồng cơ bản): https://epictalescoder.github.io/high-school-hook-ups-web/
- Bản v2 tạm (render map & nhân vật trực tiếp từ binary pack gốc): https://epictalescoder.github.io/high-school-hook-ups-web/v2.html

Repo chứa mã J2ME dịch ngược, audit, asset gốc và code GBA WIP: https://github.com/EpicTalesCoder/high-school-hook-ups-gba

## Trạng thái hiện tại (đang làm dở)

### Đã có
- **Bản v1 (`index.html`, `js/game.js`, `js/minigames.js`, `assets/img/`, `assets/data/`, `assets/audio/`):** chạy được menu, chọn 2 nhân vật (Lena Maddox / Ben Wright), di chuyển trong 9 phòng, hội thoại và 7 minigame (dùng asset tóm gọn/UI CSS).
- **Engine 1:1 mới (chưa nối hoàn chỉnh):**
  - `assets/bin/*` (64 pack nhị phân + `manifest.json`)
  - `js/pack_loader.js`, `js/audio.js` (đã qua 16 test Node)
  - `js/bsprite.js`, `js/tilemap.js`, `js/world.js`, `js/narrative.js`, `js/ui_menus.js` (đã viết theo [`WEB_1TO1_CONTRACT.md`](WEB_1TO1_CONTRACT.md))
  - `v2.html` + `js/main_v2.js` (bản xem thử map, tileset đủ màu, nhân vật ghép từ sprite gốc; phím mũi tên đi, `Shift` chạy, `1-9` đổi phòng, `Q/E` đổi chương, `G` đổi Lena/Ben)

### Còn thiếu / lỗi chưa sửa
- `js/minigames_a.js` (Math, Arcade, Basketball, History — 1:1)
- `js/minigames_b.js` (Dance, Balloon, 6-Queens — 1:1)
- `js/main.js` hoàn chỉnh nối `ui_menus.js`, `narrative.js`, `world.js`, `minigames_a.js`, `minigames_b.js` vào `index.html`
- Một số ô tile đen và vị trí spawn/tự chuyển phòng trong `v2.html` chưa chỉnh xong
