定稿 2026-12-26 01:59

- 定稿在 `public/assets/levels/m1/`：2048²、SPP 160，11 個檔雜湊一致。報告 `docs/briefs/M1_REPORT.md`，並排 `compare/m1/r6.jpg`。
- 跟 23:43 交的白模比，`coop`、`entries`、`supply`、`core` 都沒有動；`spawns` 第 7 點從 (−7.3, −9.8) 移到 (−11.3, −10.5)、第 8 點從 (7.3, −10.3) 移到 (7.25, −10.4)，另外六點只改朝向。房間代號、入口名稱、油桶名稱都沒變。
- **正式版 6102 還是 00:43 的第一版**（02:07 比對雜湊，六個檔都跟定稿不同）。要重新建置才會換成定稿，建置時不要加 `-Keep m1`。`level.json` 最後一次改是 02:03（補了一筆表面對照）。
- `ready` 還是 `false`，由主線決定什麼時候開放。`?level=m1` 可以單獨進去走。
- `public/assets/levels/m0/` 是白模凍結版，主線不用了就可以刪（`tools/test/walk.mjs` 第 6 行的清單要一起拿掉）。
- 檢查：`node tools/test/_gap.mjs m1`、`node tools/test/nav.mjs m1`、`node tools/test/mpmap.mjs m1 --clip` 全部通過。
- 提醒：角度有兩套。`coop`、`spawns` 用玩家的（0 朝北、90 朝西），`entries` 用敵兵的（0 朝南、90 朝東）。
