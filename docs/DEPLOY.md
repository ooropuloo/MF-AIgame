# 單人版上線（Cloudflare Pages）

**網址**：https://coldlight-mfai.pages.dev （固定，手機和電腦都用這個）
只有編譯完成的遊戲檔案，專案名稱 `coldlight-mfai`，在「MF AI 開搞」用的那個 Cloudflare 帳號底下。

## 更新

指令都在專案資料夾裡執行。

```
node tools/pages.mjs --deploy
```

一個指令做完：建置單人版到 `dist-pages/` → 壓縮 → 檢查 → 上傳。檢查沒過就不會上傳。第一次約 40 秒傳完 315 MB，之後只傳有改的檔。
想先在本機看過再上傳：

```
node tools/pages.mjs                      # 只建置和檢查
wrangler pages dev dist-pages --ip 127.0.0.1 --port 6108
node tools/pages.mjs --deploy --no-build  # 上傳剛剛看過的那一份；沒傳完也是用這個接著傳
```

上傳後打開網址，主選單右下角的版本字串要跟指令印出來的一樣。首頁每次都會重新確認，不用清快取。
`dist/`（6102 在用）完全不會動到。

## 看歷次部署、退回上一版

- 看清單：`wrangler pages deployment list --project-name=coldlight-mfai`。每一版另有自己的網址 `https://<編號前 8 碼>.coldlight-mfai.pages.dev`，可以先點開確認。
- 退回：Cloudflare 後台 → Workers & Pages → `coldlight-mfai` → Deployments → 那一版右邊的「⋯」→ Rollback to this deployment。`wrangler` 沒有退回的指令。

## 單人版跟一般版（6102）差在哪

建置時 `COLD_SOLO=1`，程式裡的 `__SOLO__` 就是 `true`，下面這些整段不會編進去：

| | 單人版 | 一般版 |
|---|---|---|
| 多人連線、`?room=`、麥克風 | 沒有 | 有 |
| 設定頁「語音」音量 | 沒有，任務語音跟著「音效」 | 有 |
| 錯誤與裝置回報（`/report`） | 不送，沒有伺服器可收 | 送到 113 的記錄檔 |
| 關卡 | 只有四章 | 另有多人地圖和測試關 |

四章的內容、畫面、存檔方式都一樣。存檔在玩家自己的瀏覽器裡，跟網址綁在一起，換網址就要重新開始。

## 注意

- **公開的**：知道網址的人都能玩，也能下載裡面的模型、貼圖、聲音。已要求搜尋引擎不要收錄。
- **舊版網址會一直在**：傳錯東西時，退回上一版不夠，還要 `wrangler pages deployment delete <編號> --project-name=coldlight-mfai`。
- **玩家遇到問題時沒有記錄可查**，請他描述畫面，或用一般版重現。
- 新增一種要用 `fetchBin` 讀的檔時，`tools/pages.mjs` 的 `PACK` 要一起加，才會壓縮。
- 單檔上限 25 MiB、整站 20,000 個檔（現在最大 7.3 MiB、539 個）。
- 專案已經建好，不用再建。AI 代理執行 `wrangler pages project create` 時會被轉去建 Workers，加 `--force` 才會建 Pages 專案。
