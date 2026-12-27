# -*- coding: utf-8 -*-
"""第二關「日光大廳」。執行：blender -b --factory-startup -P tools/level/l2.py
太陽從西北高處來：玩家進門往北看時光束迎面斜下，迴廊上的狙擊手背光成剪影。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time, json, random
import numpy as np
from mathutils import Matrix, Vector
from lib import Builder, cuts; from arch import Arch, WHITE; from dress import Dress
t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); FINAL = '--final' in sys.argv
B = Builder(22); box0 = B.box; B.box = lambda cell, mat, size, M=None, ch=.006, col=(1, 1, 1, .3), lm=.7, *a, **k: box0(cell, mat, size, M, ch, col, lm * {'woodpaint': .75, 'concrete': .78, 'p_shelf': .8}.get(mat, 1), *a, **k)   # 大廳面積大，木作與線腳讓出光照面積給牆和地
A = Arch(B); D = Dress(A); r = B.rng; T = lambda x, y, z: Matrix.Translation((x, y, z)); RO = lambda a, k: Matrix.Rotation(math.radians(a), 4, k)
BLUE, GREEN, TEAL, OLIVE, ROSE = (.130, .148, .158), (.114, .146, .166), (.142, .153, .152), (.126, .150, .156), (.146, .148, .156); NEU = (.338, .340, .322)   # NEU：沒有陽光的房間上半牆要偏暖一點，不然日光燈加天光會整間發藍
# 下半牆偏冷的鋼藍灰：陽光的暖反光疊上去才不會變成橄欖色
SUN = Vector((.489, -.682, .543)).normalized(); GY = 2.6; TOP = 9.0

def thin(n, k):
    """同一種擺很多件的道具，在這一關減面。先把為了貼圖切開的接縫焊回去再收邊；法線拆進兩層 UV，跟著一起內插。"""
    d = D.load(n); V, F = d['V'], d['F']; _, one, inv = np.unique(np.round(V * 4000).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); g = inv[F]; F = F[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
    me = bpy.data.meshes.new('t'); me.from_pydata(V[one].tolist(), [], inv[F].tolist())
    for nm, a in (('a', d['UV']), ('b', d['LM']), ('c', d['N'][:, :2]), ('d', d['N'][:, 1:])): me.uv_layers.new(name=nm).data.foreach_set('uv', a[F.ravel()].astype(np.float32).ravel())
    o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = k; m.use_collapse_triangulate = True; bpy.context.view_layer.update()
    q = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); L = len(q.loops); vi = np.empty(L, np.int32); q.loops.foreach_get('vertex_index', vi); co = np.empty(len(q.vertices) * 3, np.float32); q.vertices.foreach_get('co', co); uv = {}
    for nm in 'abcd': uv[nm] = np.empty(L * 2, np.float32); q.uv_layers[nm].data.foreach_get('uv', uv[nm]); uv[nm] = uv[nm].reshape(-1, 2)
    N = np.concatenate([uv['c'], uv['d'][:, 1:]], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; P = co.reshape(-1, 3)[vi].reshape(-1, 3, 3); fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9; fn = np.repeat(fn, 3, 0)
    hard = (N * fn).sum(1) < .80; N[hard] = fn[hard]   # 方正的家具被平滑過頭，抽屜面上會出現三角形的假摺角
    row = np.concatenate([co.reshape(-1, 3)[vi], N, uv['a'], uv['b']], 1); u, inv = np.unique(np.round(row, 5), axis=0, return_inverse=True)
    D.lib[n] = {**d, 'V': u[:, :3], 'N': u[:, 3:6], 'UV': u[:, 6:8], 'LM': u[:, 8:10], 'F': inv.reshape(-1, 3)}; print('thin', n, len(d['F']), '->', L // 3); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.meshes.remove(q)
for n, k in (('crate', .42), ('shelf', .55), ('radiator', .6), ('gurney', .6), ('cabinet', .65), ('desk', .55), ('trolley', .65), ('stretcher', .7), ('chair', .8), ('settee', .8), ('bookcase', .75)): thin(n, k)
D.hull = [D.mkhull(random.Random(i), 7 + i % 3) for i in range(14)]   # 碎料一片一片加起來有七萬面，形狀粗一點看不出來

# ---------------------------------------------------------------- 房間
A.room('V', -4, 4, 12.2, 17.2, BLUE, 'ward', 'floor_tile', H=3.6, clm=.6, up=NEU)
A.room('H', -12, 12, -4, 12, GREEN, 'hall', 'floor_tile', H=TOP, ceil=False); A.room('G', -12, 12, -9, -4, GREEN, 'hall', 'floor_tile', H=TOP - GY, y=GY, ceil=False)
A.room('W', -18.4, -12.2, -4, 11.6, OLIVE, 'ward', 'floor_conc', H=3.2, clm=.6); A.room('W2', -18.4, -12.2, -9, -4.2, BLUE, 'corridor', 'floor_conc', H=5.6, clm=.6, up=NEU)
A.room('E', 12.2, 18.4, -3, 11.6, TEAL, 'ward', 'floor_tile', H=3.4, wall='walltile', clm=.6, up=NEU)
A.room('M', -12, -5, -16.4, -9.2, ROSE, 'ward', 'floor_conc', H=4.4, y=GY, clm=.6); A.room('X', 5, 12, -15.4, -9.2, BLUE, 'corridor', 'floor_conc', H=4, y=GY, clm=.6, up=NEU)
A.room('L', 6.6, 10.4, -18.4, -15.6, (.2, .2, .19), 'corridor', 'floor_conc', H=3, y=GY, wall='metalpaint', clm=.5)

# ---------------------------------------------------------------- 破損：柱腳、窗角、屋頂漏水處
bl = A.blob
for x, y, z, rr, a in ((-5.2, .3, 9.1, .75, 1.7), (5.2, .5, 5.0, .8, 1.6), (-5.2, .9, .9, .8, 1.2), (5.2, .25, .9, .6, 1.5), (5.2, 3.4, 9.1, .9, .9), (-5.2, 2.6, 5.0, .8, .9), (-12, .4, 7.2, 1.3, 1.6), (-12, .6, 1.0, 1.5, 1.4), (12, .5, 7.4, 1.6, 1.7), (12, .4, .8, 1.0, 1.3), (-7.2, .5, 12, 1.4, 1.5), (7.6, .4, 12, 1.2, 1.3), (1.9, .6, 12, .8, 1.0),
    (-12, 4.4, -1.5, 1.3, .9), (-12, 8.6, 5.0, 1.8, .95), (12, 7.6, 7.0, 2.2, 1.2), (12, 4.2, 11.2, 1.5, .9), (-9, 6.4, 12, 1.7, .9), (3.2, 6.6, 12, 1.5, .8), (9.2, 8.2, 12, 1.8, 1.0), (-7.4, .9, -4, 1.4, 1.5), (7.8, .6, -4, 1.2, 1.4), (3.9, 1.6, -4, .8, .9),
    (-10.6, 3.2, -9, 1.2, 1.3), (4.6, 3.0, -9, .9, 1.5), (-4.6, 5.2, -9, 1.1, .9), (10.8, 3.4, -9, 1.3, 1.2), (12, 3.3, -6.6, 1.2, 1.3), (-12, 3.1, -5.2, .9, 1.2), (12, 7.4, -7.0, 1.6, .9), (-12, 7.2, -6.0, 1.5, .8),
    (-4, .4, 13.4, .9, 1.4), (4, .5, 16.4, .9, 1.2), (1.8, .5, 12.2, .7, 1.1), (-18.4, .5, 3.0, 1.1, 1.4), (-18.4, .4, 9.8, .9, 1.2), (-12.2, .5, 4.6, 1.2, 1.4), (-15.0, .5, 11.6, 1.1, 1.3), (-15.6, 2.6, -4, 1.0, .9), (-18.4, 1.4, -6.8, 1.3, 1.2), (-14.6, 3.6, -9, 1.4, .9),
    (18.4, .5, 1.2, 1.1, 1.4), (15.2, .5, -3, 1.0, 1.2), (12.2, .4, 7.2, .9, 1.2), (18.4, 2.8, 8.0, 1.2, .8), (-12, 3.1, -11.0, .9, 1.2), (-5, 3.2, -14.4, 1.2, 1.4), (-9.6, 6.2, -16.4, 1.4, .9), (5, 3.1, -10.4, 1.1, 1.3), (12, 3.3, -13.4, 1.3, 1.4), (11.6, 3.0, -15.4, .8, 1.1)): bl(x, y, z, rr, a)
for q in A.rooms.values():
    for _ in range(int((q['x1'] - q['x0'] + q['z1'] - q['z0']) / 2.6)):
        e = r.random(); x, z = (r.uniform(q['x0'], q['x1']), r.choice((q['z0'], q['z1']))) if r.random() < .6 else (r.choice((q['x0'], q['x1'])), r.uniform(q['z0'], q['z1'])); bl(x, q['y'] + (r.uniform(0, .5) if e < .55 else r.uniform(.72, 1) * q['H']), z, r.uniform(.4, .95), r.uniform(.5, .88))

# ---------------------------------------------------------------- 牆
win = lambda u, w=1.6, h=1.9, sill=.9, rows=3: dict(kind='window', u=u, w=w, h=h, sill=sill, rows=rows); hw = lambda u: win(u, 1.7, 3.0, 1.1, 5)
door = lambda u, w=1.1, h=2.15, leaf=None, sill=0: dict(kind='door', u=u, w=w, h=h, leaf=leaf or [], sill=sill); hole = lambda u, w, h, sill=0: dict(kind='hole', u=u, w=w, h=h, sill=sill)
lf = lambda hinge, side, ang, **k: dict(hinge=hinge, side=side, ang=ang, **k); UP, GUP, LOW, MUP = (3.6, .36), (5.0, .42), (2.0, .6), (4.6, .55)
half = lambda w: (w - .06) / 2 - .002
def wall(*a, **k): A.wall(*a[:8], a[8] + .03, *a[9:], **k)   # 牆頂伸進天花一點，兩片網格的接縫才不會漏出外面的亮天空
fallen = T(.95, .075, 11.55) @ RO(9, 'Y') @ RO(-3.2, 'Z') @ RO(-88.5, 'X')   # 倒在門內側的那一扇，墊著碎磚微微翹起
wall('x', 12.1, -4.1, 4.1, 'H', 'V', [door(0, 2.5, 2.7, [lf(-1, 1, 64, w=half(2.5)), dict(M=fallen, w=half(2.5))])], .2, TOP, upper=UP)
wall('x', 12.2, -12.4, -4.1, 'H', None, [], .4, TOP, upper=UP); wall('x', 12.2, 4.1, 12.4, 'H', None, [], .4, TOP, upper=UP)
wall('x', 17.4, -4.4, 4.4, 'V', None, [door(0, 1.9, 2.45, [lf(-1, -1, 1.5, w=half(1.9)), lf(1, -1, 0, w=half(1.9))])], .4, 3.6, upper=LOW); wall('z', -4.2, 12.2, 17.6, None, 'V', [win(14.9, 2.0, 2.0, .95)], .4, 3.6, upper=LOW); wall('z', 4.2, 12.2, 17.6, 'V', None, [win(14.9, 2.0, 2.0, .95)], .4, 3.6, upper=LOW)
A.wall('z', -12.1, -4.1, 12.0, 'W', 'H', [door(9.4, 1.3, 2.2, [lf(1, -1, 82)])], .2, 3.6, upper=(2.4, .7)); wall('z', -12.2, -4.2, 12.4, None, 'H', [hw(-1.5), hw(2.95), hw(7.05)], .4, TOP - 3.6, y0=3.6, upper=UP)
hatch = win(4.0, 2.2, 1.15, 1.0, 1)
A.wall('z', 12.1, -4.1, 12.0, 'H', 'E', [door(9.9, 1.3, 2.2, [lf(-1, 1, 96)]), dict(hatch, kind='hole'), door(-1.6, 1.2, 2.2)], .2, 3.6, upper=(2.4, .7)); wall('z', 12.2, -4.2, 12.4, 'H', None, [hw(-1.5), hw(2.95)], .4, TOP - 3.6, y0=3.6, upper=UP)
A.wall('x', -4, -12, 12, None, 'H', [], .12, GY); A.portal('G', 'H', 'x', -4, 0, 24, TOP - GY, GY)
# 迴廊三扇拱窗：先挖矩形洞，拱腹在下面補；(中心 u, 寬, 窗台, 起拱高)，高度是世界座標
ARCH = [(0, 2.6, 3.35, 6.9), (-3.2, 2.1, 3.35, 6.35), (3.2, 2.1, 3.35, 6.35)]
# 往貨梯的破牆洞：洞口一圈灰泥先掉光，不然像切出來的。只給這一帶的牆用，撒碎料時不算
rim = [(Vector((x, GY + y, -9.1)), rr, 1.15) for y, a, b in ((.1, .75, .95), (.6, .95, .7), (1.1, .7, .9), (1.6, .9, .75), (2.1, .8, 1.0)) for x, rr in ((5.40, a), (6.90, b))] + [(Vector((x, GY + 2.12, -9.1)), rr, 1.1) for x, rr in ((5.8, .6), (6.35, .8))]; A.blobs += rim
wall('x', -9.2, -5, 5, None, 'G', [hole(u, w, ys + w / 2 - y0, y0 - GY) for u, w, y0, ys in ARCH], .4, TOP - GY, y0=GY, upper=GUP)
wall('x', -9.1, -12.1, -5, 'M', 'G', [door(-8.6, 1.7, 2.35, [lf(-1, -1, 84, w=half(1.7)), lf(1, -1, 52, w=half(1.7))])], .2, TOP - GY, y0=GY, upper=GUP)
brk = hole(6.15, 1.35, 2.05); wall('x', -9.1, 5, 12.1, 'X', 'G', [brk, door(9.4, 1.3, 2.2, [lf(1, -1, 104)])], .2, TOP - GY, y0=GY, upper=GUP)
wall('z', -12.1, -9.2, -4, 'W2', 'G', [door(-7.9, 1.25, 2.2, sill=GY)], .2, TOP, upper=GUP); wall('z', 12.2, -9.4, -4, 'G', None, [], .4, TOP - GY, y0=GY, upper=GUP)
wall('z', -12.2, -16.8, -9, None, 'M', [win(-14.6, 1.5, 2.5, .8, 4), win(-11.6, 1.5, 2.5, .8, 4)], .4, 4.4, y0=GY, upper=MUP); wall('x', -16.6, -12.4, -4.6, None, 'M', [win(-10.2, 1.5, 2.5, .8, 4), win(-7.2, 1.5, 2.5, .8, 4)], .4, 4.4, y0=GY, upper=MUP); wall('z', -4.8, -16.8, -9.2, 'M', None, [], .4, 4.4, y0=GY, upper=MUP)
wall('z', 4.8, -15.7, -9.2, None, 'X', [win(-12.7, 1.6, 1.9, .95)], .4, 4, y0=GY, upper=MUP); wall('z', 12.2, -15.7, -9, 'X', None, [], .4, 4, y0=GY, upper=MUP); wall('x', -15.5, 4.6, 12.4, 'L', 'X', [hole(8.5, 3.2, 2.7)], .2, 4, y0=GY, upper=MUP)
del A.blobs[-len(rim):]
wall('z', 6.5, -18.6, -15.6, None, 'L', [], .2, 3, y0=GY); wall('z', 10.5, -18.6, -15.6, 'L', None, [], .2, 3, y0=GY); wall('x', -18.5, 6.4, 10.6, None, 'L', [], .2, 3, y0=GY)
wall('z', -18.6, -4.2, 12, None, 'W', [win(u, 1.5, 1.75, .95) for u in (-1.7, 1.9, 5.5, 9.1)], .4, 3.2, upper=LOW); wall('x', 11.8, -18.8, -12, 'W', None, [], .4, 3.2, upper=LOW); wall('x', -4.1, -18.6, -12.2, 'W2', 'W', [door(-17.2, 1.15, 2.15, [lf(-1, -1, 88)])], .2, 5.6, upper=LOW)
wall('z', -18.6, -9.4, -4, None, 'W2', [win(-6.3, 1.4, 2.2, 1.7)], .4, 5.6, upper=LOW); wall('x', -9.2, -18.8, -12, None, 'W2', [win(-15.4, 1.4, 1.7, 3.3)], .4, 5.6, upper=LOW)
wall('z', 18.6, -3.4, 12, 'E', None, [win(u, 1.6, 1.8, 1.15) for u in (-.4, 3.9, 8.2)], .4, 3.4, upper=LOW); wall('x', -3.2, 12, 18.8, None, 'E', [], .4, 3.4, upper=LOW); wall('x', 11.8, 12, 18.8, 'E', None, [], .4, 3.4, upper=LOW)

# ---------------------------------------------------------------- 共用小工具
def W2D(axis, at): return (lambda u, y, n=0: (u, y, at + n)) if axis == 'x' else (lambda u, y, n=0: (at + n, y, u))
def panel(cell, mat, axis, at, us, ys, sg, col, lm=1., base=.14):
    """一片直立牆面；sg 是面朝的方向，破損跟著 blob 走。"""
    W = W2D(axis, at); B.grid(cell, mat, lambda u, v: W(u, v), us, ys, (0, 0, sg) if axis == 'x' else (sg, 0, 0), lambda p: (*col, A.dmg(Vector(p), base)), lm=lm)
def beam(cell, axis, at, u0, u1, y0, y1, w, col=GREEN, lm=.36):
    us = cuts(u0, u1, [], 1.4)
    for sg in (-1, 1): panel(cell, 'wall', axis, at + sg * w / 2, us, [y0, y1 + .04], sg, col, lm, .2)
    W = W2D(axis, at); B.grid(cell, 'wall', lambda u, v: W(u, y0, v), us, [-w / 2, w / 2], (0, -1, 0), lambda p: (*col, A.dmg(Vector(p), .2)), lm=lm)
def column(cell, x, z, w=.72, y0=0., y1=8.4, col=GREEN, c=.035):
    """方柱：四面細格吃 blob 破損，四角倒斜面；柱座與柱頭各疊兩層線腳。"""
    h = w / 2; vs = cuts(y0, y1, [y0 + 1.5], .42); f = lambda p: (*col, A.dmg(Vector(p), .16))
    for nx, nz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        for ys, k in (([v for v in vs if v <= 4.05], 1.), ([v for v in vs if v >= 3.6], .42)) if y0 < 3 else ((vs, .6),):
            B.grid(cell, 'wall', lambda u, v: (x + nx * h + nz * u, v, z + nz * h + nx * u), cuts(-h + c, h - c, [], .33), ys, (nx, 0, nz), f, lm=k)
    for sx in (-1, 1):
        for sz in (-1, 1): B.grid(cell, 'wall', lambda u, v: (x + sx * (h - c * u), v, z + sz * (h - c * (1 - u))), [0, 1], vs, (sx, 0, sz), f, lm=.5)
    for s, hh, y, ch, d in ((w + .20, .20, y0 + .10, .012, .55), (w + .10, .07, y0 + .235, .02, .5)): B.box(cell, 'concrete', (s, hh, s), T(x, y, z), ch, (.46, .45, .41, d), .8)
    for s, hh, y in ((w + .10, .10, y1 - .39), (w + .22, .12, y1 - .27), (w + .36, .21, y1 - .105)): B.box(cell, 'concrete', (s, hh, s), T(x, y, z), .012, (.56, .55, .51, .4), .45)
def pane(cell, P, x0, x1, y0, y1, n, full=.45, shard=.4):
    """窗玻璃：整片、碎片或全空，亂數決定。P(x, y) 回傳世界座標。"""
    k = r.random(); b = B.bucket(cell, 'glass'); ch = lambda: B.chart(.1, .1, .1); c = (1, 1, 1, r.uniform(.2, 1))
    if k < full: B.face(b, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], n, c, [(0, 0), (1, 0), (1, 1), (0, 1)], ch(), [(0, 0), (.1, 0), (.1, .1), (0, .1)])
    elif k < full + shard:
        cn = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]; m = Vector((r.uniform(x0, x1), r.uniform(y0, y1)))
        for i in range(4):
            if r.random() < .35: continue
            a, d = Vector(cn[i]), Vector(cn[(i + 1) % 4]); t = a.lerp(d, r.uniform(.3, .7)).lerp(m, r.uniform(.35, .85)); B.face(b, [P(*a), P(*d), P(*t)], n, c, [(0, 0), (1, 0), (.5, .6)], ch(), [(0, 0), (.1, 0), (.05, .1)])
def boards(cell, axis, at, u, w, y0, y1, n, out):
    """釘在窗上的木板：歪斜、留縫，縫裡漏光。"""
    W = W2D(axis, at)
    for i in range(n):
        y = y0 + (y1 - y0) * (i + .5) / n + r.uniform(-.05, .05); M = T(*W(u + r.uniform(-.08, .08), y, out)) @ (I4 if axis == 'x' else RO(90, 'Y')) @ RO(r.uniform(-7, 7), 'Z'); B.box(cell, 'woodpaint', (w + r.uniform(.1, .4), (y1 - y0) / n * r.uniform(.62, .86), .028), M, .004, (.19, .15, .11, .95), .6)
I4 = Matrix.Identity(4)

# ---------------------------------------------------------------- 圖集貼片（l2_deco.py 畫的指示牌、海報、卷宗、地毯）
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); DK = json.load(open(ROOT + '/bake/l2/deco2.json')); D.lib['deco2'] = dict(avg=DK['avg']); AT = DK['uv']; QUAD = ((0, 0), (1, 0), (1, 1), (0, 1))
def wm(axis, at, u, y, sg, tilt=0):
    """掛在牆上的座標系：原點在 (u, y)，x 往右、y 往上、z 朝室內。"""
    a, n, c = ((sg, 0, 0), (0, 0, sg), (u, y, at)) if axis == 'x' else ((0, 0, -sg), (sg, 0, 0), (at, y, u)); return Matrix(((a[0], 0, n[0], c[0]), (0, 1, 0, c[1]), (a[2], 0, n[2], c[2]), (0, 0, 0, 1))) @ RO(tilt, 'Z')
def uvof(key, a, b):
    """分區內的比例座標（左下角是原點）轉成圖集 UV；往內縮半格，不會吃到隔壁的顏色。"""
    x0, y0, x1, y1 = AT[key]; e = .0007; return (x0 + e + (x1 - x0 - 2 * e) * a, y1 - e - (y1 - y0 - 2 * e) * b)
def decal(cell, key, M, w, h, off=0., lm=.6, sub=(0, 0, 1, 1), col=(1, 1, 1, 1)):
    B.face(B.bucket(cell, 'p_deco2'), [M @ Vector(((a - .5) * w, (b - .5) * h, off)) for a, b in QUAD], M.to_3x3() @ Vector((0, 0, 1)), col, [uvof(key, sub[0] + (sub[2] - sub[0]) * a, sub[1] + (sub[3] - sub[1]) * b) for a, b in QUAD], B.chart(w, h, lm), [(a * w, b * h) for a, b in QUAD])
def plaque(cell, key, M, w, h, t=.03, mat='woodpaint', rim=(.10, .08, .06, .8), both=False, lm=.6, col=(1, 1, 1, 1)):
    """有厚度的牌子、相框：板子加正面貼圖。"""
    B.box(cell, mat, (w + .02, h + .02, t), M @ T(0, 0, t / 2), .004, rim, .3, skip=((2, 1), (2, -1)) if both else ((2, 1),)); decal(cell, key, M, w, h, t + .001, lm, col=col)
    if both: decal(cell, key, M @ RO(180, 'Y'), w, h, .001, lm, col=col)
def sw(i): return lambda a, b: uvof('swatch', (i + .25 + .5 * a) / 8, .25 + .5 * b)   # 純色票：0 棕瓶 1 白 2 綠瓶 3 牛皮紙 4 黑 5 米紙 6 暗紅 7 黃銅
def tbox(cell, size, M, fu, side, lm=.3, col=(1, 1, 1, 1)):
    """貼圖方塊：fu 貼前後兩面、side 貼頂面與左右；底面不做。"""
    h = [k / 2 for k in size]; b = B.bucket(cell, 'p_deco2'); R3 = M.to_3x3()
    for ax, d in ((2, 1), (2, -1), (0, 1), (0, -1), (1, 1)):
        o = [k for k in range(3) if k != ax]; q = []
        for a, c in QUAD: t = [0, 0, 0]; t[ax] = d * h[ax]; t[o[0]] = (a * 2 - 1) * h[o[0]]; t[o[1]] = (c * 2 - 1) * h[o[1]]; q.append(M @ Vector(t))
        n = [0, 0, 0]; n[ax] = d; f = fu if ax == 2 else side; B.face(b, q, R3 @ Vector(n), col, [f(a, c) for a, c in QUAD], B.chart(size[o[0]], size[o[1]], lm), [(a * size[o[0]], c * size[o[1]]) for a, c in QUAD])
def files(cell, M, w, hh=.33, d=.30, full=.5):
    """一層架子的卷宗：有整排、有只剩幾本斜靠、有空的。M 的原點在層板中央。"""
    e = r.random()
    if e > .86: return
    L = min(.95, w) * (1 if e < full else r.uniform(.3, .75)); s0 = r.uniform(0, 1 - L / .95); sd = r.choice((-1, 1)); x = sd * (w - L) / 2
    tbox(cell, (L, hh, d), M @ T(x, hh / 2, r.uniform(-.04, .05)), lambda a, b: uvof('files', s0 + a * L / .95, b), sw(3)); x -= sd * (L / 2 + .03)
    for i in range(r.randrange(0, 4) if L < w - .25 else 0):
        k = r.choice((3, 5, 3, 6, 7)); a = r.uniform(10, 26); th = r.uniform(.025, .05); x -= sd * .075; tbox(cell, (th, hh * .88, d * .9), M @ T(x, hh * .43, r.uniform(-.03, .05)) @ RO(-sd * a, 'Z'), sw(k), sw(k), .2)
def filing(cell, x, z, yaw=0, out=(), lean=0):
    """四抽鐵櫃，out＝((第幾抽, 拉出幾公尺), …)。共用的 filing 抽屜面減面後變成角錐，近看像陰影算錯。"""
    M = T(x, A.rooms[cell]['y'], z) @ RO(yaw, 'Y') @ RO(lean, 'Z'); w, h, d = .40, 1.32, .64; k0 = r.uniform(.85, 1.12); g = (.128 * k0, .150 * k0, .122 * k0, r.uniform(.35, .7)); q = M.to_quaternion()
    b = lambda sx, sy, sz, px, py, pz, ch=.004, c=None, l=.5, **k: B.box(cell, 'metalpaint', (sx, sy, sz), M @ T(px, py, pz), ch, c or g, l, **k)
    b(w, h - .05, d, 0, h / 2 + .025, 0, .008, skip=((1, -1),)); b(w - .04, .05, d - .04, 0, .025, 0, .002, (.045, .045, .04, .4), .2); B.collide(M @ Vector((0, h / 2, 0)), (w / 2, h / 2, d / 2), 'metal', 'prop', (q.x, q.y, q.z, q.w))
    for i in range(4):
        e = dict(out).get(i, 0); y = .222 + i * .310; f = d / 2 + e; b(w - .03, .292, .022, 0, y, f + .011, .006); b(.12, .02, .026, 0, y + .03, f + .035, .006, (.40, .40, .37, .55), .15); b(.088, .042, .006, 0, y + .092, f + .024, .001, (.52, .50, .43, .3), .15)
        if not e: continue
        for s in (-1, 1): b(.012, .20, e, s * (w / 2 - .034), y - .03, d / 2 + e / 2, .002, l=.3)
        b(w - .07, .012, e, 0, y - .128, d / 2 + e / 2, .002, l=.3); B.collide(M @ Vector((0, y, d / 2 + e / 2)), (w / 2, .14, e / 2), 'metal', 'prop', (q.x, q.y, q.z, q.w)); n = int(e / .028)
        for j in range(n): c = sw(r.choice((3, 5, 3, 3))); tbox(cell, (w - .10, r.uniform(.17, .215), .009), M @ T(0, y - .025, d / 2 + .02 + (j + .5) * (e - .03) / n) @ RO(r.uniform(-7, 7), 'X'), c, c, .2)
def bottle(cell, x, y, z, rr, h, k, lying=0):
    """七邊形藥瓶：瓶身、瓶肩、瓶頸、瓶蓋；k 是色票編號。"""
    b = B.bucket(cell, 'p_deco2'); n = 7; M = T(x, y, z) @ (RO(r.uniform(0, 360), 'Y') @ T(0, rr, 0) @ RO(90, 'X') if lying else I4); ch = B.chart(6.283 * rr, h, .3); R3 = M.to_3x3(); cs = [(math.cos(i / n * 6.28318), math.sin(i / n * 6.28318)) for i in range(n + 1)]
    for (r0, y0), (r1, y1), s in (((rr, 0), (rr, h * .68), k), ((rr, h * .68), (rr * .42, h * .80), k), ((rr * .42, h * .80), (rr * .42, h * .88), k), ((rr * .52, h * .86), (rr * .52, h), 4 if k != 1 else 6)):
        for i in range(n): (a, c), (e, g) = cs[i], cs[i + 1]; f = sw(s); up = (r0 - r1) / max(y1 - y0, .001); B.face(b, [M @ Vector(p) for p in ((a * r0, y0, c * r0), (e * r0, y0, g * r0), (e * r1, y1, g * r1), (a * r1, y1, c * r1))], R3 @ Vector((a + e, up * 2, c + g)), (1, 1, 1, 1), [f(*q) for q in QUAD], ch, [(i / n * 6.283 * rr, y0), ((i + 1) / n * 6.283 * rr, y0), ((i + 1) / n * 6.283 * rr, y1), (i / n * 6.283 * rr, y1)], [R3 @ Vector((a, up, c)), R3 @ Vector((e, up, g)), R3 @ Vector((e, up, g)), R3 @ Vector((a, up, c))])
    f = sw(4 if k != 1 else 6); B.face(b, [M @ Vector((a * rr * .52, h, c * rr * .52)) for a, c in cs[:-1]], R3 @ Vector((0, 1, 0)), (1, 1, 1, 1), [f(.5, .5)] * n, ch, [(0, h)] * n)
def bottles(cell, M, w, d, n):
    """一排高矮不一的藥瓶和紙盒，留幾個空位、倒一兩瓶。"""
    x = -w / 2 + .05
    while x < w / 2 - .05 and n > 0:
        if r.random() < .28: x += r.uniform(.04, .14); continue
        rr = r.uniform(.022, .042); p = M @ Vector((x + rr, 0, r.uniform(-d, d) * .3)); n -= 1
        if r.random() < .18: k = r.choice((1, 5, 6)); a = r.uniform(.07, .12); tbox(cell, (a, a * r.uniform(.5, 1.1), .05), M @ T(x + a / 2, a * .3, r.uniform(-d, d) * .3) @ RO(r.uniform(-20, 20), 'Y'), sw(k), sw(k), .2); x += a + .02; continue
        bottle(cell, p.x, p.y, p.z, rr, rr * r.uniform(3.4, 5.4), r.choice((0, 0, 0, 1, 2, 2, 1)), r.random() < .08); x += rr * 2 + r.uniform(.008, .05)
def vitrine(cell, x, z, yaw, w=1.25, h=1.95, d=.42):
    """藥品玻璃櫃：下半櫃體、上半玻璃與層板，玻璃有破。"""
    fy = A.rooms[cell]['y']; M = T(x, fy, z) @ RO(yaw, 'Y'); c = lambda k=1.: (.50 * k, .52 * k, .48 * k, r.uniform(.4, .8)); q = lambda sx, sy, sz, px, py, pz, ch=.004, k=1., l=.45: B.box(cell, 'woodpaint', (sx, sy, sz), M @ T(px, py, pz), ch, c(k), l)
    q(w, .74, d, 0, .37, 0, .006); q(w + .04, .03, d + .04, 0, .755, 0); q(w + .05, .05, d + .05, 0, h - .025, 0, .008); q(w - .04, h - .8, .015, 0, .77 + (h - .8) / 2, -d / 2 + .012, .001, .8)
    for s in (-1, 1):
        for e in (-1, 1): q(.038, h - .8, .038, s * (w / 2 - .019), .77 + (h - .8) / 2, e * (d / 2 - .019), .003)
        q(w / 2 - .03, .62, .02, s * w / 4, .37, d / 2 + .008, .004, .93); B.box(cell, 'metal', (.02, .09, .02), M @ T(s * .05, .42, d / 2 + .03), .003, (.1, .1, .09, .4), .2)
    q(.03, h - .8, .03, 0, .77 + (h - .8) / 2, d / 2 - .015, .003); n = 3
    for i in range(n): y = .77 + (h - .82) * i / n; q(w - .05, .014, d - .05, 0, y + .007, 0, .001, .9, .35); bottles(cell, M @ T(0, y + .014, 0), w - .1, d - .1, r.randrange(4, 9))
    for s in (-1, 1): P = lambda a, b: M @ Vector((a, b, d / 2 - .012)); a, b = sorted((s * .018, s * (w / 2 - .04))); pane(cell, P, a, b, .79, h - .06, M.to_3x3() @ Vector((0, 0, 1)), .35, .5)
    e = M.to_quaternion(); B.collide(M @ Vector((0, h / 2, 0)), (w / 2, h / 2, d / 2), 'wood', 'prop', (e.x, e.y, e.z, e.w))
def curtain(cell, axis, at, u, w, y0, y1, sg, rip=.35, out=.10):
    """破窗簾：直褶、下緣撕得高低不齊。"""
    M = wm(axis, at, u, 0, sg); n, m = 12, 5; ph = r.random() * 6; bot = []; k = r.uniform(0, rip)
    for i in range(n + 1): k = max(0, min(.8, k + r.gauss(0, rip * .5))); bot.append(k)
    off = lambda a, t: out + .045 * math.sin(a * 6.283 * 3.2 + ph) * (.45 + .55 * t); b = B.bucket(cell, 'p_deco2'); ch = B.chart(w, y1 - y0, .45); R3 = M.to_3x3()
    V = lambda i, j: (lambda a, t: (M @ Vector(((a - .5) * w * (1 - .05 * t), y1 - t * (y1 - y0), off(a, t))), R3 @ Vector((-(off(a + .01, t) - off(a - .01, t)) / (.02 * w), 0, 1)), uvof('curtain', a, 1 - t), (a * w, (1 - t) * (y1 - y0))))(i / n, (1 - bot[i]) * j / m)
    for i in range(n):
        for j in range(m): q = [V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1)]; B.face(b, [k[0] for k in q], q[0][1], (1, 1, 1, 1), [k[2] for k in q], ch, [k[3] for k in q], [k[1] for k in q])
    B.cyl(cell, 'metal', M @ Vector((-w / 2 - .12, y1 + .01, out)), M @ Vector((w / 2 + .12, y1 + .01, out)), .012, 6, (.1, .09, .08, .5), .2)
def mould(cell, axis, at, u, y, w, h, sg, k=.075, col=(.54, .53, .49, .42), lm=.25):
    """牆上的矩形線板，讓挑高的空牆有分割。"""
    M = wm(axis, at, u, y, sg)
    for s in (-1, 1): B.box(cell, 'concrete', (w, k, .035), M @ T(0, s * (h - k) / 2, .017), .008, col, lm, skip=((2, -1),)); B.box(cell, 'concrete', (k, h - 2 * k, .035), M @ T(s * (w - k) / 2, 0, .017), .008, col, lm, skip=((2, -1),))
def cable(cell, pts, rr=.011, col=(.035, .035, .038, .15), step=.55, wob=.05):
    """沿路徑拉的黑電纜：平滑加一點亂彎，貼在地上。"""
    p = [Vector(q) for q in pts]; out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]; n = max(1, round((c - b).length / step))
        for k in range(n): t = k / n; q = .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); q.y = b.y + (c.y - b.y) * t; out.append(q + (Vector((r.uniform(-wob, wob), 0, r.uniform(-wob, wob))) if k else Vector()))
    out.append(p[-1])
    for a, b in zip(out, out[1:]): B.cyl(cell, 'metal', a, b, rr, 5, col, .2)
FNT = bpy.data.fonts.load(ROOT + '/bake/l2/title.ttf')
def glyph(cell, ch, M, size, depth=.05, col=(.44, .35, .18, .14)):
    """立體金屬字：Blender 文字物件轉網格。"""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = ch; cu.font = FNT; cu.size = size; cu.extrude = depth / 2; cu.bevel_depth = .006; cu.bevel_resolution = 0; cu.resolution_u = 2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.calc_loop_triangles(); V, N, F = [], [], []
    for t in me.loop_triangles:
        if t.normal.z < -.5: continue   # 貼牆那面看不到
        i = len(V); V += [me.vertices[k].co[:] for k in t.vertices]; N += [t.normal[:]] * 3; F.append((i, i + 1, i + 2))
    V, N, F = np.array(V, np.float32), np.array(N, np.float32), np.array(F, np.int64); top = N[F[:, 0], 2] > .5
    for f, k in ((F[top], 1.), (F[~top], .35)): q = f.ravel(); B.mesh(cell, 'metalpaint', V[q], N[q], V[q][:, :2] * 1.5, np.arange(len(q)).reshape(-1, 3), M, col, np.clip(V[q][:, :2] / size * .9 + .5, 0, 1), size, k)
    bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return len(F)

# ---------------------------------------------------------------- 拱窗：拱腹補面、拱圈、窗櫺、玻璃
for u, w, y0, ys in ARCH:
    R = w / 2; yt = ys + R; n = 14; zi, zo = -9.0, -9.4; bk = B.bucket('G', 'wall'); ch = B.chart(w, R, .8); ch2 = B.chart(math.pi * R, .4, .8); pt = [(u - R * math.cos(i / n * math.pi), ys + R * math.sin(i / n * math.pi)) for i in range(n + 1)]
    for i, (p, q) in enumerate(zip(pt, pt[1:])):
        pts = [(p[0], p[1], zi), (q[0], q[1], zi), (q[0], yt, zi), (p[0], yt, zi)]; pts = [k for j, k in enumerate(pts) if j == 0 or (Vector(k) - Vector(pts[j - 1])).length > 1e-4]
        B.face(bk, pts, (0, 0, 1), [(*GREEN, A.dmg(Vector(k), .2)) for k in pts], [(k[0], k[1] - GY) for k in pts], ch, [(k[0] - u + R, k[1] - ys) for k in pts])
        m = Vector((u - (p[0] + q[0]) / 2, ys - (p[1] + q[1]) / 2, 0)).normalized(); a0, a1 = i / n * math.pi * R, (i + 1) / n * math.pi * R; L = [(a0, 0), (a1, 0), (a1, .4), (a0, .4)]
        B.face(bk, [(*p, zi), (*q, zi), (*q, zo), (*p, zo)], m, (*A.rooms['G']['up'], .3), L, ch2, L)
        c = Vector((u, ys)); a, b = Vector(p), Vector(q); o = lambda k, e: c + (k - c) * (1 + e / R)   # 拱圈線腳：貼在室內牆面的一圈
        for e0, e1, d in ((.0, .16, .05), (.16, .22, .085)):
            f = [o(a, e0), o(b, e0), o(b, e1), o(a, e1)]; B.face(B.bucket('G', 'concrete'), [(*k, zi + d) for k in f], (0, 0, 1), (.55, .54, .5, .45), [tuple(k) for k in f], B.chart(.2, .2, .5), [(0, 0), (.2, 0), (.2, .2), (0, .2)])
            for x, y, nn in ((o(a, e0), o(b, e0), m), (o(a, e1), o(b, e1), -m)): B.face(B.bucket('G', 'concrete'), [(*x, zi), (*y, zi), (*y, zi + d), (*x, zi + d)], nn, (.5, .49, .45, .5), [(0, 0), (.3, 0), (.3, d), (0, d)], B.chart(.2, .1, .3), [(0, 0), (.2, 0), (.2, .1), (0, .1)])
        B.cyl('G', 'metalpaint', (*(c + (a - c) * .985), -9.2), (*(c + (b - c) * .985), -9.2), .035, 6, (.10, .11, .105, .7), .3)
        if i % 3 == 1 or (i % 3 == 2 and w > 2.3): B.cyl('G', 'metalpaint', (u, ys, -9.2), (*(c + (a - c) * .97), -9.2), .016, 6, (.10, .11, .105, .7), .3)
    for s in (-1, 1):
        B.box('G', 'concrete', (.16, ys - y0, .05), T(u + s * (R + .08), (ys + y0) / 2, zi + .025), .008, (.55, .54, .5, .45), .6); B.box('G', 'concrete', (.06, ys - y0, .085), T(u + s * (R + .19), (ys + y0) / 2, zi + .042), .008, (.55, .54, .5, .45), .5); B.box('G', 'metalpaint', (.06, ys - y0, .07), T(u + s * (R - .03), (ys + y0) / 2, -9.2), .006, (.10, .11, .105, .7), .4)
    B.box('G', 'concrete', (w + .5, .09, .62), T(u, y0 - .03, -9.13), .014, (.5, .49, .45, .6), .9); nx = 4 if w > 2.3 else 3; ny = 4; P = lambda x, y: (x, y, -9.2); hh = ys - y0
    for i in range(1, nx): B.box('G', 'metalpaint', (.034, hh, .05), T(u - R + w * i / nx, (ys + y0) / 2, -9.2), .004, (.10, .11, .105, .7), .3)
    for j in range(ny + 1): B.box('G', 'metalpaint', (w - .06, .075 if j == ny else .034, .055), T(u, y0 + .02 + (hh - .02) * j / ny, -9.2), .004, (.10, .11, .105, .7), .3)
    for i in range(nx):
        for j in range(ny): pane('G', P, u - R + w * i / nx + .02, u - R + w * (i + 1) / nx - .02, y0 + hh * j / ny + .02, y0 + hh * (j + 1) / ny - .02, (0, 0, 1), .30, .45)
    B.collide((u, (y0 + yt) / 2, -9.2), (R, (yt - y0) / 2, .03), 'glass', 'glass')
# 拱窗外看得到音樂室與貨梯間的外牆；不補的話會從背面看穿到室內
panel('G', 'concrete', 'z', -4.6, cuts(-16.8, -9.4, [], 1.5), cuts(0, 7.2, [], 1.5), 1, (.42, .41, .38), .2, .5); panel('G', 'concrete', 'z', 4.6, cuts(-15.7, -9.4, [], 1.5), cuts(0, 6.8, [], 1.5), -1, (.42, .41, .38), .2, .5)
for e in (-1, 1):   # 門廳的窗看得到大廳與側翼的南面
    for x0, x1, z, h in ((4.4, 12.4, 12.4, 9.4), (12.4, 18.8, 12.2, 3.7)): panel('V', 'concrete', 'x', z, cuts(*sorted((e * x0, e * x1)), [], 1.6), cuts(0, h, [], 1.6), 1, (.42, .41, .38), .15, .5)
MW = [(-15.35, -13.85), (-12.35, -10.85)]; B.grid('W2', 'concrete', lambda u, v: (-12.42, v, u), cuts(-16.8, -9.4, [k for q in MW for k in q], 1.5), cuts(0, 7.2, [3.4, 5.9], 1.5), (-1, 0, 0), lambda p: (.42, .41, .38, A.dmg(Vector(p), .5)), hole=lambda u, v: 3.4 < v < 5.9 and any(a < u < b for a, b in MW), lm=.15)
def jag(cell, axis, at, u, w, h, y0, th):
    """破牆洞的參差磚邊（迴廊層；共用的 D.jag 只能從地面做起）。"""
    W = W2D(axis, at); y = y0 + .035; S = (lambda a, b: (a, b, th * r.uniform(.85, 1.02))) if axis == 'x' else (lambda a, b: (th * r.uniform(.85, 1.02), b, a)); col = lambda: (r.uniform(.8, 1.1), r.uniform(.85, 1), .9, .5)
    while y < y0 + h + .02:
        for e, d in ((u - w / 2, 1), (u + w / 2, -1)): L = r.uniform(.04, .30) * (1.25 if y < y0 + .5 else 1); B.box(cell, 'brickjag', S(L, .066), T(*W(e + d * L / 2 - d * .02, y)), .006, col(), uvs=4, lm=.6)
        y += .075
    a = u - w / 2
    while a < u + w / 2: L = r.uniform(.1, .22); d = r.uniform(.03, .26); B.box(cell, 'brickjag', S(L, d), T(*W(a + L / 2, y0 + h - d / 2 + .02)), .006, col(), uvs=4, lm=.6); a += L + .005
jag('G', 'x', -9.1, 6.15, 1.35, 2.05, GY, .2)
B.grid('G', 'concrete', lambda u, v: (u, 2.2, v), cuts(-4.6, 4.6, [], 2.4), cuts(-16.8, -9.4, [], 2.4), (0, 1, 0), lambda p: (.70, .73, .76, .15), lm=.12); B.grid('M', 'concrete', lambda u, v: (u, 2.2, v), cuts(-18.0, -12.4, [], 2.8), cuts(-16.8, -9.4, [], 2.8), (0, 1, 0), lambda p: (.70, .73, .76, .15), lm=.08)   # 窗外的雪地，貼著窗往下看才不是黑洞

# ---------------------------------------------------------------- 屋頂：三個天窗、一個塌洞；開口避開梁
COVER = {('H', 0): [(1, -.02, 1.02), (2, -.02, .62)], ('H', 1): [(0, -.02, 1.02), (3, -.02, 1.02)], ('G', 0): [(0, -.02, 1.02), (1, -.02, 1.02), (3, .3, 1.02)]}   # 第幾格、從哪到哪（比例）
SKY = {'H': [(-4.4, -1.4, -3.3, .3), (-11.0, -8.2, 1.5, 4.4)], 'G': [(-10.8, -7.6, -8.2, -5.0)]}; CX, CZ = 8.5, 7.0
def rag(u, v): a = math.atan2(v - CZ, u - CX); return math.hypot((u - CX) / 1.75, (v - CZ) / 1.5) < 1 + .16 * math.sin(3 * a + 1.1) + .12 * math.sin(7 * a + .4)
for cell, z0, z1 in (('H', -4, 12), ('G', -9, -4)):
    O = SKY[cell]; ex = [e for o in O for e in o[:2]]; ez = [e for o in O for e in o[2:]]; us, vs = cuts(-12, 12, ex, 1.2), cuts(z0, z1, ez, 1.2)
    if cell == 'H': us = cuts(-12, 12, [*us, *[6.2 + .3 * i for i in range(16)]], 1.2); vs = cuts(z0, z1, [*vs, *[5.0 + .3 * i for i in range(14)]], 1.2)
    B.grid(cell, 'ceil', lambda u, v: (u, TOP, v), us, vs, (0, -1, 0), lambda p: (.42, .43, .42, max(A.dmg(Vector(p), .2), .9 * max(0, 1.5 - math.hypot(p[0] - CX, p[2] - CZ) / 2.2))), hole=lambda u, v: any(a < u < b and c < v < d for a, b, c, d in O) or (cell == 'H' and rag(u, v)), lm=.5)
    for oi, (x0, x1, a, b) in enumerate(O):
        w, d, cx, cz = x1 - x0, b - a, (x0 + x1) / 2, (a + b) / 2; mc = (.13, .14, .135, .75)
        for s in (-1, 1): B.box(cell, 'concrete', (w + .2, .46, .1), T(cx, TOP + .2, cz + s * (d / 2 + .05)), .01, (.6, .6, .57, .5), .5); B.box(cell, 'concrete', (.1, .46, d), T(cx + s * (w / 2 + .05), TOP + .2, cz), .01, (.6, .6, .57, .5), .5)
        nx, nz = round(w / .72), round(d / 1.2)
        for i in range(nx + 1): B.box(cell, 'metalpaint', (.05, .10, d) if i % nx else (.08, .12, d), T(x0 + w * i / nx, TOP + .36, cz) @ (RO(r.uniform(-1.5, 1.5), 'Z') if i % nx else I4), .006, mc, .4) if i % nx == 0 or r.random() < .86 else None
        for j in range(nz + 1): B.box(cell, 'metalpaint', (w, .06, .045), T(cx, TOP + .33, a + d * j / nz), .005, mc, .4) if j % nz == 0 or r.random() < .8 else None
        for i, f0, f1 in COVER.get((cell, oi), ()):   # 釘在天窗上的鐵皮，兩片搭接，有一片翹起來
            k = r.uniform(.42, .6); cu = x0 + w * (i + .5) / nx
            for e0, e1, lift in ((f0, f0 + (f1 - f0) * k + .03, 0), (f0 + (f1 - f0) * k, f1, 1)): L = d * (e1 - e0); B.box(cell, 'metalpaint', (w / nx + .16, .016, L), T(cu + r.uniform(-.02, .02), TOP + .43 + .02 * lift, a + d * (e0 + e1) / 2) @ RO(r.uniform(-1.6, 1.6), 'Y') @ RO(r.uniform(-3, 3) + lift * r.choice((-3, 3)), 'Z'), .001, (.15, .14, .125, r.uniform(.75, 1)), .3)
        for i in range(nx):
            for j in range(nz * 2): pane(cell, lambda x, y: (x, TOP + .39, y), x0 + w * i / nx + .03, x0 + w * (i + 1) / nx - .03, a + d * j / nz / 2 + .02, a + d * (j + 1) / nz / 2 - .02, (0, -1, 0), .16, .30)
# 塌洞：斷掉的屋架、垂下來的木條與電線
for i in range(26):
    a = i / 26 * 6.283 + r.uniform(-.1, .1); q = 1 + .16 * math.sin(3 * a + 1.1) + .12 * math.sin(7 * a + .4); x, z = CX + math.cos(a) * 1.75 * q, CZ + math.sin(a) * 1.5 * q; L = r.uniform(.25, .95)
    B.box('H', 'woodpaint', (L, .035, .07), T(x - math.cos(a) * L * .3, TOP - r.uniform(-.02, .16), z - math.sin(a) * L * .3) @ RO(-math.degrees(a) + r.uniform(-30, 30), 'Y') @ RO(r.uniform(-4, 34), 'Z'), .004, (.20, .16, .12, .95), .4)
    if i % 2: D.chunk('H', 'ceil', x + math.cos(a) * .05, TOP - .06, z + math.sin(a) * .05, r.uniform(.12, .26), (.42, .43, .42, .7), 'H') if 'H' in B.floors else None
for i, z in enumerate((5.9, 6.75, 7.6, 8.3)): B.box('H', 'woodpaint', (4.6 if i % 2 else 2.0, .16, .07), T(CX + (0 if i % 2 else 1.6), TOP + .14, z) @ RO(0 if i % 2 else -7, 'Z'), .008, (.17, .14, .11, .95), .5)

# ---------------------------------------------------------------- 梁柱
for z in (.9, 5.0, 9.1): beam('H', 'x', z, -12, 12, 8.4, TOP, .42)
beam('H', 'x', -3.86, -12, 12, 8.4, TOP, .42)
for x in (-5.2, 5.2):
    for a, b in ((-3.65, .69), (1.11, 4.79), (5.21, 8.89), (9.31, 12)): beam('H', 'z', x, a, b, 8.5, TOP, .36)
    beam('G', 'z', x, -9, -4.07, 8.5, TOP, .36)
    for z in (.9, 5.0, 9.1): column('H', x, z); B.collide((x, 4.5, z), (.36, 4.5, .36), 'plaster', 'pillar')
    column('H', x, -3.8, .62); B.collide((x, 4.5, -3.8), (.31, 4.5, .31), 'plaster', 'pillar')
for s in (-1, 1):   # 側牆壁柱接大梁
    for z in (.9, 5.0, 9.1): B.box('H', 'wall', (.14, 8.4, .56), T(s * 11.93, 4.2, z), .012, (*GREEN, .22), .5); B.box('H', 'concrete', (.24, .2, .68), T(s * 11.9, 8.3, z), .01, (.56, .55, .51, .4), .4)
for at, sg, u0, u1 in ((11.98, -1, -11.86, 11.86),): B.box('H', 'concrete', (u1 - u0, .13, .09), T(0, 3.72, 11.955), .02, (.52, .51, .47, .45), .32)
for s in (-1, 1): B.box('H', 'concrete', (.09, .13, 15.9), T(s * 11.955, 3.72, 4), .02, (.52, .51, .47, .45), .32)

# ---------------------------------------------------------------- 大樓梯
SX = 2.4; A.stairs('H', 'z', -SX, SX, -4, .5, GY, 0, col=(.50, .49, .45, .45), nose=(.40, .39, .35, .6), solid=False, skip=((0, 1), (0, -1), (1, -1), (2, -1))); sl = GY / 4.5
next(c for c in B.col if c.get('t') == 'ramp' and c['c'][0] == 0 and 'q' in c)['c'][1] += .09   # 往南走下去的樓梯，坡道會比平台邊低 4 公分，膠囊在頂端會被牆角卡住
for s in (-1, 1):   # 樓梯側板接腰線，上面一道石扶手座
    us = cuts(-4, .74, [], .45); bk = B.bucket('H', 'wall'); chs = B.chart(4.74, 3, 1), B.chart(4.74, 3, .15)   # 內側那面在樓梯肚子裡全黑，不能跟外側共用
    for a, b in zip(us, us[1:]):
        t = lambda z: max(.18, GY - (z + 4) * sl + .16)
        for x, nn, ch in ((s * (SX + .14), s, chs[0]), (s * SX, -s, chs[1])):
            pts = [(x, 0, a), (x, 0, b), (x, t(b), b), (x, t(a), a)]; B.face(bk, pts, (nn, 0, 0), [(*GREEN, A.dmg(Vector(p), .2)) for p in pts], [(p[2], p[1]) for p in pts], ch, [(p[2] + 4, p[1]) for p in pts])
    M = T(s * (SX + .07), GY / 2 + .2, -1.75) @ RO(math.degrees(math.atan2(GY, 4.5)), 'X'); B.box('H', 'concrete', (.24, .09, math.hypot(4.5, GY) + .02), M, .014, (.50, .49, .45, .5), .8)
    A.rail('H', [(s * (SX + .07), GY + .22, -3.98), (s * (SX + .07), .24, .5)], .86, broken=.08); B.box('H', 'concrete', (.34, 1.34, .34), T(s * (SX + .07), .67, .74), .014, (.52, .51, .47, .5), .9); B.box('H', 'concrete', (.44, .09, .44), T(s * (SX + .07), 1.36, .74), .014, (.55, .54, .5, .4), .6); B.collide((s * (SX + .07), .7, .74), (.18, .7, .18), 'concrete', 'pillar')
# 迴廊欄杆：碰撞面當玻璃處理，狙擊手才看得過欄杆
n0 = len(B.col)
for a, b in ((-11.95, -5.52), (-4.88, -SX - .2), (SX + .2, 4.88), (5.52, 11.95)): A.rail('G', [(a, GY + .05, -4.08), (b, GY + .05, -4.08)], 1.0, broken=.10)
for c in B.col[n0:]: c['s'] = 'glass'
for a, b in ((-12, -SX - .16), (SX + .16, 12)): B.box('G', 'concrete', (b - a, .13, .30), T((a + b) / 2, GY - .01, -4.03), .02, (.54, .53, .49, .5), .9); B.box('H', 'concrete', (b - a, .07, .10), T((a + b) / 2, GY - .30, -3.90), .015, (.52, .51, .47, .5), .6)

# ---------------------------------------------------------------- 檔案室後面的樓梯
A.stairs('W2', 'x', -16.9, -12.2, -8.95, -6.95, 0, GY, solid=False, skip=((2, 1), (2, -1), (1, -1), (0, 1))); us = cuts(-16.9, -12.2, [], .47); ch = B.chart(4.7, 2.8, .7)
for a, b in zip(us, us[1:]):
    t = lambda u: (u + 16.9) * GY / 4.7 + .10; pts = [(a, 0, -6.93), (b, 0, -6.93), (b, t(b), -6.93), (a, t(a), -6.93)]; B.face(B.bucket('W2', 'wall'), pts, (0, 0, 1), [(*BLUE, A.dmg(Vector(q), .2)) for q in pts], [(q[0], q[1]) for q in pts], ch, [(q[0] + 16.9, q[1]) for q in pts])
A.rail('W2', [(-16.9, 0, -6.88), (-12.25, GY, -6.88)], 1.0, broken=.05)
B.box('W2', 'concrete', (math.hypot(4.7, GY) + .06, .36, .05), T(-14.55, GY / 2 - .06, -6.93) @ RO(math.degrees(math.atan2(GY, 4.7)), 'Z'), .008, (.44, .43, .40, .5), .5); B.box('G', 'concrete', (.26, .05, 1.24), T(-12.1, GY - .022, -7.9), .006, (.42, .41, .38, .5), .5)   # 側板遮住踏階邊緣的縫；門檻補牆厚那一條

# ---------------------------------------------------------------- 貨梯
A.gate('lift', 'X', 'x', -15.42, 8.5, 3.2, 2.7, y=GY)

# ---------------------------------------------------------------- 地板、碎料
for n, d, p, w, k in (('V', .7, 12, 1, ()), ('H', .30, 46, 5, ((0, 11, 1.2),)), ('G', .42, 14, 2, ()), ('W', .8, 60, 1, ()), ('W2', .7, 8, 1, ()), ('E', .55, 14, 2, ()), ('M', .7, 26, 1, ()), ('X', .6, 6, 1, ()), ('L', .4, 1, 0, ())): D.scatter(n, d, p, w, k)

# ---------------------------------------------------------------- 吊燈（可動件）：打斷鐵鍊會掉下來
LX, LZ, LY = 0., 3.6, 5.25; IR = (.075, .070, .062, .55)
def ring(cell, y, R, rr, n=28, mat='metalpaint', sg=8, col=IR):
    p = [(LX + math.cos(i / n * 6.28318) * R, y, LZ + math.sin(i / n * 6.28318) * R) for i in range(n)]
    for i in range(n): B.cyl(cell, mat, p[i], p[(i + 1) % n], rr, sg, col, .3)
def link(cell, y, R, a, rr=.017):
    """一節鐵鍊：扁長的八邊環，相鄰兩節互轉 90 度。"""
    n = 8; q = [(math.cos(i / n * 6.28318 + .39) * R * .62, math.sin(i / n * 6.28318 + .39) * R * 1.25) for i in range(n)]; c, s = math.cos(a), math.sin(a)
    for i in range(n): (u, v), (m, k) = q[i], q[(i + 1) % n]; B.cyl(cell, 'metalpaint', (LX + u * c, y + v, LZ + u * s), (LX + m * c, y + k, LZ + m * s), rr, 5, IR, .15)
C = 'H|lamp'; ring(C, LY + .30, 1.18, .032); ring(C, LY + .22, 1.18, .018); ring(C, LY + .95, .62, .026, 20); D.prop(C, 'chandelier', LX, LZ, 0, y=LY - .05, sc=(1.15, 1.05, 1.15), hit=False, lm=.6)
for i in range(12):
    a = i / 12 * 6.28318; x, z = math.cos(a), math.sin(a); p = Vector((LX + x * 1.18, LY + .30, LZ + z * 1.18)); B.cyl(C, 'metalpaint', p, p + Vector((0, .10, 0)), .045, 8, IR, .2, True); B.cyl(C, 'tube', p + Vector((0, .10, 0)), p + Vector((0, .24, 0)), .022, 6, (1, 1, 1, 1), .2)
    if i % 2 == 0: B.cyl(C, 'metalpaint', p, (LX + x * .62, LY + .95, LZ + z * .62), .012, 5, IR, .2)
    if i % 3 == 0: B.cyl(C, 'metalpaint', (LX + x * .62, LY + .95, LZ + z * .62), (LX, LY + 1.86, LZ), .012, 5, IR, .2); B.cyl(C, 'metalpaint', p, (LX + x * .18, LY + .34, LZ + z * .18), .014, 5, IR, .2)
B.collide((LX, LY + .55, LZ), (.85, .5, .85), 'metal', 'gate:lamp')
y = LY + 1.92; k = 0
while y < TOP - .55: link('H|chain', y, .105, k * 1.5708 + .3); y += .185; k += 1
B.cyl('H|chain', 'metalpaint', (LX, LY + 1.86, LZ), (LX, TOP - .5, LZ), .030, 8, IR, .15); B.cyl('H', 'metalpaint', (LX, TOP - .5, LZ), (LX, TOP, LZ), .030, 8, IR, .15)
B.collide((LX, (LY + 1.9 + TOP - .5) / 2, LZ), (.08, (TOP - .5 - LY - 1.9) / 2, .08), 'metal', 'gate:chain')
while y < TOP - .06: link('H', y, .105, k * 1.5708 + .3); y += .185; k += 1
B.box('H', 'metalpaint', (.34, .05, .34), T(LX, TOP - .03, LZ), .01, IR, .4)

# ---------------------------------------------------------------- 道具
p = D.prop; RED = (.42, .36, .33, 1); MIL = (.50, .54, .42, 1); OLD = (.46, .62, .60, 1)   # OLD 壓掉長椅的紅漆，紅色不能搶過敵人的綠眼
def counter(cell, x, z, w, d=.66, h=1.08, yaw=0, col=(.115, .088, .062)):
    """木櫃台：框板正面、凸出檯面。"""
    M = T(x, 0, z) @ RO(yaw, 'Y'); q = lambda sx, sy, sz, px, py, pz, ch=.006, l=.6, k=1.: B.box(cell, 'woodpaint', (sx, sy, sz), M @ T(px, py, pz), ch, (col[0] * k, col[1] * k, col[2] * k, r.uniform(.45, .75)), l)
    q(w - .06, h - .05, d - .12, 0, (h - .05) / 2 + .01, 0); q(w + .10, .05, d + .12, 0, h - .025, .02, .012, 1, 1.25); q(w, .12, d - .04, 0, .06, 0); n = max(1, round(w / .62)); pw = w / n
    for i in range(n):
        cx = -w / 2 + pw * (i + .5)
        for sd in (-1, 1): q(pw - .16, h - .42, .022, cx, .16 + (h - .30) / 2, sd * (d / 2 - .052), .008, .6, .8)
    for i in range(n + 1):
        for sd in (-1, 1): q(.07, h - .14, .03, max(-w / 2 + .035, min(w / 2 - .035, -w / 2 + pw * i)), h / 2, sd * (d / 2 - .046), .006, .5, 1.1)
    c = M @ Vector((0, h / 2, 0)); e = M.to_quaternion(); B.collide(c, (w / 2, h / 2, d / 2), 'wood', 'prop', (e.x, e.y, e.z, e.w))
counter('H', 3.2, 8.5, 3.3); counter('H', 4.55, 9.65, 1.5, .66, 1.08, 90)
# 大廳：中央（吊燈底下）半徑 2.5 公尺留空
p('H', 'bench', -2.3, 6.5, 14, tilt=('X', 88), col=OLD); p('H', 'settee', 2.9, 1.3, 196, col=OLD); p('H', 'bench', -3.6, 3.4, 68, tilt=('X', -82), col=OLD); p('H', 'bench', -8.6, 7.6, 96, col=OLD); p('H', 'bench', 11.4, 1.2, -90, col=OLD); p('H', 'settee', -10.9, 5.0, 84, col=OLD)
p('H', 'cabinet', -2.45, 9.0, -14); p('H', 'cabinet', -8.4, -.9, 22); p('H', 'cabinet', 8.7, -1.3, -16); filing('H', -7.45, -.55, 30, ((2, .24),)); filing('H', -11.6, 1.95, 90); p('H', 'desk', 7.0, 10.6, 12); filing('H', 11.6, 11.34, -90); filing('H', 11.62, 10.9, -90, ((1, .20),))
p('H', 'wheelchair', 3.5, 5.9, 214); p('H', 'suitcase', 4.35, 6.35, 30, tilt=('X', 84)); p('H', 'suitcase', -1.3, 10.4, 65); p('H', 'gurney', 8.3, 2.0, 78); p('H', 'cabinet', -11.55, 2.9, 90); p('H', 'clock', -6.9, 11.68, 180); p('H', 'chair', 2.7, 9.6, 200); p('H', 'chair', 1.0, 9.3, 40, tilt=('X', 90))
p('H', 'powerbox', 3.4, 11.95, 180, y=1.05, hit=False); B.cyl('H|pwr', 'emi_call', (3.40, 1.60, 11.86), (3.40, 1.60, 11.835), .026, 10, (1, 1, 1, 1), .4, True); B.cyl('H', 'metalpaint', (3.40, 1.57, 11.86), (3.40, 1.57, 11.90), .034, 10, (.1, .1, .1, .4), .2, True)
for k, rr in ((3.30, .020), (3.38, .013), (3.52, .016)): B.cyl('H', 'metalpaint', (k, 1.5, 11.97), (k, 8.45, 11.97), rr, 6, (.2, .2, .19, .5), .2)
p('H', 'crate', -4.4, 1.9, 12, col=MIL); p('H', 'crate', -4.5, 1.9, 5, y=.39, col=MIL); p('H', 'crate', -5.3, 2.25, 96, col=MIL); p('H', 'crate', 4.3, -1.6, 82, col=MIL); p('H', 'crate', 4.3, -.55, 94, col=MIL); p('H', 'crate', 4.32, -1.1, 88, y=.39, col=MIL); p('H|fuel1', 'barrel', -9.9, -2.9, 0, col=RED); p('H|fuel2', 'barrel', 10.4, -.35, 0, col=RED)
D.pile('H', 8.6, 6.9, 1.7, .72, 150); D.pile('H', -9.7, 2.6, 1.0, .34, 50)
for x, y, z, w, d, yaw, tx, tz in ((7.5, .66, 7.6, 2.5, 1.7, 24, 17, -9), (9.7, .52, 5.7, 1.7, 1.3, -35, -14, 12), (6.5, .10, 5.4, .95, .8, 70, 3, 4)):   # 整片掉下來的天花板
    M = T(x, y, z) @ RO(yaw, 'Y') @ RO(tx, 'X') @ RO(tz, 'Z'); B.box('H', 'ceil', (w, .11, d), M, .012, (.42, .43, .42, .8), 1); q = M.to_quaternion(); B.collide((x, y, z), (w / 2, .08, d / 2), 'plaster', 'prop', (q.x, q.y, q.z, q.w))
    for i in range(5): a = r.uniform(-.45, .45) * d; B.box('H', 'woodpaint', (w * r.uniform(.6, 1.12), .03, .045), M @ T(r.uniform(-.1, .1), .075, a), .003, (.2, .16, .12, .95), .4)
# 迴廊
p('G', 'crate', -8.7, -4.62, 3, col=MIL); p('G', 'crate', 8.7, -4.62, -4, col=MIL); p('G', 'bench', 4.0, -6.6, 158, tilt=('X', 86), col=OLD); p('G', 'bench', -11.5, -5.6, 90, col=OLD); p('G', 'armchair', -6.0, -7.7, 40); p('G', 'armchair', 11.0, -7.9, -120); p('G', 'cabinet', -4.2, -6.4, 14); p('G', 'medbox', 8.5, -4.6, 20, y=.40, hit=False)
for u in (-3.2, 0, 3.2): p('G', 'radiator', u, -8.86, 0, y=.02, sc=(1.5, .8, 1), hit=False)
# 門廳
p('V', 'bench', -3.55, 15.6, 90, col=OLD); p('V', 'cabinet', 3.55, 13.5, -90); p('V', 'wheelchair', 2.9, 15.9, 210); p('V', 'suitcase', -2.9, 13.2, 20); p('V', 'suitcase', -3.1, 13.75, 95, tilt=('X', 88)); p('V', 'chair', 1.9, 16.6, 150, tilt=('X', 90))
# 檔案室：架子排成五列，兩頭留走道
RACK = []
for i, z in enumerate((7.35, 5.55, 3.75, 1.95, .15)):
    for j, x in enumerate((-16.75, -15.62, -14.49)):
        if (i, j) in ((1, 2), (3, 0)): continue
        n = 'shelf' if (i + j) % 3 else 'bookcase'; RACK.append((n, x, z, 0 if i % 2 else 180)); p('W', n, x, z, 0 if i % 2 else 180, sc=(1, 1, 1) if n == 'shelf' else (.76, .98, .85))
p('W', 'shelf', -14.7, 5.3, 76, tilt=('X', 82)); p('W', 'desk', -14.2, 10.1, 6); p('W', 'schoolchair', -14.0, 10.9, 190); p('W', 'desk', -13.0, -2.6, 88); p('W', 'carton', -17.8, 8.6, 20); p('W', 'carton', -17.75, 8.55, 55, y=.34); p('W', 'carton', -13.0, 3.1, 12)
for z, o in ((-.2, ((2, .30),)), (.25, ()), (.7, ((0, .16), (3, .26)))): filing('W', -12.56, z, -90, o)
for z, o in ((-6.6, ()), (-6.1, ((1, .28),))): filing('W2', -18.04, z, 90, o)
p('W2', 'crate', -13.2, -5.3, 14, col=MIL); p('W2', 'barrel', -12.75, -4.85, 0, col=RED)
# 藥局
counter('E', 15.6, 5.2, 3.0, .7, .98, 90); counter('E', 15.6, 1.0, 2.0, .7, .98, 90); counter('E', 12.75, 4.0, 2.3, .56, .98, 90)
for z in (-1.7, 10.2): p('E', 'cabinet', 18.06, z, -90, sc=(.95, 1, .9))
p('E', 'shelf', 14.2, 11.3, 180); p('E', 'shelf', 15.35, 11.3, 180); p('E', 'stretcher', 13.6, 7.3, 82); p('E', 'chair', 14.6, 3.0, 120, tilt=('X', 90)); p('E', 'trolley', 16.8, -.9, 30); p('E', 'carton', 13.2, 1.4, 25); p('E', 'sink', 17.2, -2.72, 0, y=.72)
# 音樂室
p('M', 'piano', -8.3, -14.9, 14)
for x, z, a, t in ((-9.6, -11.9, 176, 0), (-8.5, -11.7, 190, 1), (-7.3, -11.9, 172, 0), (-6.2, -12.2, 150, 1), (-9.9, -13.0, 200, 1), (-6.6, -13.3, 205, 0), (-7.7, -13.5, 178, 0), (-10.8, -10.2, 120, 0)): p('M', 'chair', x, z, a, tilt=('X', 90) if t else None, shrink=.8)
p('M', 'bookcase', -5.35, -10.7, -90); p('M', 'cabinet', -11.6, -9.7, 90)
# 貨梯間
p('X', 'crate', 6.1, -14.7, 10, col=MIL); p('X', 'crate', 6.05, -14.7, 20, y=.39, col=MIL); p('X', 'crate', 7.0, -11.6, 84, col=MIL); p('X', 'crate', 10.4, -12.2, 12, col=MIL); p('X', 'crate', 10.5, -12.2, 4, y=.39, col=MIL); p('X|fuel4', 'barrel', 11.55, -13.4, 0, col=RED); p('X', 'gurney', 11.3, -10.4, 86); p('X', 'powerbox', 11.4, -15.36, 0, y=1.25, hit=False)

# ---------------------------------------------------------------- 檔案架的卷宗
for n, x, z, yaw in RACK:
    M = T(x, 0, z) @ RO(yaw, 'Y')
    for y, cl in (((.135, .5), (.635, .5), (1.135, .5), (1.635, .46)) if n == 'shelf' else ((.12, .28), (.415, .26), (.69, .30), (1.0, .30), (1.315, .37), (1.71, .38))): files('W', M @ T(0, y, 0 if n == 'shelf' else .05), .99 if n == 'shelf' else .96, min(.345, cl - .035) * r.uniform(.9, 1), .40 if n == 'shelf' else .30, .55)
for i in range(22): x, z = -14.6 + r.gauss(0, .75), 4.6 + r.gauss(0, .5); k = r.choice((3, 3, 5, 6, 7)); tbox('W', (r.uniform(.23, .27), r.uniform(.02, .045), .33), T(x, .02 + r.uniform(0, .05), z) @ RO(r.uniform(0, 360), 'Y') @ RO(r.gauss(0, 7), 'X'), sw(k), sw(k), .4)
for x, z, n in ((-17.6, 7.35, 5), (-13.6, 9.0, 7), (-13.1, 10.6, 4), (-16.2, 2.9, 3)):   # 地上一疊一疊的卷宗
    y = 0
    for i in range(n): h = r.uniform(.03, .06); k = r.choice((3, 5, 3, 7, 6)); tbox('W', (.25, h, .33), T(x + r.uniform(-.03, .03), y + h / 2, z + r.uniform(-.03, .03)) @ RO(r.uniform(-14, 14), 'Y'), sw(k), sw(k), .4); y += h

# ---------------------------------------------------------------- 地毯：從迴廊鋪下樓梯，到大廳中間斷掉
CW = 1.75; ris, run = GY / 15, .3; flat = lambda x, y, z: T(x, y, z) @ RO(-90, 'X')
for i in range(15):
    top = GY - ris * i + .012; z1 = -4 + run * (i + 1) + .010; v = ((14 - i) % 4) * .25; decal('H', 'carpet', wm('x', z1, 0, top - ris / 2, 1), CW, ris, 0, .9, (0, v, 1, v + .0915)); decal('H', 'carpet', flat(0, top, z1 - run / 2), CW, run, 0, .9, (0, v + .0915, 1, v + .25))
for z1, L, v in ((-4.0, 1.88, 0), (-5.88, 1.88, 0), (-7.76, 1.0, 0)): decal('G', 'carpet', flat(0, GY + .010, z1 - L / 2), CW, L, 0, .8, (0, v, 1, v + L / 1.88))
decal('H', 'carpet', flat(0, .010, 1.45), CW, 1.88, 0, .9); e0 = r.uniform(.2, .5)
for i in range(9): e1 = max(.05, min(.95, e0 + r.uniform(-.34, .3))); a, b = i / 9, (i + 1) / 9; P = [((a - .5) * CW, 2.38), ((b - .5) * CW, 2.38), ((b - .5) * CW, 2.38 + e1), ((a - .5) * CW, 2.38 + e0)]; B.face(B.bucket('H', 'p_deco2'), [(x, .010, z) for x, z in P], (0, 1, 0), (1, 1, 1, 1), [uvof('carpet', x / CW + .5, 1 - (z - 2.38) / 1.88) for x, z in P], B.chart(CW / 9, 1, .7), [(x - P[0][0], z - 2.38) for x, z in P]); e0 = e1

# ---------------------------------------------------------------- 立體字、指示牌、海報、肖像
for t, x in zip('日光所及皆可痊癒', (-10.6, -9.4, -8.2, -7.0, 7.0, 8.2, 9.4, 10.6)): glyph('H', t, T(x, 1.50 - (.16 if t == '癒' else 0), -3.885) @ RO({'癒': -17, '光': 2}.get(t, 0), 'Z'), .98)
NV = (.10, .13, .16, .8)
for c, k, M, w in (('H', 'sign2', wm('z', -12.0, 9.4, 2.62, 1, -1.5), 1.3), ('H', 'sign1', wm('z', 12.0, 9.9, 2.62, -1), 1.3), ('H', 'sign1', wm('z', 12.0, -1.6, 2.60, -1, 2), 1.1), ('G', 'sign3', wm('x', -9.0, -8.6, GY + 2.76, 1), 1.4), ('G', 'sign4', wm('x', -9.0, 9.4, GY + 2.62, 1, 1.5), 1.2), ('X', 'sign4', wm('x', -15.4, 8.5, GY + 3.22, 1), 1.5), ('V', 'sign5', wm('x', 17.2, 0, 2.92, -1), 1.3), ('H', 'sign4', wm('x', 12.0, 3.4, 1.98, -1, -2), .84)): plaque(c, k, M, w, w / 4, .028, 'metalpaint', NV, lm=.8)
for s in (-1, 1): B.box('H', 'woodpaint', (.08, 1.52, .08), T(3.2 + s * 1.5, 1.80, 8.5), .008, (.115, .088, .062, .6), .4)
B.box('H', 'woodpaint', (3.2, .09, .12), T(3.2, 2.56, 8.5), .01, (.13, .10, .07, .6), .4); plaque('H', 'sign0', T(3.2, 2.26, 8.485), 1.8, .45, .03, 'metalpaint', NV, True, .8)
for c, k, M, w, h in (('V', 'plan', wm('x', 12.2, -2.72, 1.62, 1), 1.04, .78), ('V', 'notice', wm('z', 4.0, 16.35, 1.62, -1), 1.0, 1.0), ('H', 'notice', wm('z', 12.0, 6.75, 1.78, -1), 1.35, 1.35), ('M', 'board', wm('z', -5.0, -13.5, GY + 1.62, -1), 2.7, 1.35)): plaque(c, k, M, w, h, .03)
for c, k, M, w, h in (('V', 'quiet', wm('x', 12.2, 2.75, 1.66, 1, 3), .62, .775), ('V', 'poster', wm('z', -4.0, 16.5, 1.68, 1, -1), .76, 1.14), ('H', 'poster', wm('x', 12.0, -3.35, 1.85, -1, 1), .92, 1.38), ('H', 'poster', wm('z', -12.0, 6.55, 1.95, 1, -4), .92, 1.38), ('E', 'quiet', wm('x', 11.6, 17.2, 1.7, -1, -2), .6, .75), ('W', 'poster', wm('x', 11.6, -16.6, 1.75, -1, 2), .8, 1.2), ('G', 'poster', wm('z', 12.0, -5.4, GY + 1.7, -1, 5), .85, 1.27)): decal(c, k, M, w, h, .006)
for i, (z, a) in enumerate(((-2.75, 0), (-1.55, 1.5), (-.35, -9))): plaque('H', f'port{i}', wm('z', -12.0, z, 2.08, 1, a), .74, .925, .035)
plaque('H', 'port3', wm('z', -11.80, .85, .49, 1) @ RO(-13, 'X') @ RO(4, 'Z'), .74, .925, .035); plaque('G', 'port1', wm('x', -9.0, -5.95, GY + 1.75, 1, -2), .84, 1.05, .035)
decal('W', 'book', flat(-14.05, .80, 10.0) @ RO(-10, 'Z'), .56, .42, .004); decal('H', 'book', flat(2.7, 1.085, 8.45) @ RO(8, 'Z'), .56, .42, .004)
for i in range(11): x, z = (-8.3 + r.gauss(0, 1.1), -13.4 + r.gauss(0, .9)); decal('M', 'music', flat(x, GY + .005 + i * .0012, z) @ RO(r.uniform(0, 360), 'Z'), .22, .31, 0, .5)
decal('M', 'music', T(-8.42, GY + .96, -14.72) @ RO(14, 'Y') @ RO(-14, 'X'), .22, .31, 0, .8); decal('M', 'music', T(-8.18, GY + .96, -14.76) @ RO(14, 'Y') @ RO(-14, 'X'), .22, .31, 0, .8)
# 南牆停擺的大鐘
CM = wm('x', 12.0, 0, 6.0, -1); cp = [(math.cos(i / 28 * 6.28318), math.sin(i / 28 * 6.28318)) for i in range(28)]; B.face(B.bucket('H', 'p_deco2'), [CM @ Vector((a * .86, b * .86, .07)) for a, b in cp], CM.to_3x3() @ Vector((0, 0, 1)), (1, 1, 1, 1), [uvof('clock', a * .485 + .5, b * .485 + .5) for a, b in cp], B.chart(1.72, 1.72, .5), [(a * .86 + .86, b * .86 + .86) for a, b in cp])
for R0, R1, z0, z1 in ((.86, .98, .11, .11), (.98, .98, 0, .11), (.86, .86, .07, .11)):
    for (a, b), (c, d) in zip(cp, cp[1:] + cp[:1]): B.face(B.bucket('H', 'woodpaint'), [CM @ Vector(q) for q in ((a * R0, b * R0, z0), (c * R0, d * R0, z0), (c * R1, d * R1, z1), (a * R1, b * R1, z1))], CM.to_3x3() @ Vector((0, 0, 1) if z0 == z1 else ((a + c) * (1 if R0 > .9 else -1), (b + d) * (1 if R0 > .9 else -1), 0)), (.12, .09, .065, .6), [(0, 0), (.2, 0), (.2, .12), (0, .12)], B.chart(.2, .12, .3), [(0, 0), (.2, 0), (.2, .12), (0, .12)])
for u, w, h in ((-8.5, 4.8, 3.6), (0, 5.4, 3.6), (8.5, 4.8, 3.6)): mould('H', 'x', 12.0, u, 6.0, w, h, -1)
for z in (-1.5, 2.95, 7.05): mould('H', 'z', -12.0, z, 6.2, 2.5, 3.8, 1)
for z in (-1.5, 2.95, 7.05): mould('H', 'z', 12.0, z, 6.2, 2.5, 3.8, -1)

# ---------------------------------------------------------------- 窗簾、釘窗
for a in (('H', 'z', -12.0, 2.42, .85, 5.0, 7.86, 1), ('H', 'z', -12.0, 7.62, .95, 4.8, 7.86, 1), ('H', 'z', 12.0, 3.5, .9, 4.9, 7.86, -1), ('H', 'z', 12.0, -2.05, .8, 4.9, 7.86, -1), ('M', 'x', -16.4, -10.82, .6, 3.0, 6.05, 1), ('M', 'x', -16.4, -9.60, .5, 3.0, 6.05, 1), ('M', 'x', -16.4, -7.75, .55, 3.0, 6.05, 1), ('M', 'z', -12.0, -13.95, .6, 3.0, 6.05, 1), ('M', 'z', -12.0, -12.2, .55, 3.0, 6.05, 1)): curtain(*a)
boards('H', 'z', -12.0, -1.5, 1.7, 4.7, 7.7, 6, .04); boards('W', 'z', -18.4, 1.9, 1.5, .95, 2.7, 5, .04); boards('W', 'z', -18.4, 9.1, 1.5, .95, 2.7, 4, .04); boards('X', 'z', 5.0, -12.7, 1.6, GY + .95, GY + 2.85, 4, .04)

# ---------------------------------------------------------------- 藥局：玻璃櫃與藥瓶
vitrine('E', 18.17, 1.75, -90); vitrine('E', 18.17, 6.05, -90)
bottles('E', T(15.6, .98, 5.2) @ RO(90, 'Y'), 2.5, .5, 11); bottles('E', T(15.6, .98, .35) @ RO(90, 'Y'), .6, .4, 4); bottles('E', T(12.75, .98, 4.0) @ RO(90, 'Y'), 1.9, .4, 7); bottles('E', T(18.06, 1.18, -1.7) @ RO(-90, 'Y'), 1.0, .4, 5); bottles('E', T(18.06, 1.18, 10.2) @ RO(-90, 'Y'), 1.0, .4, 6)
for x in (14.2, 15.35):
    for y in (.135, .635, 1.135, 1.635): bottles('E', T(x, y, 11.3) @ RO(180, 'Y'), .98, .4, r.randrange(3, 9))
for i in range(16): x, z = r.choice(((17.2, 4.6), (14.6, 9.6), (13.9, 2.2), (16.9, 6.9))); bottle('E', x + r.gauss(0, .5), .004, z + r.gauss(0, .6), r.uniform(.024, .04), r.uniform(.10, .17), r.choice((0, 0, 1, 2)), 1)

# ---------------------------------------------------------------- 貨梯口：門框、警示條、按鈕盒、警示燈
YL = (.30, .235, .075, .7)
for s in (-1, 1): B.box('X', 'metalpaint', (.16, 2.82, .12), T(8.5 + s * 1.70, GY + 1.41, -15.35), .008, YL, .5); decal('X', 'hazard', wm('x', -15.29, 8.5 + s * 1.70, GY + 1.41, 1) @ RO(90, 'Z'), 2.76, .13, .002, .5)
B.box('X', 'metalpaint', (3.60, .18, .14), T(8.5, GY + 2.80, -15.34), .008, YL, .5); decal('X', 'hazard', wm('x', -15.27, 8.5, GY + 2.80, 1), 1.75, .15, .002, .5, (0, 0, 1, 1)); decal('X', 'hazard', flat(7.65, GY + .008, -15.05), 1.7, .22, 0, .7); decal('X', 'hazard', flat(9.35, GY + .008, -15.05), 1.7, .22, 0, .7)
B.box('X', 'metalpaint', (.24, .36, .09), T(10.62, GY + 1.30, -15.35), .01, (.30, .31, .28, .5), .8); B.cyl('X|call', 'emi_call', (10.62, GY + 1.36, -15.30), (10.62, GY + 1.36, -15.275), .032, 12, (1, 1, 1, 1), .5, True); B.cyl('X', 'metalpaint', (10.62, GY + 1.20, -15.30), (10.62, GY + 1.20, -15.28), .028, 10, (.42, .06, .04, .3), .5, True); B.cyl('X', 'metalpaint', (10.62, GY + 1.48, -15.35), (10.62, GY + 3.4, -15.36), .016, 6, (.2, .2, .19, .6), .2)
B.box('X', 'metalpaint', (.20, .05, .16), T(10.55, GY + 2.92, -15.32), .008, (.12, .12, .11, .5), .5); B.cyl('X|beacon', 'emi_beacon', (10.55, GY + 2.945, -15.31), (10.55, GY + 3.07, -15.31), .062, 12, (1, 1, 1, 1), .5, True)
for s in (-1, 1): B.cyl('L', 'metalpaint', (8.5 + s * 1.82, GY + 1.0, -18.2), (8.5 + s * 1.82, GY + 1.0, -15.8), .022, 8, (.3, .3, .28, .5), .4)
B.cyl('L', 'metalpaint', (6.75, GY + 1.0, -18.33), (10.25, GY + 1.0, -18.33), .022, 8, (.3, .3, .28, .5), .4)

# ---------------------------------------------------------------- 三個中繼器（可動件：拔掉之後綠燈熄）與電纜
RELAY = {'r1': ('W', -13.08, -2.45, -92, .79, -13.0, -1.35, 2.75), 'r2': ('E', 15.62, 1.35, -112, .98, 15.75, 2.35, 2.95), 'r3': ('M', -8.12, -15.02, 20, 1.13, -6.75, -15.35, 3.45)}   # 房間, x, z, 朝向, 桌面高, 天線 x, z, 高
OD = (.115, .125, .09, .5)
for n, (c, x, z, yaw, y, mx, mz, mh) in RELAY.items():
    g = f'{c}|{n}'; fy = A.rooms[c]['y']; p(g, 'relay', x, z, yaw, y=y, hit=False); M = T(x, fy + y, z) @ RO(yaw, 'Y')
    for i in range(4): B.box(g, 'emi_relay', (.030, .014, .012), M @ T(-.02 + i * .05, .285, .162), .001, (1, 1, 1, 1), .3)
    head = Vector((mx, fy + mh, mz)); B.cyl(g, 'metalpaint', (mx, fy + .55, mz), head, .017, 7, OD, .3); e = RO(yaw + 90, 'Y') @ Vector((1, 0, 0)); u = Vector((0, 1, 0)); f = e.cross(u)
    for i in range(3): a = i / 3 * 6.28318 + .5; d = Vector((math.cos(a), 0, math.sin(a))); B.cyl(g, 'metalpaint', (mx, fy + 1.05, mz), Vector((mx, fy + .01, mz)) + d * .46, .012, 6, OD, .3); B.cyl(g, 'metalpaint', (mx, fy + .58, mz), Vector((mx, fy + .50, mz)) + d * .245, .007, 5, OD, .2)
    bm = head - u * .22; B.cyl(g, 'metalpaint', bm - e * .42, bm + e * .50, .011, 6, OD, .3)
    for i, L in enumerate((.60, .52, .44, .38, .32)): q = bm + e * (-.38 + i * .20); B.cyl(g, 'metalpaint', q - u * L / 2 if i % 9 else q - u * L / 2, q + u * L / 2, .006, 5, (.34, .34, .31, .3), .2)
    B.cyl(g, 'emi_relay', head, head + u * .075, .026, 9, (1, 1, 1, 1), .4, True); B.cyl(g, 'metalpaint', head - u * .02, head, .034, 9, OD, .2, True)
    k = M @ Vector((.30, .30, -.20)); cable(g, [k, k + Vector((0, -.22, 0)) + (head - k) * .25 * Vector((1, 0, 1)).length * .3, (mx + .02, fy + mh * .62, mz), bm], .007, wob=.02)
sl2 = lambda x: (x + 16.9) * GY / 4.7 + ris + .014; g0 = GY + .013; st = lambda z: (.5 - z) * GY / 4.5 + ris + .016
cable('W', [(-13.35, .82, -2.62), (-13.62, .55, -2.6), (-13.75, .014, -2.75), (-15.4, .014, -3.1), (-17.0, .014, -3.4), (-17.25, .016, -4.1)])
cable('W2', [(-17.25, .016, -4.1), (-17.5, .014, -5.4), (-17.35, .014, -6.9), (-16.95, .10, -7.2), (-16.7, sl2(-16.7), -7.15), (-14.5, sl2(-14.5), -7.2), (-12.5, sl2(-12.5), -7.15), (-12.1, g0, -7.4)], wob=.015)
cable('G', [(-12.1, g0, -7.4), (-10.9, g0, -8.2), (-8.8, g0, -8.55), (-5.2, g0, -8.62), (-1.2, g0, -8.5), (2.6, g0, -8.62), (5.2, g0, -8.55), (6.1, g0, -8.8), (6.2, g0, -9.2)])
cable('M', [(-7.85, GY + 1.2, -15.2), (-7.35, GY + .8, -15.0), (-7.0, g0, -14.6), (-7.2, g0, -12.6), (-8.2, g0, -10.6), (-8.45, g0, -9.2)]); cable('G', [(-8.45, g0, -9.2), (-8.1, g0, -8.8), (-6.6, g0, -8.5), (-3.4, g0, -8.56), (.6, g0, -8.44), (4.0, g0, -8.5), (5.7, g0, -8.6), (6.05, g0, -9.2)])
cable('E', [(15.35, 1.0, 1.55), (15.05, .7, 1.65), (14.9, .014, 1.8), (13.7, .014, .6), (12.7, .014, -1.3), (12.0, .016, -1.65)]); cable('H', [(12.0, .016, -1.65), (10.4, .014, -2.5), (7.0, .014, -3.1), (4.0, .014, -1.0), (3.1, .014, .9), (2.25, .014, 1.35), (2.05, .02, .75), (2.05, st(.45), .45), (2.03, st(-1.5), -1.5), (2.05, st(-3.7), -3.7), (2.05, g0, -4.05)], wob=.02); cable('G', [(2.05, g0, -4.05), (2.3, g0, -5.2), (3.2, g0, -7.4), (4.9, g0, -8.4), (6.0, g0, -8.9), (6.12, g0, -9.2)])
for i in range(3): cable('X', [(6.05 + i * .07, g0, -9.2), (6.5 + i * .12, g0, -10.8), (7.6 + i * .1, g0, -12.8), (9.9 + i * .06, g0, -14.2), (11.2 + i * .05, g0, -14.95), (11.32 + i * .05, GY + .4, -15.3), (11.34 + i * .04, GY + 1.3, -15.33)])
for pts in ([(7.6, 9.1, 5.9), (7.5, 7.9, 6.0), (7.75, 6.9, 5.95)], [(9.3, 9.1, 8.2), (9.4, 7.4, 8.1), (9.2, 6.3, 8.25), (9.5, 5.9, 8.2)], [(8.6, 9.1, 5.8), (8.9, 8.1, 5.7), (9.6, 7.9, 5.9), (10.2, 8.9, 5.9)]): cable('H', pts, .012, wob=.03)

# ---------------------------------------------------------------- 燈
lamps = []
def tube(c, x, y, z, yaw=0, tilt=0, on=False, power=26, col=(.95, .98, 1.0)):
    M = T(x, y, z) @ RO(yaw, 'Y') @ RO(tilt, 'Z'); B.box(c, 'metalpaint', (1.24, .055, .15), M, .006, (.5, .5, .47, .5), .5)
    for d in (-.04, .04): B.cyl(c, 'tube_on' if on else 'tube', M @ Vector((-.58, -.05, d)), M @ Vector((.58, -.05, d)), .013, 8, (1, 1, 1, 1), .2)
    if on: lamps.append(dict(type='area', p=[x, y - .09, z], yaw=yaw, size=[1.16, .1], power=power, color=col))
tube('V', 0, 3.50, 14.9, 0, 3, True, 15); tube('W', -13.4, 3.12, 7.5, 90, 0, True, 24); tube('W', -16.2, 3.12, 4.6, 90, 6, True, 9); tube('W', -14.3, 3.12, .8, 90, 0, True, 15); tube('E', 14.4, 3.32, 7.6, 90, 6); tube('E', 16.4, 3.32, 1.6, 90, 0, True, 18); tube('X', 8.5, GY + 3.9, -13.6, 0, 0, True, 21); tube('L', 8.5, GY + 2.92, -17.0, 0, 0, True, 14, (1.0, .80, .55)); tube('M', -8.5, GY + 4.3, -12.6, 90, 7)

sun = dict(dir=list(SUN), color=[1.0, .79, .52], strength=27.0, angle=.6); sky = dict(color=[.82, .91, 1.0], strength=.93)   # .62 時側室與門邊中位亮度只有 .14（標竿 .25）；再高光束就沒對比
D.export('l2', dict(name='日光大廳', sun=sun, sky=sky, lamps=lamps, emi={'emi_relay': dict(base=[.12, 7.0, 2.4]), 'emi_call': dict(base=[.10, 3.4, .5]), 'emi_beacon': dict(base=[.05, .02, 0])}, probe=dict(step=.8, ys=tuple(round(.3 + .95 * i, 3) for i in range(6)))), size=2048 if FINAL else 1024, dens=64)
q = ROOT + '/public/assets/levels/l2/level.json'; m = json.load(open(q, encoding='utf-8')); m['sun']['strength'] = 6.4; json.dump(m, open(q, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))   # 烘焙用 27，遊戲裡的直射光壓到四分之一：日光斑要看得到漆面，不能死白
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props')
if '--stat' in sys.argv:   # 面數與光照貼圖面積花在哪裡，調預算用
    tri = {k: len(f) for k, (a, f) in B.out.items()}; own = {}
    for k, d in B.parts.items():
        for c in {c[0] for c in d['ch']}: own.setdefault(c, k)
    px = {}
    for i, (w, h, k) in enumerate(B.charts): q = B.pos[i]; px[own.get(i)] = px.get(own.get(i), 0) + q[2] * q[3]
    S = sum(px.values()); print('--- 面數'); [print(k, v) for k, v in sorted(tri.items(), key=lambda t: -t[1])[:34]]; print('--- 光照面積 %'); [print(k, round(v / S * 100, 2)) for k, v in sorted(px.items(), key=lambda t: -t[1])[:40]]
