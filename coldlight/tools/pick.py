# -*- coding: utf-8 -*-
"""從 record.mjs --dry 的紀錄挑精彩片段：python -X utf8 tools/pick.py <..._dry.json …> [--len=8] [--top=4]
加分：擊殺、爆頭、打中頭目、看得到敵人的時間；扣分：貼著牆看、畫面甩太快、快沒血。"""
import json, sys
import math
files = [a for a in sys.argv[1:] if not a.startswith('--')]; opt = dict(a[2:].split('=') for a in sys.argv[1:] if a.startswith('--')); LEN = float(opt.get('len', 8)); out = []
for f in files:
    j = json.load(open(f, encoding='utf-8')); R = j['rows']; dt = .1; n = int(LEN / dt); name = f.replace('\\', '/').split('/')[-1].replace('_dry.json', '')
    end = '死亡' if j['state'] == 'dead' else '過關' if j['state'] == 'result' else '未完'; print(f"{name}　{len(R) * dt:.0f} 秒，擊殺 {R[-1][1]}，{end}")
    for i in range(0, max(1, len(R) - n), 5):
        W = R[i:i + n + 1]; a, b = W[0], W[-1]; kills, heads = b[1] - a[1], b[2] - a[2]
        boss = sum(1 for p, q in zip(W, W[1:]) if p[5] - q[5] > .04); dead = any(p[5] > 0 >= q[5] for p, q in zip(W, W[1:]))
        wall = sum(dt for r in W if r[10] < 1.3); turn = sum(dt for p, q in zip(W, W[1:]) if abs(math.atan2(math.sin(q[8] - p[8]), math.cos(q[8] - p[8]))) / dt > 2.6)
        seen = sum(dt for r in W if r[11]); near = sum(dt for r in W if r[12] < 9); low = sum(dt for r in W if r[6] < 40); first = next((r[0] - a[0] for p, r in zip(W, W[1:]) if r[1] > p[1] or p[5] - r[5] > .04), LEN)
        out.append((kills * 3 + heads + boss * 5 + dead * 8 + seen * .9 + near * .5 - wall * 2 - turn * 1.6 - low * .8 - first * .5, name, a[0], b[0], f'擊殺 {kills} 爆頭 {heads} 打中頭目 {boss}{" 擊毀" if dead else ""} 看得到敵人 {seen:.1f} 秒 貼牆 {wall:.1f} 甩頭 {turn:.1f} 第一個命中 +{first:.1f} 秒 血 {min(r[6] for r in W):.0f}'))
out.sort(reverse=True); used = []
for s, n, a, b, t in out:
    if any(n == m and a < y - 3 and b > x + 3 for m, x, y in used): continue
    used.append((n, a, b)); print(f'{s:5.1f}　{n}　{a:.1f}-{b:.1f}　{t}')
    if len(used) >= int(opt.get('top', 4)): break
