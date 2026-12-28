# 怎麼加一張地圖

**先講清楚：沒有地圖編輯器。** 地圖是用 Python 程式寫出來的，Blender 負責把程式變成模型、算好光線。不能在畫面上拖拉牆壁，要改格局就改數字，再匯出一次。

會一點 Python 和 JavaScript 比較好上手。所有指令都在專案資料夾裡執行。

只想寫台詞和故事，不做地圖，看[怎麼加劇情](ADD_STORY.md)。

更細的說明，例如每個函式的參數、任務腳本能用的指令、大小上限，都在[關卡指南](LEVELS.md)。那一份是做遊戲時寫的，裡面提到的 `compare/` 圖片沒有公開，跳過就好。

## 需要什麼

| 工具 | 用途 | 說明 |
|---|---|---|
| Node.js | 跑遊戲和檢查 | 版本見 [CONTRIBUTING.md](../../CONTRIBUTING.md) |
| **Blender 5.3** | 匯出地圖、算光線 | 這份文件的步驟用 5.3.0 試過。烘焙主機的腳本用 5.2.4。更舊的版本沒有試過 |
| Python 3 | 把光線合成貼圖 | 要先裝三個套件：`pip install numpy scipy opencv-python` |
| NVIDIA 顯示卡 | 算光線比較快 | 沒有也可以，會改用處理器算，但正式品質會很久 |

下面的 `blender` 是 Blender 執行檔。系統找不到的話，換成完整路徑。

## 會動到哪些檔

假設新地圖的代號是 `demo`：

| 檔案 | 怎麼來 |
|---|---|
| `tools/level/demo.py` | **自己寫**：房間、牆、門窗、道具、燈 |
| `src/game/levels/demo.js` | **自己寫**：起點、任務、敵人、台詞 |
| `src/game/levels/index.js` | **改**：把地圖加進清單 |
| `public/assets/levels/demo/` | 自動產生，不要手改 |
| `bake/demo/` | 自動產生的中間檔，不進版控 |
| `tools/level/spec_demo.json` | 有新道具才需要 |
| `ASSETS.md` | 有新素材才需要 |

想做成多人地圖，還要改[更多檔案](#做成多人地圖)。

## 第一步：寫場景

新增 `tools/level/demo.py`。這是兩個房間、一扇門、兩扇窗的最小例子：

```python
# -*- coding: utf-8 -*-
"""示範地圖。執行：blender -b --factory-startup -P tools/level/demo.py"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from lib import Builder; from arch import Arch; from dress import Dress

bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(5); A = Arch(B); D = Dress(A)
BLUE = (.136, .162, .166)

# 房間：名稱、X 範圍、Z 範圍、下半牆的顏色、聲音環境、地板、高度（公尺）
A.room('H', -5, 5, 0, 8, BLUE, 'ward', 'floor_conc', H=3.4)
A.room('K', -5, 5, -6, -.2, BLUE, 'corridor', 'floor_conc', H=3.4)

# 牆：方向、位置、起點、終點、負側的房間、正側的房間、門窗
win = lambda u: dict(kind='window', u=u, w=1.6, h=1.8, sill=.9, rows=3)
door = dict(kind='door', u=0, w=1.4, h=2.3, leaf=[])
A.wall('x', 8.2, -5, 5, 'H', None, [win(-2.5), win(2.5)], th=.4)
A.wall('x', -.1, -5, 5, 'K', 'H', [door])
A.wall('x', -6.2, -5, 5, None, 'K', [], th=.4)
for room, a, b in (('H', 0, 8), ('K', -6, -.2)):
    A.wall('z', -5.2, a, b, None, room, [], th=.4)
    A.wall('z', 5.2, a, b, room, None, [], th=.4)

# 地板和碎料：每個房間都要呼叫一次，不然沒有地板
D.scatter('H', .6, 4, 1, [])
D.scatter('K', .6, 2, 1, [])

sun = dict(dir=[.3, -.6, -.74], color=[1.0, .82, .60], strength=20.0, angle=.6)
sky = dict(color=[.71, .84, 1.0], strength=1.10)
lamps = [dict(type='point', p=[0, 3, -3], power=60, color=[1, .86, .62])]
D.export('demo', dict(name='示範', sun=sun, sky=sky, lamps=lamps), size=512, dens=20)
```

單位是公尺，X 往東、Y 往上、Z 往南。

樓梯、平台、天窗、可以打開的門，看 `tools/level/t1.py`，那是比較完整的小範例。

## 第二步：匯出

```bash
blender -b --factory-startup -P tools/level/demo.py
```

完成後會有 `public/assets/levels/demo/geo.bin.gz` 和 `level.json`，以及烘焙要用的 `bake/demo/scene.blend`。

先檢查走不走得通：

```bash
node tools/test/nav.mjs demo --map
node tools/test/_gap.mjs demo
```

`nav.mjs` 會印出平面圖。`_gap.mjs` 裡每個房間都要寫「主」，出現「隔離」就表示走不進去。

**這時候還不能玩。** 遊戲載入地圖時一定要有光照檔，下一步才會產生。

## 第三步：算光線

先用很低的品質，確認流程走得完：

```bash
blender -b bake/demo/scene.blend -P tools/level/bake.py -- bake/demo/out 16 nrm,sky0,sun0,sky1,sky2,sky3,sun1,sun2,sun3,probesky,probesun
python tools/level/compose_lm.py demo bake/demo/out
```

`16` 是取樣數，越大雜點越少，也越久。第一次先用小的數字。

完成後 `public/assets/levels/demo/` 會多出 `lm.webp`、`lmd.webp`、`probes.bin`、`probes_ok.bin`，就可以載入了。

三件要注意的事：

- **重新匯出場景，就一定要重算光線**，不然光影會貼錯位置。
- 地圖裡有「復電之後才亮」的燈（`group='on'`），第一行最後面還要加 `,on0,on1,on2,on3,probeon`。
- 正式品質是 `D.export` 用 `size=2048, dens=64`，取樣數 160。用 RTX 4090 要 13 到 15 分鐘。

自己有另一台 NVIDIA 主機的話，可以用 `tools/level/remote.sh` 傳過去算，設定方法寫在 `tools/gpu.sh`。`remote.sh` 裡寫死了主機上 Blender 的位置（`~/tools/blender-5.2.4-linux-x64/`），要照著放，或自己改。

**算不動也沒關係。** 可以在合併請求裡附上低品質的版本，註明「光線還沒正式算」。收不收、要不要幫忙算，由倉庫主人決定。

## 第四步：寫任務

新增 `src/game/levels/demo.js`：

```js
export default {
  id: 'demo', ready: false, title: '示範', chapter: '測試', place: '示範地圖', music: 'calm',
  start: [0, 6, 0], par: 60, exposureAt: [0, 1.4, 5],
  menu: { cam: [3, 1.6, 7, 30, -4, 60], foes: [] }, pickups: [['ammo', 2, 5]], emit: [],
  stages: [
    { name: '開始', spawn: [0, 6, 0], async run(m) {
      m.objective('走進北邊的房間', [0, -3]);
      m.spawn({ kind: 'rifle', x: 2, z: -4, yaw: 0, group: 'a' });
      await m.until(() => m.zone(-5, -6, 5, -.5));
      await m.dead('a');
      m.objective('完成', null);
    } },
  ],
};
```

- `start` 和 `spawn` 是 X、Z、面向的角度。玩家的 0 度朝北，**敵人的 0 度朝南**，兩個相反。
- 每個階段就是一個檢查點。最後一個階段跑完，這一關就結束。
- `ready: false` 表示還沒完成，只有在網址指名才進得去。

## 第五步：加進清單，進去玩

打開 `src/game/levels/index.js`：

1. 第一行加上 `import DEMO from './demo.js';`
2. `LEVELS` 的陣列最後面加上 `DEMO`

然後執行 `npm run dev`，瀏覽器開 `http://127.0.0.1:6100/?level=demo`。

只想看場景、不想玩，可以開 `http://127.0.0.1:6100/view.html?lv=demo&cam=0,1.6,6,0,0`，`cam` 是位置和角度。

完成之後把 `ready` 改成 `true`，它就會照陣列的順序出現在章節選單。

有兩種放法，請先跟主人討論：

- **彩蛋小地圖**：多寫一行 `bonus: true`。它不算章節，一開始就能玩，也不影響主線進度。現成的例子是「地下月台」：`src/game/levels/e1.js` 和 `tools/level/e1.py`。
- **第五章**：要一起處理的地方看[新增一章](ADD_STORY.md#新增一章)。

新的單人章節不會自動出現在「任務合作」。那要另外處理兩個人的同步，並把代號加進 `src/net/proto.js` 的 `TEAM`。第一次做地圖，建議先不要碰。

## 擺道具

場景腳本用 `D.prop('H', 'barrel', 2, 3, 0)` 擺道具，意思是在 `H` 房間的 X 2、Z 3 放一個油桶，轉 0 度。

**遊戲裡看得到的道具，剛下載的倉庫不能直接擺。** 擺道具要用的中間檔在 `bake/props/`，沒有進版控，要自己從原始模型做一次。以油桶為例：

```bash
mkdir -p bake/props
python tools/level/get_ph_models.py 1k Barrel_01
blender -b --factory-startup -P tools/level/props.py -- barrel
```

資料夾要先建好，不然會出現 `FileNotFoundError`。Windows PowerShell 不用加 `-p`。

- 道具名稱和原始模型的對照，在 `tools/level/props.py` 的 `SPEC`，以及 `tools/level/spec_l2.json`、`spec_l3.json`、`spec_l4.json`。
- 來源是 Poly Haven 的，像油桶、木箱、桌子、椅子，用上面的方法就能下載。
- 來源是 Sketchfab 的，像病床、輪椅、置物櫃，要自己去 [ASSETS.md](../ASSETS.md) 列的網頁下載 GLB 檔，放到 `assets_src/obja/`，檔名是網址最後那串代碼的前 8 碼。`tools/assets/obja.py` 可以自動下載，但它要一份沒有公開的索引檔。

要加**新的**道具，看[關卡指南的「新道具」](LEVELS.md#新道具)。素材的來源和授權一定要寫清楚，規則在 [CONTRIBUTING.md](../../CONTRIBUTING.md#素材要附來源與授權)。

## 做成多人地圖

合作守點可以選地圖，現在有「手術教室」（`m1`）和「地下月台」（`e1`）。對戰可以選「手術教室」或「月下屋頂」（`s1`）。要加守點地圖，請先開議題討論。

會動到的地方：

| 檔案 | 要做什麼 |
|---|---|
| `src/game/levels/<代號>.js` | 多了 `coop`（開場站位）、`entries`（敵人的入口）、`supply`（補給）、`core`（守點中心）。單人也能玩的照 `e1.js` 寫；只給多人用的照 `m1.js`，再加 `mp: true`。平常關著、守點時要打開的門寫在 `open` |
| `src/game/levels/index.js` | 加進 `ARENAS` |
| `server/hall.mjs` | 加進 `ARENA` |
| `cloud/maps.js` | 雲端讀不到硬碟，要在這裡匯入新地圖的 `level.json` |
| `src/net/net.js` | 不用改，選地圖的按鈕和說明會自己帶出地圖名稱 |
| `src/net/proto.js` | 把代號加進 `HOLD`（對戰地圖是 `DUELS`），並把 `PROTO` 加一，舊頁面才會被請去重新載入 |
| `src/net/lines.js` | 開場的無線電台詞，加一句 `start_<代號>`；沒寫就會說「守住手術教室」 |

位置擺好後，用 `node tools/test/mpmap.mjs <代號>` 檢查站位和入口，再用 `node tools/test/hold.mjs <代號>` 看敵人從每個入口進來走不走得到。改過地圖還沒建置時，前面要加 `COLD_DEV=1`。

## 只有倉庫主人能做的事

這些步驟要用到沒有公開的檔案或主機。你不用處理，在合併請求裡提一下就好：

- **字型**：遊戲的中文字型只收了用到的字。用了新的字，要重跑 `tools/fonts.py`。
- **語音**：無線電語音由另一台主機合成。新台詞先只有字幕，細節看[配音](ADD_STORY.md#配音)。
- **貼圖壓縮**：新貼圖沒壓縮也能跑，會自動用 WebP。
- **素材來源頁**：由 `tools/assets/credits.py` 重新產生。

## 送出前

- `node tools/test/nav.mjs demo`：每個房間都走得到
- `node tools/test/walk.mjs demo`：敵人走路不會卡住
- 自己從頭到尾玩過一次
- `npm run build` 建置成功
- 合併請求附上幾張截圖

要送的檔案：`tools/level/demo.py`、`src/game/levels/demo.js`、`src/game/levels/index.js`、`public/assets/levels/demo/`，以及新素材的說明。
