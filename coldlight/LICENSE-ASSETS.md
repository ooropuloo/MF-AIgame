# 素材授權

程式碼的授權在 [LICENSE](LICENSE)（Apache License 2.0）。這一頁講的是程式碼以外的東西：場景、圖、聲音和文件。

## 一、自己做的素材：CC BY 4.0

下表的素材由 MF AI 開搞製作，採用[創用 CC 姓名標示 4.0 國際](https://creativecommons.org/licenses/by/4.0/deed.zh-hant)授權。可以使用、修改，也可以用在商業作品，條件是標示作者。

| 素材 | 位置 |
|---|---|
| 場景的建築、地形與擺設 | `public/assets/levels/` 裡的 `geo.bin.gz`、`terrain.bin`、`level.json` |
| 光照貼圖、光照探針 | `public/assets/levels/` 裡的 `lm*.webp`、`lmd*.webp`、`probes*.bin` |
| 招牌、海報、告示、火光、彈孔等用程式畫的貼圖 | `public/assets/tex/`，哪些是自己畫的寫在 [ASSETS.md](ASSETS.md) |
| 瞄準鏡、枯樹 | `public/assets/weapon/scope.glb`、`public/assets/trees/` |
| 介面圖示 | `src/ui/icons.js` 裡的圖形（這個檔的程式碼本身是 Apache 2.0） |
| 任務語音 | `public/assets/audio/voice.bin`、`voice.json` |
| 故事與說明文件、說明用的截圖 | `docs/`、`README.md` |

標示方式，照抄這一行就可以：

> 冷光 COLDLIGHT，MF AI 開搞，CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）

兩件要注意的事：

- **關卡檔和貼圖裡混有第三方素材。** 建築是自己蓋的，床、櫃子、油桶這類道具和牆面的掃描材質來自別的作者。拿走整個關卡檔時，那些作者也要一起標示。
- **任務語音是 AI 合成的，不是真人錄音。** 用 Style-Bert-VITS2 合成，再用程式加上無線電的音色。拿去用的時候，希望也註明是 AI 合成。

## 二、第三方素材：各依原授權

這些素材**不在** Apache 2.0 和上面的 CC BY 4.0 範圍內，要照原作者的授權使用。

| 種類 | 來源 | 授權 |
|---|---|---|
| 槍、手臂、戰車、敵兵的模型 | Sketchfab、OpenGameArt | CC BY 4.0、CC0、MIT |
| 場景道具 | Sketchfab、Poly Haven | CC BY 4.0、CC0 |
| 牆面、地板、金屬等掃描材質 | Poly Haven | CC0 |
| 敵兵的動作 | 100STYLE、Quaternius | CC BY 4.0、CC0 |
| 音效 | Free Firearm Sound Library、Freesound | CC0，其中 4 檔是 CC BY 3.0 |
| 解剖掛圖、X 光片 | 維基共享資源 | 公有領域、CC0 |
| 字型 | Noto Sans TC、Barlow Condensed | SIL OFL 1.1 |
| 程式庫 | three.js、Rapier、three-mesh-bvh、meshoptimizer | MIT、Apache 2.0 |

每一件的作者、網址、改了什麼，看這幾個檔：

- [`public/assets/CREDITS.txt`](public/assets/CREDITS.txt)：全部第三方素材的作者，隨遊戲一起發佈
- [`public/assets/LICENSES.txt`](public/assets/LICENSES.txt)：字型與程式庫的授權全文
- [`public/assets/audio/CREDITS.txt`](public/assets/audio/CREDITS.txt)、[`public/assets/char/CREDITS.txt`](public/assets/char/CREDITS.txt)：音效與敵兵
- [`ASSETS.md`](ASSETS.md)：最完整的清單，包含每個音檔的編號

再散布這款遊戲時，上面這些檔要一起帶著。

## 三、名稱與標誌：不授權

「MF AI 開搞」的名稱和老虎標誌（`public/assets/ui/mfai.webp`）不在任何一個授權裡。發布自己改過的版本時，請拿掉或換掉標誌，也不要讓人以為那是 MF AI 開搞發行的版本。`NOTICE` 裡的署名照樣要保留。
