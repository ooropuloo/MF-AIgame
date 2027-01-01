# -*- coding: utf-8 -*-
"""從五關與多人地圖實際匯出的檔案反查用到哪些素材，一次產生：
   src/ui/credits.js（遊戲內「素材來源」頁）、public/assets/CREDITS.txt、public/assets/LICENSES.txt、ASSETS.md 的「場景與武器」一節。
   換模型、加道具之後重跑：python tools/assets/credits.py"""
import json, glob, os, re, importlib.util, html
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
rd = lambda p: open(os.path.join(R, p), encoding='utf-8').read()
def wr(p, s): open(os.path.join(R, p), 'w', encoding='utf-8', newline='\n').write(s)
SKF, BY4, BY3, CC0, OFL = 'https://sketchfab.com/3d-models/', 'https://creativecommons.org/licenses/by/4.0/', 'https://creativecommons.org/licenses/by/3.0/', 'https://creativecommons.org/publicdomain/zero/1.0/', 'https://openfontlicense.org/'
OBJA, PH = json.loads(rd('assets_src/obja/credits.json')), json.loads(rd('assets_src/ph/credits.json'))
LV = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'm1']; NAME = dict(zip(LV, '一二三四五六'))   # m 開頭是多人地圖，沒有章號

src = rd('tools/level/props.py'); i = src.index('SPEC = {'); spec = eval(src[i + 7:src.index('\n}\n', i) + 2], {'OB': 'assets_src/obja/', 'PH': 'assets_src/ph/mdl/'})
for f in sorted(glob.glob(R + '/tools/level/spec_*.json')): spec.update(json.load(open(f, encoding='utf-8')))
use = {}
for l in LV:
    m = json.loads(rd(f'public/assets/levels/{l}/level.json'))
    for x in m['geo']:
        if x['mat'].startswith('p_'): use.setdefault(x['mat'][2:], set()).add(l)
OWN = {'deco2', 'deco3'}   # 自己畫的貼圖
PD = json.loads(rd('assets_src/pd/credits.json')); PIC = {'chest': 'X 光片：胸腔', 'hand': 'X 光片：手掌', 'gray188': 'X 光片：顱骨側面', 'gray190': '掛圖與 X 光片：顱骨正面', 'gray490': '掛圖：胸腔', 'gray869': '掛圖與黑板：眼球', 'gray889': '掛圖：眼外肌'}; PDL = {'CC0': 'CC0 1.0', 'Public domain': '公有領域'}   # deco3 圖集用到的維基共享資源圖片
obj, ph = {}, {}
for n in sorted(use):
    if n in OWN: continue
    f = spec[n][0]
    if '/obja/' in f:
        k = os.path.basename(f)[:8]; c = OBJA[k]; obj.setdefault(k, [c['title'].strip(), c['author'].strip(), c['url'], set()])[3].update(use[n])
    else: k = f.split('/')[-2]; ph.setdefault(k, set()).update(use[n])

# 名稱、作者、授權、網址、用在、改了什麼
WEAPON = [
    ('M4A1', 'Firewarden', 'CC BY 4.0', SKF + 'm4a1-40d8ef818c7549a896371cbb1f64fec6', '玩家的卡賓槍', '移除原手臂、重排零件、調整貼圖亮度'),
    ('Fps arms', 'bumstrum（DJMaesen）', 'CC BY 4.0', SKF + 'fps-arms-9452ce4cddde4110a4fd73e555a8e412', '玩家的手臂與手套', '重新擺姿勢、貼圖壓暗'),
    (OBJA['01c0fa7b']['title'], OBJA['01c0fa7b']['author'], 'CC BY 4.0', OBJA['01c0fa7b']['url'], '火箭筒', '減面、貼圖重新打包、拆出彈頭'),
    (OBJA['ca24cc25']['title'], OBJA['ca24cc25']['author'], 'CC BY 4.0', OBJA['ca24cc25']['url'], '第四章的戰車與燒毀殘骸', '拆成車體、砲塔、砲管與履帶，重新上迷彩與泥、烘焙貼圖，加上感測眼'),
]
TEX = {'reed_roof_03': '茅草屋頂、草靶', 'rock_face': '人頭山的岩壁', 'japanese_wooden_wall': '木板外牆', 'dark_wooden_planks': '木柱、樑、木地板', 'clay_plaster': '土牆、天花板', 'japanese_stone_wall': '石垣', 'stone_pathway': '石板地', 'tatami_mat': '榻榻米', 'forest_floor': '竹林泥地', 'bamboo_wall': '竹子', 'brown_mud_02': '戰車的泥', 'brown_mud_03': '泥地、戰車的泥', 'dirty_concrete': '水泥、戰車的雨痕', 'rust_coarse_01': '鏽、戰車的鏽', 'green_metal_rust': '漆面鐵件、重裝護甲、戰車漆面', 'blue_plaster_weathered': '牆面', 'concrete_debris': '碎料', 'concrete_floor_damaged_01': '水泥地', 'concrete_wall_006': '碉堡水泥', 'damaged_plaster': '牆面', 'factory_brick': '磚牆',
       'hessian_230': '沙包', 'leaves_forest_ground': '落葉地', 'mud_forest': '林地土', 'peeling_painted_wall': '牆面剝漆', 'rough_wood': '壕溝原木', 'rubble': '瓦礫', 'white_plaster_02': '牆面', 'wood_peeling_paint_weathered': '門窗木料', 'worn_plaster_wall': '牆面', 'worn_tile_floor': '地磚', 'bark_brown_02': '樹皮',
       'asphalt_02': '第五章的柏油路', 'concrete_pavement': '第五章的人行道與屋頂', 'rectangular_facade_tiles': '第五章的外牆磁磚', 'painted_metal_shutter': '第五章的鐵捲門'}
s = importlib.util.spec_from_file_location('char_credits', R + '/tools/char/credits.py'); cc = importlib.util.module_from_spec(s); s.loader.exec_module(cc); CHAR = [x for x in cc.ITEMS if x[0] != 'green_metal_rust']
SND = [('Ricochet metal2.wav', 'CGEffex', 96630), ('Ricochet wood2.wav', 'CGEffex', 96635), ('Door Smash 3', 'qubodup', 218888), ('Door Smash 2', 'qubodup', 218889)]
FONT = [('Noto Sans TC（思源黑體）', 'Google、Adobe', 'SIL OFL 1.1', 'https://fonts.google.com/noto/specimen/Noto+Sans+TC'), ('Barlow Condensed', 'Jeremy Tribby', 'SIL OFL 1.1', 'https://github.com/jpt/barlow')]
LIB = [('three.js', 'MIT', 'https://threejs.org', 'three'), ('Rapier', 'Apache 2.0', 'https://rapier.rs', '@dimforge/rapier3d-compat'), ('three-mesh-bvh', 'MIT', 'https://github.com/gkjohnson/three-mesh-bvh', 'three-mesh-bvh'), ('meshoptimizer', 'MIT', 'https://github.com/zeux/meshoptimizer', 'meshoptimizer')]
CHANGED = '減面、貼圖縮小並重新打包、統一法線方向、重排光照貼圖座標'
bad = [k for k in ('c49c38d0', '43c52186') if k in obj]; assert not bad, bad

# 遊戲內頁面
e = html.escape; a = lambda t, u: f'<a href="{e(u)}" target="_blank" rel="noopener">{e(t)}</a>'
P = [f'<p>《冷光》使用下列素材，並依各自的授權改作。標示 {a("CC BY 4.0", BY4)}、{a("CC BY 3.0", BY3)} 的作品由原作者保有著作權；原作者沒有為本遊戲背書。完整清單在 {a("CREDITS.txt", "./assets/CREDITS.txt")}，程式庫與字型授權全文在 {a("LICENSES.txt", "./assets/LICENSES.txt")}。</p>']
P += ['<h3>武器與戰車（CC BY 4.0）</h3>'] + [f'<p>{a(t, u)}：{e(w)}（{e(p)}）。{e(d)}。</p>' for t, w, l, u, p, d in WEAPON]
P += ['<h3>敵兵與動作</h3>'] + [f'<p>{a(t, u)}：{e(w)}，{e(l)}（{e(p)}）。{e(d)}。</p>' for t, w, l, u, p, d in CHAR]
P += [f'<h3>場景模型（CC BY 4.0）</h3><p>共同的修改：{CHANGED}。</p>'] + [f'<p>{a(v[0], v[2])}：{e(v[1])}</p>' for v in sorted(obj.values(), key=lambda v: v[0].lower())]
auth = sorted({x for k in list(ph) + list(TEX) for x in PH[k]['authors']}, key=str.lower)
P += [f'<h3>場景模型與掃描材質（CC0）</h3><p>{a("Poly Haven", "https://polyhaven.com")}：{len(ph)} 件模型、{len(TEX)} 組材質。作者：{e("、".join(auth))}。</p>']
P += ['<h3>解剖掛圖與 X 光片（公有領域、CC0）</h3>'] + [f'<p>{a(PD[k]["title"], PD[k]["url"])}：{e(PD[k]["author"])}，{PDL[PD[k]["license"]]}（{e(v)}）。</p>' for k, v in PIC.items()] + ['<p>取自維基共享資源，已裁切、調色、做舊。</p>']
P += ['<h3>音效</h3>'] + [f'<p>{a(t, f"https://freesound.org/people/{w}/sounds/{n}/")}：{e(w)}，CC BY 3.0。已裁切、變調、混音。</p>' for t, w, n in SND] + [f'<p>槍聲取自 {a("Free Firearm Sound Library", "https://github.com/buddingmonkey/FreeFirearmsSFXLibrary")}（Ben Jaszczak，CC0），其他取自 {a("Freesound", "https://freesound.org")} 的 CC0 錄音。配樂由程式合成與取樣混音而成。</p>']
P += [f'<h3>多頭蛇</h3><p>造型與貼圖由 AI 生圖（OpenAI Codex）產生，頭的模型用 {a("TRELLIS", "https://github.com/microsoft/TRELLIS")}（MIT）轉成 3D 後改作。</p>']
P += ['<h3>字型</h3><p>' + '、'.join(f'{a(t, u)}（{e(w)}，{e(l)}）' for t, w, l, u in FONT) + '</p>', '<h3>程式庫</h3><p>' + '、'.join(f'{a(t, u)}（{e(l)}）' for t, l, u, _ in LIB) + '</p>']
wr('src/ui/credits.js', '// 由 tools/assets/credits.py 產生，請勿手改\nexport const CREDITS = ' + json.dumps(''.join(P), ensure_ascii=False) + ';\n')

# 隨遊戲發佈的文字檔
T = ['冷光 COLDLIGHT 素材來源', '製作：MF AI 開搞 × Claude Opus 5.6 Max', '', f'CC BY 4.0：{BY4}', f'CC BY 3.0：{BY3}', f'CC0 1.0：{CC0}', '', '武器與戰車']
T += [f'- "{t}"，{w}，{l}，{u}\n  用在：{p}。修改：{d}。' for t, w, l, u, p, d in WEAPON] + ['', '敵兵與動作'] + [f'- "{t}"，{w}，{l}，{u}\n  用在：{p}。修改：{d}。' for t, w, l, u, p, d in CHAR]
T += ['', f'場景模型（CC BY 4.0；修改：{CHANGED}）'] + [f'- "{v[0]}"，{v[1]}，{v[2]}' for v in sorted(obj.values(), key=lambda v: v[0].lower())]
T += ['', 'Poly Haven 模型（CC0）'] + [f'- {PH[k]["title"]}，{"、".join(PH[k]["authors"])}，https://polyhaven.com/a/{k}' for k in sorted(ph, key=str.lower)] + ['', 'Poly Haven 掃描材質（CC0）'] + [f'- {PH[k]["title"]}，{"、".join(PH[k]["authors"])}，https://polyhaven.com/a/{k}' for k in sorted(TEX)]
T += ['', '解剖掛圖與 X 光片（維基共享資源；修改：裁切、調色、做舊）'] + [f'- "{PD[k]["title"]}"，{PD[k]["author"]}，{PDL[PD[k]["license"]]}，{PD[k]["url"]}\n  用在：{v}。' for k, v in PIC.items()]
T += ['', '多頭蛇的造型與貼圖由 AI 生圖（OpenAI Codex）產生，頭的模型用 TRELLIS（MIT，https://github.com/microsoft/TRELLIS）轉成 3D 後改作。']
T += ['', '音效的完整清單在 audio/CREDITS.txt；角色的完整清單在 char/CREDITS.txt；字型與程式庫授權全文在 LICENSES.txt。', '']
wr('public/assets/CREDITS.txt', '\n'.join(T))
L = []
for t, l, u, p in LIB + [('Barlow Condensed', 'SIL OFL 1.1', 'https://github.com/jpt/barlow', '@fontsource/barlow-condensed'), ('Noto Sans TC', 'SIL OFL 1.1', 'https://fonts.google.com/noto/specimen/Noto+Sans+TC', '@fontsource/noto-sans-tc')]:
    f = next(x for x in glob.glob(f'{R}/node_modules/{p}/*') if os.path.basename(x).upper().startswith('LICENSE')); L.append(f'{"=" * 72}\n{t}（{l}） {u}\n{"=" * 72}\n\n{open(f, encoding="utf-8").read().strip()}\n')
L.append(f'{"=" * 72}\nOperation Steel Tide：AK-47 模型的改編部分（MIT） https://github.com/AetherRadar/operation-steel-tide\n{"=" * 72}\n\n{rd("tools/assets/licenses/operation-steel-tide.txt").strip()}\n')
wr('public/assets/LICENSES.txt', '\n'.join(L))

# ASSETS.md
A, B = '<!-- scene:start 由 tools/assets/credits.py 產生，請勿手改 -->', '<!-- scene:end -->'; at = lambda s: '、'.join([f'第{"、".join(q)}章' for q in [[NAME[x] for x in sorted(s) if x in NAME]] if q] + (['多人地圖'] if s - set(NAME) else []))
M = [A, '', '隨遊戲發佈的是 `public/assets/CREDITS.txt` 與 `LICENSES.txt`，遊戲內看「素材來源」。這一節是從五關與多人地圖實際匯出的檔案反查出來的。', '', '### 武器與戰車', '', '| 素材 | 作者 | 授權 | 用在 | 修改 |', '|---|---|---|---|---|'] + [f'| [{t}]({u}) | {w} | [{l}]({BY4}) | {p} | {d} |' for t, w, l, u, p, d in WEAPON]
M += ['', '瞄準鏡（`scope.glb`）是 `tools/weapon/scope.py` 自製的，狙擊槍（`sniper.glb`）是 `tools/weapon/sniper.py` 自製的。M4A1 與手臂的檔案取自 [IRONLINE](https://github.com/gokerabidine-gif/3d-fps) 整理過的 GLB；動作是程式算的，沒有用它從 Fab 範本取得的動作。', '', f'### 場景模型：CC BY 4.0（必須標示作者；修改：{CHANGED}）', '', '| 素材 | 作者 | 出現在 |', '|---|---|---|'] + [f'| [{v[0]}]({v[2]}) | {v[1]} | {at(v[3])} |' for v in sorted(obj.values(), key=lambda v: v[0].lower())]
M += ['', '### 場景模型：Poly Haven（CC0）', '', '| 素材 | 作者 | 出現在 |', '|---|---|---|'] + [f'| [{PH[k]["title"]}](https://polyhaven.com/a/{k}) | {"、".join(PH[k]["authors"])} | {at(ph[k])} |' for k in sorted(ph, key=str.lower)]
M += ['', '### 掃描材質：Poly Haven（CC0）', '', '| 素材 | 作者 | 用在 |', '|---|---|---|'] + [f'| [{PH[k]["title"]}](https://polyhaven.com/a/{k}) | {"、".join(PH[k]["authors"])} | {TEX[k]} |' for k in sorted(TEX)]
M += ['', '### 解剖掛圖與 X 光片：公有領域、CC0', '', '| 素材 | 作者 | 授權 | 用在 |', '|---|---|---|---|'] + [f'| [{PD[k]["title"]}]({PD[k]["url"]}) | {PD[k]["author"]} | {PDL[PD[k]["license"]]} | {v} |' for k, v in PIC.items()]
M += ['', '### 字型與程式庫', '', '| 名稱 | 授權 |', '|---|---|'] + [f'| [{t}]({u}) | {l} |' for t, w, l, u in FONT] + [f'| [{t}]({u}) | {l} |' for t, l, u, _ in LIB]
M += ['', '枯樹（`public/assets/trees/`）、遠景樹林、火光煙塵貼圖、指示牌與所有建築幾何都是 `tools/` 裡的程式產生的。', '', B]
md = rd('ASSETS.md'); sec = '\n'.join(M)
if A in md: md = md[:md.index(A)] + sec + md[md.index(B) + len(B):]
else: k = md.index('## 第二關道具'); md = md[:k] + '## 場景與武器\n\n' + sec + '\n\n' + md[k:]
wr('ASSETS.md', md)
miss = [k for k in spec if k not in use]; print('CC BY 模型', len(obj), '｜CC0 模型', len(ph), '｜材質', len(TEX), '｜規格裡沒用到的道具：', '、'.join(miss) or '無')
