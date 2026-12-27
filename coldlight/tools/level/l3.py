# -*- coding: utf-8 -*-
"""第三關「鍋爐地下室」。執行：blender -b --factory-startup -P tools/level/l3.py（後面加 -- draft 只出 1024 試看版）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time, json, random
import numpy as np
from mathutils import Matrix, Vector
from lib import Builder; from arch import Arch, WHITE; from dress import Dress
t0 = time.time(); DRAFT = 'draft' in sys.argv; bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(33); A = Arch(B); D = Dress(A); r = B.rng; pi = math.pi
T = lambda x, y, z: Matrix.Translation((x, y, z)); RX = lambda a: Matrix.Rotation(math.radians(a), 4, 'X'); RY = lambda a: Matrix.Rotation(math.radians(a), 4, 'Y'); RZ = lambda a: Matrix.Rotation(math.radians(a), 4, 'Z')
RED = (.50, .50, .47, 1); MOSS, SLATE, CLAY = (.112, .140, .126), (.106, .130, .138), (.128, .134, .116)
UP, HALLUP = (.215, .242, .232), (.165, .182, .168); lamps = []

# ───────────── 房間：A0 上層平台 A 樓梯 P1/P2 管廊 N 壁龕 F 積水室 R 太平間 RC 冷藏室 B/BW/BE 鍋爐房 K 控制平台 E1~E3 出兵口 T 坑道 O 室外
bs = dict(zone='basement', up=UP)
A.room('A0', 2.6, 5.0, 16.2, 18.6, MOSS, y=2.4, H=2.6, **bs); A.room('A', -2.4, 2.6, 16.2, 18.6, MOSS, H=5.0, **bs)
A.room('P1', -16.6, -2.6, 16.2, 18.6, MOSS, H=2.8, clm=.7, **bs); A.room('P2', -16.6, -14.2, 9.6, 16.2, MOSS, H=2.8, clm=.7, **bs); A.room('N', -10.4, -7.6, 18.8, 20.8, SLATE, H=2.5, clm=.6, **bs)
A.room('F', -20.4, -10.4, .6, 9.4, SLATE, H=3.2, clm=.6, **bs)
A.room('R', -18.4, -10.4, -5.4, .4, (.125, .150, .148), H=3.0, wall='walltile', floor='floor_tile', clm=.6, zone='corridor', up=(.262, .290, .290)); A.room('RC', -15.7, -13.1, -7.8, -5.6, (.13, .155, .16), H=2.4, wall='walltile', floor='floor_tile', clm=.5, zone='corridor', up=(.26, .29, .295))
hall = dict(zone='hall', up=HALLUP, clm=.42)
A.room('B', -10.2, 10.2, -3.4, 5.0, CLAY, H=6.5, **hall); A.room('BW', -10.2, -4.6, -9.0, -3.4, CLAY, H=6.5, **hall); A.room('BE', 4.6, 10.2, -9.0, -3.4, CLAY, H=6.5, **hall); A.room('K', -4.6, 4.6, -9.0, -3.4, CLAY, H=4.9, y=1.6, **hall)
for n, x0, x1, z0, z1 in (('E1', -9.4, -5.8, -12.2, -9.4), ('E3', 5.8, 9.4, -12.2, -9.4), ('E2', -1.7, 1.7, 5.4, 8.4)): A.room(n, x0, x1, z0, z1, CLAY, H=2.7, clm=.4, **bs)
A.room('T', 10.6, 22.0, -3.1, 0, (.15, .15, .14), H=3.0, clm=.6, **bs); A.room('O', 22.4, 27.2, -6.15, 3.05, (.2, .2, .19), H=7, zone='outdoor', ceil=False, up=(.27, .28, .27))
A.rooms['B']['env'] = [0, 2.0, -1.6]; A.rooms['F']['env'] = [-15.6, 1.5, 4.6]; A.rooms['K']['env'] = [.8, 3.3, -5.0]

bl = lambda x, y, z, rr, a: A.blob(x, y, z, rr, min(a, .50) if y > 2.6 else a)
for x, y, z, rr, a in ((-6.0, .5, 18.6, 1.1, 1.5), (-12.6, .4, 16.2, .9, 1.4), (-16.6, 1.6, 12.4, .8, 1.5), (-14.2, .4, 11.0, 1.0, 1.3), (-2.4, 3.6, 17.0, 1.2, 1.2), (2.0, 4.3, 18.6, 1.3, 1.3), (-20.4, .5, 8.6, 1.4, 1.4), (-18.0, .5, .6, 1.2, 1.4), (-10.4, 1.2, 7.2, 1.7, 1.5), (-16.6, 2.6, 9.4, .9, 1), (-18.4, .5, -4.2, 1.1, 1.3), (-10.4, .4, -4.6, .9, 1.2),
    (-10.2, 1.0, 3.6, 2.0, 1.6), (-10.2, 4.6, -6.5, 2.4, 1.4), (-9.0, .6, 5.0, 1.4, 1.4), (8.9, .9, 5.0, 1.8, 1.6), (10.2, 3.9, 3.4, 2.2, 1.5), (10.2, .6, -7.6, 1.6, 1.5), (5.0, 4.9, -9.0, 2.0, 1.4), (-3.4, 3.0, -9.0, 1.4, 1.3), (3.0, 5.8, -9.0, 1.6, 1.3), (-1.9, 3.0, 5.0, 1.3, 1.4), (2.9, 4.8, 5.0, 2.2, 1.4), (-7.0, 5.4, 5.0, 1.8, 1.2), (-9.6, .3, -9.0, .9, 1.4),
    (13.5, .6, -3.1, 1.6, 1.7), (17.6, 1.2, 0, 2.0, 1.7), (20.6, .8, -3.1, 1.8, 1.7), (12.0, 2.6, 0, 1.5, 1.5)): bl(x, y, z, rr, a)
for n, q in A.rooms.items():
    if n == 'O': continue
    for _ in range(int((q['x1'] - q['x0'] + q['z1'] - q['z0']) / 2.6)):
        e = r.random(); x, z = (r.uniform(q['x0'], q['x1']), r.choice((q['z0'], q['z1']))) if r.random() < .6 else (r.choice((q['x0'], q['x1'])), r.uniform(q['z0'], q['z1'])); bl(x, q['y'] + (r.uniform(0, .5) if e < .55 else r.uniform(max(2.2, q['H'] - 1.4), q['H'])), z, r.uniform(.4, 1.0), r.uniform(.6, 1.05))

# ───────────── 牆
door = lambda u, w=1.2, h=2.15: dict(kind='hole', u=u, w=w, h=h); hi = dict(H=6.5, upper=(3.2, .5), base=.26); W = A.wall; lo_ = dict(base=.22)
W('x', 16.0, -14.2, -2.5, None, 'P1', th=.4, H=2.8, **lo_); W('x', 18.7, -16.6, -2.5, 'P1', 'N', [door(-9, 2.2, 2.2)], H=2.8, **lo_); W('z', -16.8, 16.2, 18.8, None, 'P1', th=.4, H=2.8, **lo_)
W('x', 20.9, -10.4, -7.6, 'N', None, H=2.5, **lo_); W('z', -10.5, 18.7, 20.9, None, 'N', H=2.5, **lo_); W('z', -7.5, 18.7, 20.9, 'N', None, H=2.5, **lo_)
W('z', -2.5, 16.2, 18.6, 'P1', 'A', [door(17.4, 1.7, 2.35)], H=5.0, **lo_)
for z, n, p in ((16.0, None, 1), (18.8, 1, None)): W('x', z, -2.5, 2.6, 'A' if n else None, 'A' if p else None, th=.4, H=5.0, **lo_); W('x', z, 2.6, 5.0, 'A0' if n else None, 'A0' if p else None, th=.4, H=2.6, y0=2.4, **lo_)
W('z', 5.2, 16.0, 18.8, 'A0', None, th=.4, H=2.6, y0=2.4, **lo_); A.portal('A', 'A0', 'z', 2.6, 17.4, 2.4, 2.6, 2.4)
W('z', -16.8, 9.5, 16.2, None, 'P2', th=.4, H=2.8, **lo_); W('z', -14.0, 9.5, 16.2, 'P2', None, th=.4, H=2.8, **lo_); A.portal('P2', 'P1', 'x', 16.2, -15.4, 2.4, 2.8)
W('x', 9.5, -20.6, -10.3, 'F', 'P2', [door(-15.4)], H=3.2, **lo_); W('z', -20.6, .4, 9.6, None, 'F', [dict(kind='hole', u=u, w=1.3, h=.5, sill=2.35) for u in (3.4, 7.2)], th=.4, H=3.2, **lo_)
W('x', .5, -20.6, -10.3, 'R', 'F', [door(-12.1)], H=3.2, base=.2); W('z', -10.3, .5, 9.6, 'F', 'B', H=6.5, upper=(3.2, .5), base=.26)
W('z', -10.3, -3.4, .5, 'R', 'B', [door(-1.5, 1.4, 2.25)], **hi); W('z', -10.3, -9.2, -3.4, 'R', 'BW', **hi)
W('x', -5.5, -18.6, -10.3, 'RC', 'R', [door(-14.4, 1.3, 2.05)], H=3.0, base=.16); W('z', -18.6, -5.6, .4, None, 'R', th=.4, H=3.0, base=.16)
W('x', -8.0, -15.9, -12.9, None, 'RC', th=.4, H=2.4); W('z', -15.8, -7.8, -5.6, None, 'RC', H=2.4); W('z', -13.0, -7.8, -5.6, 'RC', None, H=2.4)
W('x', 5.2, -10.4, 10.4, 'B', 'E2', [door(0, 1.6, 2.3)], th=.4, **hi); W('z', 10.4, -3.4, 5.2, 'B', 'T', [door(-1.55, 3.0, 2.85)], th=.4, **hi); W('z', 10.4, -9.2, -3.4, 'BE', None, th=.4, **hi)
W('x', -9.2, -10.4, -4.6, 'E1', 'BW', [door(-7.6, 1.3, 2.2)], th=.4, **hi); W('x', -9.2, 4.6, 10.4, 'E3', 'BE', [door(7.6, 1.3, 2.2)], th=.4, **hi)
W('x', -9.2, -4.6, 4.6, None, 'K', [dict(kind='hole', u=0, w=2.0, h=2.0, sill=2.35)], th=.4, H=4.9, y0=1.6, upper=(4.6, .6), base=.26)
W('x', -3.4, -4.6, 4.6, None, 'B', H=1.6, th=.12, base=.24); W('z', -4.6, -9.0, -3.4, 'BW', None, H=1.6, th=.12, base=.26); W('z', 4.6, -9.0, -3.4, None, 'BE', H=1.6, th=.12, base=.26)
A.portal('K', 'B', 'x', -3.4, 0, 9.2, 4.9, 1.6); A.portal('BW', 'K', 'z', -4.6, -6.2, 5.6, 4.9, 1.6); A.portal('K', 'BE', 'z', 4.6, -6.2, 5.6, 4.9, 1.6); A.portal('BW', 'B', 'x', -3.4, -7.4, 5.6, 6.5); A.portal('BE', 'B', 'x', -3.4, 7.4, 5.6, 6.5)
lite = dict(H=2.7, upper=(0, .45), base=.5)
for n, x0, x1 in (('E1', -9.4, -5.8), ('E3', 5.8, 9.4)): W('x', -12.4, x0 - .2, x1 + .2, None, n, th=.4, **lite); W('z', x0 - .1, -12.2, -9.4, None, n, **lite); W('z', x1 + .1, -12.2, -9.4, n, None, **lite)
W('x', 8.6, -1.9, 1.9, 'E2', None, th=.4, **lite); W('z', -1.8, 5.4, 8.4, None, 'E2', **lite); W('z', 1.8, 5.4, 8.4, 'E2', None, **lite)
W('x', -3.3, 10.4, 22.4, None, 'T', th=.4, H=3.0, base=.8); W('x', .2, 10.4, 22.4, 'T', None, th=.4, H=3.0, base=.8); W('z', 22.2, -8.7, 5.7, 'T', 'O', [door(-1.55, 2.7, 2.6)], th=.4, H=4.4, base=.6)
for d in A.doors:   # 關著的門後面不必畫
    g = {('B', 'T'): 'blast', ('E1', 'BW'): 'g1', ('B', 'E2'): 'g2', ('E3', 'BE'): 'g3', ('RC', 'R'): 'cold'}.get((d['a'], d['b']))
    if g: d['gate'] = g

# ───────────── 樓梯、欄杆
CONC = (.225, .222, .208, .55); IRON = (.13, .145, .135, .7)
A.stairs('A', 'x', -1.6, 2.6, 16.2, 18.6, 0, 2.4, col=CONC); A.stairs('BW', 'x', -7.6, -4.6, -5.6, -4.0, 0, 1.6, col=CONC); A.stairs('BE', 'x', 4.6, 7.6, -5.6, -4.0, 1.6, 0, col=CONC)
A.rail('A', [(-1.6, .02, 18.52), (2.6, 2.42, 18.52)], col=IRON, broken=.04, low=.27)
A.rail('K', [(-4.52, 1.6, -3.46), (4.52, 1.6, -3.46)], col=IRON, broken=.05)
for s in (-1, 1): A.rail('K', [(s * 4.53, 1.6, -8.95), (s * 4.53, 1.6, -5.66)], col=IRON, broken=.05); A.rail('K', [(s * 4.53, 1.6, -3.94), (s * 4.53, 1.6, -3.46)], col=IRON); c = 'BW' if s < 0 else 'BE'; A.rail(c, [(s * 4.62, 1.6, -4.04), (s * 7.6, 0, -4.04)], col=IRON, broken=.05, low=.27); A.rail(c, [(s * 4.62, 1.6, -5.56), (s * 7.6, 0, -5.56)], col=IRON, broken=.05, low=.27)

for s in (-1, 1): B.box('K', 'metalpaint', (.12, 1.62, .12), T(s * 4.62, .80, -3.38), .006, IRON, .5)
B.box('K', 'concrete', (9.36, .13, .20), T(0, 1.536, -3.38), .012, CONC, .8)
for s in (-1, 1):
    for z0, z1 in ((-9.0, -5.62), (-3.98, -3.36)): B.box('K', 'concrete', (.20, .13, z1 - z0), T(s * 4.62, 1.536, (z0 + z1) / 2), .012, CONC, .7)
# ───────────── 造型工具
def bend(pts, R=.22, k=4):
    """折線的每個轉角換成圓弧取樣點。"""
    P = [Vector(p) for p in pts]; o = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, v = (a - b), (c - b); q = min(R, u.length * .49, v.length * .49); s, e = b + u.normalized() * q, b + v.normalized() * q; o += [s.lerp(b, t).lerp(b.lerp(e, t), t) for t in (i / k for i in range(k + 1))]
    return o + [P[-1]]
def sweep(cell, mat, pts, rr, seg=10, col=IRON, lm=.42):
    """沿路徑掃出圓管（平行移動座標架，彎頭不扭）。"""
    P = [Vector(p) for p in pts]; n = len(P); tn = [(P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized() for i in range(n)]; t = tn[0].orthogonal().normalized(); fr = []; L = [0.]
    for i in range(n):
        if i:
            ax = tn[i - 1].cross(tn[i]); L.append(L[-1] + (P[i] - P[i - 1]).length)
            if ax.length > 1e-6: t = Matrix.Rotation(tn[i - 1].angle(tn[i]), 3, ax.normalized()) @ t
        t = (t - tn[i] * t.dot(tn[i])).normalized(); fr.append((t.copy(), tn[i].cross(t)))
    bk = B.bucket(cell, mat); k = B.chart(L[-1], 2 * pi * rr, lm); o = r.random(); ring = [(math.cos(j / seg * 2 * pi), math.sin(j / seg * 2 * pi)) for j in range(seg + 1)]
    for i in range(n - 1):
        for j in range(seg):
            q, ns, uv, st = [], [], [], []
            for a, b in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)): m = fr[a][0] * ring[b][0] + fr[a][1] * ring[b][1]; q.append(P[a] + m * rr); ns.append(m); uv.append((L[a], o + b / seg * 2 * pi * rr)); st.append((L[a], b / seg * 2 * pi * rr))
            B.face(bk, q, ns[0] + ns[2], col, uv, k, st, ns)
def lathe(cell, mat, M, prof, seg=16, col=IRON, lm=.5, smooth=False, flip=False, arc=1.0):
    """旋轉體：prof=[(半徑, 高)…] 繞 M 的 Y 軸。"""
    m3 = M.to_3x3(); L = [0.]
    for a, b in zip(prof, prof[1:]): L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    mr = max(p[0] for p in prof); k = B.chart(2 * pi * mr * arc, max(L[-1], .01), lm); bk = B.bucket(cell, mat); sg = -1 if flip else 1
    fn = [Vector((b[1] - a[1], a[0] - b[0])).normalized() * sg if (b[0] - a[0], b[1] - a[1]) != (0, 0) else Vector((1, 0)) for a, b in zip(prof, prof[1:])]
    for i in range(len(prof) - 1):
        n0 = ((fn[i - 1] + fn[i]).normalized() if i else fn[i]) if smooth else fn[i]; n1 = ((fn[i + 1] + fn[i]).normalized() if i < len(fn) - 1 else fn[i]) if smooth else fn[i]
        for j in range(seg):
            q, ns, uv, st = [], [], [], []
            for (rd, y), nn, jj, l in ((prof[i], n0, j, L[i]), (prof[i], n0, j + 1, L[i]), (prof[i + 1], n1, j + 1, L[i + 1]), (prof[i + 1], n1, j, L[i + 1])):
                a = jj / seg * 2 * pi * arc; c, s = math.cos(a), math.sin(a); q.append(M @ Vector((rd * c, y, rd * s))); ns.append(m3 @ Vector((nn.x * c, nn.y, nn.x * s))); uv.append((a * mr, l)); st.append((a * mr, l))
            if (q[0] - q[1]).length < 1e-6: q, ns, uv, st = q[1:], ns[1:], uv[1:], st[1:]
            elif (q[2] - q[3]).length < 1e-6: q, ns, uv, st = q[:3], ns[:3], uv[:3], st[:3]
            B.face(bk, q, sum(ns, Vector()), col, uv, k, st, ns)
    return k
def disc(cell, mat, M, R, seg=28, col=IRON, lm=.7):
    """圓面，法線是 M 的 +Z；回傳光照片，鉚釘借它的光。"""
    k = B.chart(2 * R, 2 * R, lm); bk = B.bucket(cell, mat); p = [(R * math.cos(i / seg * 2 * pi), R * math.sin(i / seg * 2 * pi)) for i in range(seg)]; o = r.random() * 3
    for i in range(1, seg - 1): t = (p[0], p[i], p[i + 1]); B.face(bk, [M @ Vector((a, b, 0)) for a, b in t], M.to_3x3() @ Vector((0, 0, 1)), col, [(a + o, b) for a, b in t], k, [(a + R, b + R) for a, b in t])
    return k
def rivet(cell, k, st, p, n, rr=.017, col=IRON):
    """鉚釘：小圓丘，光照直接借底板那一點。"""
    n = Vector(n).normalized(); t = n.orthogonal().normalized(); u = n.cross(t); p = Vector(p); bk = B.bucket(cell, 'metalpaint'); g = [(math.cos(i / 6 * 2 * pi), math.sin(i / 6 * 2 * pi)) for i in range(7)]; top = p + n * rr * .7
    for i in range(6): a, b = (p + (t * c + u * s) * rr for c, s in g[i:i + 2]); na, nb = ((t * c + u * s) * .8 + n * .5 for c, s in g[i:i + 2]); B.face(bk, [a, b, top], na + nb + n, col, [(0, 0), (.02, 0), (.01, .02)], k, [st] * 3, [na.normalized(), nb.normalized(), n])
def pipe(cell, pts, rr, col=(.20, .215, .195, .6), R=None, seg=None, lm=.4, joint=2.4, hang=None, clamp=None):
    """管線：彎頭、每隔一段的法蘭；hang=天花高度就加吊桿，clamp=(軸, 牆面座標) 就加牆上支架。"""
    seg = seg or (8 if rr < .035 else 10 if rr < .09 else 14); P = bend(pts, R or max(rr * 2.6, .08)); sweep(cell, 'metalpaint', P, rr, seg, col, lm); Q = [Vector(p) for p in pts]
    if rr < .03: return
    for a, b in zip(Q, Q[1:]):
        d = b - a; L = d.length; n = max(1, round(L / joint))
        if L < rr * 6.6: continue
        u = d.normalized(); q = Matrix.Translation(a) @ u.to_track_quat('Y', 'X').to_matrix().to_4x4()
        for i in range(n + 1):
            s = min(max(L * i / n, rr * 3.2), L - rr * 3.2)
            if L < rr * 7 and i: break
            lathe(cell, 'metalpaint', q @ T(0, s - .022, 0), [(rr * .98, 0), (rr * 1.55, 0), (rr * 1.55, .044), (rr * .98, .044)], seg, (*[c * .8 for c in col[:3]], min(1, col[3] + .15)), .3)
            m = a + u * (s + (.35 if i < n else -.35))
            if hang and abs(u.y) < .5 and L > 1: B.cyl(cell, 'metalpaint', (m.x, m.y, m.z), (m.x, hang, m.z), .007, 5, (.12, .12, .11, .8), .2); lathe(cell, 'metalpaint', Matrix.Translation(m) @ u.to_track_quat('Y', 'X').to_matrix().to_4x4() @ T(0, -.02, 0), [(rr * 1.08, 0), (rr * 1.08, .04)], seg, (.12, .12, .11, .8), .25)
def hang_lamp(cell, x, z, y, power=170, col=(1, .90, .76), shade=(.10, .16, .14, .55), rr=.21, on='on'):
    """搪瓷罩吊燈：罩子會把光壓成一圈光池，天花保持黑。"""
    top = A.rooms[cell]['y'] + A.rooms[cell]['H']; B.cyl(cell, 'metalpaint', (x, y + .15, z), (x, top, z), .008, 5, (.05, .05, .05, .3), .2); M = T(x, y, z); pf = [(rr, 0), (rr * .97, .025), (rr * .5, .085), (.045, .115), (.04, .17), (0.001, .175)]
    lathe(cell, 'metalpaint', M, pf, 18, shade, .5, True); lathe(cell, 'metalpaint', M, [(a * .97, b - .004) for a, b in pf[:4]], 18, (.6, .6, .56, .25), .6, True, True); lathe(cell, 'emi_bulb', M @ T(0, -.005, 0), [(.001, -.03), (.026, -.018), (.034, .008), (.022, .045), (.014, .07)], 10, (1, 1, 1, 1), .2, True)
    g = {'group': on} if on else {}; lamps.append(dict(type='spot', p=[x, y - .05, z], power=power, color=list(col), r=.05, dir=[0, -1, 0.0001], angle=122, **g)); lamps.append(dict(type='point', p=[x, y - .05, z], power=power * .05, color=list(col), r=.04, **g))
def gauge(cell, x, y, z, yaw, R0=.115, v=.3):
    M = T(x, y, z) @ RY(yaw); lathe(cell, 'metal', M @ RX(90), [(.001, -.05), (R0, -.05), (R0, .012), (R0 * .88, .016), (R0 * .86, .004)], 20, (.20, .16, .08, .25), .5); disc(cell, 'woodpaint', M @ T(0, 0, .004), R0 * .87, 20, (.60, .57, .47, .12), 1.6)
    for i in range(9): a = math.radians(225 - i * 33.75); B.box(cell, 'metalpaint', (R0 * (.20 if i % 2 == 0 else .12), .006, .002), M @ T(math.cos(a) * R0 * .70, math.sin(a) * R0 * .70, .006) @ RZ(math.degrees(a)), .0005, (.02, .02, .02, .1), .6)
    a = 225 - v * 270; B.box(cell, 'metalpaint', (R0 * .72, .008, .002), M @ T(0, 0, .009) @ RZ(a) @ T(R0 * .26, 0, 0), .0005, (.55, .03, .02, .05), .6); lathe(cell, 'metal', M @ RX(90) @ T(0, .008, 0), [(R0 * .12, 0), (R0 * .10, .008), (.001, .010)], 8, (.1, .1, .1, .2), .4)
def bulkhead(cell, axis, at, u, y, sg, power=34, col=(1, .80, .56), mat='emi_bulb2', group='on'):
    """船用壁燈：玻璃罩＋十字護網。"""
    P = (lambda a, b, n: (a, b, at + n)) if axis == 'x' else (lambda a, b, n: (at + n, b, a)); M = T(*P(u, y, 0)) @ (RX(90 * sg) if axis == 'x' else RZ(-90 * sg))
    lathe(cell, 'metalpaint', M, [(.001, 0), (.115, 0), (.115, .035), (.09, .05)], 14, (.16, .17, .16, .6), .5); lathe(cell, mat, M, [(.085, .045), (.08, .085), (.055, .115), (.001, .125)], 12, (1, 1, 1, 1), .3, True)
    for a in (0, 90): sweep(cell, 'metalpaint', [M @ RY(a) @ Vector((.105 * math.cos(t), .045 + .095 * math.sin(t), 0)) for t in (i * pi / 6 for i in range(7))], .006, 5, (.12, .12, .11, .7), .2)
    lathe(cell, 'metalpaint', M @ T(0, .09, 0), [(.092, -.005), (.099, 0), (.092, .005)], 14, (.12, .12, .11, .7), .2); lamps.append(dict(type='point', p=[*P(u, y, sg * .2)], power=power, color=list(col), r=.06, **({'group': group} if group else {})))
def frame(cell, axis, at, u, w, h, th, y=0, col=(.15, .17, .155, .65), sides=(-1, 1)):
    """鋼門框：洞口四周的角鋼。"""
    P = (lambda a, b, n: (a, b, at + n)) if axis == 'x' else (lambda a, b, n: (at + n, b, a)); S = (lambda a, b, d: (a, b, d)) if axis == 'x' else (lambda a, b, d: (d, b, a))
    for s in (-1, 1): B.box(cell, 'metalpaint', S(.05, h - .05, th + .05), T(*P(u + s * (w / 2 - .022), y + (h - .05) / 2, 0)), .003, col, .6); [B.box(cell, 'metalpaint', S(.10, h, .014), T(*P(u + s * (w / 2 + .053), y + h / 2, n * (th / 2 + .009))), .002, col, .6) for n in sides]
    B.box(cell, 'metalpaint', S(w + .006, .05, th + .05), T(*P(u, y + h - .025, 0)), .003, col, .6)
    for n in sides: B.box(cell, 'metalpaint', S(w + .206, .10, .014), T(*P(u, y + h + .05, n * (th / 2 + .009))), .002, col, .6)
def steel_leaf(cell, x, y, z, yaw, w=1.1, h=2.08, col=(.13, .155, .14, .7), hit=True):
    """單扇鋼門板：鉸鍊在 (x,z)，yaw 是門板朝向（0 沿 +X）。cell 可以是「房間|門名」。"""
    M = T(x, y, z) @ RY(yaw); L = M @ T(w / 2, h / 2, 0); B.box(cell, 'metalpaint', (w, h, .045), L, .004, col, .8)
    for e in (-.36, 0, .36): B.box(cell, 'metalpaint', (w - .15, .05, .07), L @ T(0, e * h, 0), .005, col, .4)
    for e in (-1, 1): B.box(cell, 'metalpaint', (.05, h - .06, .07), L @ T(e * (w / 2 - .05), 0, 0), .005, col, .4)
    for n in (-1, 1): sweep(cell, 'metal', bend([L @ Vector((w / 2 - .14, -.12, n * .025)), L @ Vector((w / 2 - .14, -.12, n * .085)), L @ Vector((w / 2 - .14, .12, n * .085)), L @ Vector((w / 2 - .14, .12, n * .025))], .03, 3), .010, 6, (.10, .10, .09, .4), .3)
    if hit: c = L @ Vector((0, 0, 0)); q = L.to_quaternion(); B.collide(c, (w / 2, h / 2, .03), 'metal', 'gate:' + cell.split('|')[1] if '|' in cell else 'prop', (q.x, q.y, q.z, q.w))
def column(cell, x, z, s=.42, y=0, H=None, col=(*CLAY, .5)):
    H = H or A.rooms[cell]['H']; B.box(cell, 'wall', (s, H, s), T(x, y + H / 2, z), .02, col, .8); B.collide((x, y + H / 2, z), (s / 2, H / 2, s / 2), 'plaster', 'pillar')
def ibeam(cell, a, b, h=.3, w=.17, col=(.11, .115, .11, .75), lm=.35):
    """工字鋼：a、b 是兩端點（水平）。"""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length; M = Matrix.Translation((a + b) / 2) @ RY(math.degrees(math.atan2(-d.z, d.x)))
    B.box(cell, 'metalpaint', (L, h, .02), M, .003, col, lm)
    for s in (-1, 1): B.box(cell, 'metalpaint', (L, .022, w), M @ T(0, s * h / 2, 0), .003, col, lm)
def fuel(room, n, x, z, a=0, y=0): D.prop(f'{room}|{n}', 'barrel', x, z, a, y=y, col=RED, lm=1.25)

# ───────────── 地板、天花、碎料
_grid = B.grid; SOOT = {'B': .30, 'BW': .32, 'BE': .32, 'K': .32, 'R': .72, 'RC': .72, 'T': .35}
def grid(cell, mat, W_, us, vs, n, colf, *a, **k):   # 共用的天花寫死淺灰；地下室燻了幾十年煤煙，壓暗
    if mat == 'ceil': f0, q = colf, SOOT.get(cell, .55); colf = lambda p: (*[c * q for c in f0(p)[:3]], f0(p)[3])
    _grid(cell, mat, W_, us, vs, n, colf, *a, **k)
B.grid = grid
def flood(room, dens, papers, dry=()):
    """整間積水：頂點色 g 當濕度，只留幾塊露出來的水泥島；其餘交給現成的水面材質。"""
    Q = A.rooms[room]; ph = [r.random() * 6.3 for _ in range(4)]; slab0 = A.slab
    def slab(name, colf, step=.5):
        def f(p, R_):
            c = colf(p, R_); e = min(p[0] - Q['x0'], Q['x1'] - p[0], p[2] - Q['z0'], Q['z1'] - p[2]); w = .97 + .14 * math.sin(p[0] * .9 + ph[0]) * math.sin(p[2] * .8 + ph[1]) - .30 * math.exp(-e / .25)
            for x, z, q in dry: w -= .75 * math.exp(-((p[0] - x) ** 2 + (p[2] - z) ** 2) / q ** 2)
            return (c[0] * .55, max(0, min(1, w)), c[2], 1)
        slab0(name, f, step)
    A.slab = slab; D.scatter(room, dens, papers, 0); A.slab = slab0
def soot(room, dens, papers, pud, spots, base=0.):
    """煤灰：地板頂點 alpha 越低越黑（surfaces.js 的 floor）。沿著運煤路線、爐口前、煤堆邊最厚。"""
    slab0 = A.slab
    def slab(name, colf, step=.5):
        def f(p, R_): c = colf(p, R_); return (*c[:3], 1 - min(.95, max([a * math.exp(-((p[0] - x) ** 2 + (p[2] - z) ** 2) / q ** 2) for x, z, q, a in spots] + [base])))
        slab0(name, f, step)
    A.slab = slab; D.scatter(room, dens, papers, pud); A.slab = slab0
DUST = [(-5.4, -.5, 1.9, .95), (5.4, -.5, 1.9, .9), (-8.9, 3.4, 2.3, 1), (-8.5, .9, 1.4, .8), (-7.2, -.9, 1.4, .8), (1.9, 1.6, 1.5, .95), (1.4, -.4, 1.2, .5), (3.2, -1.6, 1.2, .55), (7.4, -1.7, 1.5, .6), (9.6, -1.55, 1.5, .8), (-1.6, -1.4, 1.5, .35), (-9.0, -7.0, 1.6, .5), (7.6, -8.2, 1.5, .5)]
for n, d, p, w in (('A0', .4, 0, 0), ('A', .4, 2, 1), ('P1', .6, 6, 3), ('P2', .6, 2, 2), ('N', .5, 0, 0), ('R', .45, 8, 2), ('RC', 0, 0, 1), ('K', .5, 14, 1), ('E1', 0, 0, 0), ('E2', 0, 0, 0), ('E3', 0, 0, 0)): D.scatter(n, d, p, w)
for n, d, p, w, e in (('B', .66, 13, 7, .10), ('BW', .6, 0, 2, .15), ('BE', .6, 0, 2, .15)): soot(n, d, p, w, DUST, e)
soot('T', .8, 0, 3, [(10.6 + i * 1.6, -1.55 + .3 * math.sin(i * 1.9), 1.2, .85) for i in range(8)] + [(19.9, -2.6, 1.3, 1), (13.4, -.4, 1.1, 1)], .3); soot('O', .45, 0, 2, [(25.5, -5.0, 2.4, 1), (23.7, 2.1, 1.7, 1), (23.5, -1.5, 1.6, .7), (26, -1.3, 1.4, .5)], .25)
flood('F', .35, 16, [(-13.2, 8.4, 1.1), (-19.2, 1.4, .8), (-11.2, 1.6, 1.2)])

# ───────────── 發光材質：base＝停電、on＝復電；沒寫 on 的兩邊一樣（電池、爐火、天光）
EMI = dict(emi_bulb=dict(base=[0, 0, 0], on=[42, 38, 31]), emi_bulb2=dict(base=[0, 0, 0], on=[13, 10.2, 6.8]), emi_tube=dict(base=[0, 0, 0], on=[8.5, 10, 10.6]), emi_red=dict(base=[0, 0, 0], on=[24, 1.4, .7]), emi_redb=dict(base=[6.5, .32, .16]), emi_led=dict(base=[0, 0, 0], on=[.5, 7, 1.6]), emi_ember=dict(base=[1.7, .34, .04], on=[2.6, .62, .08]), emi_day=dict(base=[.72, .89, 1.02]), emi_lens=dict(base=[0, 0, 0], on=[30, 28, 22]))
p = D.prop; GREY, PIPE, RUST, INSUL = (.20, .215, .195, .6), (.23, .235, .21, .55), (.16, .13, .105, .95), (.36, .35, .31, .35); BLK = (.03, .03, .032, .3); YEL = (.42, .30, .045, .55); PAINT = (.46, .45, .40, .6)
COLD, WARM, REDL, EMB, FIRE = [.70, .85, 1.0], [1, .66, .33], [1, .055, .03], [1, .27, .05], [1, .36, .09]
def lamp(kind, pos, power, col, group=None, **k): lamps.append(dict(type=kind, p=list(pos), power=power, color=list(col), **k, **({'group': group} if group else {})))
def boxy(cell, mat, c, s, col, ch=.006, lm=.6, M=None): B.box(cell, mat, s, T(*c) @ (M or Matrix.Identity(4)), ch, col, lm)
def solid(c, h, surf='metal', tag='prop'): B.collide(c, h, surf, tag)
def tube(c, x, y, z, yaw=0, mat='tube', group=None, power=26, col=(.82, .95, 1.0), tilt=0):
    M = T(x, y, z) @ RY(yaw) @ RZ(tilt); B.box(c, 'metalpaint', (1.24, .055, .15), M, .006, (.42, .42, .39, .6), .5)
    dead = mat == 'tube'   # 不亮的燈管跟燈座同材質，少一個網格組
    for d in (-.04, .04): B.cyl(c, 'metalpaint' if dead else mat, M @ Vector((-.58, -.05, d)), M @ Vector((.58, -.05, d)), .013, 8, (.58, .60, .58, .10) if dead else (1, 1, 1, 1), .2)
    if mat != 'tube': lamp('area', (x, y - .09, z), power, col, group, yaw=yaw, size=[1.16, .1])
def coal(room, x, z, rad, h, n, hit=True):
    """煤堆：現成的瓦礫坡面換成黑色，再撒煤塊。"""
    m0 = B.mesh; dark = lambda c, k: (c[0] * k, c[1] * k, c[2] * k * 1.06, c[3])
    def mesh(cell, mat, V, N, U, F, M, col=(1, 1, 1, 1), *a, **k):
        if mat == 'floor_conc': mat, col = 'concrete', (.017, .017, .019, .5)
        elif mat == 'plasterloose': col = dark(col, .045)
        m0(cell, mat, V, N, U, F, M, col, *a, **k)
    B.mesh = mesh; br = D.brick; D.brick = lambda room, x, y, z, half=False, flat=True, lit=None: D.chunk(room, 'plasterloose', x, y, z, r.uniform(.04, .1), (.5, .49, .47, .6), lit); D.pile(room, x, z, rad, h, n, hit); B.mesh, D.brick = m0, br
def heap(cell, x, y, z, rx, rz, h):
    """推車裡的一堆煤：壓扁的圓頂加幾塊煤。"""
    M = T(x, y, z) @ Matrix.Diagonal((rx, h, rz, 1)); lathe(cell, 'concrete', M, [(1, 0), (.86, .38), (.55, .78), (.22, .97), (.001, 1)], 12, (.017, .017, .019, .5), .5, True)
    for i in range(9): a, q = i * 2.4, .25 + .6 * (i % 4) / 4; D.chunk(cell, 'plasterloose', x + math.cos(a) * rx * q, y + h * (1 - q * q) * .92, z + math.sin(a) * rz * q, .035 + .02 * (i % 3), (.022, .021, .022, .6))
def stock(cell, x, z, yaw, seed, lv=(.13, .622, 1.142, 1.632), full=.72):
    """架上的雜物：油漆罐、鐵盒、木箱、玻璃瓶。自己的亂數，不動到場景其他地方的擺法。"""
    q = random.Random(seed); M = T(x, A.rooms[cell]['y'], z) @ RY(yaw); PAL = ((.060, .072, .054, .7), (.080, .054, .036, .85), (.095, .098, .088, .6), (.036, .050, .070, .65), (.130, .122, .098, .6), (.115, .024, .016, .7))
    for y in lv:
        u = -.47
        while u < .40:
            k = q.random(); dz = q.uniform(-.07, .07)
            if k > full: u += q.uniform(.12, .34); continue
            c = q.choice(PAL)
            if k < full * .52:
                R_, h = (q.uniform(.072, .098), q.uniform(.15, .24)) if q.random() < .7 else (.045, q.uniform(.17, .25)); L = M @ T(u + R_, y, dz)
                if q.random() < .10: L = M @ T(u + h / 2, y + R_, dz) @ RZ(90) @ T(0, -h / 2, 0); R_ = h / 2
                rr = R_ if R_ < .11 else .08; lathe(cell, 'metalpaint', L, [(rr, 0), (rr * 1.05, .006), (rr, .014), (rr, h - .014), (rr * 1.05, h - .006), (rr * .95, h), (rr * .90, h - .010), (.001, h - .010)], 18, c, .55); u += 2 * R_ + q.uniform(.012, .05)
            elif k < full * .80:
                w, h, d = q.uniform(.17, .30), q.uniform(.10, .21), q.uniform(.22, .34); boxy(cell, 'woodpaint', (0, 0, 0), (w, h, d), (.070, .058, .042, .95), .004, .6, M @ T(u + w / 2, y + h / 2, dz) @ RY(q.uniform(-7, 7)))
                boxy(cell, 'metalpaint', (0, 0, 0), (.05, .02, .012), BLK, .003, .3, M @ T(u + w / 2, y + h * .62, dz + d / 2 + .004)); u += w + q.uniform(.02, .06)
            else:
                w, h, d = q.uniform(.15, .26), q.uniform(.07, .13), q.uniform(.16, .26); boxy(cell, 'metalpaint', (0, 0, 0), (w, h, d), c, .006, .6, M @ T(u + w / 2, y + h / 2, dz) @ RY(q.uniform(-9, 9))); u += w + q.uniform(.02, .05)
def dock(cell, x, z, yaw, led=True):
    """機械兵的充電架：兩根立柱、背板、頭上的橫樑與垂下來的線；燈號要復電才亮。"""
    M = T(x, A.rooms[cell]['y'], z) @ RY(yaw); q = lambda a, b, c: M @ Vector((a, b, c)); col = (.15, .165, .155, .7); R_ = RY(yaw)
    for s in (-1, 1): B.box(cell, 'metalpaint', (.07, 2.18, .10), M @ T(s * .50, 1.09, -.24), .006, col, .5); B.box(cell, 'metalpaint', (.05, .05, .42), M @ T(s * .50, .03, -.06), .006, col, .4)
    B.box(cell, 'metalpaint', (1.07, .13, .20), M @ T(0, 2.18, -.18), .008, col, .5); B.box(cell, 'metalpaint', (.62, .85, .035), M @ T(0, 1.32, -.29), .006, (.10, .11, .105, .75), .5); B.box(cell, 'metalpaint', (.94, .02, .62), M @ T(0, .01, .02), .004, (.12, .125, .12, .85), .5)
    if led: lathe(cell, 'emi_led', M @ T(.36, 2.18, -.075) @ RX(90), [(.001, .012), (.014, .008), (.016, 0)][::-1], 8, (1, 1, 1, 1), .2, True)
    for s in (-1, 1): sweep(cell, 'metalpaint', bend([q(s * .12, 2.12, -.16), q(s * .20, 1.94, -.12), q(s * .10, 1.72, -.20), q(s * .06, 1.55, -.26)], .12, 3), .013, 6, BLK, .25)
    c = q(0, 1.1, -.27); solid(tuple(c), (.52, 1.1, .05) if abs(round(math.sin(math.radians(yaw)))) == 0 else (.05, 1.1, .52))
SIGN = json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/l3_sign.json'))
def sign(cell, key, x, y, z, yaw, w, tilt=0, k=.5, back=True):
    """搪瓷標示牌：圖集裡的一格（make_tex_l3.py 產生），背後襯一片鐵板；yaw 0 面朝 +Z。"""
    px, py, pw, ph = SIGN[key]; h = w * ph / pw; M = T(x, y, z) @ RY(yaw) @ RZ(tilt); u0, u1, v0, v1 = (px + 2) / 1024, (px + pw - 2) / 1024, 1 - (py + ph - 2) / 1024, 1 - (py + 2) / 1024
    if back: B.box(cell, 'metalpaint', (w + .014, h + .014, .012), M @ T(0, 0, .006), .002, (.12, .12, .115, .85), .4)
    B.face(B.bucket(cell, 's_l3_sign'), [M @ Vector((a * w / 2, b * h / 2, .0135)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], M.to_3x3() @ Vector((0, 0, 1)), (k, k, k, .22), [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], B.chart(w, h, 1.0), [(0, 0), (w, 0), (w, h), (0, h)])
def control_desk(cell, x, y, z, yaw):
    """自製控制台：底櫃、斜面、立面錶盤；背面是素鐵板、散熱縫和一束電纜，從鍋爐房那側看得到。"""
    M = T(x, y, z) @ RY(yaw); c0, c1, c2 = (.155, .185, .175, .72), (.115, .135, .13, .6), (.40, .39, .33, .4); b = lambda s, m, c=c0, mat='metalpaint', ch=.005, lm=.6: B.box(cell, mat, s, M @ m, ch, c, lm); P = lambda a, e, f: tuple(M @ Vector((a, e, f)))
    b((1.84, .07, .44), T(0, .035, -.04), BLK); b((1.92, .78, .50), T(0, .46, -.03)); b((1.92, .045, .50), T(0, .925, .13) @ RX(19), c1); b((1.92, .50, .17), T(0, 1.17, -.21) @ RX(-7)); b((1.98, .035, .30), T(0, 1.435, -.16), c1)
    for s in (-1, 1): b((.035, 1.42, .30), T(s * .975, .71, -.17), c1); b((.035, .98, .32), T(s * .975, .49, .12), c1)
    for i in range(3): b((.60, .60, .012), T(-.63 + i * .63, .46, .224), (.17, .20, .19, .55)); b((.10, .018, .02), T(-.42 + i * .63, .60, .236), BLK, ch=.002)
    F = T(0, 1.17, -.21) @ RX(-7) @ T(0, 0, .086)
    for i in range(4): g = M @ F @ Vector((-.76 + i * .235, .02, .012)); gauge(cell, *g, yaw, .088, (.62, .15, .44, .8)[i])
    for i in range(10):
        a, e = .22 + (i % 5) * .115, .10 - (i // 5) * .15; Q = M @ F @ T(a, e, .002) @ RX(90); lathe(cell, 'metalpaint', Q, [(.026, 0), (.026, .008), (.017, .010)], 10, BLK, .3); lathe(cell, 'emi_red' if i in (1, 7) else 'emi_led', Q, [(.016, .008), (.013, .017), (.001, .021)], 8, (1, 1, 1, 1), .3, True)
        if i < 5: b((.075, .022, .003), F @ T(a, .045, .002), c2, ch=.001, lm=.8)
    D_ = T(0, .925, .13) @ RX(19) @ T(0, .024, 0)
    for i in range(9): b((.030, .012, .040), D_ @ T(-.80 + i * .085, .004, -.06), BLK, ch=.002); B.cyl(cell, 'metal', P(*(D_ @ Vector((-.80 + i * .085, .006, -.06)))), P(*(D_ @ Vector((-.80 + i * .085, .052, -.06 + (.018 if i % 3 else -.018))))), .006, 6, (.45, .45, .43, .2), .3); b((.055, .002, .018), D_ @ T(-.80 + i * .085, .001, .02), c2, ch=.0005)
    for s in (0, 1): lathe(cell, 'metalpaint', M @ D_ @ T(.12 + s * .19, 0, -.02), [(.055, 0), (.052, .022), (.018, .026), (.016, .05), (.001, .052)], 14, BLK, .4, True); b((.012, .012, .09), D_ @ T(.12 + s * .19, .054, -.02) @ RY(35 - 70 * s), (.42, .40, .35, .3), ch=.002)
    for s in (-1, 1): b((.03, .12, .03), D_ @ T(.66 + s * .10, .06, -.05) @ RX(28), (.25, .25, .24, .5), ch=.003)
    b((.27, .032, .032), D_ @ T(.66, .125, -.015), (.46, .035, .02, .45), ch=.012); b((.34, .012, .20), D_ @ T(.66, .006, -.03), (.13, .13, .125, .5), ch=.002); b((.21, .006, .297), D_ @ T(-.38, .004, .13) @ RY(7), (.50, .48, .41, .25), 'woodpaint', .001)
    for i in range(6): b((.62, .012, .008), T(-.45, .30 + i * .055, -.284), BLK, ch=.001); b((.62, .012, .008), T(.45, .30 + i * .055, -.284), BLK, ch=.001)
    for s in (-1, 1): b((.84, .66, .010), T(s * .46, .46, -.282), (.135, .165, .155, .8), ch=.003)
    sweep(cell, 'metalpaint', bend([P(.80, .30, -.28), P(.80, .30, -.40), P(.80, .03, -.42), P(.45, .02, -.62), P(-.40, .02, -.60)], .08, 4), .024, 8, BLK, .4); solid(tuple(M @ Vector((0, .72, -.03))), (.98, .72, .30))
def hazard(cell, axis, at, u, y, L, vert, sg, w=.14, n=9):
    """黃黑警示條：一塊一塊的薄鐵片。"""
    P = (lambda a, b, d: (a, b, at + d)) if axis == 'x' else (lambda a, b, d: (at + d, b, a)); S = (lambda a, b, d: (a, b, d)) if axis == 'x' else (lambda a, b, d: (d, b, a))
    for i in range(n):
        t = (i + .5) / n * L; B.box(cell, 'metalpaint', S(w, L / n - .002, .008) if vert else S(L / n - .002, w, .008), T(*(P(u, y + t, sg * .004) if vert else P(u - L / 2 + t, y, sg * .004))), .001, YEL if i % 2 else BLK, .5)
def bars(cell, axis, at, u, y, w, h, n, rr=.011, col=(.10, .10, .095, .85)):
    P = (lambda a, b: (a, b, at)) if axis == 'x' else (lambda a, b: (at, b, a))
    for i in range(n): a = u - w / 2 + w * (i + .5) / n; B.cyl(cell, 'metalpaint', P(a, y), P(a, y + h), rr, 6, col, .25)
def ladder(cell, x, z, y0, y1, yaw):
    M = T(x, 0, z) @ RY(yaw)
    for s in (-1, 1): B.box(cell, 'metalpaint', (.045, y1 - y0, .02), M @ T(s * .21, (y0 + y1) / 2, 0), .003, IRON, .35)
    for i in range(int((y1 - y0 - .2) / .29)): B.cyl(cell, 'metalpaint', M @ Vector((-.21, y0 + .25 + i * .29, 0)), M @ Vector((.21, y0 + .25 + i * .29, 0)), .010, 6, IRON, .2)

# ───────────── 樓梯間：頭頂一格天光，管線一路往下
boxy('A0', 'emi_day', (3.9, 4.985, 17.4), (.8, .02, .8), (1, 1, 1, 1), .001, .3); lamp('area', (3.9, 4.9, 17.4), 14, COLD, yaw=0, size=[.78, .78])
for i in range(7): boxy('A0', 'metalpaint', (3.54 + i * .12, 4.95, 17.4), (.018, .05, .86), IRON, .002, .3)
for e in (-1, 1): boxy('A0', 'metalpaint', (3.9 + e * .43, 4.95, 17.4), (.05, .08, .92), IRON, .004, .4); boxy('A0', 'metalpaint', (3.9, 4.95, 17.4 + e * .43), (.92, .08, .05), IRON, .004, .4)
p('A0', 'bunkerdoor', 4.86, 17.4, 90, sc=(.95, .84, .8)); frame('A0', 'z', 5.2, 17.4, 1.42, 2.38, .4, 2.4, sides=(-1,)); A.exit_sign('A0', 'z', 5.0, 17.4, 4.86, -1)
bulkhead('A', 'x', 16.2, 1.7, 3.95, 1); bulkhead('P1', 'x', 16.2, -5.2, 2.1, 1); bulkhead('P1', 'x', 16.2, -11.6, 2.1, 1); bulkhead('P2', 'z', -14.2, 12.0, 2.1, -1); bulkhead('N', 'x', 20.8, -9, 2.05, -1, 22)
for y, rr, c in ((4.55, .075, PIPE), (4.32, .045, GREY)): pipe('A', [(2.64, y, 16.33), (-1.95, y, 16.33), (-1.95, y - 2.2, 16.33), (-2.3, y - 2.2, 16.33)], rr, c)
pipe('A0', [(5.0, 4.55, 16.33), (2.58, 4.55, 16.33)], .075, PIPE); pipe('A0', [(5.0, 4.32, 16.33), (2.58, 4.32, 16.33)], .045, GREY); pipe('A', [(-2.2, .0, 18.45), (-2.2, 4.9, 18.45)], .05, RUST); frame('P1', 'z', -2.5, 17.4, 1.7, 2.35, .2)
# ───────────── 管廊
pipe('P1', [(-2.7, 2.34, 16.33), (-14.05, 2.34, 16.33), (-14.05, 2.34, 16.21)], .075, PIPE, clamp=1, hang=2.8); pipe('P1', [(-2.7, 2.12, 16.33), (-14.0, 2.12, 16.33)], .045, GREY); pipe('P1', [(-2.7, 2.62, 18.44), (-16.42, 2.62, 18.44)], .065, PIPE, hang=2.8); pipe('P1', [(-2.7, 2.42, 18.47), (-16.45, 2.42, 18.47)], .035, RUST)
pipe('P1', [(-2.75, .36, 16.44), (-14.44, .36, 16.44), (-14.44, .36, 16.18)], .15, INSUL, R=.24, joint=2.9, lm=.6); pipe('P2', [(-14.44, .36, 16.2), (-14.44, .36, 10.3), (-14.44, 0, 10.3)], .15, INSUL, R=.24, joint=2.6, lm=.6); solid((-8.6, .3, 16.42), (5.9, .3, .2)); solid((-14.42, .3, 13.2), (.2, .3, 3.1))
for x in range(-13, -2, 2): boxy('P1', 'concrete', (x + .3, .1, 16.44), (.16, .2, .34), CONC, .01, .4)
for z in (15.2, 13.2, 11.4): boxy('P2', 'concrete', (-14.44, .1, z), (.34, .2, .16), CONC, .01, .4)
# 主蒸汽管：前半段接手輪，z=12.6 爆開；兩截之間留一個裂口
SP = (.27, .20, .15, .8); pipe('P1', [(-16.42, 2.8, 17.9), (-16.42, 1.15, 17.9), (-16.42, 1.15, 16.2)], .085, SP, lm=.6); pipe('P2', [(-16.42, 1.15, 16.2), (-16.42, 1.15, 12.78)], .085, SP, lm=.6); pipe('P2', [(-16.42, 1.15, 12.42), (-16.42, 1.15, 9.95), (-16.42, 2.8, 9.95)], .085, SP, lm=.6)
for z, a in ((12.76, 14), (12.44, -11)): lathe('P2', 'metalpaint', T(-16.42, 1.15, z) @ RX(90 + a), [(.086, -.05), (.15, -.03), (.155, .015), (.095, .03)], 12, (.14, .11, .09, 1), .4)
p('P2', 'valve', -16.42, 14.6, 90, y=.97, sc=(1.15, 1.15, 1.15), col=(1.5, .62, .55, 1), hit=False, lm=.8); gauge('P2', -16.36, 1.47, 13.75, 90, .085, .8); B.cyl('P2', 'metal', (-16.40, 1.2, 13.75), (-16.40, 1.42, 13.75), .012, 6, (.2, .17, .1, .3), .2)
for z in (15.4, 11.3): boxy('P2', 'metalpaint', (-16.52, 1.15, z), (.18, .05, .05), IRON, .004, .3); boxy('P2', 'metalpaint', (-16.585, 1.15, z), (.02, .26, .12), IRON, .003, .3)
boxy('P1', 'emi_day', (-15.4, 2.785, 17.4), (.62, .02, .62), (1, 1, 1, 1), .001, .3); lamp('area', (-15.4, 2.70, 17.4), 11, COLD, yaw=0, size=[.6, .6]); [lamp('point', (x_, 1.9, 17.4), .8, [.55, .78, 1], r=.2) for x_ in (-5, -8.5, -12)]
for i in range(5): boxy('P1', 'metalpaint', (-15.64 + i * .12, 2.76, 17.4), (.018, .04, .66), IRON, .002, .3)
A.exit_sign('P2', 'x', 9.6, -15.4, 2.38, 1); lamp('area', (-15.4, 2.24, 9.72), 2.3, REDL, yaw=0, size=[.5, .1]); frame('P2', 'x', 9.5, -15.4, 1.2, 2.15, .2); steel_leaf('F', -14.86, 0, 9.36, 62, 1.1)
p('P1', 'wheelchair', -5.55, 18.12, 97); p('P1', 'locker', -12.6, 18.12, 180, sc=(.8, 1, .8)); p('P1', 'crate', -3.6, 18.2, 6); p('P1', 'carton', -3.4, 18.2, 25, y=.39); p('P2', 'barrel', -14.95, 14.2, 20);
frame('P1', 'x', 18.7, -9, 2.2, 2.2, .2, sides=(-1,)); dock('N', -9.0, 20.40, 180); p('N', 'shelf', -10.05, 19.9, 90, col=(.40, .43, .48, 1)); stock('N', -10.05, 19.9, 90, 5); p('N', 'crate', -8.0, 20.45, 0); p('N', 'carton', -7.95, 19.75, 70); tube('N', -9, 2.46, 19.9, 0)
# ───────────── 積水室：西牆一排充電架，高窗的冷光從他們頭上打進來
for z in (2.0, 3.5, 5.0, 6.5, 8.0): dock('F', -19.86, z, 90)
for u in (3.4, 7.2):
    bars('F', 'z', -20.5, u, 2.35, 1.3, .5, 5)
    for e in (-1, 1): boxy('F', 'metalpaint', (-20.48, 2.6, u + e * .63), (.06, .5, .05), IRON, .003, .4); boxy('F', 'metalpaint', (-20.48, 2.6 + e * .235, u), (.06, .04, 1.3), IRON, .003, .4)
    lamp('spot', (-20.28, 2.62, u), 34, COLD, dir=[.80, -.60, 0], angle=128)
for z in (2.7, 3.85, 5.0, 6.15): p('F', 'shelf', -13.9, z, 90, col=(.40, .43, .48, 1)); [p('F', 'carton', -13.9, z + r.uniform(-.3, .3), r.uniform(60, 120), y=y, hit=False, lm=.4) for y in (.62,) if r.random() < .75]; stock('F', -13.9, z, 90, int(z * 100), (.13, 1.142, 1.632), .62)
p('F', 'bed', -16.9, 3.6, 24, sc=(1, .7, .7)); p('F', 'gurney', -17.2, 6.8, 98); p('F', 'crate', -16.2, 1.45, 95); p('F', 'crate', -15.7, 1.4, 88); p('F', 'crate', -15.95, 1.42, 92, y=.39); p('F', 'wheelchair', -15.3, 5.3, 145); p('F', 'desk', -11.5, 5.0, 86, tilt=('X', 90)); p('F', 'cabinet', -10.75, 7.6, -90); p('F', 'barrel', -11.0, 3.2, 0, tilt=('Z', 90)); p('F', 'barrel', -18.9, .98, 0); p('F', 'wheelchair', -12.3, 2.7, 30, tilt=('Z', 90), hit=False); p('F', 'filing', -14.0, .82, 0); p('F', 'filing', -14.42, .82, 0)
for x, z in ((-12.4, 6.7), (-16.0, 7.9), (-17.9, 1.5), (-12.9, 3.6)): p('F', 'carton', x, z, r.uniform(0, 180), y=-.03, tilt=('Z', r.choice((0, 90))), hit=False)
pipe('F', [(-20.3, 2.95, .95), (-10.5, 2.95, .95)], .09, PIPE, hang=3.2); pipe('F', [(-20.3, 2.72, .82), (-10.5, 2.72, .82)], .045, GREY); pipe('F', [(-10.52, 0, 9.0), (-10.52, 3.2, 9.0)], .06, RUST); pipe('F', [(-10.55, 2.8, 9.3), (-10.55, 2.8, .7)], .06, PIPE, hang=3.2)
for i in range(4): x = -18.6 + i * 2.5; ibeam('F', (x, 3.06, .65), (x, 3.06, 9.35), .24, .14)
tube('F', -16.9, 2.92, 4.6, 90, 'emi_tube', 'on', 30); tube('F', -12.0, 2.92, 4.0, 90, 'emi_tube', 'on', 20); tube('F', -16.9, 2.92, 8.0, 90, tilt=9); frame('F', 'x', .5, -12.1, 1.2, 2.15, .2); steel_leaf('R', -11.52, 0, .36, 118, 1.1); A.exit_sign('F', 'x', .6, -12.1, 2.38, 1); lamp('area', (-12.1, 2.24, .74), 2.1, REDL, yaw=0, size=[.5, .1])
# ───────────── 太平間：唯一還亮著的燈（電池）、三張不鏽鋼台、牆櫃；冷藏室的門待會被撞開
tube('R', -14.4, 2.90, -1.9, 0, 'tube_on', None, 13, (.80, .95, 1.0)); tube('R', -16.9, 2.92, -3.9, 90, 'emi_tube', 'on', 22)
p('R', 'steeltable', -15.05, -1.8, 88, col=(.52, .55, .57, 1)); p('R', 'steeltable', -17.0, -2.2, 4, col=(.52, .55, .57, 1)); p('R', 'steeltable', -12.5, -3.55, 99, col=(.52, .55, .57, 1)); p('R', 'trolley', -15.5, -.6, 20, col=(.55, .58, .60, 1)); p('R', 'gurney', -17.3, -.45, 178); p('R', 'cabinet', -14.0, .02, 180); p('R', 'medbox', -14.0, .02, 170, y=1.19, hit=False); p('R', 'locker', -10.85, -4.45, -90, sc=(.9, 1, .8))
for x in (-16.1, -15.3): p('R', 'sink', x, .12, 180, y=.62)
STEEL = (.40, .42, .42, .12)
for i in range(5):
    for j in range(3):
        x, y = -18.0 + i * .58 + .02, .34 + j * .62; ajar = (i, j) == (3, 1); M = T(x + .27, y + .29, -5.37); boxy('R', 'metal', (x + .27, y + .29, -5.385), (.56, .60, .02), (.10, .105, .105, .4), .002, .5)
        if ajar: M = T(x, y + .29, -5.36) @ RY(-62) @ T(.27, 0, 0); boxy('R', 'metal', (x + .27, y + .29, -5.37), (.50, .54, .012), (.02, .02, .02, .2), .002, .5)
        B.box('R', 'metal', (.535, .575, .045), M @ T(0, 0, .01), .012, STEEL, .8); B.box('R', 'metal', (.03, .16, .03), M @ T(.21, 0, .05), .006, (.16, .16, .15, .3), .3); B.box('R', 'metalpaint', (.12, .06, .006), M @ T(-.12, .16, .036), .001, PAINT, .3)
boxy('R', 'metalpaint', (-16.53, 2.24, -5.34), (2.96, .12, .12), (.30, .32, .31, .3), .008, .5); boxy('R', 'metalpaint', (-16.53, .16, -5.34), (2.96, .30, .12), (.16, .17, .165, .5), .008, .5); solid((-16.53, 1.1, -5.32), (1.5, 1.15, .09))
B.box('R|cold', 'metal', (1.34, 2.06, .10), T(-14.4, 1.04, -5.36), .014, (.36, .38, .38, .2), 1); B.box('R|cold', 'metal', (.05, .5, .06), T(-13.92, 1.1, -5.27), .01, (.14, .14, .13, .3), .4)
for y in (.35, 1.75): B.box('R|cold', 'metal', (.26, .07, .05), T(-14.92, y, -5.29), .008, (.15, .15, .14, .3), .4)
B.collide((-14.4, 1.04, -5.40), (.67, 1.03, .06), 'metal', 'gate:cold'); frame('R', 'x', -5.5, -14.4, 1.3, 2.05, .2, col=(.30, .31, .30, .3)); lamp('area', (-14.4, 2.3, -6.9), 26, [.62, .84, 1], yaw=0, size=[1.1, .12]); B.cyl('RC', 'tube_on', (-14.95, 2.33, -6.9), (-13.85, 2.33, -6.9), .013, 8, (1, 1, 1, 1), .2); p('RC', 'shelf', -15.35, -6.8, 90, col=(.40, .43, .48, 1)); p('RC', 'shelf', -13.45, -6.8, 90, col=(.40, .43, .48, 1))
frame('R', 'z', -10.3, -1.5, 1.4, 2.25, .2); steel_leaf('R', -10.47, 0, -2.20, 97, 1.25); pipe('R', [(-18.3, 2.78, .28), (-10.5, 2.78, .28)], .05, PIPE)
# ───────────── 鍋爐房：鍋爐
def boiler(cx, num, s):
    """s＝走道在哪一側（+1 東）。爐門朝北，屁股靠南牆。"""
    cy, R0, z0 = 1.95, 1.52, .44; G = (.095, .118, .108, .62); D_ = (.085, .095, .09, .75); BR = (.19, .175, .155, .76)
    for x0, x1, y1, z in ((cx - 1.95, cx + 1.95, 1.30, .60),): B.box('B', 'wall', (x1 - x0, y1, 5.0 - z), T(cx, y1 / 2, (5.0 + z) / 2), .03, BR, .8); boxy('B', 'concrete', (cx, y1 + .035, (5.0 + z) / 2 - .02), (x1 - x0 + .08, .07, 5.0 - z + .04), (.20, .195, .18, .6), .012, .6)
    B.cyl('B', 'metalpaint', (cx, cy, z0), (cx, cy, 5.0), R0, 36, G, .62)
    for z in (1.25, 2.45, 3.65, 4.8):
        k = lathe('B', 'metalpaint', T(cx, cy, z - .10) @ RX(90), [(R0, 0), (R0 + .014, 0), (R0 + .014, .20), (R0, .20)], 36, D_, .5)
        for i in range(24):
            a = math.radians(-14 + i * 208 / 23); d = Vector((math.cos(a), math.sin(a), 0))
            for e in (-.065, .065): rivet('B', k, ((a % (2 * pi)) * (R0 + .014), .12), Vector((cx, cy, z + e)) + d * (R0 + .014), d, .018, D_)
    Rp = R0 + .09; k = B.chart(2 * Rp, 2 * Rp, .95); bk = B.bucket('B', 'metalpaint'); o = r.random() * 3
    def fc(a, b):
        s_ = max(math.exp(-((a - e * .70) ** 2 / (.10 + .10 * max(0, b + .4)) + (max(0, abs(b + .15) - .35)) ** 2 / .30)) for e in (-1, 1)); q = 1 - .78 * s_; return (G[0] * q, G[1] * q, G[2] * q, min(1, .50 + .30 * max(0, -b / Rp) + .25 * (math.hypot(a, b) / Rp) ** 4 - .25 * s_))
    for i in range(9):
        for j in range(40):
            t = [(Rp * e / 9 * math.cos(f / 40 * 2 * pi), Rp * e / 9 * math.sin(f / 40 * 2 * pi)) for e, f in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]; t = t if i else t[1:] and [t[0], t[1], t[2]]
            B.face(bk, [(cx - a, cy + b, z0 - .03) for a, b in t], (0, 0, -1), [fc(a, b) for a, b in t], [(a + o, b) for a, b in t], k, [(a + Rp, b + Rp) for a, b in t])
    lathe('B', 'metalpaint', T(cx, cy, z0 - .03) @ RX(90), [(R0 + .09, 0), (R0 + .09, .10), (R0, .10)], 40, D_, .5)
    for i in range(40): a = i / 40 * 2 * pi; q = (math.cos(a) * (R0 + .02), math.sin(a) * (R0 + .02)); rivet('B', k, (R0 + .09 - q[0], q[1] + R0 + .09), (cx + q[0], cy + q[1], z0 - .03), (0, 0, -1), .021, D_)
    for sx in (-1, 1):   # 兩個爐口：鑄鐵筒身、炭火、半開的圓門
        x, y, zf = cx + sx * .70, 1.10, z0 - .03; F = T(x, y, zf) @ RX(-90); lathe('B', 'metalpaint', F, [(.50, 0), (.50, .03), (.445, .04), (.445, .24), (.35, .24), (.35, 0)], 26, D_, .8); disc('B', 'emi_ember', T(x, y, zf - .012) @ RY(180), .352, 26, (1, 1, 1, 1), .4)
        for i in range(16): a = i / 16 * 2 * pi; rivet('B', k, (R0 + .09 - (x + math.cos(a) * .475 - cx), y + math.sin(a) * .475 - cy + R0 + .09), (x + math.cos(a) * .475, y + math.sin(a) * .475, zf - .03), (0, 0, -1), .016, D_)
        for i in range(7): D.chunk('B', 'plasterloose', x + r.uniform(-.2, .2), y - .31 + r.uniform(0, .05), zf - r.uniform(.05, .19), r.uniform(.04, .08), (.07, .065, .065, .6))
        op = 104 if sx == s else 38; L = T(x + sx * .43, y, zf - .25) @ RY(180 + sx * op if sx > 0 else sx * op) @ T(.43 if sx < 0 else .43, 0, 0); lathe('B', 'metalpaint', L @ RX(90), [(.001, -.03), (.42, -.03), (.42, .03), (.30, .055), (.001, .07)], 24, D_, .7); boxy('B', 'metalpaint', (x + sx * .44, y, zf - .22), (.07, .24, .09), D_, .01, .4)
        boxy('B', 'metalpaint', (x, .44, zf - .02), (.62, .26, .08), D_, .012, .6); boxy('B', 'emi_ember', (x, .40, zf - .064), (.40, .035, .006), (1, 1, 1, 1), .001, .3)
        w = 1 if sx == s else .45; lamp('spot', (x, y + .02, zf - .30), 58 * w, EMB, dir=[0, -.30, -1], angle=156, r=.14); lamp('point', (x, y - .1, zf - .46), 5 * w, EMB, r=.16); lamp('spot', (x, y + .02, zf - .31), 88 * w, FIRE, 'on', dir=[0, -.50, -1], angle=150, r=.14); lamp('point', (x, y - .15, zf - .56), 6 * w, FIRE, 'on', r=.16)
    gx, hx, lx = cx + s * .30, cx + s * .82, cx - s * .46; gauge('B', gx, 2.78, z0 - .09, 180, .215, .26); gauge('B', hx, 2.52, z0 - .09, 180, .098, .62)
    for e in (0, .11): B.cyl('B', 'metalpaint', (lx + e, 2.02, z0 - .10), (lx + e, 2.78, z0 - .10), .015, 8, ((.30, .27, .17, .4), (.45, .46, .42, .15))[e > 0], .4)   # 水位計：一根玻璃管、一根護桿
    for y in (1.99, 2.81): boxy('B', 'metalpaint', (lx + .055, y, z0 - .085), (.19, .055, .09), (.24, .2, .12, .5), .006, .4); B.cyl('B', 'metalpaint', (lx - .10, y, z0 - .10), (lx - .04, y, z0 - .10), .028, 8, (.42, .04, .03, .5), .3)
    pipe('B', [(gx, 2.57, z0 - .08), (gx, 2.33, z0 - .08), (hx, 2.33, z0 - .08), (hx, 2.43, z0 - .08)], .015, (.25, .2, .11, .4), R=.05); sign('B', 'maker', cx + s * .16, 1.86, z0 - .032, 180, .46)
    NUM = {1: [(0, 0, .05, .34), (-.05, .14, .07, .045), (0, -.17, .17, .045)], 2: [(0, .15, .2, .045), (.078, .08, .045, .16), (0, 0, .2, .045), (-.078, -.08, .045, .16), (0, -.15, .2, .045)]}[num]
    for a, b, w, h in NUM: boxy('B', 'metalpaint', (cx - s * .16 - a * 1.25, 3.17 + b * 1.05, z0 - .034), (w * 1.25, h * 1.05, .006), (.42, .40, .34, .70), .001, .7)
    dz = 2.75; lathe('B', 'metalpaint', T(cx, cy + R0 - .06, dz), [(.52, 0), (.52, .05), (.43, .07), (.43, .55), (.38, .68), (.24, .76), (.001, .79)], 22, G, .6, False)
    for i in range(18): a = i / 18 * 2 * pi; d = Vector((math.cos(a), 0, math.sin(a))); rivet('B', k, (1.6, 2.9), Vector((cx, cy + R0 + .03, dz)) + d * .475, (0, 1, 0), .017, D_)
    pipe('B', [(cx, 4.15, dz), (cx, 5.3, dz), (cx + s * (abs(cx) + .01), 5.3, dz)], .13, GREY, R=.34, joint=2.6, hang=6.5, lm=.45); pipe('B', [(cx - s * .55, 2.9, 4.35), (cx - s * .55, 6.5, 4.35)], .40, RUST, joint=1.5, lm=.5, seg=20)
    pipe('B', [(cx + s * 1.25, 3.0, 1.0), (cx + s * 1.25, 3.75, 1.0), (cx + s * 1.25, 3.75, .1), (cx + s * 1.25, 6.4, .1)], .05, PIPE); p('B', 'valve', cx + s * 1.25, .56, 90, y=3.62, sc=(.8, .8, .8), col=(1.3, .55, .5, 1), hit=False)
    pipe('B', [(cx - s * 1.72, .0, .30), (cx - s * 1.72, 2.25, .30), (cx - s * 1.05, 2.25, .30), (cx - s * 1.05, 2.25, z0)], .055, PIPE); pipe('B', [(cx - s * 1.80, 0, .48), (cx - s * 1.80, 6.4, .48)], .035, RUST); ladder('B', cx + s * 2.0, 2.6, 0, 3.3, 90)
    solid((cx, .65, 2.8), (1.97, .68, 2.22), 'concrete'); solid((cx, 1.95, 2.7), (1.42, .72, 2.32)); solid((cx, 2.75, 2.7), (.95, .72, 2.32)); solid((cx, 1.0, .28), (1.2, .62, .13))
    for x, z, a in ((cx - .9, -.45, 0), (cx + .25, -.42, 0), (cx + 1.35, -.5, 0)): boxy('B', 'metalpaint', (x, .006, z), (1.1, .012, 1.25), (.055, .057, .055, .92), .003, .8, RY(r.uniform(-1.5, 1.5)))
boiler(-5.4, 1, 1); boiler(5.4, 2, -1)
for x0, n in ((-9.55, 10), (.55, 9)):   # 爐前排水溝：黑槽上架鐵格柵
    boxy('B', 'metalpaint', (x0 + n / 2, .002, -1.27), (n, .004, .27), (.012, .012, .013, .3), .001, .4)
    for e in (-1, 1): boxy('B', 'metalpaint', (x0 + n / 2, .006, -1.27 + e * .15), (n, .014, .035), (.11, .10, .085, .95), .003, .5)
    for i in range(n):   # 一公尺一片：縱向鐵條加橫檔，其中一片掀開不見了
        if i == 6: continue
        for j in range(7): boxy('B', 'metalpaint', (x0 + i + .5, .009, -1.27 + (j - 3) * .038), (.985, .010, .014), (.085, .080, .070, .95), .001, .3)
        for e in (-.46, 0, .46): boxy('B', 'metalpaint', (x0 + i + .5 + e, .0085, -1.27), (.030, .010, .27), (.085, .080, .070, .95), .001, .3)
for x0, x1 in ((-4.5, 4.5),):
    pipe('B', [(x0, .34, -3.22), (x1, .34, -3.22)], .062, RUST, joint=2.25); pipe('B', [(x0, .56, -3.27), (x1, .56, -3.27)], .034, PIPE, joint=3)
    for x in (-3.3, -1.1, 2.0, 3.6): boxy('B', 'metalpaint', (x, .44, -3.30), (.05, .44, .07), IRON, .004, .3)
pipe('B', [(1.35, .34, -3.22), (1.35, 1.12, -3.22), (1.35, 1.12, -3.38)], .045, RUST); p('B', 'valve', 1.35, -3.22, 0, y=.60, sc=(.55, .55, .55), col=(1.3, .55, .5, 1), hit=False)
pipe('B', [(-1.9, 5.3, 2.75), (-1.9, 5.3, -3.42)], .10, GREY, hang=6.5); pipe('K', [(-1.9, 5.3, -3.38), (-1.9, 5.3, -8.66), (-1.9, 1.6, -8.66)], .10, GREY, R=.3, hang=6.5); p('K', 'valve', -1.9, -8.66, 0, y=1.05, sc=(1.0, 1.0, 1.0), tilt=('Z', 90), col=(1.3, .55, .5, 1), hit=False)
pipe('B', [(2.6, 5.75, 4.9), (2.6, 5.75, -3.42)], .065, PIPE, hang=6.5); pipe('K', [(2.6, 5.75, -3.38), (2.6, 5.75, -8.82), (2.6, 3.72, -8.82)], .065, PIPE, hang=6.5)
for x in (-8.0, -4.0, 0, 4.0, 8.0): ibeam('B', (x, 6.28, -3.4), (x, 6.28, 4.98), .38, .2); ibeam({-8: 'BW', 8: 'BE'}.get(x, 'K'), (x, 6.28, -8.98), (x, 6.28, -3.4), .38, .2)
for z in (-3.4, .2): ibeam('B', (-10.15, 6.02, z), (10.15, 6.02, z), .16, .14)
# 風管沿西牆走，轉進平台上方
DU = (.21, .225, .215, .5)
for cell, x0, x1, z in (('B', -10.1, 10.1, 4.45),):
    n = 12
    for i in range(n): a = x0 + (x1 - x0) * i / n; b = a + (x1 - x0) / n; boxy(cell, 'metalpaint', ((a + b) / 2, 4.55, z), (b - a - .02, .52, .62), DU, .01, .4); boxy(cell, 'metalpaint', (b - .01, 4.55, z), (.035, .58, .68), DU, .004, .3)
# ───────────── 鍋爐房：地面掩體
for x in (-2.75, 2.75): column('B', x, .15, .44); boxy('B', 'metalpaint', (x, 1.0, .15), (.47, .12, .47), YEL, .004, .5); boxy('B', 'metalpaint', (x, .06, .15), (.50, .12, .50), IRON, .006, .5)
boxy('B', 'concrete', (-.9, .16, 2.2), (2.0, .32, 1.1), CONC, .015, .7); p('B', 'motor', -1.45, 2.2, 90, y=.32, sc=(1.1, 1.1, 1.1), hit=False); lathe('B', 'metalpaint', T(-.42, .78, 2.2) @ RZ(90), [(.001, -.26), (.24, -.24), (.33, -.12), (.33, .08), (.22, .2), (.10, .24), (.10, .34)], 20, (.12, .18, .20, .6), .6); pipe('B', [(-.3, 1.05, 2.2), (-.3, 2.6, 2.2), (-.3, 2.6, 4.9)], .075, (.11, .135, .125, .8)); pipe('B', [(-.02, .78, 2.2), (.35, .78, 2.2), (.35, 0, 2.2)], .075, (.11, .135, .125, .8)); solid((-.9, .55, 2.2), (1.0, .55, .5))
coal('B', -8.9, 3.6, 1.35, 1.05, 120); p('B', 'coalcart', -8.85, 1.55, 78); p('B', 'barrow', -9.78, -3.02, 176, col=(.62, .62, .60, 1)); heap('B', -9.78, .40, -3.12, .25, .34, .20); coal('B', 1.9, 1.55, .75, .42, 50); p('B', 'coalcart', 1.75, 3.0, 12, tilt=('X', 6))
p('B', 'crate', -4.3, -1.25, 82); p('B', 'crate', -3.8, -1.2, 92); p('B', 'crate', -4.05, -1.22, 87, y=.39); p('B', 'crate', 4.4, -1.55, 95); p('B', 'crate', 4.9, -1.5, 86); p('B', 'crate', 4.65, -1.52, 90, y=.39); p('B', 'crate', 4.62, -1.5, 80, y=.78)
p('B', 'ecabinet', 8.0, -1.0, 100, tilt=('X', 90), col=(.36, .39, .36, 1)); p('B', 'locker', 9.72, 4.0, -90, sc=(1, 1, .8)); p('B', 'shelf', 7.9, 4.68, 180, col=(.40, .43, .48, 1)); stock('B', 7.9, 4.68, 180, 9); p('B', 'desk', 8.55, 2.5, 84); p('B', 'crate', .1, -2.95, 4); p('B', 'crate', -.95, -2.98, -6)
for n, x, z, a in (('fuel1', -6.1, -2.55, 0), ('fuel2', 6.35, -2.6, 40), ('fuel3', .15, .55, 80), ('fuel4', 9.6, .75, 10), ('fuel5', -9.6, .55, 200), ('fuel6', -8.7, -7.9, 30)): fuel('BW' if n == 'fuel6' else 'B', n, x, z, a)
p('B', 'barrel', -5.5, -2.75, 60, col=RED, lm=1.25); p('B', 'barrel', 9.75, 1.4, 120, col=RED, lm=1.25)
for n, x, z, a in (('B', -2.42, 4.62, 180), ('B', 2.42, 4.62, 180), ('BW', -9.82, -7.95 + 1.2, 90), ('BE', 9.82, -7.9, -90)): dock(n, x, z, a)
p('BW', 'oldtank', -9.45, -4.55, 90, col=(.62, .66, .62, 1)); p('BW', 'crate', -5.3, -6.5, 80); p('BW', 'crate', -5.3, -6.5, 96, y=.39); p('BE', 'oldtank', 5.95, -8.35, 0, col=(.62, .66, .62, 1)); p('BE', 'crate', 9.6, -5.5, 88); p('BE', 'crate', 9.62, -5.5, 97, y=.39); p('BE', 'crate', 5.25, -6.6, 90)
for g, cell, u, z in (('g1', 'BW', -7.6, -9.2), ('g3', 'BE', 7.6, -9.2)): frame(cell, 'x', z, u, 1.3, 2.2, .4, sides=(1,)); steel_leaf(f'{cell}|{g}', u - .62, 0, z + .14, 0, 1.24, 2.14); bulkhead(cell, 'x', -9.0, u, 2.62, 1, 15, REDL, 'emi_red')
frame('B', 'x', 5.2, 0, 1.6, 2.3, .4, sides=(-1,)); steel_leaf('B|g2', -.79, 0, 5.06, 0, .78, 2.24); steel_leaf('B|g2', .79, 0, 5.06, 180, .78, 2.24); bulkhead('B', 'x', 5.0, 0, 2.72, -1, 15, REDL, 'emi_red')
# 標示牌：告訴玩家身在何處，也把故事放在牆上。充電架從二號排到六號；一號那座在太平間，是空的
sign('A', 'down', -2.385, 2.62, 17.4, 90, 1.55); sign('A', 'keepout', -2.385, 1.62, 16.62, 90, .34, 1.5); sign('P1', 'way', -16.585, 1.98, 17.45, 90, 1.02); sign('P2', 'store', -14.46, 1.92, 9.615, 0, .46, -1.2)
for i, z in enumerate((8.0, 6.5, 5.0, 3.5, 2.0)): sign('F', f'n{i + 2}', -19.86 - .075, 2.18, z, 90, .22, back=False)
sign('F', 'noenter', -20.385, 2.60, 5.0, 90, .62, -1); sign('F', 'morgue', -13.42, 1.95, .615, 0, .66, 1); sign('R', 'boiler', -10.415, 2.56, -1.5, -90, .78, .8); sign('R', 'cold', -13.10, 1.62, -5.385, 0, .62, .6)
dock('R', -17.86, -3.95, 90); sign('R', 'n1', -17.86 - .075, 2.18, -3.95, 90, .22, back=False); sign('R', 'tag', -18.128, 1.50, -3.86, 90, .11, 7, back=False)
sign('B', 'slogan', 0, 3.42, 4.985, 180, 2.7); sign('B', 'blast', 10.185, 1.78, .62, -90, .74); sign('B', 'volt', 9.862, 1.52, -3.72, -90, .17, back=False); sign('B', 'nofire', -10.185, 1.72, 1.05, 90, .42, 2); sign('K', 'gen', 1.38, 3.12, -8.985, 0, .56, 1.2); sign('T', 'exit', 12.95, 1.86, -3.085, 0, .70, -1)
for n, x, z in (('E1', -7.6, -10.6), ('E3', 7.6, -10.6), ('E2', 0, 6.9)): lamp('point', (x, 2.3, z), 25, [1, .13, .09], 'on', r=.1); lathe(n, 'emi_red', T(x, 2.62, z), [(.001, -.12), (.06, -.09), (.075, 0)], 12, (1, 1, 1, 1), .3, True)
# 三個出兵口裡面：成對的充電架與管線，門一撞開看得到牠們從哪裡出來
for n, x0, x1, zb, s in (('E1', -9.4, -5.8, -12.2, 1), ('E3', 5.8, 9.4, -12.2, 1), ('E2', -1.7, 1.7, 8.4, -1)):
    c = (x0 + x1) / 2; e = .98 if s > 0 else .86; zf = zb + s * 2.8
    for k in (-1, 1): dock(n, c + k * e, zb + s * .36, 0 if s > 0 else 180, led=False)
    for x_, y_, rr, q in ((x0 + .10, 2.46, .055, PIPE), (x0 + .09, 2.28, .032, RUST), (x1 - .10, 2.40, .045, GREY)): pipe(n, [(x_, y_, zf - s * .05), (x_, y_, zb + s * .10), (x_, 0, zb + s * .10)], rr, q, lm=.3)
# ───────────── 控制平台：發電機、配電盤、控制台
boxy('K', 'concrete', (-.7, 1.68, -6.55), (2.9, .16, 2.0), CONC, .015, .7); p('K', 'dynamo', -.7, -6.55, -90, y=.16, lm=.95); hazard('K', 'x', -5.55, -.7, 1.68, 2.9, False, 1, .12, 15)
for x in (-3.85, -2.8, 2.35, 3.4): p('K', 'ecabinet', x, -8.76, 0, lm=.7, col=(.66, .70, .66, 1))
control_desk('K', 2.55, 1.6, -4.32, 180); p('K', 'worklamp', -3.7, -4.7, -78, hit=False); solid((-3.7, 2.4, -4.7), (.12, .8, .12), tag='prop'); p('K', 'worklamp', 3.9, -5.7, -120, hit=False); p('K', 'desk', -3.75, -6.9, 90); p('K', 'chair', -3.0, -6.6, 70, col=(.42, .38, .33, 1)); p('K', 'crate', 3.55, -7.4, 85); p('K', 'crate', 3.6, -7.4, 95, y=.39); p('K', 'crate', -1.6, -4.15, 3); p('K', 'crate', -.5, -4.1, -4)
for i, (x, z) in enumerate(((-2.8, -8.5), (2.35, -8.5), (3.4, -8.5))): sweep('K', 'metalpaint', bend([(.5 + i * .05, 2.2, -6.6 - i * .1), (.75 + i * .07, 1.63, -6.7 - i * .12), (.9 + i * .1, 1.625, -7.7 - i * .1), (x, 1.625, -8.3), (x, 1.7, -8.6)], .3, 5), .022, 7, BLK, .4)
for s, x, z, a in ((1, -3.7, -4.7, 12), (-1, 3.9, -5.7, -30)): lamp('spot', (x, 3.55, z + .25), 160, [1, .93, .80], 'on', dir=[math.sin(math.radians(a)), -.50, math.cos(math.radians(a))], angle=84, r=.08)
# 換氣扇：背後是外面的冷光，扇葉把光切成一條一條；復電後腳本讓它轉
FY, FZ = 4.95, -9.14
boxy('K', 'emi_day', (0, FY, -9.36), (2.0, 2.0, .02), (1, 1, 1, 1), .001, .3); [lamp('spot', (x_, FY + .60, -9.31), 230, COLD, dir=[-x_ * .5, -.62, 1], angle=124, r=.05) for x_ in (-.42, .42)]
lathe('K', 'metalpaint', T(0, FY, FZ - .10) @ RX(90), [(.97, 0), (.97, .30), (1.06, .30), (1.06, .33)], 32, IRON, .5, flip=True); disc('K', 'metalpaint', T(0, FY, FZ + .16), .16, 16, IRON, .4)
for a in range(4): M = T(0, FY, FZ + .17) @ RZ(a * 90 + 45); B.box('K', 'metalpaint', (.98, .05, .02), M @ T(.49, 0, 0), .003, IRON, .3)
for rr in (.36, .60, .84): lathe('K', 'metalpaint', T(0, FY, FZ + .17) @ RX(90), [(rr - .010, 0), (rr, .010), (rr + .010, 0), (rr, -.010), (rr - .010, 0)], 32, IRON, .2)
bk_, k_ = B.bucket('K', 'metalpaint'), B.chart(2.1, 2.1, .5)
for i in range(48):
    t = []
    for a, o in ((i, 0), (i + 1, 0), (i + 1, 1), (i, 1)): a = a / 48 * 2 * pi; c, s = math.cos(a), math.sin(a); q = 1.04 / max(abs(c), abs(s)) if o else .985; t.append((c * q, s * q))
    B.face(bk_, [(a, FY + b, -9.015) for a, b in t], (0, 0, 1), IRON, t, k_, [(a + 1.05, b + 1.05) for a, b in t])
for s in (-1, 1): boxy('K', 'metalpaint', (s * 1.02, FY, -9.01), (.08, 2.12, .05), IRON, .005, .4); boxy('K', 'metalpaint', (0, FY + s * 1.02, -9.01), (2.12, .08, .05), IRON, .005, .4)
for a in range(6): B.box('K|fan', 'metalpaint', (.74, .30, .012), T(0, FY, FZ) @ RZ(a * 60) @ T(.53, 0, 0) @ RX(28), .004, (.12, .125, .12, .7), .4)
lathe('K|fan', 'metalpaint', T(0, FY, FZ - .06) @ RX(90), [(.001, .14), (.13, .13), (.17, .08), (.17, 0)], 18, IRON, .4)
# ───────────── 復電的燈
for c, x, z, y, w in (('B', -7.3, -1.8, 4.2, 290), ('B', .7, -1.7, 4.2, 250), ('B', 7.9, -1.5, 4.2, 250), ('B', .2, 3.3, 3.5, 110), ('BW', -7.5, -7.1, 3.7, 105), ('BE', 7.7, -7.0, 3.7, 80), ('B', -9.0, 2.4, 3.2, 78), ('B', 8.9, 2.6, 3.2, 88), ('K', .9, -5.3, 5.0, 85)): hang_lamp(c, x, z, y, w)
bulkhead('T', 'x', -3.1, 13.2, 2.1, 1, 24); bulkhead('T', 'x', 0, 17.6, 2.1, -1, 24)
# ───────────── 防爆門與坑道
for s in (-1, 1): p('B|blast', 'bunkerdoor', 10.33, -1.55 + s * .745, 90, sc=(1.04, 1.01, .8), hit=False, lm=.9)
B.collide((10.36, 1.42, -1.55), (.10, 1.42, 1.5), 'metal', 'gate:blast'); frame('B', 'z', 10.4, -1.55, 3.0, 2.85, .4, col=(.12, .13, .125, .7), sides=(-1,))
for s in (-1, 1): boxy('B', 'metalpaint', (10.13, 1.5, -1.55 + s * 1.66), (.16, 3.0, .26), IRON, .012, .6); hazard('B', 'z', 10.05, -1.55 + s * 1.66, .1, 2.6, True, -1, .22, 13)
boxy('B', 'metalpaint', (10.10, 3.12, -1.55), (.24, .34, 3.6), IRON, .015, .6); hazard('B', 'z', 9.98, -1.55, 3.12, 3.4, False, -1, .2, 17); A.exit_sign('B', 'z', 10.2, -1.55, 3.52, -1); lamp('area', (10.02, 3.36, -1.55), 9, REDL, yaw=90, size=[.5, .1]); p('B', 'ecabinet', 9.98, -3.72, -90, sc=(.6, .55, .5), y=.9, hit=False, col=(.46, .50, .48, 1)); bulkhead('B', 'z', 10.2, .72, 2.7, -1, 16, REDL, 'emi_red')
for i in range(5):
    x = 11.8 + i * 2.35; c = (.16, .125, .09, .95)
    for z in (-2.98, -.12): B.box('T', 'woodpaint', (.20, 2.8, .20), T(x + r.uniform(-.04, .04), 1.4, z) @ RZ(r.uniform(-1.5, 1.5)), .012, c, .7); solid((x, 1.4, z), (.11, 1.4, .11), 'wood')
    B.box('T', 'woodpaint', (.22, .20, 3.1), T(x, 2.88, -1.55) @ RX(r.uniform(-.8, .8)), .012, c, .7)
for i in range(16): B.box('T', 'woodpaint', (.20, .06, 1.35), T(10.9 + i * .72, .012, -1.55 + r.uniform(-.04, .04)) @ RY(r.uniform(-3, 3)), .008, (.12, .10, .08, .95), .6)
for s in (-1, 1): B.box('T', 'metalpaint', (11.3, .07, .055), T(16.3, .075, -1.55 + s * .38), .006, (.17, .13, .10, .9), .6)
lamp('spot', (23.2, 1.7, -1.55), 170, [.80, .90, 1], dir=[-1, -.10, 0], angle=130, r=1.1); p('T', 'coalcart', 18.3, -2.25, 6, tilt=('X', 9)); coal('T', 19.9, -2.6, .7, .45, 40); coal('T', 13.4, -.45, .6, .35, 30, False); p('T', 'crate', 12.6, -2.75, 3); p('T', 'barrow', 15.4, -.55, 95, tilt=('Z', 90), hit=False); pipe('T', [(11.35, 3.05, -2.92), (11.35, 2.55, -2.92), (21.9, 2.55, -2.92)], .06, PIPE, hang=3.0)
# ───────────── 室外：下沉的運煤場，土坡往上接枯樹林。樹、地面、遠景環都沿用第四關的素材，兩關才接得起來
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(max(0., min(1., (v - a) / (b - a)))); ZC = -1.55
def gy(x, z):
    d = abs(z - ZC); n = .13 * math.sin(.9 * x + .6) * math.sin(.7 * z + 1.1) + .05 * math.sin(2.3 * x - 1.7 * z); ramp = 1.45 * sm(27, 41, x); w = .1 + 2.6 * sm(29.6, 35, x); bank = 2.05 + n * 1.7
    return ramp + n * .7 * sm(27, 29, x) + (max(bank, ramp) - ramp) * sm(4.78 - w, 4.95 + w, d) - .03
def gcol(x, z):
    d = abs(z - ZC); n = .5 + .5 * math.sin(1.7 * x + .4) * math.sin(1.3 * z + 1.1); return (.20 + .44 * sm(1.5, 4, d) * n + .20 * n, min(1, .20 + .30 * math.exp(-((d - .75) / .3) ** 2) + .16 * (1 - n)), max(.14, .95 * math.exp(-(d / 1.7) ** 4)), 1)
def gmesh(us, vs, lm, hole=None):
    b_ = B.bucket('O', 'ground'); k = B.chart(us[-1] - us[0], vs[-1] - vs[0], lm); nn = lambda x, z, e=.08: Vector((gy(x - e, z) - gy(x + e, z), 2 * e, gy(x, z - e) - gy(x, z + e))).normalized()[:]
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            if hole and hole((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2): continue
            c4 = [(us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1])]; B.face(b_, [(x, gy(x, z), z) for x, z in c4], (0, 1, 0), [gcol(x, z) for x, z in c4], [(0., 0.)] * 4, k, [(x - us[0], z - vs[0]) for x, z in c4], [nn(x, z) for x, z in c4])
us = [22.4 + .5 * i for i in range(31)]; vs = [ZC + v for v in (-13, -11, -9.5, -8.2, -7.1, -6.2, -5.5, -5.05, -4.65, -4, -3.2, -2.4, -1.6, -.8, 0, .8, 1.6, 2.4, 3.2, 4, 4.65, 5.05, 5.5, 6.2, 7.1, 8.2, 9.5, 11, 13)]
far_u = [37.4, 39, 41, 44, 48, 53, 60, 70]; lo, hi = [ZC - 40, ZC - 31, ZC - 24, ZC - 18.5, vs[0]], [vs[-1], ZC + 18.5, ZC + 24, ZC + 31, ZC + 40]
gmesh(us, vs, .34, lambda x, z: x < 27 and abs(z - ZC) < 4.6); gmesh(far_u, lo[:-1] + vs + hi[1:], .05); gmesh([us[0], 26, 30, 34, us[-1]], lo, .05); gmesh([us[0], 26, 30, 34, us[-1]], hi, .05)
for s in (-1, 1):   # 擋土牆一段比一段低，最後埋進土坡
    for x0, L, top in ((22.4, 2.3, 2.62), (24.72, 2.2, 2.46), (26.94, 2.1, 2.02), (29.06, 1.9, 1.66)):
        z = ZC + s * 4.78 + r.uniform(-.02, .02); t = top + r.uniform(-.03, .03); q = r.uniform(.44, .54); B.box('O', 's_l4_conc', (L, t + .5, .34), T(x0 + L / 2, (t - .5) / 2, z) @ RZ(r.uniform(-.5, .5)), .02, (q, q, q * .97, .62), .5, uvs=.5); B.box('O', 's_l4_conc', (L + .04, .12, .46), T(x0 + L / 2, t + .05, z), .02, (q * .9, q * .9, q * .88, .7), .4, uvs=.5)
        if x0 < 27: solid((x0 + L / 2, 1.2, z), (L / 2, 1.3, .2), 'concrete', 'shell')
for s in (-1, 1): B.box('O', 'metalpaint', (6.4, .07, .055), T(25.2, .075, ZC + s * .38) @ RZ(.4), .006, (.17, .13, .10, .9), .5)
for i in range(8): B.box('O', 'woodpaint', (.20, .06, 1.35), T(22.7 + i * .74, .015, ZC + r.uniform(-.05, .05)) @ RY(r.uniform(-4, 4)), .008, (.12, .10, .08, .95), .5)
coal('O', 25.5, -5.1, 1.35, .95, 60); coal('O', 23.7, 2.2, .8, .5, 30); p('O', 'coalcart', 25.2, .85, 40, tilt=('X', 60))
def rig(x, z, h=6.2):   # 廢棄的卸煤架：霧裡的輪廓
    C = (.10, .105, .10, .8); y = gy(x, z) - .3
    for a in (-1, 1):
        for b in (-1, 1): B.box('O', 'metalpaint', (.2, h, .2), T(x + a * 1.3, y + h / 2, z + b * 1.2), .01, C, .25)
        for k in (.34, .66, 1): B.box('O', 'metalpaint', (.14, .16, 2.5), T(x + a * 1.3, y + h * k, z), .01, C, .25); B.box('O', 'metalpaint', (2.7, .16, .14), T(x, y + h * k, z + a * 1.2), .01, C, .25)
        B.box('O', 'metalpaint', (.09, 3.3, .09), T(x + a * 1.3, y + h * .5, z) @ RX(a * 49), .008, C, .2)
    B.box('O', 'metalpaint', (2.2, 1.5, 2.0), T(x, y + h + .75, z), .03, C, .25); B.box('O', 'metalpaint', (5.6, .14, .9), T(x - 3.4, y + h - 1.0, z - .1) @ RZ(28), .02, C, .25)
rig(35.2, 4.9)
for s in (-1, 1): B.box('O', 's_l4_conc', (.52, 2.66, .07), T(22.22, 1.32, ZC + s * 1.335), .01, (.46, .46, .45, .6), .8, uvs=.5)
B.box('O', 's_l4_conc', (.52, .07, 2.74), T(22.22, 2.60, ZC), .01, (.46, .46, .45, .6), .8, uvs=.5)
def pole(x, z, a): y = gy(x, z); B.cyl('O', 'woodpaint', (x, y - .3, z), (x + a, y + 7.2, z), .12, 8, (.16, .13, .10, .9), .25); B.box('O', 'woodpaint', (.12, .14, 1.7), T(x + a * .9, y + 6.6, z), .01, (.16, .13, .10, .9), .25); return [(x + a * .9, y + 6.72, z + k) for k in (-.7, .7)]
A1, A2 = pole(30.6, -8.4, .1), pole(46.5, -6.6, -.25)
for a, b in zip(A1, A2): sweep('O', 'metalpaint', [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 3.6 * t * (1 - t), a[2] + (b[2] - a[2]) * t) for t in (i / 12 for i in range(13))], .017, 4, (.05, .05, .05, .6), .05)
def forest():
    q = type(r)(12); out = []; pts = []
    def add(v, x, z, s, tilt=0., dr=0.): out.append([v, round(x, 2), round(gy(x, z) - .04, 2), round(z, 2), round(s, 3), round(q.uniform(0, 360), 1), round(tilt, 1), round(dr, 1)])
    for _ in range(6000):
        x, z = q.uniform(23.5, 66), q.uniform(ZC - 36, ZC + 36); d = abs(z - ZC); gap = 3.0 if x < 44 else 3.9
        if d < 2.6 + .05 * max(0, x - 30) + (3.8 if x < 31 else 0) or math.hypot(x - 35.2, z - 4.9) < 2.6 or any((x - a) ** 2 + (z - b) ** 2 < gap * gap for a, b in pts): continue
        pts.append((x, z)); add(q.choices((0, 1, 2, 3, 4, 5, 7, 8), (.22, .16, .18, .12, .10, .12, .06, .04))[0], x, z, q.uniform(.78, 1.2), q.uniform(4, 13) if q.random() < .16 else q.uniform(0, 3), q.uniform(0, 360))
    for _ in range(60):
        x, z = q.uniform(23, 44), ZC + q.choice((-1, 1)) * q.uniform(5.3, 12) if q.random() < .6 else ZC + q.uniform(-6, 6)
        if x < 31.5 and abs(z - ZC) < 5.2: continue
        add(q.choice((9, 10, 11, 11, 12, 12)), x, z, q.uniform(.7, 1.2))
    print('forest', len(pts), len(out)); return out
TREES = forest()

# 網格組省著用：門檻併進隔壁有同材質的那一間，小儲間的踢腳板與零星一兩張紙拿掉
for a, b, k, t_ in (('N', 'P1', 'concrete', 0), ('F', 'R', 'concrete', 0), ('E2', 'B', 'concrete', 0), ('A0', 'A0', 'metal', 'metalpaint'), ('P2', 'P2', 'metal', 'metalpaint')):
    t_ = t_ or k
    if (a, k) in B.parts and (b, t_) in B.parts:
        q, o = B.parts.pop((a, k)), B.parts[(b, t_)]; i0 = len(o['v']); o['f'] += [tuple(i + i0 for i in f) for f in q['f']]; [o[t].extend(q[t]) for t in ('v', 'n', 'uv', 'c', 'ch')]
for k in (('E1', 'woodpaint'), ('E2', 'woodpaint'), ('E3', 'woodpaint'), ('A', 'paper'), ('A', 'brickloose'), ('P1', 'paper'), ('P2', 'paper'), ('R', 'wall'), ('N', 'brickloose'), ('K', 'brickloose')): B.parts.pop(k, None)

sun = dict(dir=[.3, -.9, .2], color=[1, 1, 1], strength=0, angle=2); sky = dict(color=[.78, .88, 1.0], strength=.34, dome=dict(far='l4_far', tree=[.015, .0165, .018], fog=dict(col=[.150, .168, .186], up=[.60, .42, .62, .30], k=.040, box=[10.4, -.2, -3.3, 22.2, 3.2, .2])))
# 鍋爐側面的走道燈：放在最後才加，前面隨機擺的碎料位置才不會跟著變
for x_, s_, w_ in ((-10.2, 1, 46), (10.2, -1, 46)): bulkhead('B', 'z', x_, 1.35, 2.75, s_, w_, (1, .90, .76), 'emi_bulb')
for (c_, m_), q in B.parts.items():   # 紙是舊的：煤灰和潮氣，燈一亮不能是整張死白
    if m_ == 'paper': q['c'] = [(a * .50, b * .48, c * .43, d) for a, b, c, d in q['c']]
D.export('l3', dict(name='鍋爐層', sun=sun, sky=sky, lamps=lamps, on=True, emi=EMI, trees=TREES, albedo=dict(ground=(.105, .088, .070), s_l4_conc=(.19, .175, .16), wallup=(.19, .21, .20), tileup=(.26, .29, .29), ceil=(.17, .175, .17), metalpaint=(.14, .15, .135), concrete=(.24, .235, .22), woodpaint=(.2, .18, .15)), probe=dict(step=.8, ys=(.3, 1.2, 2.1, 3.2, 4.6))), size=1024 if DRAFT else 2048, dens=44 if DRAFT else 64)
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props', len(lamps), 'lamps')
