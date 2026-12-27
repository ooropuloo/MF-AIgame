# -*- coding: utf-8 -*-
"""第四關「枯林」：林間凹道 → 壕溝 → 碉堡 → 坦克空地。戶外，地面高度由 H(x,z) 決定，畫面、碰撞、走路同源。
執行：blender -b --factory-startup -P tools/level/l4.py（後面加 -- draft 只出 1024 試看版）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time, json, gzip, random
import numpy as np
from mathutils import Matrix, Vector
from lib import Builder; from dress import Dress; import trees as TR
t0 = time.time(); DRAFT = 'draft' in sys.argv; bpy.ops.wm.read_factory_settings(use_empty=True)
class Yard:   # 戶外不需要 Arch 的牆與門，只提供輸出要用的欄位
    def __init__(s): s.rooms = {}; s.doors = []; s.ramps = []; s.slabs = {}; s.blobs = []
    def span(s, n, e): q = s.rooms[n]; return q['x0'] - e, q['x1'] + e, q['z0'] - e, q['z1'] + e
B = Builder(44); A = Yard(); A.B = B; D = Dress(A); r = B.rng; pi = math.pi; UP = Vector((0, 1, 0))
W0 = 40.0; FL = -1.45   # 地圖半徑、碉堡與淺壕溝的底
T = lambda x, y, z: Matrix.Translation((x, y, z)); RY = lambda a: Matrix.Rotation(math.radians(a), 4, 'Y'); RX = lambda a: Matrix.Rotation(math.radians(a), 4, 'X'); RZ = lambda a: Matrix.Rotation(math.radians(a), 4, 'Z')
BK = dict(x0=17.6, x1=24.4, z0=-2.4, z1=5.4)   # 碉堡室內

# ───────────── 動線：林間凹道、壕溝（x, z, 溝底高度）
LANE = [(-35.5, 27.5), (-29, 24.5), (-24.5, 18.0), (-23.5, 13.5), (-19.6, 10.2)]
TRENCH = [[(-20.0, 10.6, .05), (-14.5, 5.0, -2.0), (-8.5, 5.0, -2.0), (-6.0, 2.5, -2.0), (.5, 2.5, -2.0), (3.0, 5.0, FL), (9.0, 5.0, FL), (11.5, 2.5, FL), (17.7, 2.5, FL)],
          [(-3.0, 2.5, -2.0), (-3.0, 1.0, -2.0), (-3.0, -5.6, .02)], [(24.3, 0, FL), (27.4, 0, FL), (27.4, -6.8, .02)]]
FREE = [(0,), (1,), (1,)]   # 每條壕溝通到地面的那一端
TRACK = [(17.0, -14.0), (8.5, -12.6), (0, -12.4), (-10.0, -14.6), (-16.4, -20.5), (-13.6, -28.2), (-4.0, -31.0), (6.5, -30.6), (16.0, -28.0), (20.6, -21.0)]
CRATER = [(3.4, -21.4, 4.3, 1.30), (-9.4, -10.2, 2.4, .75), (8.6, -7.4, 2.1, .62), (15.6, -20.4, 2.5, .75), (-10.8, -22.4, 2.7, .80), (-2.6, -26.6, 2.1, .65), (11.8, -25.0, 1.9, .55), (-17.6, -11.4, 2.0, .6), (22.2, -8.6, 2.0, .6), (2.4, -6.0, 1.7, .5)]
POND = -.66   # 大彈坑的水面

def polyd(x, z, P):
    """到折線的距離、最近點的參數（第幾段＋比例）、帶號側邊。"""
    x = np.asarray(x, float); d = np.full(x.shape, 1e9); q = np.zeros(x.shape); sd = np.zeros(x.shape)
    for i in range(len(P) - 1):
        ax, az, bx, bz = P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]; ux, uz = bx - ax, bz - az; L2 = ux * ux + uz * uz; t = np.clip(((x - ax) * ux + (z - az) * uz) / L2, 0, 1); dx, dz = x - ax - ux * t, z - az - uz * t; e = np.hypot(dx, dz); m = e < d; d = np.where(m, e, d); q = np.where(m, i + t, q); sd = np.where(m, np.sign(ux * dz - uz * dx), sd)
    return d, q, sd
def rom(P, n=14):
    """封閉的 Catmull-Rom 曲線。"""
    o = []
    for i in range(len(P)):
        a, b, c, d = (np.array(P[(i + k) % len(P)], float) for k in (-1, 0, 1, 2)); o += [tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)) for t in np.arange(n) / n]
    return o
TRK = rom(TRACK); TRKC = TRK + TRK[:1]
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def boxd(x, z, x0, x1, z0, z1, k=0): dx = np.maximum(np.maximum(x0 + k - x, x - x1 + k), 0); dz = np.maximum(np.maximum(z0 + k - z, z - z1 + k), 0); return np.hypot(dx, dz) - k
def tren(x, z):
    """最近的壕溝：距離與溝底高度。"""
    D_ = np.full(np.shape(x), 1e9); Y = np.zeros(np.shape(x))
    for k, P in enumerate(TRENCH):
        d, q, _ = polyd(x, z, P)
        for e in FREE[k]:   # 接到地面的那一端：線以外就不是壕溝
            a, b = (P[0], P[1]) if e == 0 else (P[-1], P[-2]); ux, uz = a[0] - b[0], a[1] - b[1]; L = math.hypot(ux, uz); o = ((x - a[0]) * ux + (z - a[1]) * uz) / L; d = np.where(o > 0, np.maximum(d, 1.0 + o * 6), d)
        i = np.minimum(q.astype(int), len(P) - 2); f = q - i; ya = np.array([p[2] for p in P]); y = ya[i] * (1 - f) + ya[i + 1] * f; m = d < D_; D_ = np.where(m, d, D_); Y = np.where(m, y, Y)
    return D_, Y
def noise(x, z): return .10 * np.sin(.83 * x + 1.3) * np.sin(.61 * z + .4) + .055 * np.sin(1.9 * x + .6 * z) + .035 * np.sin(3.3 * z - 1.1 * x + 2) + .022 * np.sin(5.1 * x + 4.3 * z)
def walkd(x, z):
    """到可活動範圍的距離（範圍內 ≤ 0）。"""
    d1, q1, _ = polyd(x, z, TRENCH[0]); deep = q1 < 1.98; lane = polyd(x, z, LANE)[0] - 2.5 - .5 * np.sin(x * .7) * np.sin(z * .9)
    a = np.minimum(boxd(x, z, -20.5, 24.5, -34, -6, 6), boxd(x, z, -4.7, 30, -10, 1.0, 1.5)); a = np.minimum(a, boxd(x, z, 1.4, 11.4, 0, 4.2, .5)); return np.minimum(np.minimum(lane, a), np.minimum(d1 - np.where(deep, 1.05, 1.75), np.minimum(polyd(x, z, TRENCH[1])[0] - 1.5, polyd(x, z, TRENCH[2])[0] - 1.6)))
def G(x, z):
    """溝外的地面（壕溝上方也給一個假想高度，做溝沿用）。"""
    x, z = np.asarray(x, float), np.asarray(z, float); w = walkd(x, z); h = noise(x, z) * 1.15 + 1.35 * sm(0, .85, w) + .11 * np.clip(w - .85, 0, 14) + .22 * sm(1, 6, w) * np.sin(.9 * x + .5) * np.sin(1.1 * z)
    for cx, cz, R_, dp in CRATER:
        q = np.hypot(x - cx, z - cz); a = np.arctan2(z - cz, x - cx); rr = R_ * (1 + .10 * np.sin(3 * a + cx) + .05 * np.sin(7 * a + cz)); h = h - dp * np.where(q < rr, (1 - (q / rr) ** 2) ** 1.5, 0) + .15 * dp ** .5 * np.exp(-((q - rr * 1.06) / (.16 * R_)) ** 2)
    d, q, _ = polyd(x, z, TRKC); h = h - .085 * np.exp(-((np.abs(d) - 1.22) / .26) ** 2) * (w < .5) + .03 * np.exp(-(d / .55) ** 2)
    td, _ = tren(x, z); h = h + .13 * np.exp(-((td - 1.45) / .32) ** 2) * (w < 1.2)   # 溝沿的棄土
    b = boxd(x, z, 17.05, 24.95, -2.7, 5.95); k = np.where(z < -2.6, 0, 1 - sm(0, 1.1, b)); h = h * (1 - k) + k * (1.50 + .5 * noise(x, z)); flat = np.where((x > 16) & (x < 26), 1 - sm(.0, 1.6, np.abs(z + 3.3)), 0); return h * (1 - .8 * flat) if np.ndim(h) else float(h * (1 - .8 * flat))
def H(x, z):
    """走路與碰撞用的高度。"""
    g = G(x, z); d, y = tren(x, z); inb = (np.asarray(x) > 17.2) & (np.asarray(x) < 24.8) & (np.asarray(z) > -2.7) & (np.asarray(z) < 5.7); return np.where(inb, FL, np.where(d < .97, np.minimum(y, g), g))
g1 = lambda x, z: float(G(np.array([x]), np.array([z]))[0]); h1 = lambda x, z: float(H(np.array([x]), np.array([z]))[0]); D.terrain = H
for k in range(3):
    e = 0 if 0 in FREE[k] else -1; a = TRENCH[k][e]; TRENCH[k][e] = (a[0], a[1], g1(a[0], a[1]) + .02)
def _shift():
    """貼圖座標沿坡向補上坡面多出來的長度，陡坡才不會拉長。坡向先模糊過，稜線兩側不會突然跳。"""
    u = np.arange(-44, 44.01, .25); X, Z = np.meshgrid(u, u, indexing='ij'); w = walkd(X, Z); hb = 1.35 * sm(0, .85, w) + .11 * np.clip(w - .85, 0, 14); g = np.stack(np.gradient(hb, .25), -1); t = np.arange(-14, 15); k = np.exp(-(t / 4.4) ** 2 / 2); k /= k.sum()
    for ax in (0, 1): g = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 14, 'edge'), k, 'valid'), ax, g)
    m = np.linalg.norm(g, axis=-1, keepdims=True); return g / (m + .12) * hb[..., None] * .62
SH = _shift()
def UVS(x, z):
    x, z = (np.asarray(x, float) + 44) * 4, (np.asarray(z, float) + 44) * 4; i, j = np.clip(x.astype(int), 0, 351), np.clip(z.astype(int), 0, 351); a, b = (x - i)[..., None], (z - j)[..., None]; return SH[i, j] * (1 - a) * (1 - b) + SH[i + 1, j] * a * (1 - b) + SH[i, j + 1] * (1 - a) * b + SH[i + 1, j + 1] * a * b
uv2 = lambda x, z: tuple(map(float, UVS(np.array([x]), np.array([z]))[0]))
tile = lambda x, z: f'out:{int((x + W0) // 8)}_{int((z + W0) // 8)}'

# ───────────── 地面：8 公尺一塊，壕溝與彈坑附近切細；邊緣往下摺一小段遮縫
def gcol(x, z, floor=False):
    """頂點色：r 落葉、g 積水、b 翻泥。"""
    w = walkd(x, z); td, _ = tren(x, z); d = polyd(x, z, TRKC)[0]; ln = polyd(x, z, LANE)[0]; n = .5 + .5 * np.sin(1.7 * x + .4) * np.sin(1.3 * z + 1.1); leaf = .26 + .40 * sm(-.3, 1.2, w) + .22 * n; mud = np.maximum.reduce([.95 * np.exp(-(d / 1.75) ** 4), .62 * np.exp(-(ln / 1.1) ** 2), .75 * np.exp(-((td - 1.3) / .6) ** 2) * (w < 1), .12 + 0 * x]); wet = np.maximum(.62 * np.exp(-((np.abs(d) - 1.22) / .30) ** 2), .34 * n * np.exp(-(ln / .9) ** 2))
    for cx, cz, R_, dp in CRATER: q = np.hypot(x - cx, z - cz) / R_; mud = np.maximum(mud, .92 * np.exp(-(q / 1.15) ** 4)); wet = np.maximum(wet, (.95 if dp > .7 else .6) * np.exp(-(q / .45) ** 2)); leaf = leaf * (1 - .8 * np.exp(-(q / 1.1) ** 4))
    if floor: leaf, mud, wet = .10 + 0 * x, .85 + 0 * x, .40 + .32 * np.sin(1.1 * x + .7 * z) * np.sin(.6 * x - 1.3 * z + 1)
    return np.stack([np.clip(leaf, 0, 1), np.clip(wet, 0, 1), np.clip(mud, 0, 1), np.ones_like(np.asarray(x, float))], -1)
def gnor(f, x, z, e=.06): x, z = np.asarray(x, float), np.asarray(z, float); a = f(x - e, z) - f(x + e, z); b = f(x, z - e) - f(x, z + e); n = np.stack([a, np.full(a.shape, 2 * e), b], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def ground():
    n = 0
    for ti in range(10):
        for tj in range(10):
            x0, z0 = ti * 8 - W0, tj * 8 - W0; cx, cz = x0 + 4, z0 + 4; xs = np.linspace(x0, x0 + 8, 9); gx, gz = np.meshgrid(xs, np.linspace(z0, z0 + 8, 9)); td, _ = tren(gx, gz); wd = walkd(gx, gz); cr = min(math.hypot(max(abs(cx - c[0]) - 4, 0), max(abs(cz - c[1]) - 4, 0)) - c[2] for c in CRATER); near = td.min() < 2.2 or boxd(np.array([cx]), np.array([cz]), 16, 26, -4, 7)[0] < 5
            st = .25 if near else .4 if (cr < 0 or (wd.min() < .8 and wd.max() > 0)) else .5 if wd.min() < 6 else 1.0; k = .42 if near else .24 if wd.min() < 2 else .13; m = int(round(8 / st)); u = np.linspace(0, 8, m + 1); X, Z = np.meshgrid(x0 + u, z0 + u, indexing='ij'); Y = G(X, Z); N = gnor(G, X, Z); C = gcol(X, Z); U = UVS(X, Z); td, _ = tren(X, Z); roof = np.minimum.reduce([X - 17.0, 25.0 - X, 6.2 - Z, Z + 2.55]); keep = np.maximum(td - 1.48, roof); front = np.where((X > 16.95) & (X < 25.05), np.maximum(Z + 2.52, -3.02 - Z), 1); keep = np.minimum(keep, front); cell = f'out:{ti}_{tj}'; b = B.bucket(cell, 'ground'); ch = B.chart(8, 8, k); P = lambda i, j, dy=0: (float(X[i, j]), float(Y[i, j]) + dy, float(Z[i, j])); S = lambda i, j: (float(u[i]), float(u[j])); q = lambda a, i, j: tuple(float(v) for v in a[i, j]); A_ = np.concatenate([X[..., None], Y[..., None], Z[..., None], U, np.broadcast_to(u[:, None, None], X.shape + (1,)), np.broadcast_to(u[None, :, None], X.shape + (1,)), N, C], -1); ED = {}
            def put(p, nn=None): B.face(b, [tuple(v[:3]) for v in p], nn or (0, 1, 0), [tuple(v[10:14]) for v in p], [tuple(v[3:5]) for v in p], ch, [tuple(v[5:7]) for v in p], [tuple(v[7:10]) for v in p])
            for i in range(m):
                for j in range(m):
                    c = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)); c = c if (i + j) % 2 else c[1:] + c[:1]; f = [float(keep[p]) for p in c]
                    if max(f) <= 0: continue
                    p = [A_[e].tolist() for e in c]; cut = min(f) < 0
                    if cut:
                        o = []
                        for e in range(4):
                            f0, f1 = f[e], f[(e + 1) % 4]; v0, v1 = p[e], p[(e + 1) % 4]
                            if f0 >= 0: o.append(v0)
                            if (f0 >= 0) != (f1 >= 0): t = f0 / (f0 - f1); o.append([a_ + (b_ - a_) * t for a_, b_ in zip(v0, v1)])
                        p = o
                    if len(p) < 3: continue
                    put(p); n += len(p) - 2
                    if cut or near:
                        mx, mz = sum(v[0] for v in p) / len(p), sum(v[2] for v in p) / len(p)
                        for e in range(len(p)): v0, v1 = p[e], p[(e + 1) % len(p)]; key = tuple(sorted(((round(v0[0], 3), round(v0[2], 3)), (round(v1[0], 3), round(v1[2], 3))))); ED[key] = None if key in ED else (v0, v1, mx, mz)
            for e in ED.values():   # 斷邊
                if not e or all(abs(v[0] - x0) < 1e-3 or abs(v[0] - x0 - 8) < 1e-3 for v in e[:2]) or all(abs(v[2] - z0) < 1e-3 or abs(v[2] - z0 - 8) < 1e-3 for v in e[:2]): continue
                v0, v1, mx, mz = e; dx, dz = v1[0] - v0[0], v1[2] - v0[2]; nn = Vector((dz, 0, -dx)); nn = nn if nn.x * (v0[0] - mx) + nn.z * (v0[2] - mz) > 0 else -nn; lo_ = lambda v: [v[0], v[1] - .24, v[2], v[3] + .1, v[4] + .1, *v[5:]]; put([v0, v1, lo_(v1), lo_(v0)], tuple(nn))
            for e in range(m):   # 裙邊
                for (p, o, nn) in (((e, 0), (e + 1, 0), (0, 0, -1)), ((e, m), (e + 1, m), (0, 0, 1)), ((0, e), (0, e + 1), (-1, 0, 0)), ((m, e), (m, e + 1), (1, 0, 0))):
                    ci, cj = min(p[0], m - 1), min(p[1], m - 1)
                    if min(keep[p], keep[o]) < 0: continue
                    c = [P(*p), P(*o), P(*o, -.10), P(*p, -.10)]; B.face(b, c, nn, [q(C, *p), q(C, *o), q(C, *o), q(C, *p)], [q(U, *p), q(U, *o), q(U, *o), q(U, *p)], ch, [S(*p), S(*o), S(*o), S(*p)], [q(N, *p), q(N, *o), q(N, *o), q(N, *p)])
    print('ground tris', n)

# ───────────── 圓木：背面看不到就不做；法線與光照沿著木頭走
def log(cell, p0, p1, rad, face, arc=205, seg=8, rings=None, lm=.5, tint=1., dirt=(.3, .3), bend=.02, rough=.05, hewn=None, caps=(0, 0), ends=0., uvk=(1.8, .9)):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; L = d.length; d.normalize(); t = Vector(face); t = (t - d * t.dot(d)).normalized(); u = d.cross(t); rings = rings or max(2, int(L / .9) + 1); b = B.bucket(cell, 's_l4_log'); ph = [r.random() * 6.3 for _ in range(6)]; full = arc >= 359; ac = math.radians(arc); ang = [(-ac / 2 + ac * i / seg) for i in range(seg + 1)]
    bu, bt = r.uniform(-bend, bend), r.uniform(-bend, bend); off = (r.random() * 5, r.random() * 5); hue = r.uniform(-.05, .05); tn = tint * r.uniform(.72, 1.18); col0 = (.5 * tn * (1 + hue), .5 * tn, .5 * tn * (1 - hue * 1.4)); ej = [[r.uniform(-ends, ends) if ends else 0 for _ in ang] for _ in (0, 1)]
    if full:
        for e in ej: e[-1] = e[0]
    def R_(a, s):
        q = rad * (1 + rough * math.sin(2 * a + ph[0]) + rough * .7 * math.sin(3 * a + ph[1] + 1.7 * s) + rough * .6 * math.sin(4.1 * s * L + ph[2]) * math.sin(a + ph[3]) + rough * .4 * math.sin(11 * s * L + ph[4]))
        if hewn:   # 劈平的一面：把超出平面的部分壓平，留一點起伏
            for ha, hk in hewn: c = math.cos(a - ha); lim = rad * (hk + .035 * math.sin(5.3 * s * L + ph[5]) + .02 * math.sin(17 * s * L + 3 * a)); q = min(q, lim / c) if c > .25 else q
        return q
    def P(i, s): a = ang[i]; e = ej[0][i] * (1 - s) * (s < .02) + ej[1][i] * (s > .98); w = math.sin(pi * s); return p0 + d * (L * s + e) + (t * math.cos(a) + u * math.sin(a)) * R_(a, s) + t * (bt * w) + u * (bu * w)
    S = [k / rings for k in range(rings + 1)]; V = [[P(i, s) for i in range(seg + 1)] for s in S]; Nn = [[None] * (seg + 1) for _ in S]
    for k in range(rings + 1):
        for i in range(seg + 1):
            a = ang[i]; e = .05; da = (t * math.cos(a + e) + u * math.sin(a + e)) * R_(a + e, S[k]) - (t * math.cos(a - e) + u * math.sin(a - e)) * R_(a - e, S[k]); n = da.cross(d); rn = t * math.cos(a) + u * math.sin(a); n = n if n.dot(rn) > 0 else -n; Nn[k][i] = (n.normalized() * .8 + rn * .2).normalized()
    arcL = ac * rad; ch = B.chart(L, arcL, lm); uv = lambda i, s: (off[0] + (ang[i] + ac / 2) * rad * uvk[0], off[1] + s * L * uvk[1]); st = lambda i, s: (L * s, arcL * i / seg); c4 = lambda s, y: (*col0, min(1, max(0, dirt[0] * (1 - s) + dirt[1] * s)))
    for k in range(rings):
        for i in range(seg): q = ((k, i), (k + 1, i), (k + 1, i + 1), (k, i + 1)); B.face(b, [V[a][c] for a, c in q], Nn[k][i] + Nn[k + 1][i + 1], [c4(S[a], 0) for a, c in q], [uv(c, S[a]) for a, c in q], ch, [st(c, S[a]) for a, c in q], [Nn[a][c] for a, c in q])
    for e, k, nn in ((caps[0], 0, -d), (caps[1], rings, d)):
        if not e: continue
        ring = V[k][:-1] if full else V[k]; m = sum(ring, Vector()) / len(ring); ck = B.chart(2 * rad, 2 * rad, lm); X = lambda p: ((p - m).dot(t) + rad, (p - m).dot(u) + rad); cc = tuple(v * 1.25 for v in col0) + (.25,)
        for i in range(len(ring) if full else len(ring) - 1): a_, b_ = ring[i], ring[(i + 1) % len(ring)]; B.face(b, [m, a_, b_], nn, [cc] * 3, [(X(p)[0] * 1.6, X(p)[1] * .35 + off[1]) for p in (m, a_, b_)], ck, [X(m), X(a_), X(b_)])

# ───────────── 壕溝：偏移折線（斜接），沿線放圓木牆、立樁、溝沿與溝底
def offset(P, o):
    """折線往左偏移 o（帶號），轉角斜接。"""
    P = [Vector((p[0], 0, p[1])) for p in P]; out = []
    for i in range(len(P)):
        a = (P[i] - P[i - 1]).normalized() if i else None; b = (P[i + 1] - P[i]).normalized() if i < len(P) - 1 else None; na = Vector((-a.z, 0, a.x)) if a else None; nb = Vector((-b.z, 0, b.x)) if b else None
        if a is None: out.append(P[i] + nb * o)
        elif b is None: out.append(P[i] + na * o)
        else: m = (na + nb).normalized(); out.append(P[i] + m * (o / max(m.dot(na), .4)))
    return out
def dother(k, x, z): return min([float(polyd(np.array([x]), np.array([z]), TRENCH[j])[0][0]) for j in range(3) if j != k])
def floorat(P, i, f): return P[i][2] * (1 - f) + P[i + 1][2] * f
def spans(k, i, a, b, lim=.95):
    """這段牆扣掉跟別條壕溝相接、伸進碉堡的部分，回傳比例區間。"""
    n = max(8, int((b - a).length / .04)); ok = []
    for j in range(n + 1): p = a + (b - a) * (j / n); ok.append(dother(k, p.x, p.z) > lim and not (17.06 < p.x < 24.94 and -3 < p.z < 6))
    o = []; s = None
    for j, v in enumerate(ok + [False]):
        if v and s is None: s = j
        if not v and s is not None:
            if j - 1 - s > 2: o.append((s / n, (j - 1) / n))
            s = None
    return o
POSTS = []; TOPS = {}
def topat(key, s, d=None):
    """這段牆在比例 s 處的牆頂高度；一段牆被支溝切成兩截時，兩截高度不同。"""
    q = TOPS.get(key); return d if not q else min(q, key=lambda e: max(e[0] - s, s - e[1], 0))[2]
def trenches():
    for k, P in enumerate(TRENCH):
        for side in (1, -1):
            O = offset(P, side * .95); IN = offset(P, side * .0)
            for i in range(len(P) - 1):
                a, b = O[i], O[i + 1]; dr = (b - a).normalized(); inw = Vector((dr.z, 0, -dr.x)) * side; L = (b - a).length
                for s0, s1 in spans(k, i, a, b):
                    p0, p1 = a + (b - a) * s0, a + (b - a) * s1; l = (p1 - p0).length; f0, f1 = floorat(P, i, s0), floorat(P, i, s1); 
                    if l < .25: continue
                    m = max(2, int(l / .5)); top = min(g1(p0.x + (p1.x - p0.x) * j / m - inw.x * .15, p0.z + (p1.z - p0.z) * j / m - inw.z * .15) for j in range(m + 1)); tops = [g1(p.x - inw.x * .15, p.z - inw.z * .15) for p in (p0, p1)]; lo = min(f0, f1); top = min(max(top, lo + .3) + .05, lo + 2.45); TOPS.setdefault((k, side, i), []).append((s0, s1, top))
                    # 碰撞：牆面在 .82；坡道段的牆頂跟著地面
                    c = (p0 + p1) / 2 - inw * .14; hh = (top + .06 - (lo - .5)) / 2; ang = math.atan2(-dr.z, dr.x); B.collide((c.x, lo - .5 + hh, c.z), (l / 2 + .02, hh, .27), 'wood', 'trench', (0, math.sin(ang / 2), 0, math.cos(ang / 2)))
                    y = top - .115; lv = 0
                    while y > lo - .12:
                        rad = r.uniform(.108, .124); s = -r.uniform(.0, 1.2)
                        while s < l:
                            e = s + r.uniform(1.9, 3.3); u0, u1 = max(s, -.06), min(e, l + .06); s = e
                            if u1 - u0 < .12: continue
                            fa, fb = f0 + (f1 - f0) * u0 / l, f0 + (f1 - f0) * u1 / l
                            if y + rad < min(fa, fb) - .02: continue
                            j = r.uniform(-.018, .018); q = lambda w: Vector((p0.x + dr.x * w, y + r.uniform(-.012, .012), p0.z + dr.z * w)) + inw * j; dt = lambda f: .20 + .75 * math.exp(-max(y - f, 0) / .38)
                            mid = p0 + dr * (u0 + u1) / 2; log(tile(mid.x, mid.z), q(u0 - .025), q(u1 + .025), rad, inw + UP * .22, arc=215, seg=7, lm=.5, dirt=(dt(fa), dt(fb)), tint=.92, bend=.018, caps=(u0 < .01 and s0 > .01, u1 > l - .01 and s1 < .99))
                        y -= rad * 1.80; lv += 1
                    bp = [((p0 - inw * .012)[0], lo - .2, (p0 - inw * .012)[2]), ((p1 - inw * .012)[0], lo - .2, (p1 - inw * .012)[2]), ((p1 - inw * .012)[0], top - .07, (p1 - inw * .012)[2]), ((p0 - inw * .012)[0], top - .07, (p0 - inw * .012)[2])]; hb_ = top - .07 - lo + .2; B.face(B.bucket(tile(c.x, c.z), 's_l4_log'), bp, tuple(inw), [(.05, .046, .04, .7)] * 4, [(0, 0), (l, 0), (l, hb_), (0, hb_)], B.chart(l, hb_, .12), [(0, 0), (l, 0), (l, hb_), (0, hb_)])
                    # 立樁
                    w = r.uniform(.25, .7)
                    while w < l - .15:
                        p = p0 + dr * w + inw * r.uniform(.165, .19); fy = f0 + (f1 - f0) * w / l; gy = g1(p.x - inw.x * .4, p.z - inw.z * .4); gy = min(max(gy, fy + .35), lo + 2.5); rd = r.uniform(.070, .098); ty = gy + r.uniform(.10, .42)
                        if dother(k, p.x, p.z) > .9: log(tile(p.x, p.z), (p.x + r.uniform(-.03, .03), ty, p.z + r.uniform(-.03, .03)), (p.x, fy - .12, p.z), rd, inw, arc=360, seg=9, lm=.6, dirt=(.15, .95), tint=1.02, rough=.06, caps=(1, 0), ends=.025, uvk=(1.5, .8)); POSTS.append((p.x, p.z))
                        w += r.uniform(1.15, 1.85)
        # 溝沿：內緣藏進圓木後面、外緣埋進土裡；轉角兩段取低的那邊接起來
        for side in (1, -1):
            oo = (.90, 1.02, 1.18, 1.38, 1.64, 1.66); R_ = [offset(P, side * o) for o in oo]
            for i in range(len(P) - 1):
                L0 = (R_[1][i + 1] - R_[1][i]).length
                if (k, side, i) not in TOPS: continue
                for s0, s1 in spans(k, i, offset(P, side * 1.0)[i], offset(P, side * 1.0)[i + 1], .97):
                    t1 = topat((k, side, i), (s0 + s1) / 2); ta = min(t1, topat((k, side, i - 1), 1, t1)) if s0 < .02 else t1; tb = min(t1, topat((k, side, i + 1), 0, t1)) if s1 > .98 else t1
                    L = L0 * (s1 - s0); m = max(2, int(L / .35)); ch = B.chart(L, 1.05, .5); wd = (0, .12, .30, .55, .85, 1.05); ss = [s0 + (s1 - s0) * j / m for j in range(m + 1)]; pt = [[R_[c][i] + (R_[c][i + 1] - R_[c][i]) * s_ for s_ in ss] for c in range(6)]; X = np.array([[p.x for p in c] for c in pt]); Z = np.array([[p.z for p in c] for c in pt]); g = G(X, Z) + .016 - .012 * k; tp = np.array([t1 + (ta - t1) * max(0, 1 - s_ * L0 / .45) + (tb - t1) * max(0, 1 - (1 - s_) * L0 / .45) for s_ in ss])
                    Y = np.stack([tp - .10, np.clip(g[1], tp - .06, tp + .05), np.clip(g[2], tp - .20, tp + .30), np.clip(g[3], tp - .5, tp + .85), g[4] - .06, g[5] - .30]); C = gcol(X, Z); U = UVS(X, Z); mid = pt[2][m // 2]; bb = B.bucket(tile(mid.x, mid.z), 'ground'); PT = np.stack([X, Y, Z], -1); a_ = np.gradient(PT, axis=0); b_ = np.gradient(PT, axis=1); N = np.cross(a_, b_); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); N = np.where(N[..., 1:2] < 0, -N, N); N[4:] = gnor(G, X[4:], Z[4:])
                    for c in range(5):
                        for j in range(m):
                            q = [(c, j), (c + 1, j), (c + 1, j + 1), (c, j + 1)]; f = [max(17.05 - X[e], X[e] - 24.95, Z[e] - 5.95, -2.95 - Z[e]) for e in q]
                            if max(f) <= 0: continue
                            v = [[*PT[e], *U[e], L * e[1] / m, wd[e[0]], *N[e], *C[e]] for e in q]
                            if min(f) < 0:
                                o = []
                                for e in range(4):
                                    f0, f1 = f[e], f[(e + 1) % 4]; v0, v1 = v[e], v[(e + 1) % 4]
                                    if f0 >= 0: o.append(v0)
                                    if (f0 >= 0) != (f1 >= 0): t = f0 / (f0 - f1); o.append([x_ + (y_ - x_) * t for x_, y_ in zip(v0, v1)])
                                v = o
                            if len(v) > 2: v = [[float(x_) for x_ in w_] for w_ in v]; B.face(bb, [tuple(w_[:3]) for w_ in v], (0, 1, 0) if c < 4 else tuple(v[0][7:10]), [tuple(w_[10:14]) for w_ in v], [tuple(w_[3:5]) for w_ in v], ch, [tuple(w_[5:7]) for w_ in v], [tuple(w_[7:10]) for w_ in v])
        for e in FREE[k]:   # 坡道跟地面的接縫
            a, b = (P[0], P[1]) if e == 0 else (P[-1], P[-2]); d = Vector((a[0] - b[0], 0, a[1] - b[1])).normalized(); n = Vector((-d.z, 0, d.x)); us = np.linspace(-.08, .52, 4); vs = np.linspace(-1.75, 1.75, 15); X = a[0] + us[:, None] * d.x + vs[None] * n.x; Z = a[1] + us[:, None] * d.z + vs[None] * n.z; Y = G(X, Z) - .035; C = gcol(X, Z); U = UVS(X, Z); N = gnor(G, X, Z); ch = B.chart(.6, 3.5, .5); bb = B.bucket(tile(a[0], a[1]), 'ground')
            for i in range(3):
                for j in range(14): q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]; B.face(bb, [(float(X[p]), float(Y[p]), float(Z[p])) for p in q], (0, 1, 0), [tuple(map(float, C[p])) for p in q], [tuple(map(float, U[p])) for p in q], ch, [(float(us[p[0]]) + .08, float(vs[p[1]]) + 1.75) for p in q], [tuple(map(float, N[p])) for p in q])
        # 溝底：泥、積水，中間踩低
        cs = (-.95, -.62, -.25, .1, .5, .95); R_ = [offset(P, o) for o in cs]
        for i in range(len(P) - 1):
            L = (Vector((P[i + 1][0] - P[i][0], 0, P[i + 1][1] - P[i][1]))).length; m = max(2, int(L / .3)); ch = B.chart(L, 1.9, .6)
            pt = [[(R_[c][i] + (R_[c][i + 1] - R_[c][i]) * (j / m)) for j in range(m + 1)] for c in range(6)]; fy = lambda c, j: floorat(P, i, j / m) + (.05 * (abs(cs[c]) / .95) ** 2 - .03 + .012 * math.sin(pt[c][j].x * 3.1) * math.sin(pt[c][j].z * 2.7))
            for c in range(5):
                for j in range(m):
                    q = ((c, j), (c + 1, j), (c + 1, j + 1), (c, j + 1)); ce = sum((pt[a][b] for a, b in q), Vector()) / 4
                    if k and float(polyd(np.array([ce.x]), np.array([ce.z]), TRENCH[0])[0][0]) < .80: continue
                    if ce.x > 17.62 and ce.x < 24.38: continue
                    gc = gcol(np.array([pt[a][b].x for a, b in q]), np.array([pt[a][b].z for a, b in q]), True); sl = (P[i + 1][2] - P[i][2]) / L; dv = (Vector((P[i + 1][0] - P[i][0], 0, P[i + 1][1] - P[i][1]))).normalized(); gc[:, 1] *= max(0, 1 - abs(sl) * 3.5); nn = (UP - dv * sl).normalized()
                    B.face(B.bucket(tile(ce.x, ce.z), 'ground'), [(pt[a][b].x, fy(a, b), pt[a][b].z) for a, b in q], (0, 1, 0), [tuple(map(float, v)) for v in gc], [uv2(pt[a][b].x, pt[a][b].z) for a, b in q], ch, [(L * b / m, cs[a] + .95) for a, b in q], [tuple(nn)] * 4)

def beam(cell, p0, p1, rad, face=(0, 1, 0), hero=True, hit=True, gate=None):
    """大橫木：兩面劈平、端頭斷裂，標竿畫面的主角。"""
    c = cell + (f'|{gate}' if gate else ''); log(c, p0, p1, rad, face, arc=360, seg=16 if hero else 11, rings=max(6, int((Vector(p1) - Vector(p0)).length / .24)), lm=1.0 if hero else .6, tint=1.28, dirt=(.18, .18), bend=.03, rough=.055, hewn=((-.62, .80), (.55, .84)), caps=(1, 1), ends=rad * .55, uvk=(1.15, .42))
    if hit: a, b = Vector(p0), Vector(p1); m = (a + b) / 2; d = b - a; q = Vector((1, 0, 0)).rotation_difference(d.normalized()); B.collide(m, (d.length / 2, rad * .82, rad * .82), 'wood', f'gate:{gate}' if gate else 'beam', (q.x, q.y, q.z, q.w))
def beams():
    def along(k, i, f0, f1, side, dy=.10, rad=.185, o=.86):
        P = TRENCH[k]; O = offset(P, side * o); a, b = O[i], O[i + 1]; dr = (b - a).normalized(); inw = Vector((dr.z, 0, -dr.x)) * side; p, q = a + (b - a) * f0, a + (b - a) * f1; y = max(g1(p.x - inw.x * .3, p.z - inw.z * .3), g1(q.x - inw.x * .3, q.z - inw.z * .3)); y = min(y, floorat(P, i, (f0 + f1) / 2) + 2.05) + dy; m = (p + q) / 2; beam(tile(m.x, m.z), (p.x, y + r.uniform(-.03, .03), p.z), (q.x, y + r.uniform(-.03, .03), q.z), rad, inw + UP * .8)
    along(0, 1, .12, .74, -1); along(0, 1, .55, .98, 1, rad=.17); along(0, 3, .03, .40, 1, rad=.19); along(0, 3, .62, .99, -1); along(0, 5, .39, .665, -1, dy=.06, rad=.175); along(0, 7, .42, .68, -1, dy=.05, rad=.17); along(0, 6, .1, .9, 1, rad=.16)
    def across(k, i, f, rad=.16, gate=None, dy=.0, skew=.12):
        P = TRENCH[k]; a, b = Vector((P[i][0], 0, P[i][1])), Vector((P[i + 1][0], 0, P[i + 1][1])); d = (b - a).normalized(); n = Vector((-d.z, 0, d.x)); c = a + (b - a) * f; w = 1.72; p, q = c + n * w + d * r.uniform(-skew, skew), c - n * w + d * r.uniform(-skew, skew); y = max(min(g1(p.x, p.z), floorat(P, i, f) + 2.35), min(g1(q.x, q.z), floorat(P, i, f) + 2.35), floorat(P, i, f) + 2.12) + rad * .6 + dy; beam(tile(c.x, c.z), (p.x, y, p.z), (q.x, y + r.uniform(-.05, .05), q.z), rad, UP, gate=gate)
    for a in ((0, 1, .10), (0, 1, .16, .13), (0, 1, .42), (0, 1, .93, .15), (0, 3, .28, .17, 'beamA'), (0, 3, .46, .15), (0, 3, .86, .18, 'beamB'), (0, 4, .35, .15)): across(*a)
def planks():
    """踏板：兩根墊木加橫板。"""
    for k, i, f0, f1 in ((0, 1, .05, .52), (0, 1, .66, .97), (0, 3, .04, .45), (0, 3, .60, .96), (0, 5, .05, .60), (0, 7, .25, .92), (2, 0, .25, .8)):
        P = TRENCH[k]; a, b = Vector((P[i][0], 0, P[i][1])), Vector((P[i + 1][0], 0, P[i + 1][1])); d = (b - a).normalized(); n = Vector((-d.z, 0, d.x)); L = (b - a).length; s = f0 * L; o = r.uniform(-.12, .12); yaw = math.degrees(math.atan2(d.x, d.z))
        while s < f1 * L:
            if r.random() > .07: p = a + d * s + n * (o + r.uniform(-.02, .02)); y = floorat(P, i, s / L) + .055; B.box(tile(p.x, p.z), 's_l4_log', (.105 * r.uniform(.85, 1.1), .028, .82 * r.uniform(.92, 1.06)), T(p.x, y + r.uniform(-.006, .01), p.z) @ RY(yaw + 90 + r.gauss(0, 2.2)) @ RX(r.gauss(0, 1.6)), .005, (*[.5 * r.uniform(.6, 1.0)] * 3, r.uniform(.45, .85)), .5, uvs=1.0, skip=((1, -1),))
            s += r.uniform(.132, .150)

def firestep(x0, x1, zc, fl, top=.31, dep=.62):
    """射擊踏台：站上去看得到空地、蹲下就躲在沙包後面，退下來整條溝都是掩護。"""
    za = zc - .85; L = x1 - x0; cx = (x0 + x1) / 2; cell = tile(cx, zc); n = 4; d = dep / n; wd = lambda k=1.: (*[.5 * k * r.uniform(.66, 1.02)] * 3, r.uniform(.4, .75))
    for i in range(n): B.box(cell, 's_l4_log', (L * r.uniform(.97, 1.02), .042, d - .010), T(cx + r.uniform(-.03, .03), fl + top - .021 + r.uniform(-.005, .003), za + d * (i + .5)) @ RY(r.gauss(0, .3)), .006, wd(), .7, uvs=1.0)
    for y in (.085, .20): B.box(cell, 's_l4_log', (L * .985, .105, .028), T(cx, fl + y, za + dep - .045), .005, wd(.8), .6, uvs=1.0)
    for x in (x0 + .03, x1 - .03): B.box(cell, 's_l4_log', (.028, top - .05, dep - .06), T(x, fl + (top - .05) / 2, za + dep / 2 - .02), .005, wd(.7), .5, uvs=1.0)
    for x in (x0 + .10, cx, x1 - .10): log(cell, (x, fl + top - .05, za + dep - .02), (x + r.uniform(-.02, .02), fl - .15, za + dep - .01), .042, (0, 0, 1), arc=360, seg=8, lm=.6, dirt=(.3, .95), rough=.05, caps=(1, 0), uvk=(1.5, .8))
    B.collide((cx, fl + top / 2, za + dep / 2), (L / 2, top / 2, dep / 2), 'wood', 'step')
WRECK = {}
def wreck(x, z, yaw, tur, gun, sink=.12):
    """燒毀的同型戰車：畫面由遊戲端用戰車模型畫，這裡算貼地姿態、放碰撞盒與烘焙用的遮蔽。"""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw)); L = [(a, float(b)) for a in (-1.2, 1.2) for b in np.linspace(-2.5, 2.5, 11)]; h = np.array([g1(x + a * c + b * s, z - a * s + b * c) for a, b in L]); K = np.array([[1, b, a] for a, b in L]); k = np.linalg.lstsq(K, h, rcond=None)[0]; y = float(k[0] + np.quantile(h - K @ k, .8) - sink); pit, rol = -math.atan(k[1]), math.atan(k[2])
    M = T(x, y, z) @ RY(yaw) @ RX(math.degrees(pit)) @ RZ(math.degrees(rol)); MT = M @ T(0, 0, .40) @ RY(tur); WRECK.update(p=[round(v, 3) for v in (x, y, z)], r=[round(pit, 4), round(math.radians(yaw), 4), round(rol, 4)], t=[round(math.radians(tur), 4), round(math.radians(gun), 4)]); print('wreck', WRECK, 'pitch', round(math.degrees(pit), 1), 'roll', round(math.degrees(rol), 1))
    for m, o, e in ((M, (0, .90, .08), (1.5, .50, 3.0)), (MT, (0, 2.0, 0), (.98, .42, 1.05))): q = m.to_quaternion(); B.collide(m @ Vector(o), e, 'metal', 'prop', (q.x, q.y, q.z, q.w))
    V = []; F = []
    for m, a, b in ((M, (-1.45, .45, -2.9), (1.45, 1.38, 3.0)), (M, (-1.5, 0, -2.85), (-.95, .95, 2.85)), (M, (.95, 0, -2.85), (1.5, .95, 2.85)), (MT, (-.95, 1.5, -1.05), (.95, 2.42, 1.05)), (MT, (-.07, 1.75, 1.0), (.07, 1.9, 4.4))):
        i = len(V); V += [tuple(m @ Vector((a[0] if p & 1 else b[0], a[1] if p & 2 else b[1], a[2] if p & 4 else b[2]))) for p in range(8)]; F += [tuple(i + v for v in f) for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
    D.occl = getattr(D, 'occl', []) + [(V, F)]

# ───────────── 碉堡：厚水泥、兩個射口、西門接壕溝、東門出空地
def bunker():
    A.rooms['bunker'] = dict(**BK, y=FL, H=2.4, low=(.2, .2, .2), up=(.3, .3, .3), zone='basement', floor='floor_conc', wall='wall', ceil='s'); x0, x1, z0, z1 = BK.values(); t = .55; yt = FL + 2.4; c0 = lambda: (*[.5 * r.uniform(.92, 1.06)] * 3, .30)
    def W(a, b, s=.02, lm=.75, col=None, hit=True, dirt=None): a, b = Vector(a), Vector(b); m = (a + b) / 2; h = b - a; c = col or c0(); B.box('bunker', 's_l4_conc', tuple(h), T(*m), s, (*c[:3], dirt if dirt is not None else c[3]), lm, uvs=.5); hit and B.collide(m, h / 2, 'concrete', 'shell')
    ex = [(18.35, 20.05), (21.75, 23.45)]; ya, yb = -.05, .60   # 射口
    W((x0 - t, FL - .2, z0 - t), (x1 + t, ya, z0)); W((x0 - t, yb, z0 - t), (x1 + t, yt + .02, z0)); W((x0 - t, ya, z0 - t), (ex[0][0], yb, z0)); W((ex[0][1], ya, z0 - t), (ex[1][0], yb, z0)); W((ex[1][1], ya, z0 - t), (x1 + t, yb, z0))
    for sx, dz, X in ((x0 - t, 2.5, x0), (x1, 0.0, x1 + t)): W((sx, FL - .2, z0), (X, yt + .02, dz - .62)); W((sx, FL - .2, dz + .62), (X, yt + .02, z1)); W((sx, FL + 1.98, dz - .62), (X, yt + .02, dz + .62))
    W((x0 - t, FL - .2, z1), (x1 + t, yt + .02, z1 + t)); W((x0 - t, FL - .22, z0 - .02), (x1 + t, FL, z1 + .02), dirt=.75, hit=False); W((x0 - t - .1, yt, z0 - t - .28), (x1 + t + .1, yt + .42, z1 + t), .03)
    # 射口內側斜台、天花梁、牆邊木板與掛鉤線
    for a, b in ex: W((a - .1, ya - .10, z0 - .02), (b + .1, ya - .02, z0 + .16), .012, hit=False)
    for x in (19.9, 22.1): W((x - .11, yt - .20, z0), (x + .11, yt + .01, z1), .012, hit=False)
    for x0_, x1_, z_ in ((17.62, 24.38, 5.36),):
        for k in range(9): xx = x0_ + (x1_ - x0_) * (k + .5) / 9; B.box('bunker', 's_l4_log', ((x1_ - x0_) / 9 - .012, 1.25 * r.uniform(.96, 1.02), .03), T(xx, FL + .64, z_ - .0), .004, (*[.5 * r.uniform(.6, .95)] * 3, .5), .5, uvs=1.0)
    # 吊燈：電線、搪瓷燈罩、燈泡
    x, z = 21.0, 3.3; B.cyl('bunker', 'metalpaint', (x, yt - .16, z), (x, .54, z), .006, 5, (.12, .12, .12, .3), .2); n = 14
    for sgn, mt, c in ((1, 'metalpaint', (.16, .20, .17, .45)), (-1, 'metalpaint', (.62, .62, .56, .2))):
        ch = B.chart(1.2, .25, .7); b = B.bucket('bunker', mt); pr = ((.025, .545), (.06, .52), (.19, .44))
        for i in range(n):
            for (r0, y0), (r1, y1) in zip(pr[:-1], pr[1:]):
                p = lambda rr, y, i: (x + rr * math.cos(i / n * 2 * pi), y - (.004 if sgn < 0 else 0), z + rr * math.sin(i / n * 2 * pi)); a = (i + .5) / n * 2 * pi; nn = Vector((math.cos(a) * .4, 1, math.sin(a) * .4)) * sgn; v = [(r0, y0, i), (r1, y1, i), (r1, y1, i + 1), (r0, y0, i + 1)]; B.face(b, [p(*q) for q in v], nn, c, [(q[2] / n, q[0]) for q in v], ch, [(q[2] / n * 1.2, q[0]) for q in v])
    B.cyl('bunker', 'emi_l4bulb', (x, .50, z), (x, .415, z), .026, 8, (1, 1, 1, 1), .2, True)
def frame_doors():
    """門口的木框。"""
    for x, z in ((17.0, 2.5), (25.0, 0.0)):
        for s in (-1, 1): log(tile(x, z), (x, FL + 2.12, z + s * .70), (x, FL - .1, z + s * .70), .10, (1 if x > 20 else -1, 0, 0), arc=360, seg=10, lm=.7, caps=(1, 0), dirt=(.2, .85))
        beam(tile(x, z), (x, FL + 2.16, z - 1.05), (x, FL + 2.16, z + 1.05), .14, (1 if x > 20 else -1, .5, 0), hero=False, hit=False)

# ───────────── 沙包與梯子
def bag(cell, x, y, z, yaw, L=.60, W=.36, H_=.165, roll=0):
    """一個沙包：兩頭縮扁、底部壓平的枕頭形；貼圖沿著布面展開。"""
    M = T(x, y, z) @ RY(yaw) @ RX(roll); R3 = M.to_3x3(); b = B.bucket(cell, 's_l4_sack'); nu, ns = 10, 7; pw = lambda v, e: math.copysign(abs(v) ** e, v); ph = r.random() * 6.3; sag = r.uniform(.02, .07); per = 2 * (W + H_) * .86; ch = B.chart(L, per, .55); of = (r.random(), r.random()); tn = .5 * r.uniform(.74, 1.12); col = lambda v: (tn * 1.02, tn, tn * .97, min(1, max(0, .42 - v * .5 + r.uniform(-.05, .05))))
    def P(i, j):
        a = i / nu * 2 * pi; s = -1 + 2 * j / ns; e = abs(s); w = W / 2 * (1 - e ** 5) ** .55 * (1 + .05 * math.sin(5 * s + ph)) + .012; h = H_ / 2 * (1 - e ** 3.4) ** .62 * (1 + .10 * math.sin(3.1 * s + ph * 2)) + .010; cy = pw(math.sin(a), .78) * h; cy = cy * .72 if cy < 0 else cy; return Vector((s * L / 2 * (1 - .06 * abs(math.cos(a)) ** 2), cy + H_ * .36 - sag * (1 - s * s) * .4, pw(math.cos(a), .80) * w))
    V = [[P(i, j) for i in range(nu)] for j in range(ns + 1)]; N = [[None] * nu for _ in V]
    for j in range(ns + 1):
        for i in range(nu): du = V[j][(i + 1) % nu] - V[j][i - 1]; dv = V[min(j + 1, ns)][i] - V[max(j - 1, 0)][i]; n = du.cross(dv); rad = V[j][i] - Vector((V[j][i].x * .92, H_ * .36, 0)); n = n if n.dot(rad) > 0 else -n; N[j][i] = (R3 @ n).normalized() if n.length > 1e-9 else (R3 @ rad).normalized()
    for j in range(ns):
        for i in range(nu): q = ((j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1)); B.face(b, [M @ V[a][c % nu] for a, c in q], N[j][i] + N[j + 1][(i + 1) % nu], [col(N[a][c % nu].y * .5) for a, c in q], [(of[0] + a / ns * L * 1.7, of[1] + c / nu * per * 1.7) for a, c in q], ch, [(a / ns * L, c / nu * per) for a, c in q], [N[a][c % nu] for a, c in q])
def bags(pts, rows=2, hit=True, base=None):
    """沿折線疊沙包，每層錯開半個。"""
    for (x0, z0), (x1, z1) in zip(pts[:-1], pts[1:]):
        L = math.hypot(x1 - x0, z1 - z0); yaw = math.degrees(math.atan2(-(z1 - z0), x1 - x0)); n = max(1, round(L / .56)); dx, dz = (x1 - x0) / L, (z1 - z0) / L; lo_ = 9; 
        for h in range(rows):
            for c in range(n - (h % 2)):
                t = (c + .5 + .5 * (h % 2)) / n * L; x, z = x0 + dx * t + r.gauss(0, .015), z0 + dz * t + r.gauss(0, .02); y = (g1(x, z) if base is None else base); lo_ = min(lo_, y); bag('bunker' if base is not None else tile(x, z), x, y - .02 + h * .138, z, yaw + r.gauss(0, 4), L=.60 * r.uniform(.94, 1.06), W=.36 * r.uniform(.94, 1.06), roll=r.gauss(0, 3))
        if hit: a = math.radians(yaw); hh = rows * .138 / 2 + .05; B.collide(((x0 + x1) / 2, lo_ + hh - .06, (z0 + z1) / 2), (L / 2, hh, .19), 'cloth', 'bags', (0, math.sin(a / 2), 0, math.cos(a / 2)))
def ladder(x, z, yaw, h, lean=14, w=.46):
    """靠在溝牆上的木梯。"""
    c = tile(x, z); M = T(x, h1(x, z) - .05, z) @ RY(yaw) @ RX(lean); wd = lambda: (*[.5 * r.uniform(.7, .95)] * 3, .5)
    for s_ in (-1, 1): B.box(c, 's_l4_log', (.055, h, .075), M @ T(s_ * w / 2, h / 2, 0), .006, wd(), .6)
    y = .28
    while y < h - .1: B.box(c, 's_l4_log', (w + .10, .045, .06), M @ T(0, y, .05) @ RZ(r.gauss(0, 1.5)), .006, wd(), .6); y += .30

# ───────────── 樹
def forest():
    rr = random.Random(9); K = [k for k, _ in TR.VAR]; idx = lambda n: rr.choice([i for i, k in enumerate(K) if k == n]); out = []; pts = []
    def ok(x, z, d): return all((x - a) ** 2 + (z - b) ** 2 > max(d, e) ** 2 for a, b, e in pts)
    def add(kind, x, z, s, tilt=0, dr=0, dy=0): i = idx(kind); out.append([i, round(x, 3), round(h1(x, z) + dy, 3), round(z, 3), round(s, 3), round(rr.uniform(0, 360), 1), round(tilt, 1), round(dr, 1)]); return len(out) - 1
    def solid(i, k):
        v, x, y, z, s = out[i][:5]; rad = TR.KIND[k][1] * s * .85; B.collide((x, y + 1.5, z), (rad, 1.6, rad), 'wood', f'tree:{i}')
    pick = lambda: rr.choices(('pole', 'mid', 'fork', 'thin', 'old', 'snag'), (.36, .24, .11, .17, .05, .07))[0]
    for _ in range(9000):
        x, z = rr.uniform(-39.2, 39.2), rr.uniform(-39.2, 39.2); w = float(walkd(np.array([x]), np.array([z]))[0]); td = float(tren(np.array([x]), np.array([z]))[0][0]); b = float(boxd(np.array([x]), np.array([z]), 17, 25, -3, 6)[0])
        if td < 2.0 or b < 1.0: continue
        if w > .75:
            sp = 1.75 if w < 5 else 2.35 if w < 12 else 3.2
            if not ok(x, z, sp): continue
            k = pick(); s = rr.uniform(.78, 1.22); i = add(k, x, z, s, *( (rr.uniform(4, 15), rr.uniform(0, 360)) if rr.random() < .16 else (rr.uniform(0, 3), rr.uniform(0, 360)))); pts.append((x, z, sp))
            if -23.3 < x < -21.7 and 3.4 < z < 5.6: out.pop()   # 擋住戰車登場的那一棵不種
            else: solid(i, k)
        elif w < -.6 and z < 2:   # 空地裡零星幾棵，會被砲打倒
            dt = float(polyd(np.array([x]), np.array([z]), TRKC)[0][0])
            if dt < 2.9 or any(math.hypot(x - c[0], z - c[1]) < c[2] * .95 for c in CRATER) or not ok(x, z, 4.6) or (z > -7.5 and abs(x + 3) < 1.6): continue
            k = rr.choices(('pole', 'mid', 'thin', 'snag', 'fork'), (.34, .22, .16, .20, .08))[0]; i = add(k, x, z, rr.uniform(.8, 1.1), rr.uniform(0, 7), rr.uniform(0, 360)); pts.append((x, z, 4.6)); solid(i, k)
    big = len(out)
    # 倒木：當掩體
    for x, z, a, L, k in ((-13.2, -8.6, 24, 5.4, 'mid'), (5.4, -15.8, -16, 5.0, 'pole'), (12.6, -17.6, 70, 5.0, 'mid'), (-6.2, -18.6, -48, 5.2, 'fork'), (-1.0, -34.0, 8, 5.0, 'mid'), (20.8, -13.0, -62, 4.8, 'pole'), (-19.4, -26.0, 82, 5.0, 'mid'), (-26.6, 15.2, 140, 4.6, 'pole')):
        rad = TR.KIND[k][1]; i = add(k, x, z, 1.0, 88.5, a, dy=rad * .9); d = (math.sin(math.radians(a)), math.cos(math.radians(a))); c = (x + d[0] * L * .5, z + d[1] * L * .5); y = h1(*c); q = RY(a).to_quaternion(); B.collide((c[0], max(y, out[i][2] - rad) + rad * .7, c[1]), (rad * .85, rad * .95, L * .52), 'wood', 'prop', (q.x, q.y, q.z, q.w))
    # 灌木與枯草
    nb = ng = 0
    for _ in range(9000):
        if nb >= 230: break
        x, z = rr.uniform(-38, 38), rr.uniform(-38, 38); w = float(walkd(np.array([x]), np.array([z]))[0]); td = float(tren(np.array([x]), np.array([z]))[0][0]); b = float(boxd(np.array([x]), np.array([z]), 17, 25, -3.4, 6)[0]); dt = float(polyd(np.array([x]), np.array([z]), TRKC)[0][0])
        if td < 1.8 or b < .4 or w > 12 or dt < 2.4 or (w < 0 and rr.random() < .82) or polyd(np.array([x]), np.array([z]), LANE)[0][0] < 1.9: continue
        add('bush', x, z, rr.uniform(.6, 1.25)); nb += 1
    for _ in range(30000):
        if ng >= 900: break
        x, z = rr.uniform(-37, 37), rr.uniform(-37, 37); w = float(walkd(np.array([x]), np.array([z]))[0]); td = float(tren(np.array([x]), np.array([z]))[0][0]); b = float(boxd(np.array([x]), np.array([z]), 17, 25, -3.2, 6)[0]); dt = float(polyd(np.array([x]), np.array([z]), TRKC)[0][0])
        if td < 1.66 or b < .15 or w > 8 or dt < 1.9 or polyd(np.array([x]), np.array([z]), LANE)[0][0] < 1.1 or math.sin(x * .9 + 1) * math.sin(z * .8 + 2) + rr.uniform(-.9, .9) < .05 or any(math.hypot(x - c[0], z - c[1]) < c[2] * 1.02 for c in CRATER): continue
        for _ in range(rr.randint(1, 3)): xx, zz = x + rr.gauss(0, .25), z + rr.gauss(0, .25); add('grass', xx, zz, rr.uniform(.6, 1.35)); ng += 1
    # 烘焙只放樹幹
    V = []; F = []
    for t in out[:big]:
        ax = HEAD[t[0]]['axis']; M = T(t[1], t[2], t[3]) @ (Matrix.Rotation(math.radians(t[6]), 4, (math.cos(math.radians(t[7])), 0, -math.sin(math.radians(t[7])))) if t[6] else Matrix.Identity(4)) @ RY(t[5]) @ Matrix.Scale(t[4], 4)
        for a, b in zip(ax[:-1], ax[1:]):
            i = len(V)
            for p in (a, b): c = M @ Vector(p[:3]); V += [(c.x + p[3] * math.cos(q) * .9, c.y, c.z + p[3] * math.sin(q) * .9) for q in (0, 1.57, 3.14, 4.71)]
            F += [(i + q, i + (q + 1) % 4, i + 4 + (q + 1) % 4, i + 4 + q) for q in range(4)]
    D.occl = getattr(D, 'occl', []) + [(V, F)]; print('trees', big, 'bush', nb, 'grass', ng); return out

# ───────────── 擺設
def dress():
    P = lambda n, x, z, yaw=0, dy=0, cell=None, **k: D.prop((cell or tile(x, z)), n, x, z, yaw, h1(x, z) + dy, **k)
    grey = (.62, .62, .60, 1)
    # 凹道：樹根、石頭、枯幹、樹樁
    P('rock1', -32.6, 29.8, 40, -.25, col=grey); P('rock2', -31.4, 22.2, 110, -.2, col=grey); P('deadtrunk2', -27.6, 22.9, 28, -.1, col=grey); P('stump', -22.0, 20.4, 0, -.05, col=grey); P('roots', -26.6, 14.2, 70, -.44, col=(.19, .165, .14, 1), hit=False); P('stump2', -21.2, 14.6, 90, -.04, col=grey); P('branch', -25.0, 19.2, 30, .02, hit=False, col=grey); P('branch', -22.9, 12.6, 200, .02, hit=False, col=grey); P('hedgehog', -22.0, 11.5, 20, -.05, col=(.55, .5, .46, 1)); P('jerrycan', -24.8, 16.2, 40, 0, tilt=('X', 80), hit=False)
    # 壕溝內：彈藥、木箱、梯子
    for x, z, yaw, n in ((-13.6, 5.55, 84, 'oldcrate'), (-9.4, 4.52, 95, 'ammobox'), (-9.1, 4.48, 70, 'ammobox'), (-5.2, 3.10, 88, 'crate'), (-.6, 1.98, 92, 'oldcrate'), (6.25, 5.60, 3, 'crate'), (14.9, 3.05, 95, 'oldcrate'), (15.5, 3.1, 60, 'ammobox')): P(n, x, z, yaw, col=grey if n != 'crate' else (.7, .68, .62, 1))
    ladder(-10.2, 5.62, 0, 2.5); ladder(6.0, 4.44, 180, 1.9)
    for x0, x1, zc in ((3.42, 5.38, 5.0), (6.92, 8.60, 5.0), (11.82, 13.78, 2.5)): firestep(x0, x1, zc, FL)
    # 溝沿沙包：淺壕溝北側當射擊位置
    for p, n in (([(3.5, 3.74), (5.3, 3.74)], 2), ([(7.0, 3.74), (8.8, 3.74)], 2), ([(11.9, 1.24), (13.7, 1.24)], 2), ([(-1.75, 1.22), (.1, 1.22)], 2), ([(-6.0, 1.22), (-4.3, 1.22)], 2), ([(20.35, -3.45), (21.45, -3.45)], 3), ([(23.75, -3.45), (24.9, -3.5)], 3), ([(16.7, -3.5), (17.95, -3.45)], 3),
                 ([(-5.0, -8.3), (-3.6, -8.9), (-1.9, -8.7)], 3), ([(24.9, -8.6), (26.6, -9.4), (28.2, -9.0)], 3), ([(-14.6, -13.4), (-13.2, -13.0)], 3), ([(10.6, -20.4), (12.0, -20.9)], 3), ([(-9.6, -27.0), (-8.0, -27.4)], 3)): bags(p, n)
    # 空地：殘骸、拒馬、木堆、大石、樹樁
    wreck(-8.8, -8.4, 14, 26, -7); P('logpile', 11.0, -9.8, 12, -.06, col=(.62, .60, .56, 1)); P('deadtrunk2', -15.6, -31.6, 65, -.12, col=grey); P('deadtrunk2', 18.6, -31.2, -28, -.1, col=grey)
    for x, z, a in ((.2, -8.4, 10), (5.6, -9.4, 60), (15.6, -9.6, 100), (19.4, -10.4, 150), (-12.8, -11.8, 35), (-18.8, -16.2, 80), (24.0, -15.4, 20), (9.6, -33.2, 45)): P('hedgehog', x, z, a, -.06, col=(.50, .45, .41, 1))
    for n, x, z, a, dy in (('rock2', -19.6, -21.8, 60, -.2), ('rock1', 23.2, -24.6, 10, -.2), ('rock1', 1.0, -16.4, 80, -.35), ('rock2', 8.4, -21.8, 20, -.35), ('stump', -4.6, -22.6, 0, -.05), ('stump2', 13.6, -22.8, 40, -.04), ('stump', 7.6, -17.4, 90, -.05), ('stump2', -14.2, -16.9, 10, -.04), ('stump', 17.4, -24.6, 200, -.05), ('roots', -20.6, -29.6, 200, -.3)): P(n, x, z, a, dy, col=(.19, .165, .14, 1) if n == 'roots' else grey, hit=n != 'roots')
    P('oldcrate', -5.6, -6.9, 30, col=grey); P('crate', 23.6, -5.6, 12, -.03, col=(.7, .68, .62, 1)); P('barrel', 22.4, -5.0, 0, -.03, col=(.5, .5, .48, 1)); P('barrel', 21.4, -5.6, 0, -.02, tilt=('X', 90), col=(.5, .46, .42, 1))
    for x, z, a in ((-12.4, -6.6, 10), (4.6, -11.0, 70), (14.0, -11.9, 130), (-2.6, -16.8, 50), (19.0, -16.8, 95), (10.2, -27.6, 20), (-7.4, -25.8, 160)): P('branch', x, z, a, .02, hit=False, col=grey)
    # 碉堡內
    Q = lambda n, x, z, yaw, dy=0, **k: D.prop('bunker', n, x, z, yaw, dy, **k)
    Q('rpgbox', 21.0, 4.55, 90); Q('rpgbox', 21.05, 4.5, 84, .41, sc=(.96, .96, .96)); Q('oldcrate', 23.7, 4.7, 10, col=grey); Q('crate', 18.4, 4.6, 88, col=(.7, .68, .62, 1)); Q('ammobox', 18.3, 4.5, 30, .62); Q('ammobox', 18.8, 4.75, 100, .62); Q('steeltable', 23.95, 2.35, 90, col=(.55, .55, .52, 1)); Q('ammobox', 23.95, 2.85, 110, .78); Q('jerrycan', 23.95, 3.6, 80); Q('schoolchair', 23.1, 2.3, 100, col=(.6, .6, .6, 1)); bags([(20.35, -2.15), (21.45, -2.15)], 5, base=FL)
    # 起點：運煤坑道的水泥出口
    a = math.degrees(math.atan2(1, .5)); M = T(-36.9, 0, 28.3) @ RY(27)
    def C(x, y, z, sx, sy, sz, hit=True, col=.5): m = M @ T(x, y, z); B.box(tile(-36.9, 28.3), 's_l4_conc', (sx, sy, sz), m, .03, (col, col, col, .5), .5, uvs=.5); q = m.to_quaternion(); hit and B.collide(m.translation, (sx / 2, sy / 2, sz / 2), 'concrete', 'shell', (q.x, q.y, q.z, q.w))
    C(0, 1.1, -1.55, 1.2, 3.4, .5); C(0, 1.1, 1.55, 1.2, 3.4, .5); C(0, 2.75, 0, 1.6, .6, 3.9); C(-2.2, 1.1, -1.55, 3.4, 3.4, .5); C(-2.2, 1.1, 1.55, 3.4, 3.4, .5); C(-2.2, 2.75, 0, 3.4, .5, 3.6); C(-3.9, 1.1, 0, .3, 3.4, 3.6, col=.02)
    # 大彈坑的水面
    cx, cz, R_, _ = CRATER[0]; b = B.bucket(tile(cx, cz), 'water'); ch = B.chart(8, 8, .2); n = 10
    dep = lambda x, z: max(0, min(1, (POND - g1(x, z)) * 2.4 + .02)); q = lambda i, j: (cx - 3.6 + 7.2 * i / n, cz - 3.6 + 7.2 * j / n)
    for i in range(n):
        for j in range(n):
            c = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]; e = [dep(*p) for p in c]
            if max(e) > 0: B.face(b, [(p[0], POND, p[1]) for p in c], (0, 1, 0), [(v, 0, 0, 1) for v in e], c, ch, [(4 + .8 * (p[0] - cx), 4 + .8 * (p[1] - cz)) for p in c])

# ───────────── 組裝與輸出
HEAD = json.load(open(TR.O + 'dead.json')); ground(); trenches(); beams(); planks(); bunker(); frame_doors(); dress(); TREES = forest(); print('built', round(time.time() - t0, 1), 's', 'charts', len(B.charts), 'col', len(B.col))
A.rooms['out'] = dict(x0=-39.0, x1=39.0, z0=-39.0, z1=39.0, y=0, H=40, low=(.2, .2, .2), up=(.2, .2, .2), zone='outdoor', floor='ground', wall='none', ceil=False, hf=True, minY=-2.2, env=[-1.0, 2.2, -9.5])
# 底盤：把地形底下封成暗箱，天光才不會從地底漏進壕溝
e = W0; edge = []
for k in range(4):
    for i in range(80): s = -W0 + i; edge.append(((s, -W0), (W0, s), (-s, W0), (-W0, -s))[k])
V = [(x, g1(x, z), z) for x, z in edge] + [(x, -4.0, z) for x, z in edge]; n = len(edge); F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))]; D.occl.append((V, F))
st = .25; m = int(2 * W0 / st) + 1; gx = np.linspace(-W0, W0, m); X, Z = np.meshgrid(gx, gx); Y = H(X, Z) + 3.4 * sm(1.25, 1.7, np.minimum(walkd(X, Z), boxd(X, Z, 17.2, 24.8, -2.8, 5.8, 0))); lo, hi = float(Y.min()), float(Y.max()); out = f'{TR.R}/public/assets/levels/l4'; os.makedirs(out, exist_ok=True); open(out + '/terrain.bin', 'wb').write(gzip.compress(np.round((Y - lo) / (hi - lo) * 65535).astype(np.uint16).tobytes(), 6))
SK, g_ = .25, .40; lamps = [dict(type='point', p=(21.0, .40, 3.3), power=38, color=(1, .72, .46), r=.03)]   # 天光以 .25 烘焙，光照貼圖的對數範圍才夠放燈泡
meta = dict(sun=dict(dir=(.3, -.9, -.3), color=(1, 1, 1), strength=0, angle=5), sky=dict(color=(.95, 1.0, 1.03), strength=SK, dome=dict(far='l4_far', tree=(.0032, .0033, .0033))), lamps=lamps, gain=g_, open=True, propK=dict(p_deadtrunk2=.5, p_rock2=.8), fog=dict(col=(.0144, .0148, .0150), k=.052, near=10, up=(.60, .42, .62, .30), box=[BK['x0'] - .5, FL - .3, BK['z0'] - .5, BK['x1'] + .5, FL + 2.8, BK['z1'] + .5]), look=dict(tintLo=(.98, 1.0, 1.01), tintHi=(1.03, 1.0, .965), sat=.88), emi=dict(emi_l4bulb=dict(base=[10, 6.9, 4.0])), terrain=dict(x0=-W0, z0=-W0, step=st, nx=m, nz=m, lo=lo, hi=hi), trees=TREES, track=[[round(float(a), 2), round(float(b), 2)] for a, b in TRK], pond=[*CRATER[0][:3], POND], wreck=WRECK, matSurf={'s_l4_log': 'wood', 's_l4_conc': 'concrete', 's_l4_sack': 'cloth'}, scan={'s_l4_log': [1.35, 1.0], 's_l4_conc': [1.0, 1.0], 's_l4_sack': [1.2, 1.0]},
    albedo={'ground': (.105, .088, .070), 's_l4_log': (.20, .155, .10), 's_l4_conc': (.19, .165, .145), 'water': (.02, .02, .02), 's_l4_sack': (.16, .13, .09)}, sight=30, nav=(-35.5, 27.5), probe=dict(step=1.25, ys=(-1.5, -.6, .5, 1.7, 4.0)))
D.export('l4', meta, 1024 if DRAFT else 2048, 40 if DRAFT else 64, loose=('water',)); print('TOTAL', round(time.time() - t0, 1), 's')
