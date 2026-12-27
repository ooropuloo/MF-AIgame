# 音效

- 引擎：`src/core/audio.js`
- 產出：`public/assets/audio/`（短音打包成 `sfx.bin`，循環與配樂各一個 MP3，索引在 `manifest.json`，發佈時要一起帶 `CREDITS.txt`）
- 試聽：`http://127.0.0.1:6100/tools/audio/test.html`（每個檔案都有按鈕；可調距離、方向、場所、悶聲；下方有自我測試與量測表）

## 用法

```js
const au = new AudioEngine('assets/audio/');
await au.load((p) => bar(p));          // 核心音效解碼完就回來；其餘在背景補，au.ready 是全部完成
button.onclick = () => au.resume();    // 要在使用者手勢內

// 每幀
au.setListener(camera.position, forward, up);

au.setZone('corridor');                // 換殘響，並交叉淡化環境循環與隨機點音（滴水、木頭、管線…）
au.gun('carbine', { self: true });     // 玩家
au.gun('ak', { pos });                 // 敵人：依距離混近聲與遠聲，含方位、空氣吸收、傳播延遲
au.gun('tank', { pos });               // 坦克主砲，同樣有近遠版
au.impact('tile', { pos }); au.casing('tile', { pos, shotgun: false }); 
au.step('wood', { run: true });        // 沒給 pos＝玩家自己（小聲、附衣物聲）；給 pos＝敵人
const e = au.loop('tank_move', { pos, fade: 0.5 });  e.setPos(p); e.setRate(1.1); e.setGain(0.8, 0.2); e.stop(0.6);
au.music('combat', 2);                 // 'menu' | 'calm' | 'combat' | 'boss' | null
```

`DESIGN.md` 以外的增補：

| 介面 | 用途 |
|---|---|
| `au.explosion({ pos, size=1, ring=true })` | 近遠版自動混合、碎石落地、依距離悶聲＋耳鳴＋閃避 |
| `au.tinnitus(amount)` | 單獨觸發耳鳴（閃光彈、被坦克砲擊） |
| `au.setOccluder((pos) => 0..1)` | 有牆擋住回傳 1，聲音變悶變小、殘響不變；單發音只在開始時問一次 |
| `au.prepare(...名稱)` | 先解碼待會要用的長檔，例如進頭目關前 `prepare('music_boss', 'st_boss')` |
| `au.ambience(名稱或 null, 秒)` | 手動換環境循環（預設由 `setZone` 處理） |
| `au.suspend()` | 暫停選單用，`au.resume()` 恢復；切到背景分頁會自動暫停 |
| `handle.setPos(pos)`、`handle.dead` | 移動中的聲源；是否已結束 |
| `au.stats()` | 發聲數、HRTF 數、壓限量、延遲 |
| `gun`、`impact`、`casing`、`step` 的 `gain` | 額外音量倍率 |
| 建構選項 `{ lite, maxVoices, maxHrtf, autoAmbience }` | 觸控裝置預設 `lite`：26 個發聲、7 個 HRTF、殘響 1.3 秒 |

`music()` 切到 `combat`／`boss` 時會自動加一記重音，`au.music('combat', 2, { stinger: false })` 可關。
戰鬥與頭目音樂播放時，隨機環境點音會停。

## 名稱表

播放用 `au.play(名稱, { pos, gain, rate, delay, pan, wet, bus })`。有多個變化的會自動輪替不重複，並微調音高。粗體是循環，用 `au.loop`。

| 類別 | 名稱 |
|---|---|
| 換彈 | `carbine_mag_out` `carbine_mag_in` `carbine_rack` `carbine_bolt`；`ak_mag_out` `ak_mag_in` `ak_rack`；`pistol_mag_out` `pistol_mag_in` `pistol_rack` `pistol_slide`；`sniper_mag_out` `sniper_mag_in` `sniper_bolt`（或分段 `sniper_bolt_open` `sniper_bolt_close`）；`lmg_cover_open` `lmg_mag_out` `lmg_mag_in` `lmg_cover_close` `lmg_rack`；`shotgun_shell` `shotgun_pump` |
| 空倉 | `carbine_dry` `ak_dry` `shotgun_dry` `pistol_dry` `sniper_dry` `lmg_dry` |
| 持槍 | `ads_in` `ads_out` `weapon_draw` `fire_select` `flashlight` `cloth` `gear` |
| 動作 | `jump` `land` `throw` `melee` `melee_hit` `body_fall` |
| 子彈 | `whiz`（掠過，放在耳邊的位置）`ricochet`（`impact` 會自動帶）；表面另有 `impact_helmet`、腳步另有 `step_gravel` |
| 門與破壞 | `door_open` `door_close` `door_kick` `door_metal_open` `door_metal_close` `door_locked` `glass_break` `wood_break` `ceramic_break` `rubble` |
| 手榴彈 | `grenade_pin` `grenade_lever` `grenade_bounce` `grenade_bounce_soft`，爆炸用 `au.explosion` |
| 敵兵 | `eye_on` `eye_off`（死亡斷電）**`eye_hum`** `radio_alert` `radio_combat` `radio_down` `radio_idle` `radio_squelch` `enemy_pain` `enemy_death` |
| 玩家 | `nvg_on` `nvg_off` `hurt` `heal` `breath_heavy` **`heartbeat`** `pickup_ammo` `pickup_weapon` `pickup_item` `pickup_health` |
| 介面 | `ui_hover` `ui_click` `ui_back` `ui_confirm` `ui_deny` `hit_marker` `hit_head` `hit_kill`；任務提示 `st_objective` `st_done` `st_checkpoint` |
| 坦克 | **`tank_idle`** **`tank_move`** **`tank_tracks`** **`tank_turret`** `tank_reload` `tank_hit` `tank_hit_weak`（打中弱點）`tank_explode`；主砲用 `au.gun('tank')` |
| 重音 | `st_combat` `st_boss` `st_win` `st_dead` `st_scare` |
| 環境點音 | `drip` `creak_wood` `groan_metal` `pipe_knock` `wind_gust` `branch` `crow` `owl` `rumble_far` `steam_burst` `spark`（`setZone` 會自動撒） |
| 環境定點 | **`fire_loop`** **`lamp_buzz`** **`steam_loop`**（給 `pos`） |
| 環境循環 | **`amb_ward`** **`amb_corridor`** **`amb_basement`** **`amb_forest`** |

## 重建

```bash
python tools/audio/fetch.py                    # 依 sources.json 下載原始素材到 raw/（不進版控）
python -X utf8 tools/audio/build.py            # 全部重建、打包、更新 ASSETS.md 與 CREDITS.txt
python -X utf8 tools/audio/build.py sfx '^gun_ak'   # 只重建名稱符合的短音
python -X utf8 tools/audio/build.py loops '^amb_'
node tools/audio/test.mjs <輸出資料夾> [api] [measure] [battle]   # 無頭測試；要先有 6100 的 dev server
```

需要 python 3.9 以上（numpy、scipy、numba、soxr、soundfile）與 ffmpeg。同樣的素材與程式每次產出相同。

- `recipes.py`：每個短音一個函式，`@snd(名稱, 變化數, 類別, 目標響度…)`。最上面的 `CATS` 是各類別的參考距離、衰減、優先權、殘響量。
- `loops.py`：環境與配樂。檔案前後各多存 0.5 秒，引擎在接點做 50 ms 交叉淡化，MP3 的編碼延遲不影響接合。
- `dsp.py`：濾波、飽和、響度、對齊；短音用雜訊塑形把 FLAC 壓到約 26 KB/s。
- `report.csv`：每個檔案的長度、峰值、響度、增益、起音時間、頻譜重心、量化雜訊。

改了 `audio.js` 的壓限參數，要跑一次 `test.mjs … measure`，把印出的 `makeup` 填回 `MAKEUP`。
