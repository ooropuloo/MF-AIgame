# 做一關的指南（場景 → 烘焙 → 任務腳本 → 驗收）

先看 `compare/ref/s_00.png`～`s_11.png`（使用者影片的畫面，這就是畫質標竿）、`compare/r1/AB.png`（標竿跟第一關並排）。
第一關 `tools/level/l1.py`＋`src/game/levels/l1.js` 是完整範例；`tools/level/t1.py`＋`src/game/levels/t1.js` 是最小範例（樓梯、平台、欄杆、天窗、捲門、油桶、復電）。

座標：公尺，X 東、Y 上、Z 南。**角度有兩種，別搞混**：
- 玩家（`start`、階段 `spawn`、`menu.cam`、測試用的 `at()`）：0 朝 −Z（北）、−90 朝 +X（東）、180 朝 +Z（南）、90 朝 −X（西）。
- **敵兵 `yaw`、道具 `yaw`**：0 朝 +Z（南）、90 朝 +X（東）、180 朝 −Z（北）、−90 朝 −X（西）。

## 1. 一關有哪些檔
| 檔 | 內容 |
|---|---|
| `tools/level/<關>.py` | 建模＋擺道具＋烘焙設定。在本機跑 Blender 匯出，10～30 秒 |
| `tools/level/spec_<關>.json` | 這一關新增的道具 |
| `public/assets/levels/<關>/` | 匯出＋烘焙成品（自動產生，別手改） |
| `src/game/levels/<關>.js` | 任務腳本、敵人、台詞、補給、文件、燈光觀感 |
| `bake/<關>/` | 中間檔 |

共用檔（`arch.py dress.py lib.py bake.py props.py`、`src/core`、`src/game` 其餘、`src/ui`）同時有好幾條線在用：**只加功能，不改既有行為**；改之前重讀那一段，改完 `node --check`，並在 `docs/CHANGES.md` 加一行（日期時間、誰、改了哪個檔、加了什麼）。

## 2. 場景腳本
開頭照 t1.py：`B=Builder(種子)`、`A=Arch(B)`、`D=Dress(A)`。

```python
A.room(name, x0,x1, z0,z1, low, zone='ward', floor='floor_conc', up=(…), H=3.4, wall='wall', y=0, ceil=True)
#  low＝下半牆漆色(反照率 .12～.17)；up＝上半牆；zone 決定殘響 ward|corridor|hall|basement|outdoor
#  floor: 'floor_conc'|'floor_tile'（其他 floor_xxx＝public/assets/tex/floor_xxx.webp + _n.webp，meta 給 floorScale）
#  wall: 'wall'（灰泥雙色）|'walltile'（白瓷磚）；y＝地板高度；ceil=False 自己開天窗
A.wall(axis, at, u0,u1, neg, pos, ops=(), th=.2, H=None, base=.12, y0=0)
#  axis 'x'＝牆沿 X 走、位置 z=at；'z'＝牆沿 Z 走、位置 x=at。neg/pos＝負側/正側的房間名（外面填 None）
#  外牆用 th=.4。base＝基本損壞度，y0＝牆底高度
ops: dict(kind='door', u, w, h, leaf=[dict(hinge=±1, side=±1, ang=度, w, col, broken=1)])   # u＝沿牆的中心位置
     dict(kind='window', u, w, h, sill, rows)      dict(kind='hole', u, w, h)  →再 D.jag(房間2,'z'|'x',at,op,th) 補碎磚邊
A.portal(a, b, axis, at, u, w, h, y0)     # 兩個房間之間整片打通（剔除、導航都靠它）
A.blob(x,y,z, r, a)                       # 牆面／天花破損中心：剝漆、露磚、碎料都看它。a .5～1.7
A.stairs(cell, axis, x0,x1, z0,z1, y0,y1) # 樓梯；axis 是走的方向，y0→y1 對應座標由小到大
A.rail(cell, [(x,y,z),…], h, broken=.06)  # 欄杆（有碰撞）
A.gate(name, room, axis, at, u, w, h, y, kind='shutter'|'slab')   # 可動門，腳本用 openGate(name) 打開
A.exit_sign(cell, axis, at, u, y, sg)     # 發光出口燈
D.prop(cell, 名稱, x, z, yaw, y, sc=(1,1,1), tilt=('X',90), col=(r,g,b,a), hit=True, shrink=.94)
D.prop('房間|名稱', …)                    # 變成可動件：fuel 開頭＝可引爆油桶；其他名稱用 m.onHit / m.drop / g.openGate 操作
D.pile(room, x, z, 半徑, 高, 塊數)         # 瓦礫堆
D.scatter(room, 密度, 紙張數, 積水數, keep=[(x,z,半徑)])   # 地板＋碎料；每個房間都要呼叫一次才有地板
B.box(cell, mat, (sx,sy,sz), Matrix, 倒角, col, lm)   B.cyl(cell, mat, p0, p1, r, 段數, col, lm, caps)   B.grid(…)
B.collide((x,y,z), (hx,hy,hz), 表面, 標籤)              # 自己用 box/cyl 拼的東西要自己加碰撞
D.export(id, dict(name, sun, sky, lamps, on=True, emi, albedo, probe=dict(step=.8, ys=(…))), size=2048, dens=64)
```
- 材質名：`wall walltile ceil concrete woodpaint metalpaint metal glass tube_on emi_*`；`emi_*` 要在 meta `emi` 給 `dict(base=[r,g,b], on=[r,g,b])`。
- 燈 `lamps`：`dict(type='point', p, power(W), color, r)`、`type='area', p, yaw, size`、`type='spot', p, dir, angle`；加 `group='on'` 的只在復電後亮。
- 太陽 `dict(dir, color, strength≈20, angle≈.6)`、天光 `dict(color, strength≈1.1)`。沒有陽光的關卡 strength 給 0。
- **房間在平面上不可重疊**（可以高低差，不能上下疊）。整個場景要放在原點 ±40 公尺內。
- **平台下面要是實心**。落差 >.42 m 視為不相通，只能靠樓梯。
- 通道淨寬 ≥ .9 m；`node tools/test/_gap.mjs <關>`、`node tools/test/nav.mjs <關> --map` 會檢查。
- 匯出：`blender -b --factory-startup -P tools/level/<關>.py`（Blender 5.3）

### 新道具
1. 找：`python -I tools/assets/obja.py q 8 60000 "chandelier" …`（CC0／CC BY）→ `th` 看縮圖 → `get` 下載並自動登記作者。Poly Haven（CC0）用 `get_ph_models.py`、材質用 `get_tex.py`。
   **不可以用**：從商業遊戲、電影抽出來或仿製的東西（名稱／標籤出現遊戲名就跳過）、有品牌標誌的、NC 授權的。
2. 寫 `spec_<關>.json`：`{"名稱": ["assets_src/obja/xxxx.glb", 最長邊公尺, 面數上限, 貼圖邊長(512|1024), 繞Z度數, ["排除的物件名"], "表面(metal|wood|cloth|…)", 是否貼彈孔]}`。
3. `blender -b --factory-startup -P tools/level/props.py -- 名稱 …` → `python tools/level/prop_tex.py` → 場景腳本就能 `D.prop`。先單獨看一眼模型對不對再大量擺。
4. 在 `ASSETS.md` 補一列。

## 3. 烘焙（在另一台有 NVIDIA 顯示卡的主機上跑，先設環境變數 `COLD_GPU_HOST`、`COLD_GPU_DIR`；用現成腳本，不要自己另外開資料夾）
```bash
SPP=48 bash tools/level/remote.sh start <關>     # 試看用 SPP=48、size=1024；定稿 SPP=160、size=2048（13～15 分鐘）
bash tools/level/remote.sh wait <關> 540         # 前景等，沒好就再跑一次
bash tools/level/remote.sh fetch <關>            # 抓回、核對雜湊、合成、刪掉主機上那份
```
同時只烤一關，後到的自動排隊。**重新匯出場景就一定要重烤**（光照 UV 會變）。先用 `view.html` 或遊戲把格局、動線、比例改到滿意，再烤定稿。

## 4. 任務腳本（`src/game/levels/<關>.js`）
欄位：`id ready title chapter place music start:[x,z,yaw] par(秒) menu{cam,foes} pickups emit exposure exposureAt fog look stages`。`ready:true` 才會出現在正式遊戲。
- `pickups: [['ammo'|'nade'|'mag', x, z], ['intel', x, z, '文件內容']]`
- `emit: [{kind:'fire'|'smoke'|'steam'|'spark'|'drip', at:[x,y,z], dir, r, k}]`
- `look`（可覆寫）：`exposure 7.7, sat .82, bloom .055, vignette .34, grain .034, shaft .55, tintLo, tintHi, sunK .19 …`；`fog {col:[.012,.016,.019], k:.012}`；`exposureAt` 是量測基準亮度的位置。

每個階段＝一個檢查點 `{ name, spawn:[x,z,yaw], async run(m, {fresh, resumed}) }`，`m` 有：
```js
await m.until(() => 條件, 最多秒)   await m.sleep(秒)   m.zone(x0,z0,x1,z1)   m.flags   m.g（遊戲本體）
m.spawn({kind:'rifle'|'rusher'|'heavy'|'sniper', x, z, y?, yaw(度), group, hp?, awake?, post:[x,z], hold?, idle:'guard'|'patrol'|'pose', patrol:[[x,z]…], dormant?, deaf?, drop?})
m.group('組名', [{…}])   await m.dead('組名', 剩幾隻)   m.alive('組名')   m.g.dir.alert('組名')
m.say(HQ, '台詞', 秒)   m.objective('目標', [x,z,y?] 或 null)   m.music('calm'|'combat'|'boss'|null, 淡入秒)   m.sound('音效名', {pos})
await m.used({at:[x,y,z], r, label, hold})      m.pickup({type,x,z,text})
m.g.openGate('門名', {dx,dy,dz,sec})   m.g.powerUp(秒)   m.g.lightsOut()   m.g.fx.emit(kind, [x,y,z], {dir,r,k,sec})
m.onHit('可動件', (傷害, 點, 方向) => …)   m.drop('可動件', {dy:-5, r:1.8, dmg:420})   // 例：打斷吊燈砸人
m.boss('名稱', 剩餘比例)   m.boss(null)          // 頭目血條
```
- 敵兵血量：rifle 100、rusher 74（快、近身）、heavy 320（慢、機槍）、sniper 85（雷射瞄準 1.6 秒、單發 46）。同時會開火的人數有上限，放 5～6 隻同場就夠多。
- 台詞是畫面字幕：短句、口語、一句一個資訊。無線電呼號 `HQ`（燈塔）。玩家是「冷光一號」。
- 音效名單在 `public/assets/audio/manifest.json`（sfx、loops）。
- 改完任何顯示文字跑一次 `python tools/fonts.py`（字型只含用到的字）。

## 5. 測試（headless Chrome，一次只開一個）
先用 `npm run dev` 把開發伺服器開在 6100。
```bash
# 定點截圖：step(n) 推進 n 格；at(x,z,yaw,pitch) 傳送
timeout 170 node tools/play.mjs <暫存夾>/a_ "--q=q=mid&level=l2" "_i=G.manual=true; G.settings.quality='mid'; G.action('play'); await wait(1.2); G.god=true; window.step=(n,f)=>{ for(let i=0;i<n;i++){ f&&f(i); G.tick(1/60,1/60); G.input.end(); } G.hud.update(.016); G.draw(1/60); G.draw(1/60); }; window.at=(x,z,yaw,pitch=0,y)=>{ const p=G.player; p.spawn(x,z,yaw); if(y!==undefined) p.pos.y=y; p.pitch=pitch*Math.PI/180; }; step(5); G.mission.cancel(); G.dir.clear(); return 1" "hall=at(0,12,0,4); step(40); return 1" "gallery=at(0,-5,180,-6); step(40); return 1"
# 機器人整關跑一遍（約 1 分鐘內跑完，回傳時間、擊殺、命中、最低血、卡住次數）
timeout 170 node tools/play.mjs <暫存夾>/b_ "--q=q=mid&level=l2" "_sim=G.manual=true; const B=await import('/tools/test/bot.js'); G.settings.quality='mid'; G.action('play'); await wait(.4); const r=await B.sim(G, 900, {bot:B.makeBot(G)}); return JSON.stringify(r,null,1)"
```
- 名稱以 `_` 開頭的步驟不截圖。`G.lastError` 有值就是腳本出錯。`tools/sheet.py <out.jpg> <欄> <寬> <高> 圖…` 拼成一張再看，圖寬控制在 1920 以內。
- 走路：`G.input.stick.y=1` 之後 `step(…)`，用完 `G.input.clear()`；手電筒 `G.input.tap('light')`。
- 改了貼圖才需要 `bash tools/tex/remote.sh`；新貼圖沒壓縮也能跑（自動用 WebP）。壓縮最後由主線統一做。

## 6. 預算
| 項目 | 上限 |
|---|---|
| 三角面 | 45 萬（單一視角看得到 25 萬） |
| 網格組（房間×材質） | 230 |
| 碰撞盒 | 450 |
| 光照貼圖密度 | ≥ 30 像素／公尺（2048²；不夠就縮小場景或降低看不到的面的 `lm`） |
| 新道具 | 12 件以內，1024 貼圖不超過 6 件 |
| geo.bin.gz | 8 MB |

## 7. 品質底線（過去踩過的）
1. **每一輪都拿自己的截圖跟標竿 `s_xx.png` 並排看**，寫下差在哪，再改。連續三輪沒進步就換做法。
2. 髒污、剝落用現成的掃描材質機制（blob、scatter、pile），不要用程式雜訊湊。
3. **不要均勻平光**：每個畫面要有一塊亮的（日光斑、燈、火）、一塊暗的，敵人站在能剪影的地方。
4. 房間要有「發生過什麼事」：倒下的床、拖到門口的櫃子、散落的病歷。不要等距排列。
5. 角色一律用現成敵兵，不要自己捏有機模型。
6. 掩體間距 3～6 公尺；每個交戰區至少兩條進攻路線；玩家進門前看得到第一個掩體。
7. 一關要有節奏：安靜 → 接觸 → 喘息（補給、文件）→ 高潮 → 收尾。每個階段給玩家一個新東西，不要只是再來一批人。
8. 穿幫檢查：門縫、天花交界、樓梯側面、窗外；從玩家走得到的每個角落看一次。
