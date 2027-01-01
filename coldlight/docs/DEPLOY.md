# 雲端版上線（Cloudflare）

**網址**：https://coldlight-mfai.pages.dev （固定，手機和電腦都用這個，單人和多人都在裡面）

放在「MF AI 開搞」用的那個 Cloudflare 帳號底下，兩塊都是免費方案：

| 哪一塊 | 名稱 | 裡面有什麼 | 用哪支工具更新 |
|---|---|---|---|
| Pages 專案 | `coldlight-mfai` | 編譯完成的遊戲檔案 | `tools/pages.mjs` |
| Worker | `coldlight-rooms` | 多人房間、人數統計（程式在 `cloud/`，房間規則跟 113 用同一份 `server/hall.mjs`） | `tools/cloud.mjs` |

Worker 沒有自己的公開網址，只能從遊戲網址的 `/net`、`/here`、`/report`、`/stats`、`/stats.json` 進去。

## 更新

指令都在專案資料夾裡執行，**先房間、後網頁**。新的網頁可能會用到新的房間功能，反過來傳會有幾分鐘對不上。

```
node tools/cloud.mjs deploy
node tools/pages.mjs --deploy
```

1. `cloud.mjs deploy`：有人在房間裡就不傳（更新會讓房間消失），等他們玩完再跑一次，或加 `--now` 照樣傳。傳完會叫雲端換成新版，看到「已換成 …」才算完成。沒改到 `cloud/`、`server/`、`src/net/proto.js`、多人地圖的話，這一步可以跳過。
2. `pages.mjs --deploy`：建置到 `dist-pages/` → 壓縮 → 檢查 → 上傳。檢查沒過就不會上傳。只傳有改的檔。

傳完打開網址，主選單右下角的版本字串要跟指令印出來的一樣。首頁每次都會重新確認，不用清快取。
`dist/`（113 的 6102 在用）完全不會動到。

### 想先試過再上傳

只在本機試，開兩個視窗：

```
node tools/cloud.mjs dev                  # 房間和統計，127.0.0.1:6105
node tools/pages.mjs --dev                # 整個網站，127.0.0.1:6104
node tools/pages.mjs --deploy --no-build  # 上傳剛剛試過的那一份；沒傳完也是用這個接著傳
```

放到雲端試：`node tools/pages.mjs --deploy --preview`，網址是 https://preview.coldlight-mfai.pages.dev 。正式網址不會動，但**房間和統計跟正式網址是同一份**，在上面開房會佔掉一間。

## 統計頁

網址是 `https://coldlight-mfai.pages.dev/stats#` 後面接鑰匙。鑰匙在這台電腦的 `.runtime/stats.key`，不進版控；雲端只存它的雜湊。開過一次以後，同一個瀏覽器不用再帶鑰匙。

- 看得到：現在在線幾人、來過幾人、每天幾人、玩到哪一章、開了幾間房、今天的免費額度用了多少、遊戲出錯的回報。
- 記的是：一個隨機編號、手機或電腦、玩到哪一章、玩了多久、有沒有玩多人。不記名字，不記網路位址。
- 一台裝置算一個人。同一個人換瀏覽器會再算一次。
- 自己的手機不想算進去：用那台手機開統計頁，按最下面的「這台不要算進去」。

鑰匙外流的話：刪掉 `.runtime/stats.key`，再跑一次 `cloud.mjs deploy`，會產生新的，舊的就失效。

## 免費額度和人數上限

- 遊戲檔案不限流量。
- 房間和統計一天有 100,000 次。一個人玩多人一小時約 3,800 次，所以**全部的人加起來一天大約可以玩 26 小時多人**。用完之後多人進不去，單人照玩；台灣時間早上八點重新計算。
- 同時最多兩間房、每間四個人（`cloud/`、`server/` 沒有另外設定時的預設，改 `server/hall.mjs` 的 `MAX.rooms`）。

## 看歷次部署、退回上一版

- 網頁：`wrangler pages deployment list --project-name=coldlight-mfai`。每一版另有自己的網址 `https://<編號前 8 碼>.coldlight-mfai.pages.dev`，可以先點開確認。退回：Cloudflare 後台 → Workers & Pages → `coldlight-mfai` → Deployments → 那一版右邊的「⋯」→ Rollback to this deployment。`wrangler` 沒有退回網頁的指令。
- 房間：Cloudflare 後台 → Workers & Pages → `coldlight-rooms` → Deployments，也可以選舊版退回。

## 三種版本差在哪

| | 雲端版 | 113 的版本（6102） | 單人版（`node tools/pages.mjs --solo`） |
|---|---|---|---|
| 六章單人、彩蛋小地圖 | 有 | 有 | 有 |
| 多人、麥克風 | 有 | 有；不是 https 的網址沒有麥克風 | 沒有 |
| 人數統計 | 有 | 沒有 | 沒有 |
| 遊戲出錯時的回報 | 統計頁看得到，留最近 300 則，不記網路位址 | 寫進 113 的 `aigame_report.log`，有來源位址 | 不送 |
| 測試用的關卡 | 不帶 | 有 | 不帶 |
| 用途 | 給大家玩 | 自己測試 | 只能放檔案的主機 |

**遊戲進度只存在玩家自己的瀏覽器裡**，雲端不備份。換裝置、換瀏覽器、換網址都要重新開始。

## 注意

- **公開的**：知道網址的人都能玩，也能下載裡面的模型、貼圖、聲音。已要求搜尋引擎不要收錄。
- **舊版網址會一直在**：傳錯東西時，退回上一版不夠，還要 `wrangler pages deployment delete <編號> --project-name=coldlight-mfai`。
- 新增一種要用 `fetchBin` 讀的檔時，`tools/pages.mjs` 的 `PACK` 要一起加，才會壓縮。
- 改了 `.webp` 貼圖要先重新壓縮（`tools/tex/`），不然網站上還是舊的。
- 單檔上限 25 MiB、整站 20,000 個檔，檢查時會擋。
- `cloud/wrangler.json` 的 `compatibility_date` 不能比目前 `wrangler` 內建的執行環境新，不然本機試跑會起不來。
- 專案已經建好，不用再建。AI 代理執行 `wrangler pages project create` 時會被轉去建 Workers，加 `--force` 才會建 Pages 專案。
