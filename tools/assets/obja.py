# -*- coding: utf-8 -*-
"""Objaverse（CC0／CC BY）找模型、看縮圖、下載並登記作者授權。
  python -I tools/assets/obja.py q   <筆數> <面數上限> "字詞" "a+b|c" …     搜尋：+ 是而且、| 是或者
  python -I tools/assets/obja.py th  <輸出.png> <欄數> <id8> <id8> …        縮圖拼成一張
  python -I tools/assets/obja.py get <id8> <id8> …                          下載到 assets_src/obja/<id8>.glb，寫進 credits.json
索引檔 OBJA_IDX 是一個清單，每筆＝(小寫名稱, 標籤字串, 模型)；模型＝[uid, 分包, 名稱, 授權, 讚數, …, 面數(第 6 項), …, 作者(第 8 項), …, 縮圖網址(第 11 項)]"""
import sys, os, json, pickle, io, urllib.request
from concurrent.futures import ThreadPoolExecutor
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); O = R + '/assets_src/obja'
IDX = os.environ.get('OBJA_IDX') or sys.exit('請用環境變數 OBJA_IDX 指定索引檔（pickle，由 Objaverse 的標註資料整理而成，見檔頭）')
D = pickle.load(open(IDX, 'rb')); BY = {x[0][:8]: x for _, _, x in D}
get = lambda u, t=30: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 (generic-client)'}), timeout=t).read()
def q(n, maxf, qs):
    for s_ in qs:
        terms = [t.split('+') for t in s_.lower().split('|')]; rows = []
        for nm, tg, x in D:
            s = 0
            for t in terms:
                if all(k in nm for k in t): s = 3
                elif s < 1 and all(k in nm or k in tg for k in t): s = 1
            if s and 100 <= (x[6] or 0) <= maxf: rows.append((s * (x[4] or 0), x))
        rows.sort(key=lambda r: -r[0]); print('##', s_, len(rows))
        for _, x in rows[:n]: print(' ', x[0][:8], x[3], '讚%s 面%s' % (x[4], x[6]), '|', (x[2] or '')[:58], '|', x[8])
def th(out, cols, ids):
    from PIL import Image, ImageDraw
    def g(i):
        x = BY[i[:8]]
        try: return x, Image.open(io.BytesIO(get(x[11], 20))).convert('RGB')
        except Exception: return x, None
    W, H = 300, 190
    with ThreadPoolExecutor(16) as ex: r = list(ex.map(g, ids))
    o = Image.new('RGB', (cols * W, -(-len(r) // cols) * (H + 16)), (15, 15, 15)); d = ImageDraw.Draw(o)
    for k, (x, im) in enumerate(r):
        X, Y = k % cols * W, k // cols * (H + 16)
        if im: im.thumbnail((W - 4, H)); o.paste(im, (X, Y))
        d.text((X + 3, Y + H + 2), f"{x[0][:8]} {x[3]} {(x[6] or 0) // 1000}k {(x[2] or '')[:30]}".encode('ascii', 'replace').decode(), fill=(255, 230, 90))
    o.save(out)
def dl(ids):
    P = O + '/credits.json'
    for i in ids:
        x = BY[i[:8]]; f = f'{O}/{x[0][:8]}.glb'
        if not os.path.exists(f):
            b = get(f'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/{x[1]}/{x[0]}.glb', 180); assert b[:4] == b'glTF', '不是 glb'; open(f, 'wb').write(b)
        c = json.load(open(P, encoding='utf-8')); c[x[0][:8]] = dict(title=x[2], author=x[8], license='CC BY 4.0' if x[3] == 'by' else 'CC0', url='https://sketchfab.com/3d-models/' + x[0]); json.dump(c, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print(x[0][:8], os.path.getsize(f) // 1024, 'KB', x[2], '/', x[8])
a = sys.argv
if len(a) < 3: print(__doc__)
elif a[1] == 'q': q(int(a[2]), int(a[3]), a[4:])
elif a[1] == 'th': th(a[2], int(a[3]), a[4:])
elif a[1] == 'get': dl(a[2:])
