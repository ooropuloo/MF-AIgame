# 冷光 COLDLIGHT：第七療養院（設計與模組介面）

目標：瀏覽器第一人稱射擊闖關。畫質、精緻度、可玩性以使用者影片 0～5 秒的 FPS 片段為標竿（`compare/ref/s_00..11.png`）。

## 標竿一定要有的特徵
- 雙色牆：上灰白灰泥、下藍灰綠漆、約 1.5 m 高一條深藍腰線；漆剝落露橘紅磚、彈孔、水漬。白色斑駁木門框、半開的門、門後暗房有窗。
- 右側強烈暖色窗格日光斑；其餘冷、低飽和、暗；暗角、顆粒。
- 敵人：全黑戰術裝、頭盔＋雙筒夜視鏡、兩顆亮綠發光眼，暗剪影，中彈踉蹌。
- 武器：黑色卡賓槍＋大口徑瞄準鏡（頂部滾花轉鈕），腰射在右下 65～70%，開鏡移到正中、鏡徑約畫寬 28%、鏡內放大。
- 射擊：黃白火球把整面牆照成暖米色、橘色彈殼拖影、黃褐色牆灰、動態模糊。

## 執行環境
- WebGL2（區網 http 沒有 WebGPU）。主測機 Intel UHD 630：內部解析度 1280×720 要 ≥50 fps；手機可玩。
- three r188、Rapier 0.21（compat）、Vite。公尺、Y 朝上；角色模型面向 +Z，原點在腳底；相機看 -Z。
- 每個場景：靜態幾何＋Cycles 烘焙方向性光照貼圖＋SH 探針體積；太陽用即時＋靜態陰影圖。
- `public/` 要能放到任何靜態主機；單檔 <25 MiB；載入用相對路徑 `assets/...`。
- 程式碼、註解：註解只寫「為什麼」。畫面文字用繁體中文。

## 目錄與負責
| 路徑 | 內容 | 負責 |
|---|---|---|
| `src/core/` | renderer、shader、材質、level 載入、physics、input、assets | 主線 |
| `src/core/audio.js`、`public/assets/audio/`、`tools/audio/` | 音效引擎與素材 | 音效線 |
| `src/game/trooper.js`、`ragdoll.js`、`public/assets/char/`、`tools/char/` | 敵兵模型、動作、布娃娃、命中判定 | 角色線 |
| `src/game/`（其餘）、`src/ui/` | 玩家、武器、AI、特效、關卡、HUD | 主線 |
| `tools/level/`、`public/assets/levels/` | 場景建模、烘焙 | 主線 |
| `assets_src/` | 原始下載（不進 public） | 各線 |
| `ASSETS.md` | 每個第三方素材的作者、授權、網址（必填） | 各線各寫一節 |

## 介面
### physics（`src/core/physics.js`）
```js
const phys = await initPhysics()            // { RAPIER, world, addStaticBox, step, clear, GROUP }
phys.addStaticBox({ c:[x,y,z], h:[hx,hy,hz], q:[x,y,z,w]?, surface:'plaster'|'concrete'|'tile'|'wood'|'metal'|'glass'|'cloth'|'dirt'|'flesh' })
phys.step(dt)                               // 固定 1/60 子步
phys.GROUP = { STATIC, DEBRIS, RAGDOLL, PLAYER }   // interactionGroups 已組好的數值
```
### 敵兵（`src/game/trooper.js`）
```js
const kit = await loadTrooperKit({ base:'assets/char/', phys, makeMaterial? })   // makeMaterial(srcMaterial, role) 讓主線換成引擎材質；role: 'body'|'eyes'|'gun'
const t = kit.create({ variant:'rifle'|'rusher'|'heavy'|'sniper', seed })
t.root                    // Object3D，AI 設 position 與 rotation.y
t.update(dt, { vel:Vector3 世界速度, aim:Vector3 世界瞄準點, aiming:0..1, crouch:0..1, alert:0..1 })
t.fire()                  // 後座
t.play('reload'|'throw'|'melee'|'hit_f'|'hit_b'|'hit_l'|'hit_r'|'stagger')
t.hit(dirWorld, part, strength)             // 依方向與部位做加成抽動
t.die(impulse:Vector3, part)                // 轉布娃娃，幾秒後休眠
t.muzzle(outPos, outDir)                    // 槍口世界座標與方向
t.raycast(origin, dir, maxDist)             // null 或 { dist, point, normal, part:'head'|'torso'|'arm'|'leg', bone }
t.eyes                    // 發光眼的 mesh，可改顏色與亮度（死亡熄滅）
t.setLod(0|1|2); t.dispose()
```
### 音效（`src/core/audio.js`）
```js
const au = new AudioEngine('assets/audio/'); await au.load(onProgress); au.resume()   // resume 要在使用者手勢內
au.setListener(pos, fwd, up); au.setZone('ward'|'corridor'|'hall'|'basement'|'outdoor')
au.setVolume({ master, sfx, music, voice })
au.gun(id, { pos?, self:boolean, suppressed? })     // id: 'carbine'|'ak'|'shotgun'|'pistol'|'sniper'|'lmg'；self=玩家（不走方位、帶機械聲與尾音）
au.impact(surface, { pos }); au.step(surface, { pos, gain, run }); au.casing(surface, { pos })
au.play(name, { pos?, gain, rate, delay, bus }) -> { stop(fade), setGain(v, t), setRate(v) }
au.loop(name, opts) -> 同上
au.music('menu'|'calm'|'combat'|'boss'|null, fadeSec)
au.duck(amount, sec); au.setMuffle(0..1)            // 爆炸耳鳴、瀕死悶聲
```
