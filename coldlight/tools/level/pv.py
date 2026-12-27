# -*- coding: utf-8 -*-
"""道具的逐頂點光照。道具面多又零碎，擠進光照貼圖時每塊只分到幾個像素，近看是一片片黑三角；改成在每個面上撒取樣點、
各自烤真正的照度，再用最小平方解回頂點值（同位置、法線相近的頂點共用一個值，看起來就是連續的）。
  pv.py points <關…>   讀 geo.bin.gz → bake/<關>/pv.npz（上傳給 bake.py 的 pv* 趟）
  pv.py solve  <關…>   讀 bake/<關>/out/pv*.npy → public/assets/levels/<關>/pv.bin.gz（復電另有 pv_on.bin.gz），level.json 設 pv
檔案內容：依 geo 的順序，每組 p_* 先 nv×4 位元組的照度（跟 lm.webp 同一種對數編碼）、再 nv×4 位元組的主方向（跟 lmd.webp 同編碼）。"""
import sys, os, json, gzip, math
import numpy as np
from scipy import sparse as sp
from scipy.sparse.linalg import cg
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); A0 = .045 ** 2; TH = math.radians(52); W3 = np.array([.2126, .7152, .0722]); M = 8.; K = 64.
nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); enc = lambda e: np.log2(1 + np.clip(e, 0, M) * K) / math.log2(1 + M * K); dec = lambda t: (np.exp2(t * math.log2(1 + M * K)) - 1) / K
def groups(lv):
    P = f'{R}/public/assets/levels/{lv}/'; j = json.load(open(P + 'level.json', encoding='utf-8')); raw = gzip.open(P + 'geo.bin.gz').read()
    for h in j['geo']:
        if not h['mat'].startswith('p_'): continue
        lo, hi = np.array(h['box'][:3]), np.array(h['box'][3:]); n = h['nv']
        yield h, lo + np.frombuffer(raw, np.uint16, n * 4, h['p']).reshape(-1, 4)[:, :3] / 65535 * (hi - lo), nrm(np.frombuffer(raw, np.int8, n * 4, h['n']).reshape(-1, 4)[:, :3] / 127.), np.frombuffer(raw, np.uint32 if h['i32'] else np.uint16, h['ni'], h['i']).reshape(-1, 3).astype(np.int64)
def weld(V, N, cos=.72):
    """同位置且法線夾角約 44 度以內的頂點共用一個光照值；硬折邊兩側仍然分開。"""
    k = np.unique(np.round(V / 8e-4).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); o = np.argsort(k, kind='stable'); out = np.empty(len(V), np.int64); n = 0; b = np.flatnonzero(np.r_[True, k[o][1:] != k[o][:-1], True])
    for a, c in zip(b[:-1], b[1:]):
        ids = o[a:c]; reps = []
        for i in ids:
            for r in reps:
                if N[i] @ r[0] > cos: out[i] = r[1]; break
            else: reps.append((N[i], n)); out[i] = n; n += 1
    return out, n
def samples(V, N, F):
    A, B, C = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; c = np.cross(B - A, C - A); ar = np.linalg.norm(c, axis=1) / 2; g = c / np.maximum(ar * 2, 1e-12)[:, None]; g *= np.where((g * N[F].mean(1)).sum(1) < 0, -1., 1.)[:, None]
    n = np.where(ar > 1e-9, np.clip(np.round(ar / A0), 1, 20), 0).astype(int); f = np.repeat(np.arange(len(F)), n); i = np.arange(len(f)) - np.repeat(np.r_[0, np.cumsum(n)[:-1]], n); u, v = (.5 + .7548776662 * (i + 1)) % 1, (.5 + .5698402910 * (i + 1)) % 1; q = u + v > 1; u, v = np.where(q, 1 - u, u), np.where(q, 1 - v, v); one = n[f] == 1; u[one] = v[one] = 1 / 3
    b = np.stack([1 - u - v, u, v], 1); p = (V[F[f]] * b[..., None]).sum(1); m = nrm((N[F[f]] * b[..., None]).sum(1)); m = np.where((m * g[f]).sum(1, keepdims=True) < .05, g[f], m); return f, b, p + g[f] * .004, m, ar[f] / n[f]
def points(lv):
    P, N, T = [], [], 0
    for h, V, Nn, F in groups(lv): f, b, p, m, a = samples(V, Nn, F); P.append(p); N.append(m); T += len(F)
    P, N = np.concatenate(P).astype(np.float32), np.concatenate(N).astype(np.float32); np.savez_compressed(f'{R}/bake/{lv}/pv.npz', P=P, N=N); print(lv, '道具面', T, '取樣點', len(P), '影像邊長', math.ceil(math.sqrt(len(P) * 4)))
def gains(lv, src, on):
    """合成光照貼圖時用的倍率沒有存檔：拿成品反推。"""
    import cv2
    L = lambda n: np.load(f'{src}/{n}.npy').astype(np.float32)[::-1] @ W3.astype(np.float32); g = lambda t: dec(cv2.imread(f'{R}/public/assets/levels/{lv}/lm{t}.webp', cv2.IMREAD_UNCHANGED)[..., 2::-1].astype(np.float32) / 255) @ W3; sky, sun = L('sky0'), L('sun0') if os.path.exists(src + '/sun0.npy') else None; y = g(''); q = (y > .01) & (y < 4); X = np.stack([sky[q]] + ([sun[q]] if sun is not None else []), 1); w = 1 / (y[q] + .02); r = np.linalg.lstsq(X * w[:, None], y[q] * w, rcond=None)[0]; o = dict(sky=float(r[0]), sun=float(r[1]) if sun is not None else 0.)
    if on: d = g('_on') - y; a = L('on0'); q = (d > .01) & (d < 3); o['on'] = float((a[q] * d[q]).sum() / (a[q] ** 2).sum())
    return {k: round(v * 20) / 20 for k, v in o.items()}, {k: round(v, 3) for k, v in o.items()}
def solve(lv):
    src = f'{R}/bake/{lv}/out'; P = f'{R}/public/assets/levels/{lv}/'; on = os.path.exists(src + '/pvon.npy'); g, g0 = gains(lv, src, on); z = np.load(f'{R}/bake/{lv}/pv.npz'); Nq = z['N'].astype(np.float64); n = len(Nq); Nb = np.stack([Nq[:, 0], -Nq[:, 2], Nq[:, 1]], 1); print(lv, '倍率', g, '反推', g0)
    L = lambda k: np.load(f'{src}/pv{k}.npy').astype(np.float64).reshape(-1, 3)[:n * 4].reshape(n, 4, 3); base = L('sky') * g['sky'] + (L('sun') * g['sun'] if os.path.exists(src + '/pvsun.npy') else 0); up = np.where(np.abs(Nb[:, 2:3]) > .9, [1., 0, 0], [0., 0, 1]); T = nrm(np.cross(up, Nb)); B = np.cross(Nb, T); ph = [k * 2 * math.pi / 3 for k in range(3)]; H = list(groups(lv))
    def fit(S, tag):
        E0 = np.maximum(S[:, 0], 0); l0 = np.maximum(E0 @ W3, 1e-4); r = np.clip(np.maximum(S[:, 1:] @ W3, 0) / l0[:, None], 0, 3); m = r.mean(1); dn = (1 - m) / (1 - math.cos(TH)); dt, db = (2 / 3 * sum((r[:, k] - m) * f(ph[k]) for k in range(3)) / math.sin(TH) for f in (math.cos, math.sin)); D = Nb * np.clip(dn, -.5, 1.5)[:, None] + T * dt[:, None] + B * db[:, None]; q = np.linalg.norm(D, axis=1, keepdims=True); D *= np.minimum(1, 1.5 / np.maximum(q, 1e-6)); D = np.stack([D[:, 0], D[:, 2], -D[:, 1]], 1); Y = np.hstack([enc(E0), np.clip(D / 3 + .5, 0, 1)]); blobs = []; o = 0; err = []
        for h, V, N, F in H:
            f, b, p, _, a = samples(V, N, F); s = slice(o, o + len(f)); o += len(f); id_, nu = weld(V, N); X = id_[F[f]]; y = Y[s]; e = l0[s]; w = np.clip(a / A0, .15, 2.) * np.where(e < np.percentile(e, 60) * .012, .03, 1.)   # 幾乎全黑的點是被別的東西包住、看不到的面，不讓它把旁邊看得到的頂點拉黑
            i = np.repeat(np.arange(len(f)), 3); Aq = sp.csr_matrix((b.ravel(), (i, X.ravel())), (len(f), nu)); ed = np.unique(np.sort(np.concatenate([id_[F[:, [0, 1]]], id_[F[:, [1, 2]]], id_[F[:, [2, 0]]]]), 1), axis=0); ed = ed[ed[:, 0] != ed[:, 1]]; ne = len(ed); G = sp.csr_matrix((np.tile([1., -1.], ne), (np.repeat(np.arange(ne), 2), ed.ravel())), (ne, nu)); H_ = Aq.T @ sp.diags(w) @ Aq + G.T @ G * .06 + sp.eye(nu) * 1e-5; rhs = Aq.T @ (w[:, None] * y) + 1e-5 * np.average(y, 0, w); J = sp.diags(1 / H_.diagonal()); x0 = np.average(y, 0, w)
            x = np.stack([cg(H_, rhs[:, c], x0=np.full(nu, x0[c]), rtol=1e-4, maxiter=400, M=J)[0] for c in range(6)], 1); err.append(np.sqrt(np.average((Aq @ x[:, :3] - y[:, :3]) ** 2, 0, w)).mean()); q = np.zeros((len(V), 8), np.uint8); q[:, :3] = np.round(np.clip(x[id_, :3], 0, 1) * 255); q[:, 4:7] = np.round(np.clip(x[id_, 3:], 0, 1) * 255); blobs += [q[:, :4].tobytes(), q[:, 4:].tobytes()]
        raw = b''.join(blobs); c = gzip.compress(raw, 9, mtime=0); open(P + f'pv{tag}.bin.gz', 'wb').write(c); print(lv, 'pv' + tag, len(H), '組', len(raw) // 8, '頂點', len(c) // 1024, 'KB', '平均殘差', round(float(np.mean(err)), 4), '全黑取樣點', round(float((l0 < 3e-4).mean()), 3), '照度中位', round(float(np.median(l0)), 4))
    fit(base, ''); on and fit(base + L('on') * g['on'], '_on'); j = json.load(open(P + 'level.json', encoding='utf-8')); j['pv'] = 1; json.dump(j, open(P + 'level.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for l in sys.argv[2:]: {'points': points, 'solve': solve}[sys.argv[1]](l)
