# -*- coding: utf-8 -*-
"""找「表面平順、烤好的光照卻忽然全黑」的三角面：道具的光照貼圖分到的像素太少時，相鄰的小片會互相滲色，近看是一塊塊黑三角。
用法：python -X utf8 tools/test/lmdark.py <關…> [--top=12]"""
import sys, json, gzip, math, os
import numpy as np, cv2
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); a = [x for x in sys.argv[1:] if not x.startswith('--')]; top = next((int(x[6:]) for x in sys.argv if x.startswith('--top=')), 12)
def scan(lv):
    P = f'{R}/public/assets/levels/{lv}/'; j = json.load(open(P + 'level.json', encoding='utf-8')); raw = gzip.open(P + 'geo.bin.gz').read(); im = cv2.imread(P + 'lm.webp', cv2.IMREAD_UNCHANGED)[..., 2::-1].astype(np.float32) / 255; H, W = im.shape[:2]; E = (np.exp2(im * math.log2(513)) - 1) / 64; L = cv2.blur((E @ np.array([.2126, .7152, .0722], np.float32)), (2, 2)); out = []
    for h in j['geo']:
        if h['mat'].startswith(('emi', 'glass', 'water', 'exit', 'tube')): continue
        n, m = h['nv'], h['ni']; lo, hi = np.array(h['box'][:3]), np.array(h['box'][3:]); V = lo + np.frombuffer(raw, np.uint16, n * 4, h['p']).reshape(-1, 4)[:, :3] / 65535 * (hi - lo); U = np.frombuffer(raw, np.uint16, n * 2, h['u1']).reshape(-1, 2) / 65535; F = np.frombuffer(raw, np.uint32 if h['i32'] else np.uint16, m, h['i']).reshape(-1, 3).astype(np.int64)
        A, B, C = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; N = np.cross(B - A, C - A); ar = np.linalg.norm(N, axis=1) / 2; N = N / np.maximum(ar * 2, 1e-12)[:, None]; u = U[F]; uva = np.abs(np.cross(u[:, 1] - u[:, 0], u[:, 2] - u[:, 0])) / 2 * W * H
        c = u.mean(1, keepdims=True); q = np.concatenate([c, c + (u - c) * .5], 1); x, y = np.clip((q[..., 0] * W).astype(int), 0, W - 1), np.clip(((1 - q[..., 1]) * H).astype(int), 0, H - 1); e = np.median(L[y, x], 1)
        k = np.unique(np.round(V * 1000).astype(np.int64), axis=0, return_inverse=True)[1].ravel()[F]; ed = np.sort(np.concatenate([k[:, [0, 1]], k[:, [1, 2]], k[:, [2, 0]]]), 1); t = np.tile(np.arange(len(F)), 3); o = np.lexsort((ed[:, 1], ed[:, 0])); s = (ed[o][1:] == ed[o][:-1]).all(1); p, r = t[o][:-1][s], t[o][1:][s]; g = (N[p] * N[r]).sum(1) > .8; p, r = np.concatenate([p[g], r[g]]), np.concatenate([r[g], p[g]])
        nb = np.zeros(len(F)); np.maximum.at(nb, p, e[r]); bad = (e < nb * .22) & (nb > .02) & (ar > 4e-4)
        out.append((ar[bad].sum(), int(bad.sum()), len(F), float(ar.sum()), float(np.median(uva)), h['cell'], h['mat'], ((V[F[bad]].mean((0, 1))).round(1).tolist() if bad.any() else None)))
    out.sort(reverse=True); print(f'== {lv}：{sum(o[1] for o in out)} 個可疑面，共 {sum(o[0] for o in out):.2f} 平方公尺')
    for s, b, f, t, px, cell, mat, at in out[:top]:
        if b: print(f'  {mat:16s} {cell:10s} 可疑 {b:4d}／{f:5d} 面  {s * 1e4:7.0f} 平方公分（占 {s / t * 100:4.1f}%）  每面約 {px:5.1f} 像素  在 {at}')
for lv in a: scan(lv)
