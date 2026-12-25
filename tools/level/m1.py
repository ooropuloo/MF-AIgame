# -*- coding: utf-8 -*-
"""多人地圖「手術教室」。執行：blender -b --factory-startup -P tools/level/m1.py [-- --final]
中間是有階梯看台的手術教室，外圍一圈走廊與小房間。太陽從南偏西照進來：斜屋頂的天窗把光柱送到手術台，南走廊的破窗把光斑打在北牆上，恢復室的屋頂破了一個洞。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time, json, random
import numpy as np
from mathutils import Matrix, Vector
import kit; from lib import Builder, cuts; from arch import Arch, WHITE; from dress import Dress
t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); FINAL = '--final' in sys.argv
B = Builder(51); A = Arch(B, 3.3); D = Dress(A); r = B.rng; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
T, RO, I4 = kit.T, kit.RO, kit.I4; RX, RY, RZ = kit.RX, kit.RY, kit.RZ; globals().update(kit.make(A, D, 'deco3', ROOT + '/bake/m1/deco3.json'))
for n, k in (('crate', .42), ('shelf', .5), ('radiator', .5), ('gurney', .5), ('cabinet', .6), ('desk', .5), ('trolley', .55), ('bed', .6), ('locker', .5), ('steeltable', .55), ('sink', .7), ('wheelchair', .55), ('ecabinet', .9)): thin(n, k)
keep('optable', lambda lo, hi: hi[1] < 1.02)   # 只要手術台本體：吊臂和機械手太新，跟老療養院不合
D.hull = [D.mkhull(random.Random(i), 7 + i % 3) for i in range(14)]
GREEN, BLUE, TEAL, OLIVE, STEEL = (.128, .150, .150), (.130, .152, .164), (.140, .156, .152), (.128, .146, .138), (.122, .142, .152); NEU = (.338, .340, .322); GREY = (.326, .338, .328); PIT = (.115, .124, .120)
WOOD = (.27, .29, .255); DARKWOOD = (.15, .105, .07); IRON = (.17, .18, .17, .7); ENAMEL = (.52, .53, .49)
EL, AZ = math.radians(30), math.radians(22); SUN = Vector((math.cos(EL) * math.sin(AZ), -math.sin(EL), -math.cos(EL) * math.cos(AZ)))
TOP, EAVE, RIDGE = 6.4, 4.0, 1.2   # 手術教室：平頂高度、斜天窗南緣高度、斜天窗與平頂交界的 z

# ---------------------------------------------------------------- 房間
A.room('O', -6.5, 6.5, -6, 6, GREEN, 'hall', 'floor_tile', H=TOP, ceil=False)
A.room('N', -6.5, 6.5, -8.8, -6.2, OLIVE, 'corridor', 'floor_tile', H=3.3, clm=.5, up=GREY)
A.room('S', -12.4, 2.5, 6.2, 8.8, GREEN, 'corridor', 'floor_tile', H=3.5, clm=.5, up=GREY); A.room('S2', 2.7, 12.4, 6.2, 8.8, GREEN, 'corridor', 'floor_tile', H=3.5, clm=.5, up=GREY)
A.room('W', -15, -6.7, -6, 6, BLUE, 'ward', 'floor_conc', H=3.4, ceil=False, up=NEU)
A.room('E', 6.7, 15, -6, -.1, STEEL, 'ward', 'floor_conc', H=3.3, clm=.5, up=GREY); A.room('V', 6.7, 15, .1, 6, OLIVE, 'ward', 'floor_conc', H=3.3, clm=.5, up=NEU)
A.room('R1', -13, -6.7, -11, -6.2, TEAL, 'ward', 'floor_tile', H=3.3, wall='walltile', ceil=False); A.room('R2', 6.7, 13, -11, -6.2, TEAL, 'ward', 'floor_tile', H=3.3, wall='walltile', ceil=False)
# 敵兵前室：沒有燈也沒有窗，牆面壓得很暗，從場內看是一個黑洞
PITS = {'A1': (-15.6, -13.2, -10.2, -7.2), 'A2': (-4.7, -2.3, -12, -9.2), 'A3': (13.2, 15.6, -10.2, -7.2), 'A4': (15.2, 17.6, 1.4, 4.4), 'A5': (-15, -12.6, 6.2, 8.8)}
for n, q in PITS.items(): A.room(n, *q, PIT, 'ward', 'floor_conc', H=2.7, up=(.200, .210, .205), wall='wall', ceil=False)

# ---------------------------------------------------------------- 破損：牆腳、門邊露磚，高處掉漆
bl = A.blob; NB = 0
for q in ((2.1, .4, -6, .9, 1.5), (3.95, 2.2, -6, .7, 1.2), (-6.5, 1.9, -2.6, 1.0, 1.3), (-6.5, 1.5, 5.2, 1.1, 1.5), (-6.5, 4.6, 1.4, 1.5, 1.0), (6.5, 1.8, -4.8, 1.0, 1.3), (6.5, 1.5, 1.0, 1.2, 1.5), (6.5, 4.4, -1.0, 1.6, .95), (-.5, .4, 6, .9, 1.5), (1.9, .5, 6, .8, 1.3), (-3.2, 1.6, 6, .8, 1.2), (4.9, 2.4, 6, .9, 1.0), (3.6, TOP, -3.0, 1.4, 1.2), (-4.2, TOP, -1.0, 1.2, 1.0), (-1.2, 4.6, -6, 1.6, 1.0), (4.4, 4.9, -6, 1.4, .95),
    (-4.8, .4, -6.2, 1.0, 1.6), (-1.6, .6, -6.2, .9, 1.3), (1.0, 1.9, -6.2, .7, 1.1), (5.6, .4, -6.2, .9, 1.5), (-1.9, .5, -8.8, .9, 1.5), (.9, .4, -8.8, 1.0, 1.4), (3.6, .6, -8.8, .9, 1.6), (-5.6, 1.8, -8.8, .7, 1.1), (-2.8, 3.3, -7.4, 1.1, 1.2), (2.4, 3.3, -7.9, .9, 1.0),
    (-11.6, .4, 6.2, .9, 1.5), (-8.2, .5, 6.2, .9, 1.6), (-4.4, .4, 6.2, 1.0, 1.5), (-.6, .6, 6.2, .8, 1.5), (1.8, .4, 6.2, .8, 1.3), (-7.4, 2.2, 6.2, .7, 1.1), (-9.8, .4, 8.8, .7, 1.4), (-2.6, .4, 8.8, .7, 1.4), (-5, 3.5, 7.4, 1.2, 1.1), (.4, 3.5, 7.0, 1.0, 1.0),
    (4.6, .5, 6.2, 1.0, 1.6), (9.4, .4, 6.2, .9, 1.5), (12.4, 1.8, 7.0, .7, 1.1), (5.4, .4, 8.8, .7, 1.4), (7.8, 3.5, 7.6, 1.1, 1.1),
    (-15, .4, -2.4, .8, 1.4), (-15, .5, 1.5, .9, 1.6), (-13.0, .5, -6, .9, 1.5), (-8.2, 1.7, -6, .9, 1.3), (-6.7, .5, -1.6, 1.1, 1.7), (-6.7, .4, 4.2, .9, 1.5), (-12.0, .4, 6, 1.0, 1.6), (-7.6, .5, 6, .8, 1.3), (-15, 2.8, 5.2, .8, 1.0), (-11.2, 3.4, 2.7, 2.3, 1.25), (-8.0, 3.4, -4.6, 1.2, 1.0), (-8.6, 3.4, -.5, 1.4, 1.2),
    (6.7, .4, -4.6, .9, 1.5), (9.0, .4, -6, .9, 1.4), (13.4, .5, -6, 1.0, 1.6), (15, .5, -1.4, 1.0, 1.5), (9.9, .4, -.1, .8, 1.5), (14.2, 1.9, -.1, .7, 1.1), (11.5, 3.3, -2.0, 1.2, 1.1),
    (6.7, .4, 2.2, .8, 1.4), (7.4, .5, 6, .9, 1.5), (12.3, .5, 6, .8, 1.5), (15, .5, .8, .8, 1.5), (15, .4, 5.1, .8, 1.4), (9.6, .4, .1, .8, 1.4), (8.6, 3.3, 4.2, 1.1, 1.1),
    (-13, .4, -7.1, .7, 1.5), (-6.7, .5, -9.9, .9, 1.5), (-9.9, .5, -6.2, .9, 1.4), (-9.8, .4, -11, .8, 1.4), (6.7, .5, -9.6, .9, 1.5), (13, .4, -10.4, .7, 1.5), (9.2, .5, -6.2, .8, 1.5), (10.0, .4, -11, .8, 1.4)):
    k = NB % 3; NB += 1   # 大小要有差別：每個都一樣大、平均分布，看起來像同一組貼紙。強度不到 1 會整塊碎成小島，要露磚就給足
    bl(*q[:3], q[3] * .85, q[4] * 1.6) if 4 < q[1] < 5 else bl(*q) if q[1] > 3.2 else bl(*q[:3], q[3] * 1.2, q[4] * 1.5) if k == 0 else bl(*q[:3], q[3] * 1.25, .42) if k == 1 else bl(*q[:3], q[3] * .58, q[4] * 1.25)
for q in A.rooms.values():
    if q['wall'] == 'concrete': continue
    for _ in range(int((q['x1'] - q['x0'] + q['z1'] - q['z0']) / 3.2)):
        e = r.random(); x, z = (r.uniform(q['x0'], q['x1']), r.choice((q['z0'], q['z1']))) if r.random() < .6 else (r.choice((q['x0'], q['x1'])), r.uniform(q['z0'], q['z1'])); y = q['y'] + (r.uniform(0, .5) if e < .5 else r.uniform(.6, 1) * q['H']); a, k = r.uniform(.4, .95), r.uniform(.6, .98); bl(x, y, z, *((a * 1.1, k * 2.1) if k > .90 else (a * 1.2, k * .43)))
HOLES = (('z', -13.1, -8.7, 'R1'), ('z', 13.1, -8.7, 'R2'), ('z', 15.1, 2.9, 'V')); n0 = len(A.blobs)
for ax, at, u, _ in HOLES:   # 破牆洞的洞口一圈灰泥先掉光，不然像切出來的。只給牆面用，撒碎料時不算
    P = W2D(ax, at)
    for y in (.1, .6, 1.1, 1.6, 2.1): [bl(*P(u + s * (.8 + r.uniform(.1, .3)), y), r.uniform(.65, .95), 1.2) for s in (-1, 1)]
    for k in (-.8, 0, .8): bl(*P(u + k, 2.32), .7, 1.15)
RIM = A.blobs[n0:]

# ---------------------------------------------------------------- 牆
win = lambda u, w=1.5, h=2.2, sill=.85, rows=3: dict(kind='window', u=u, w=w, h=h, sill=sill, rows=rows)
door = lambda u, w=1.2, h=2.2, leaf=None: dict(kind='door', u=u, w=w, h=h, leaf=leaf or []); hole = lambda u, w=1.6, h=2.2: dict(kind='hole', u=u, w=w, h=h)
lf = lambda hinge, side, ang, **k: dict(hinge=hinge, side=side, ang=ang, **k)
RUNS = {}; HIGH = (3.4, .42)
def wall(axis, at, u0, u1, neg, pos, ops=(), th=.2, H=None, upper=None):
    """一段牆：隔壁換房間就要分段，但牆面先記著，最後同一間房、同一面牆只鋪一片，光照才不會在分段處有接縫。"""
    H = H or max(A.rooms[c]['H'] for c in (neg, pos) if c); A.wall(axis, at, u0, u1, neg, pos, ops, th, H + (0 if H == TOP else .03), faces=False)
    for sg, c in ((-1, neg), (1, pos)):
        if c: RUNS.setdefault((c, axis, round(at + sg * th / 2, 3), sg), []).append((u0, u1, H, list(ops), upper if c == 'O' else None))
def wallfaces():
    for (c, ax, at, sg), q in RUNS.items():
        R = A.rooms[c]; lo, hi = (R['x0'], R['x1']) if ax == 'x' else (R['z0'], R['z1']); P = W2D(ax, at); ops = [o for e in q for o in e[3]]; H = min(min(e[2] for e in q), R['H']); up = q[0][4]
        gap = lambda u, v: any(abs(u - o['u']) < o['w'] / 2 and o.get('sill', 0) < v < o.get('sill', 0) + o['h'] for o in ops)
        us = cuts(max(min(e[0] for e in q), lo), min(max(e[1] for e in q), hi), [e for o in ops for e in (o['u'] - o['w'] / 2, o['u'] + o['w'] / 2)], .5); vs = cuts(0, H, [e for e in [k for o in ops for k in (o.get('sill', 0), o.get('sill', 0) + o['h'])] + [1.5] + ([up[0]] if up else []) if e < H], .5)
        for vp, lk in ([(vs, 1.)] if not up else [([v for v in vs if v <= up[0] + 1e-5], 1.), ([v for v in vs if v >= up[0] - 1e-5], up[1])]):
            if len(vp) > 1: B.grid(c, R['wall'], lambda u, v: P(u, v), us, vp, (0, 0, sg) if ax == 'x' else (sg, 0, 0), lambda k: (*R['low'], A.dmg(Vector(k), .12)), gap, lk)
DOORS = dict(ON=(3.0, 1.4), OS=(-1.8, 1.6), OW=(1.6, 1.4), OE=(-2.6, 1.4), NR1=(-7.0, 1.2), NR2=(-7.9, 1.2), R1W=(-11.0, 1.2), R2E=(10.6, 1.2), WS=(-9.6, 1.4), VS=(11.0, 1.4), EV=(8.1, 1.2), SS=(7.5, 1.7))
dr = lambda k, h=2.2, leaf=None: door(DOORS[k][0], DOORS[k][1], h, leaf)
# 東西向
wall('x', -11.2, -13.3, -6.4, None, 'R1', [win(-11.3, 1.5, 1.7, 1.25), win(-8.5, 1.5, 1.7, 1.25)], .4); wall('x', -11.2, 6.4, 13.3, None, 'R2', [win(8.5, 1.5, 1.7, 1.25), win(11.3, 1.5, 1.7, 1.25)], .4)
wall('x', -9.0, -6.6, -4.8, None, 'N', [win(-5.72, 1.15, 1.45, 1.5, 2)], .4); wall('x', -9.0, -4.8, -2.2, 'A2', 'N', [door(-3.5, 1.5, 2.3)], .4); wall('x', -9.0, -2.2, 6.6, None, 'N', [win(.35, 1.4, 1.3, 1.6, 2)], .4)
wall('x', -6.1, -15.2, -13.1, None, 'W'); wall('x', -6.1, -13.1, -6.6, 'R1', 'W', [dr('R1W', leaf=[lf(-1, -1, 84)])]); wall('x', -6.1, -6.6, 6.6, 'N', 'O', [dr('ON', 2.3, [lf(-1, 1, 86)])], H=TOP, upper=HIGH)
wall('x', -6.1, 6.6, 13.1, 'R2', 'E', [dr('R2E', leaf=[lf(1, 1, 96)])]); wall('x', -6.1, 13.1, 15.2, None, 'E')
OBS = dict(kind='window', u=11.9, w=2.4, h=1.05, sill=1.0, rows=1); wall('x', 0, 6.6, 15.2, 'E', 'V', [dr('EV'), OBS])
wall('x', 6.1, -15.2, -12.5, 'W', 'A5'); wall('x', 6.1, -12.5, -6.6, 'W', 'S', [dr('WS', leaf=[lf(1, -1, 93)])]); wall('x', 6.1, -6.6, 2.6, 'O', 'S', [dr('OS', 2.4, [lf(1, -1, 84)])], H=EAVE); wall('x', 6.1, 2.6, 6.6, 'O', 'S2', H=EAVE)
wall('x', 6.1, 6.6, 12.5, 'V', 'S2', [dr('VS', leaf=[lf(-1, -1, 98)])]); wall('x', 6.1, 12.5, 15.2, 'V', None, [win(13.2, 1.1, 1.9, .95)])
SW = [-11.0, -8.6, -6.2, -3.8, -1.4, 1.0]; SE = [4.2, 6.6, 9.0, 11.2]; sw_ = lambda u: win(u, 1.25, 2.2, .95, 4)
wall('x', 9.0, -12.5, 2.6, 'S', None, [sw_(u) for u in SW], .4, upper=(2.4, .6)); wall('x', 9.0, 2.6, 12.7, 'S2', None, [sw_(u) for u in SE], .4, upper=(2.4, .6)); wall('x', 9.0, -15.4, -12.5, 'A5', None, (), .4)
# 南北向
wall('z', -15.2, -6.3, 6.2, None, 'W', [win(u, 2.0, 2.2, .8, 4) for u in (-3.9, -.4, 3.4)], .4); wall('z', -15.2, 6.2, 9.2, None, 'A5', (), .4)
wall('z', -13.1, -11.4, -10.3, None, 'R1'); wall('z', -13.1, -10.3, -7.1, 'A1', 'R1', [hole(-8.7)]); wall('z', -13.1, -7.1, -6.0, None, 'R1')
wall('z', -6.6, -11.4, -8.9, 'R1', None); wall('z', -6.6, -8.9, -6.1, 'R1', 'N', [dr('NR1')]); wall('z', -6.6, -6.1, 6.1, 'W', 'O', [dr('OW', 2.3)], H=TOP, upper=HIGH)
wall('z', 6.6, -11.4, -8.9, None, 'R2'); wall('z', 6.6, -8.9, -6.1, 'N', 'R2', [dr('NR2')]); wall('z', 6.6, -6.1, 0, 'O', 'E', [dr('OE', 2.3)], H=TOP, upper=HIGH); wall('z', 6.6, 0, 6.1, 'O', 'V', H=TOP, upper=HIGH)
wall('z', 13.1, -11.4, -10.3, 'R2', None); wall('z', 13.1, -10.3, -7.1, 'R2', 'A3', [hole(-8.7)]); wall('z', 13.1, -7.1, -6.0, 'R2', None)
wall('z', 15.1, -6.3, 0, 'E', None); wall('z', 15.1, 0, 1.3, 'V', None); wall('z', 15.1, 1.3, 4.5, 'V', 'A4', [hole(2.9)]); wall('z', 15.1, 4.5, 6.2, 'V', None)
wall('z', -12.5, 6.1, 9.0, 'A5', 'S', [door(7.5, 1.4, 2.3)]); wall('z', 2.6, 6.1, 9.0, 'S', 'S2', [dr('SS', 2.5)]); wall('z', 12.5, 6.1, 9.0, 'S2', None, [win(7.5, 1.2, 2.0, .85)])
# 前室其餘三面與天花
for n, sides in (('A1', 'wns'), ('A2', 'wen'), ('A3', 'ens'), ('A4', 'ens'), ('A5', '')):
    x0, x1, z0, z1 = PITS[n]; B.grid(n, 'concrete', lambda u, v: (u, 2.7, v), [x0, x1], [z0, z1], (0, -1, 0), lambda p: (*PIT, .5), lm=.2); B.collide(((x0 + x1) / 2, 2.8, (z0 + z1) / 2), ((x1 - x0) / 2 + .2, .1, (z1 - z0) / 2 + .2), 'plaster', 'ceil')
    if 'w' in sides: wall('z', x0 - .1, z0 - .2, z1 + .2, None, n)
    if 'e' in sides: wall('z', x1 + .1, z0 - .2, z1 + .2, n, None)
    if 'n' in sides: wall('x', z0 - .1, x0 - .2, x1 + .2, None, n)
    if 's' in sides: wall('x', z1 + .1, x0 - .2, x1 + .2, n, None)
wallfaces(); del A.blobs[n0:n0 + len(RIM)]
for ax, at, u, c in HOLES: D.jag(c, ax, at, hole(u), .2); P = W2D(ax, at); s = -1 if at > 0 else 1; [bl(*P(u + k * 1.0, .2, s * .15), .7, 1.0) for k in (-1, 1)]
# 只擋真人的隱形牆：導航、視線、子彈都會穿過標籤 glass 的碰撞盒
for ax, at, u, w, h in (('z', -13.1, -8.7, 1.6, 2.2), ('x', -9.0, -3.5, 1.5, 2.3), ('z', 13.1, -8.7, 1.6, 2.2), ('z', 15.1, 2.9, 1.6, 2.2), ('z', -12.5, 7.5, 1.4, 2.3)):
    B.collide((u, h / 2, at) if ax == 'x' else (at, h / 2, u), (w / 2, h / 2, .05) if ax == 'x' else (.05, h / 2, w / 2), 'glass', 'glass')

# ---------------------------------------------------------------- 地板、碎料。看台和觀摩台底下看不到，不撒
STANDS = [(x, z, 1.4) for x, z in ((-5.2, -2.2), (-5.2, -.7), (-5.2, 3.9), (-5.2, 4.7), (5.2, -4.8), (5.2, -.3), (5.2, 2.0), (5.2, 4.7), (-5.1, -4.8), (-2.9, -4.8), (-1.75, -4.8))]
for n, d, p, w, k, q in (('O', .8, 22, 1, STANDS, [(-.9, 1.5, 1.3), (1.6, -.6, .9)]), ('N', .8, 14, 2, (), ()), ('S', .8, 22, 1, (), [(-3.2, 7.6, .9)]), ('S2', .8, 12, 1, (), ()), ('W', .8, 20, 1, (), [(-9.4, -1.6, 1.2)]), ('E', .7, 12, 1, (), ()), ('V', .7, 30, 0, (), ()), ('R1', .7, 8, 2, (), ()), ('R2', .7, 8, 2, (), ()), *((n, 0, 0, 0, (), ()) for n in PITS)): D.scatter(n, d, p, w, k, q)

# ---------------------------------------------------------------- 手術教室的屋頂：北半平頂加梁、南半斜天窗
MP = lambda size, M, col, l=.4, ch=.006, c='O', **k: B.box(c, 'metalpaint', size, M, ch, col, l, **k)
CON = (.50, .49, .45, .5); PIPE = (.17, .19, .18, .65)
B.grid('O', 'ceil', lambda u, v: (u, TOP, v), cuts(-6.5, 6.5, [], 1.1), cuts(-6, RIDGE, [], 1.1), (0, -1, 0), lambda p: (.42, .43, .42, A.dmg(Vector(p), .2)), lm=.4)
B.collide((0, TOP + .1, (RIDGE - 6) / 2), (6.7, .1, (RIDGE + 6) / 2 + .1), 'plaster')   # 沒有標籤：烘焙時當擋光體
for z in (-3.6, -1.2): B.box('O', 'concrete', (13, .30, .28), T(0, TOP - .15, z), .015, CON, .45, skip=((1, 1),))
for x in (-3.3, 3.3): B.box('O', 'concrete', (.24, .24, 7.1), T(x, TOP - .12, -2.4), .015, CON, .45, skip=((1, 1),))
SL = math.hypot(6.0 - RIDGE, TOP - EAVE); PITCH = math.atan2(TOP - EAVE, 6.0 - RIDGE); GL = T(0, TOP + .06, RIDGE) @ RX(math.degrees(PITCH))   # 斜面座標：x 往東、z 沿坡往下、y 朝外
q = GL.to_quaternion(); c = GL @ Vector((0, .1, SL / 2)); B.collide(c, (6.7, .05, SL / 2 + .1), 'glass', 'glass', (q.x, q.y, q.z, q.w))
MC = (.13, .14, .135, .75); RUST = (.20, .135, .095, .95); NX, NZ = 16, 4; gx = lambda i: -6.5 + 13 * i / NX; OPEN = (3, 4, 5, 6, 7)   # 沒蓋鐵皮的格子：光從這裡進來，斜斜落在手術台上
bar = lambda i, a, b: MP((.055, .13, b - a), GL @ T(gx(i), 0, (a + b) / 2), MC)
for i in range(NX + 1):
    if i == 5: bar(i, 0, SL * .28); bar(i, SL * .80, SL)
    else: bar(i, 0, SL)
for j in range(1, NZ):
    for a, b in (((-6.5, gx(5) - .9), (gx(6), 6.5)) if j == 2 else ((-6.5, 6.5),)): MP((b - a, .07, .05), GL @ T((a + b) / 2, -.02, SL * j / NZ), MC)
MP((.055, .11, 1.9), T(*(GL @ Vector((gx(5), 0, SL * .28)))) @ RX(74) @ T(0, 0, .93), MC); MP((.9, .05, .05), T(*(GL @ Vector((gx(5) - .9, -.02, SL * .5)))) @ RZ(-58) @ T(.42, 0, 0), MC)   # 斷掉垂下來的窗櫺
B.box('O', 'concrete', (13, .36, .3), T(0, TOP - .12, RIDGE + .02), .02, CON, .5); B.box('O', 'concrete', (13, .16, .26), T(0, EAVE - .02, 6.02), .015, CON, .5)
# 屋脊、屋緣的收邊板：鐵皮疊在窗櫺外面，跟牆頂之間有一道縫，從裡面看是一排白點
MP((13.3, .40, .04), T(0, TOP + .17, RIDGE - .07), MC, .2); MP((13.3, .03, .5), GL @ T(0, .14, .1), MC, .2); MP((13.3, .26, .05), T(0, EAVE + .14, 6.12), MC, .2)
COVER = {(6, 0), (6, 1), (3, 3), (4, 0)}   # 半路補上的鐵皮：光柱才有斷有續
for i in range(NX):
    x0, x1 = gx(i), gx(i + 1); c = lambda: (.15, .14, .125, r.uniform(.75, 1)); o = .08 + .012 * (i % 2)
    if i in OPEN or i == 12:
        for j in range(NZ):
            if (i, j) in COVER or (i == 12 and j not in (1, 2)): MP((x1 - x0 + .1, .016, SL / NZ + .05), GL @ T((x0 + x1) / 2, o, SL * (j + .5) / NZ), c(), .3, .001)
            else: pane('O', lambda x, y: tuple(GL @ Vector((x, .05, y))), x0 + .03, x1 - .03, SL * j / NZ + .03, SL * (j + 1) / NZ - .03, (0, -1, 0), .16, .38)
    else: MP((x1 - x0 + .1, .016, SL + .1), GL @ T((x0 + x1) / 2, o, SL / 2), c(), .3, .001)
MP((.80, .012, 2.3), T(*(GL @ Vector((gx(8) - .3, -.05, .35)))) @ RY(10) @ RX(71) @ T(0, 0, 1.15), RUST, .5, .001)   # 掉下一半、掛在屋脊的鐵皮

# ---------------------------------------------------------------- 看台與觀摩台（踏台：導航走得上去）
RISE, DEEP = .34, .9; PLAT = 4 * RISE; TREADS = []
def tread(x0, x1, z0, z1, y, col=.35):
    """一階平台：頂面用水泥地、碰撞標 step。側面另外做。"""
    n = f'_st{len(TREADS)}'; TREADS.append((n, x0, x1, z0, z1, y)); B.grid('O', 'floor_conc', lambda u, v: (u, y, v), cuts(x0, x1, [], .9), cuts(z0, z1, [], .6), (0, 1, 0), lambda p: (min(1, col + r.uniform(-.1, .3)), 0, r.uniform(.3, .7), 1), lm=.9, floor=n); B.collide(((x0 + x1) / 2, y / 2, (z0 + z1) / 2), ((x1 - x0) / 2, y / 2, (z1 - z0) / 2), 'concrete', 'step')
def riser(axis, at, u0, u1, y0, y1, sg):
    panel('O', 'concrete', axis, at, cuts(u0, u1, [], 1.2), [y0, y1], sg, (.40, .39, .36), .8, .5); W = W2D(axis, at); L = u1 - u0; B.box('O', 'woodpaint', (L, .05, .06) if axis == 'x' else (.06, .05, L), T(*W((u0 + u1) / 2, y1 - .022, -sg * .02)), .008, (*DARKWOOD, .9), .5)   # 木收邊
def stand(side, z0, z1, ends):
    """側邊看台：三階往外升高。side=-1 西、1 東；ends 是露出來的兩端。"""
    for k in range(3): a, b = 3.8 + DEEP * k, 3.8 + DEEP * (k + 1); y = RISE * (k + 1); tread(*sorted((side * a, side * b)), z0, z1, y); riser('z', side * a, z0, z1, y - RISE, y, -side); [riser('x', z, *sorted((side * a, side * b)), 0, y, s) for z, s in ends]
stand(-1, -3.6, .7, ((.7, 1),)); stand(-1, 2.5, 6, ((2.5, -1),)); stand(1, -6, -3.5, ((-3.5, 1),)); stand(1, -1.7, 6, ((-1.7, -1),))
tread(-6.5, -.4, -6, -3.6, PLAT); riser('x', -3.6, -3.8, -.4, 0, PLAT, 1); riser('z', -.4, -4.6, -3.6, 0, PLAT, 1); riser('x', -3.6, -6.5, -3.8, .34, PLAT, 1)
A.stairs('O', 'x', -.4, 2.0, -5.95, -4.6, PLAT, 0)
for n, x0, x1, z0, z1, y in TREADS:   # 看台上的灰泥、磚塊、紙
    for _ in range(int((x1 - x0) * (z1 - z0) * 5)):
        x, z = r.uniform(x0 + .05, x1 - .05), r.uniform(z0 + .05, z1 - .05); t = r.uniform(.35, .75); D.chunk('O', 'plasterloose', x, y, z, r.choice((.012, .02, .03, .05)), (t, t * .98, t * .93, .6), n)
    for _ in range(r.randrange(0, 3)): D.brick('O', r.uniform(x0 + .15, x1 - .15), y, r.uniform(z0 + .15, z1 - .15), r.random() < .5, True, n)
def frame3(axis):   # (沿牆, 高, 厚) 換成世界的三軸尺寸
    return (lambda a, b, c: (a, b, c)) if axis == 'x' else (lambda a, b, c: (c, b, a))
def joinery(cell, axis, at, u0, u1, y0, y1, step=1.15, rows=1, post=.085, cap=True, col=None):
    """框加凹板的木作：立柱、上下冒頭、凹板中間再凸一塊，舊醫院教室的欄板和門斗都是這種做法。"""
    W = W2D(axis, at); S = frame3(axis); L = u1 - u0; h = y1 - y0; n = max(1, round(L / step)); p = L / n; c = lambda k=1.: (*[v * k * r.uniform(.94, 1.06) for v in (col or WOOD)], r.uniform(.5, .95)); bx = lambda s, u, y, ch=.005, k=1., l=.75, q=None: B.box(cell, 'woodpaint', S(*s), T(*W(u, y)), ch, q or c(k), l)
    for i in range(n + 1): bx((post, h, post), min(max(u0 + p * i, u0 + post / 2), u1 - post / 2), y0 + h / 2)
    ys = [y0 + .14 + (h - .24) * k / rows for k in range(rows + 1)]; bx((L, .14, post * .7), (u0 + u1) / 2, y0 + .07); bx((L, .10, post * .7), (u0 + u1) / 2, y1 - .05); [bx((L, .09, post * .7), (u0 + u1) / 2, y) for y in ys[1:-1]]
    for i in range(n):
        for a, b in zip(ys, ys[1:]): u = u0 + p * (i + .5); bx((p - post, b - a, .022), u, (a + b) / 2, .001, .92); bx((p - post - .17, b - a - .20, .040), u, (a + b) / 2, .012, 1.05)
    if cap: bx((L + .05, .05, post + .07), (u0 + u1) / 2, y1 + .012, .014, 1, .6, (*DARKWOOD, .85))
    B.collide(W((u0 + u1) / 2, (y0 + y1) / 2), S(L / 2, h / 2, post / 2), 'wood', 'prop')
for a, b in ((-3.4, -1.2), (3.6, 5.9)): joinery('O', 'z', -3.72, a, b, 0, 1.0)
for a, b in ((-5.9, -4.4), (-.4, 1.8), (3.0, 5.9)): joinery('O', 'z', 3.72, a, b, 0, 1.0)
for a, b in ((-5.5, -3.7), (-2.6, -.44)): joinery('O', 'x', -3.66, a, b, PLAT, PLAT + .95)
joinery('O', 'z', -.46, -4.56, -3.7, PLAT, PLAT + .95)
def lobby(side, z0, z1, h=2.5, L=1.8, t=.09):
    """東西兩門的木作門斗：把從場中看進門裡的角度收窄，東西兩側才不會貫穿成一條長視線。"""
    x0, x1 = sorted((side * 6.5, side * (6.5 - L))); c = lambda k=1.: (*[v * k for v in WOOD], r.uniform(.6, .95))
    for z in (z0 + t / 2, z1 - t / 2): joinery('O', 'z' if False else 'x', z, x0, x1, 0, h, .9, 2, t, False)
    B.box('O', 'woodpaint', (L + .1, .08, z1 - z0 + .12), T((x0 + x1) / 2, h + .04, (z0 + z1) / 2), .012, c(), .6); B.box('O', 'woodpaint', (.05, .34, z1 - z0 + .04), T(side * (6.5 - L) + side * .03, h - .13, (z0 + z1) / 2), .006, c(), .7); B.box('O', 'woodpaint', (.16, .07, z1 - z0 + .22), T(side * (6.5 - L), h + .10, (z0 + z1) / 2), .02, (*DARKWOOD, .9), .5)
    B.collide(((x0 + x1) / 2, h + .05, (z0 + z1) / 2), (L / 2, .05, (z1 - z0) / 2), 'wood', 'prop')
lobby(-1, .7, 2.5); lobby(1, -3.5, -1.7)

# ---------------------------------------------------------------- 挑高的牆：壁柱、腰線、黑板、掛圖
for ax, at, sg, us in (('x', -6, 1, (-4.95, .15, 1.95, 5.2)), ('z', -6.5, 1, (-3.75, .45, 2.75)), ('z', 6.5, -1, (-3.75, -1.45, 2.4, 5.7))):
    W = W2D(ax, at); S = frame3(ax)
    for u in us: B.box('O', 'wall', S(.42, TOP - 1.0, .12), T(*W(u, 1.0 + (TOP - 1.0) / 2, sg * .06)), .012, (*GREEN, .3), .4); B.box('O', 'concrete', S(.52, .16, .17), T(*W(u, TOP - .40, sg * .085)), .015, CON, .4)
    a, b = (-6.5, 6.5) if ax == 'x' else (-6, RIDGE); B.box('O', 'concrete', S(12.98, .12, .07) if ax == 'x' else S(11.98, .12, .07), T(*W(0, 3.42, sg * .035)), .014, CON, .4); B.box('O', 'concrete', S(b - a - .02, .16, .12), T(*W((a + b) / 2, TOP - .08, sg * .06)), .02, CON, .4)
def dial(cell, key, M, R, n=20):
    q = [(math.cos(i / n * 6.28318), math.sin(i / n * 6.28318)) for i in range(n)]; B.face(B.bucket(cell, 'p_deco3'), [M @ Vector((a * R, b * R, .03)) for a, b in q], M.to_3x3() @ Vector((0, 0, 1)), (1, 1, 1, 1), [uvof(key, .5 + .475 * a, .5 + .475 * b) for a, b in q], B.chart(2 * R, 2 * R, .7), [(R + a * R, R + b * R) for a, b in q]); lathe(cell, 'metalpaint', M @ RX(90), [(R * 1.10, 0), (R * 1.10, .05), (R * .99, .052), (R * .97, .032)], n, (.10, .10, .09, .5), .4)
M = wm('x', -6, -2.45, PLAT + 1.62, 1); plaque('O', 'board', M, 2.9, 1.45, .045, rim=(*DARKWOOD, .8), lm=.8); B.box('O', 'woodpaint', (2.9, .035, .11), M @ T(0, -.77, .07), .006, (*DARKWOOD, .9), .4); dial('O', 'clock', wm('x', -6, -2.45, 4.32, 1), .34)
decal('O', 'skull', wm('x', -6, -5.75, PLAT + 1.62, 1, 1.5), .95, 1.19, .012, .8); decal('O', 'heart', wm('x', -6, .95, 2.75, 1, -2.5), .95, 1.19, .012, .8); decal('O', 'eye', wm('z', -6.5, -1.6, 2.55, 1, 1), .95, 1.19, .012, .8); decal('O', 'muscle', wm('z', -6.5, 3.4, 2.3, 1, -3), .62, .69, .012, .8)
plaque('O', 'sched', wm('x', 6, .35, 1.75, -1), 1.35, 1.01, .03, 'metalpaint', (.20, .21, .20, .7), lm=.8); plaque('O', 'sign1', wm('z', 4.70, -2.6, 2.37, -1), .98, .245, .012, 'metalpaint', (.3, .3, .28, .6)); plaque('O', 'sign3', wm('z', -4.70, 1.6, 2.37, 1), .98, .245, .012, 'metalpaint', (.3, .3, .28, .6))

# ---------------------------------------------------------------- 大型無影燈：吊桿還在，燈盤半垮垂在手術台上方
def dish(cell, M, R=.64, dead=(1, 4)):
    lathe(cell, 'metalpaint', M, [(.60, -.04), (.64, -.035), (.64, .01), (.60, .07), (.42, .20), (.19, .24), (.15, .29), (.001, .30)], 26, (.46, .48, .45, .6), .8, True); lathe(cell, 'metalpaint', M, [(.60, -.035), (.52, .03), (.24, .09), (.001, .10)], 26, (.62, .63, .59, .35), .9, True, True)
    for i in range(7):
        a = i * math.radians(60); q = M @ (T(math.cos(a) * .40, .035, math.sin(a) * .40) if i < 6 else T(0, .07, 0)); lathe(cell, 'metalpaint', q, [(.130, .02), (.130, -.045), (.112, -.05), (.10, -.02), (.001, -.005)], 14, (.10, .10, .095, .4) if i in dead else (.80, .84, .80, .06), .8, False, True)
    return M
def hung_lamp(x, z, y, tilt, yaw):
    lathe('O', 'metalpaint', T(x, TOP, z), [(.24, -.10), (.24, -.02), (.18, 0)], 18, (.4, .42, .4, .7), .5); MP((.30, .10, .30), T(x, TOP - .05, z), (.4, .42, .4, .7)); B.cyl('O', 'metalpaint', (x, TOP, z), (x, y + 1.02, z), .036, 10, (.42, .44, .42, .6), .5)
    K = T(x, y + 1.0, z) @ RY(yaw); lathe('O', 'metalpaint', K @ T(0, -.09, 0), [(.001, 0), (.075, .005), (.08, .16), (.04, .19)], 12, (.36, .38, .36, .7), .5); MP((.98, .075, .075), K @ T(.45, 0, 0), (.42, .44, .42, .65)); q = K @ T(.92, -.02, 0) @ RZ(-tilt)
    for s in (-1, 1): sweep('O', 'metalpaint', [q @ Vector(p) for p in ((0, 0, 0), (0, -.10, s * .30), (0, -.34, s * .66), (0, -.62, s * .67))], .017, 7, (.42, .44, .42, .65), .4)
    M = dish('O', q @ T(0, -.62, 0) @ RZ(-tilt * .7)); c = M @ Vector((0, .2, 0)); hang('O', K @ Vector((.1, .02, .05)), c, .35, .012, n=10); hang('O', K @ Vector((.5, -.03, -.04)), M @ Vector((.3, .2, -.3)), .55, .009, n=10)
hung_lamp(.55, -.35, 2.55, 24, 200)

# ---------------------------------------------------------------- 小件
def ivstand(cell, x, z, y=0, yaw=0, lean=0, bag=True):
    M = T(x, y, z) @ RY(yaw) @ RZ(lean); c = (.30, .32, .31, .6); v = lambda *p: M @ Vector(p); B.cyl(cell, 'metalpaint', v(0, .06, 0), v(0, 1.08, 0), .014, 6, c, .25); B.cyl(cell, 'metalpaint', v(0, 1.06, 0), v(0, 1.88, 0), .009, 6, c, .25); B.cyl(cell, 'metalpaint', v(0, 1.03, 0), v(0, 1.10, 0), .021, 6, c, .2)
    for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)): B.cyl(cell, 'metalpaint', v(0, 1.86, 0), v(a * .13, 1.875, b * .13), .006, 5, c, .2); B.cyl(cell, 'metalpaint', v(a * .13, 1.875, b * .13), v(a * .15, 1.925, b * .15), .006, 5, c, .2)
    for i in range(5): a = i * 1.2566; B.cyl(cell, 'metalpaint', v(0, .08, 0), v(math.cos(a) * .27, .025, math.sin(a) * .27), .010, 5, c, .2)
    B.collide((x, y + .95, z), (.03, .95, .03), 'metal', 'prop')
    if bag: p = v(.12, 1.60, 0); bottle(cell, p.x, p.y, p.z, .046, .22, 1); sweep(cell, 'metalpaint', [p + Vector(q) for q in ((0, 0, 0), (.02, -.35, .03), (.10, -.70, .10), (.05, -1.0, .22))], .004, 4, (.5, .48, .4, .3), .2)
def gas(cell, x, z, y=0, col=(.07, .17, .12), M=None):
    M = M or T(x, y, z); lathe(cell, 'metalpaint', M, [(.10, 0), (.108, .03), (.108, 1.08), (.095, 1.17), (.045, 1.25), (.035, 1.27)], 14, (*col, .6), .5, True); lathe(cell, 'metalpaint', M, [(.034, 1.26), (.034, 1.33), (.055, 1.335), (.055, 1.39), (.001, 1.40)], 10, (.34, .30, .18, .5), .3); q = M.to_quaternion(); B.collide(M @ Vector((0, .7, 0)), (.10, .68, .10), 'metal', 'prop', (q.x, q.y, q.z, q.w))
def stool(cell, x, z, y=0, M=None):
    M = M or T(x, y, z); c = (.44, .46, .44, .6); lathe(cell, 'metalpaint', M, [(.16, .50), (.175, .515), (.175, .55), (.16, .565), (.001, .57)], 16, c, .5); [B.cyl(cell, 'metalpaint', M @ Vector((math.cos(a) * .11, .50, math.sin(a) * .11)), M @ Vector((math.cos(a) * .20, 0, math.sin(a) * .20)), .011, 6, c, .2) for a in (.4, 1.97, 3.54, 5.11)]
def bucket(cell, x, z, y=0, M=None): lathe(cell, 'metalpaint', M or T(x, y, z), [(.001, .004), (.11, .004), (.152, .24), (.162, .245), (.146, .236), (.106, .014), (.001, .014)], 16, (*ENAMEL, .75), .6)
def shards(cell, x, z, sx, sz, n, y=0., ok=lambda x, z: True):
    b = B.bucket(cell, 'glass')
    for _ in range(n):
        u, v = r.gauss(x, sx), r.gauss(z, sz)
        if not ok(u, v): continue
        s = r.choice((.03, .05, .05, .08, .12, .17)); a = r.random() * 6.3; q = [(u + math.cos(a + k) * s * r.uniform(.5, 1.1), y + .006 + r.random() * .10 * s, v + math.sin(a + k) * s * r.uniform(.4, 1)) for k in (0, 2.1, 4.0)]; B.face(b, q, (0, 1, 0), (1, 1, 1, r.uniform(0, .5)), [(0, 0), (1, 0), (.5, 1)], B.chart(.1, .1, .1), [(0, 0), (.1, 0), (.05, .1)])
def rack(cell, x, z, yaw, w=1.05, h=2.1, d=.42, fill=files, n=5, ends=False):
    """開放鐵架：四支角鋼加層板，上面擺卷宗或瓶子。"""
    fy = A.rooms[cell]['y']; M = T(x, fy, z) @ RY(yaw); c = lambda: (.21, .23, .215, r.uniform(.6, .95))
    for a in (-1, 1): [MP((.035, h, .035), M @ T(a * (w / 2 - .018), h / 2, e * (d / 2 - .018)), c(), .3, .002, cell) for e in (-1, 1)]
    for i in range(n):
        y = .10 + (h - .16) * i / (n - 1); MP((w - .03, .022, d - .02), M @ T(0, y, 0) @ RZ(r.uniform(-1.2, 1.2)), c(), .4, .002, cell)
        if i < n - 1: fill(cell, M @ T(0, y + .013, 0), w - .10, *((d - .12, r.randrange(4, 10)) if fill is bottles else (.33, .30)))
    if ends:   # 站在房間中央的架子補側板，卷宗整塊的端面才不會露出來
        for a in (-1, 1): MP((.006, h - .04, d - .05), M @ T(a * (w / 2 - .012), h / 2, 0), (.17, .20, .185, .8), .5, .001, cell); decal(cell, 'label', M @ T(a * (w / 2 - .007), 1.52, 0) @ RY(90 * a), .20, .10, 0, .4)
    q = M.to_quaternion(); B.collide(M @ Vector((0, h / 2, 0)), (w / 2, h / 2, d / 2), 'metal', 'prop', (q.x, q.y, q.z, q.w))
def boxes(cell, M, w, hh=.33, d=.30):
    """一層架子的紙盒和鐵盒：大小不一、留空位，有的貼標籤。"""
    x = -w / 2
    while x < w / 2 - .14:
        if r.random() < .22: x += r.uniform(.08, .22); continue
        a = min(r.uniform(.14, .34), w / 2 - x); h = r.uniform(.09, hh * .92); s = r.choice((3, 3, 5, 1, 0)); c = sw(s); lab = r.random() < .5; e = r.uniform(.18, d); Q = M @ T(x + a / 2, h / 2, r.uniform(-.03, .05)) @ RY(r.uniform(-9, 9)); k = .8 + .35 * ((x * 7.3) % 1)
        tbox(cell, (a - .015, h, e), Q, c, c, .3, (.62 * k, .50 * k, .37 * k, 1) if s == 3 else (.66 * k, .64 * k, .56 * k, 1) if s != 0 else (1, 1, 1, 1))
        if s == 3: tbox(cell, (.045, h + .003, e + .003), Q @ T(0, .0015, 0), c, c, .2, (.86 * k, .66 * k, .40 * k, 1))
        elif s != 0 and h > .12: tbox(cell, (a - .005, .045, e + .010), Q @ T(0, h / 2 - .018, 0), c, c, .2, (.80 * k, .78 * k, .68 * k, 1))
        if lab and h > .13: decal(cell, 'label', M @ T(x + a / 2, h * .5, d / 2 + .056), a * .55, h * .4, 0, .3)
        x += a
def clothscreen(cell, axis, at, u, w, h=1.78, drop=.28, rip=.22, sg=1, glow=.25):
    """布簾架：鐵管框掛一塊洗到發黃的布。sg 是背光那一面的方向；布會透光，烘焙時在那一面補一盞很弱的面光，不然是一塊黑板。"""
    W = W2D(axis, at); c = (.44, .46, .44, .65); S = frame3(axis)
    for e in (-1, 1): B.cyl(cell, 'metalpaint', W(u + e * w / 2, 0), W(u + e * w / 2, h), .015, 7, c, .3); MP(S(.03, .03, .46), T(*W(u + e * w / 2, .035)), c, .3, .004, cell)
    B.cyl(cell, 'metalpaint', W(u - w / 2, h), W(u + w / 2, h), .015, 7, c, .3); B.cyl(cell, 'metalpaint', W(u - w / 2, .24), W(u + w / 2, .24), .011, 6, c, .3); curtain(cell, axis, at, u, w - .04, drop, h - .03, sg, rip, 0., 'cloth'); B.collide(W(u, h / 2), S(w / 2, h / 2, .04), 'cloth', 'prop')
    if glow:
        n = (0, 0, sg) if axis == 'x' else (sg, 0, 0); ar = w * (h - drop)
        for d, k in ((-1, 1), (1, .7)): lamps.append(dict(type='area', p=[round(v, 4) for v in W(u, (h + drop) / 2, sg * (.24 if d < 0 else .27))], yaw=0, dir=[d * v for v in n], size=[w, h - drop], power=glow * k * ar, color=[.95, .96, .90]))
def leadscreen(cell, axis, at, u, w, h=1.95):
    """鉛屏風：鋼框、鉛板、一格觀察窗，下面有腳架。"""
    W = W2D(axis, at); S = frame3(axis); c = lambda k=1.: (.33 * k, .36 * k, .34 * k, r.uniform(.5, .85)); b = lambda s, a, y, ch=.006, k=1., l=.7: MP(S(*s), T(*W(a, y)), c(k), l, ch, cell)
    b((w - .08, h - .14, .035), u, .10 + (h - .14) / 2, .002, .95, .9); [b((.055, h - .06, .065), u + e * (w / 2 - .027), .06 + (h - .06) / 2) for e in (-1, 1)]; [b((w, .06, .065), u, y) for y in (.10, 1.02, h - .03)]; [b((.07, .06, .56), u + e * (w / 2 - .12), .04) for e in (-1, 1)]; b((.46, .34, .055), u, 1.48, .006, .55); b((.34, .22, .062), u, 1.48, .004, .22); B.collide(W(u, h / 2), S(w / 2, h / 2, .05), 'metal', 'prop')
lamps = []
SK = lambda c, k, ax, at, u, y, sg, w=1.1: plaque(c, k, wm(ax, at, u, y, sg), w, w / 4, .02, 'metalpaint', (.25, .26, .25, .7), lm=.8)

RED = (.40, .33, .30, 1); p = D.prop; bed = lambda c, x, z, a, **k: p(c, 'bed', x, z, a, sc=(1, .7, .7), **k); BEN = (.95, .88, .80, 1); LOCK = (1, .74, .55, 1)
for n, c, x, z in (('fuel1', 'R1', -12.4, -6.75), ('fuel2', 'R2', 12.4, -6.8), ('fuel3', 'V', 14.45, 5.35), ('fuel4', 'S', -3.6, 6.6)): p(f'{c}|{n}', 'barrel', x, z, 30, col=RED)

# ---------------------------------------------------------------- O 手術教室
p('O', 'optable', 0, 0, 20); p('O', 'gurney', 2.2, 2.7, 78, tilt=('X', 90)); p('O', 'steeltable', -2.3, -2.3, 98); p('O', 'trolley', -1.9, 1.3, 30); p('O', 'crate', 2.6, -4.9, 80); p('O', 'crate', 2.62, -4.86, 74, y=.39); vitrine('O', 2.75, -.95, -80); rack('O', 2.9, 5.72, 180, 1.2, 1.9, .42, bottles, 4); p('O', 'crate', 1.75, 5.62, 4)
for x, z, a in ((-5.05, -2.1, 90), (-5.05, 4.2, 90), (5.05, .6, -90), (5.05, 4.3, -90)): p('O', 'bench', x, z, a, y=2 * RISE, col=BEN)
p('O', 'bench', -6.05, -.4, 90, y=3 * RISE, col=BEN); p('O', 'bench', 6.05, 2.6, -90, y=3 * RISE, col=BEN); p('O', 'bench', 5.5, -5.0, -90, y=2 * RISE, col=BEN)
gas('O', -.95, -2.0); gas('O', -1.2, -2.15, col=(.30, .30, .28)); ivstand('O', 1.05, .75, yaw=20); stool('O', -.75, .95); stool('O', 1.7, .4, M=T(1.55, .17, 1.35) @ RY(40) @ RX(90)); bucket('O', .55, 1.0); bucket('O', -1.4, .3, M=T(-1.2, .15, 2.3) @ RY(70) @ RZ(90)); shards('O', -.5, 1.3, 1.3, 1.5, 120, ok=lambda x, z: abs(x) < 3.6 and -3.4 < z < 5.8)
D.pile('O', -2.75, 3.6, .85, .36, 46); [B.box('O', 'woodpaint', (r.uniform(.9, 1.8), .025, .11), T(x, .02 + .02 * i, z) @ RY(a) @ RZ(r.uniform(-1, 3)), .003, (*DARKWOOD, .95), .5) for i, (x, z, a) in enumerate(((-1.4, 3.4, 30), (-.9, 4.2, -20), (-2.2, 2.4, 75), (.7, 3.1, 50)))]
cable('O', [(3.0, .014, -5.9), (2.55, .014, -3.4), (1.35, .014, -1.7), (.5, .014, -.55)], .016); cable('O', [(3.1, .014, -5.9), (3.2, .014, -3.0), (2.2, .014, .6), (.9, .014, .3)], .011)
# 掉下來一截的風管
DC = lambda: (.27, .29, .275, r.uniform(.6, .95))
def duct(M, L, s=.44): MP((s, s, L - .05), M, DC(), .5, .012); [MP((s + .06, s + .06, .035), M @ T(0, 0, e * (L / 2 - .02)), DC(), .3, .004) for e in (-1, 1)]
for z in (-5.3, -3.95, -2.6): duct(T(6.02, 4.55, z), 1.35); [B.cyl('O', 'metalpaint', (6.02 + e * .2, 4.78, z), (6.02 + e * .2, TOP, z), .008, 5, IRON, .2) for e in (-1, 1)]
duct(T(6.0, 4.08, -1.42) @ RX(41), 1.35); M = T(5.96, 3 * RISE + .25, .40) @ RY(9) @ RZ(6); duct(M, 1.7); q = M.to_quaternion(); B.collide(M @ Vector((0, 0, 0)), (.23, .23, .85), 'metal', 'prop', (q.x, q.y, q.z, q.w))
for a, b, s in (((-3.2, TOP - .3, -1.2), (.55, TOP - .1, -.35), .5), ((.55, TOP - .1, -.35), (3.4, TOP - .3, -1.2), .7), ((-3.3, TOP - .26, -5.8), (-2.2, 4.62, -5.96), .1)): hang('O', a, b, s, .012)
sweep('O', 'metalpaint', [(1.9, TOP - .02, .9), (1.95, 5.6, .95), (1.85, 4.9, 1.05), (2.02, 4.3, 1.0)], .011, 5, (.035, .035, .038, .2), .2); pipe('O', [(-6.40, 0 + 3 * RISE, -3.35), (-6.40, 5.6, -3.35), (-6.40, 5.6, .9)], .04, PIPE)

# ---------------------------------------------------------------- N 北走廊：兩個高櫃一北一南，兩端的門看不穿
p('N', 'locker', -.9, -8.03, 90, col=LOCK); p('N', 'locker', 1.5, -6.97, 90, col=LOCK); p('N', 'gurney', 4.7, -6.82, 6, tilt=('X', 90)); filing('N', -5.95, -8.42, 0, ((3, .34), (1, .2))); filing('N', -5.50, -8.42, 2, ((2, .28),)); filing('N', -5.05, -8.38, -6, ())
ivstand('N', 5.9, -8.5, yaw=10, bag=False); pipe('N', [(-6.45, 3.02, -8.62), (6.45, 3.02, -8.62)], .06, PIPE, hang=3.3); SK('N', 'sign0', 'x', -6.2, 3.0, 2.62, -1); SK('N', 'sign4', 'z', -6.5, -7.0, 2.52, 1, .95); SK('N', 'sign5', 'z', 6.5, -7.9, 2.52, -1, .95); decal('N', 'quiet', wm('x', -8.8, 2.75, 1.85, 1, 2), .42, .525, .01, .8)
# ---------------------------------------------------------------- S、S2 南走廊
p('S', 'locker', -6.6, 6.97, 90, col=LOCK); p('S', 'cabinet', -5.55, 6.6, 0); p('S', 'gurney', -9.9, 8.27, 3); p('S', 'locker', .45, 8.04, 90, col=LOCK); p('S', 'desk', -4.9, 8.25, 4); bed('S', -2.6, 8.27, 3); p('S', 'radiator', -8.2, 8.72, 180); p('S', 'radiator', -11.3, 8.72, 180)
p('S2', 'locker', 4.9, 6.96, 90, col=LOCK); p('S2', 'cabinet', 9.6, 6.6, 0); p('S2', 'wheelchair', 7.4, 8.1, 140); p('S2', 'radiator', 9.0, 8.72, 180)
boards('S', 'x', 8.8, -8.6, 1.35, 1.05, 3.05, 6, -.03); boards('S2', 'x', 8.8, 11.2, 1.35, 1.05, 3.05, 6, -.03); curtain('S', 'x', 8.8, -3.8, 1.45, .75, 3.22, -1, .3, .10, 'cloth'); curtain('S2', 'x', 8.8, 6.35, .95, .75, 3.22, -1, .3, .10, 'cloth')
for c, a, b in (('S', -12.35, 2.45), ('S2', 2.75, 12.35)): pipe(c, [(a, 3.22, 6.42), (b, 3.22, 6.42)], .055, PIPE, hang=3.5); pipe(c, [(a, 3.02, 6.34), (b, 3.02, 6.34)], .028, (.33, .34, .31, .6))
SK('S', 'sign0', 'x', 6.2, -1.8, 2.74, 1); SK('S', 'sign3', 'x', 6.2, -9.6, 2.54, 1); SK('S2', 'sign2', 'x', 6.2, 11.0, 2.54, 1); decal('S', 'quiet', wm('x', 6.2, .35, 1.8, 1, -2), .42, .525, .01, .8); decal('S', 'sight', wm('x', 6.2, -7.95, 1.9, 1, 1), .42, .84, .01, .8)
# ---------------------------------------------------------------- W 恢復室：屋頂破洞底下一堆瓦礫，光柱斜斜打在病床上
HX, HZ = -11.2, 2.7; edge = [(r.uniform(.82, 1.12), r.uniform(.8, 1.12)) for _ in range(40)]
HOLE2 = (-9.5, -7.9, -1.3, -.1)
def roofhole(u, v):
    if HOLE2[0] < u < HOLE2[1] and HOLE2[2] < v < HOLE2[3]: return True
    k = int(((math.atan2(v - HZ, u - HX) / 6.28318 + .5) * 40)) % 40; return ((u - HX) / (1.25 * edge[k][0])) ** 2 + ((v - HZ) / (.92 * edge[k][1])) ** 2 < 1
for th in (0, .05): B.grid('W', 'ceil', lambda u, v: (u, 3.4 + th, v), cuts(-15, -6.7, [HX - 1.5 + .2 * i for i in range(16)] + [HOLE2[0], HOLE2[1]], 1.1), cuts(-6, 6, [HZ - 1.2 + .2 * i for i in range(13)] + [HOLE2[2], HOLE2[3]], 1.1), (0, -1, 0), lambda q: (.42, .43, .42, A.dmg(Vector(q), .16)), roofhole, .5) if not th else None
for a, b, c, d in ((-15.2, HX - 1.3, -6.2, 6.2), (HX + 1.3, HOLE2[0], -6.2, 6.2), (HOLE2[1], -6.5, -6.2, 6.2), (HOLE2[0], HOLE2[1], -6.2, HOLE2[2]), (HOLE2[0], HOLE2[1], HOLE2[3], 6.2), (HX - 1.3, HX + 1.3, -6.2, HZ - 1.0), (HX - 1.3, HX + 1.3, HZ + 1.0, 6.2)): B.collide(((a + b) / 2, 3.52, (c + d) / 2), ((b - a) / 2, .1, (d - c) / 2), 'plaster')
WB = lambda s, M, l=.5: B.box('W', 'woodpaint', s, M, .004, (.095, .074, .055, r.uniform(.45, .7)), l)
for i in range(5):
    x = HX - 1.24 + .62 * i
    if i == 2: WB((.075, .17, .75), T(x, 3.53, HZ - .85)); WB((.075, .17, .55), T(x, 3.53, HZ + .95))
    else: WB((.075, .17, 2.6), T(x, 3.53, HZ))
for i, (z, a, b) in enumerate(((-.95, -1.4, 1.4), (-.66, -1.4, -.3), (-.70, .6, 1.4), (.35, -1.4, -.75), (.62, .1, 1.4), (.92, -1.4, 1.4))): WB((b - a, .025, .20), T(HX + (a + b) / 2, 3.64, HZ + z) @ RZ(r.uniform(-2, 2)), .3)
for x in (-9.1, -8.4): WB((.075, .17, 1.5), T(x, 3.53, -.7))
WB((.30, .025, 1.5), T(-8.75, 3.64, -.7) @ RY(3), .3); [WB((r.uniform(.15, .45), .010, .032), T(r.choice((-9.45, -7.95)), 3.385, r.uniform(-1.3, -.1)) @ RZ(r.uniform(-24, 24)), .2) for _ in range(8)]
for i in range(16): a = r.random() * 6.28; x, z = HX + math.cos(a) * 1.18, HZ + math.sin(a) * .88; WB((r.uniform(.25, .7), .010, .032), T(x, 3.385, z) @ RY(r.uniform(-8, 8)) @ RZ(r.uniform(-26, 26)), .2)   # 掛在破口邊的灰板條
D.pile('W', HX - .35, HZ - .1, 1.05, .50, 62); BM = ((2.9, T(HX + .55, 1.72, HZ + .35) @ RY(24) @ RX(64)), (1.9, T(HX - .75, .62, HZ - .75) @ RY(-58) @ RX(17)))
for l_, m_ in BM: WB((.075, .17, l_), m_, .6); q = m_.to_quaternion(); B.collide(m_ @ Vector((0, 0, 0)), (.04, .085, l_ / 2), 'wood', 'prop', (q.x, q.y, q.z, q.w))
for x, z, a in ((-13.7, -4.35, 0), (-13.7, -1.95, 180), (-13.7, 1.1, 0), (-13.7, 5.1, 180), (-8.0, -3.6, 184)): bed('W', x, z, a)
bed('W', -7.42, 3.95, 86); p('W', 'cabinet', -8.6, -5.6, 0); p('W', 'wardrobe', -10.6, -1.2, 90, col=(.75, .75, .72, 1)); p('W', 'wardrobe', -10.6, -.3, 90, col=(.68, .68, .66, 1)); p('W', 'radiator', -14.92, -2.2, 90); p('W', 'radiator', -14.92, 1.5, 90)
clothscreen('W', 'z', -8.5, 1.5, 2.1, 1.95); clothscreen('W', 'x', 2.95, -8.72, 1.5); clothscreen('W', 'x', -3.12, -13.7, 1.9); clothscreen('W', 'x', 3.6, -14.05, 1.5, rip=.5); curtain('W', 'z', -15, 3.4, 2.1, .7, 3.12, 1, .35, .10, 'cloth')
for x, z in ((-12.5, -4.2), (-12.45, 1.75), (-9.35, -3.9)): ivstand('W', x, z, yaw=r.uniform(0, 90), bag=r.random() < .7)
stool('W', -12.3, -1.2); bucket('W', -9.0, -2.6); decal('W', 'sight', wm('x', -6, -9.55, 1.75, 1, 1), .5, 1.0, .01, .8); decal('W', 'quiet', wm('z', -6.7, -2.9, 1.95, -1, -2), .46, .575, .01, .8); decal('W', 'eye', wm('x', 6, -11.6, 1.95, -1, 2), .72, .9, .01, .8)
gas('W', -7.0, -5.65, col=(.26, .27, .25)); gas('W', -9.4, .2, M=T(-9.6, .11, .9) @ RY(35) @ RX(90))
# ---------------------------------------------------------------- E X 光室：機頭架在檢查台上方，電纜接到牆邊的高壓櫃
XR = (.33, .36, .335)
def xray(x, z):
    c = lambda k=1., w=.55: (*[v * k for v in XR], w); b = lambda s, M, k=1., ch=.01, l=.6: MP(s, M, c(k, r.uniform(.25, .5)), l, ch, 'E')
    for d in (-.13, .13): b((3.0, .035, .05), T(x, .018, z + d), .55, .004); b((3.0, .05, .04), T(x, 3.24, z + d * .8), .55, .004)
    b((.62, .16, .52), T(x, .13, z), .8, .02); b((.17, 3.0, .15), T(x, 1.70, z)); [b((.022, 2.9, .03), T(x + e * .06, 1.72, z + .085), 1.35, .003, .4) for e in (-1, 1)]; b((.34, .40, .32), T(x, 1.86, z + .02), .9, .03); lathe('E', 'metalpaint', T(x + .19, 1.86, z + .05) @ RZ(-90), [(.10, 0), (.12, .015), (.12, .035), (.10, .05), (.03, .05), (.001, .05)], 16, c(.5), .4)
    b((.085, .085, 1.15), T(x, 1.92, z + .70)); K = T(x, 1.80, z + 1.30); lathe('E', 'metalpaint', K @ RZ(90) @ T(0, -.30, 0), [(.001, 0), (.10, .005), (.13, .05), (.145, .10), (.145, .50), (.13, .55), (.10, .595), (.001, .60)], 18, c(1.1, .5), .7, True); lathe('E', 'metalpaint', K @ RX(180), [(.07, .10), (.075, .20), (.13, .40), (.12, .405), (.06, .22)], 14, c(.45), .5)
    for e in (-1, 1): sweep('E', 'metalpaint', bend([K @ Vector((e * .30, .02, 0)), K @ Vector((e * .52, .05, -.05)), K @ Vector((e * .60, .60, -.55)), Vector((x + e * .35, 3.1, z + .25))], .3), .022, 7, (.045, .045, .05, .3), .3)
    B.collide((x, 1.6, z), (.16, 1.6, .14), 'metal', 'prop'); B.collide((x, .11, z), (.31, .11, .26), 'metal', 'prop')
xray(10.9, -4.45); p('E', 'steeltable', 10.9, -3.15, 90); p('E', 'ecabinet', 14.55, -3.6, -90); p('E', 'ecabinet', 14.55, -2.4, -90); p('E', 'locker', 8.4, -4.4, 0, col=LOCK); p('E', 'cabinet', 13.1, -.45, 180); p('E', 'locker', 13.05, -5.45, 0, col=LOCK)
leadscreen('E', 'z', 8.3, -2.7, 1.7); leadscreen('E', 'x', -1.75, 11.0, 1.5); stool('E', 9.7, -3.9); ivstand('E', 9.6, -5.5, yaw=30, bag=False)
for q in ([(14.0, .02, -3.5), (13.0, .02, -4.2), (11.9, .02, -4.75), (11.2, .02, -4.6)], [(14.0, .02, -2.5), (13.1, .02, -2.7), (12.2, .02, -3.4), (11.5, .02, -4.3)], [(14.0, .02, -2.3), (12.6, .02, -1.6), (10.0, .02, -1.2), (8.9, .02, -.4)]): cable('E', q, .018)
plaque('E', 'warn', wm('x', -6, 12.05, 1.85, 1), .84, .42, .015, 'metalpaint', (.2, .18, .08, .8), lm=.8); decal('E', 'film0', wm('x', -.1, 9.9, 1.75, -1, 1), .42, .525, .012, .8); decal('E', 'film1', wm('x', -.1, 9.4, 1.72, -1, -2), .42, .525, .012, .8); pipe('E', [(6.75, 3.08, -.35), (14.9, 3.08, -.35)], .045, PIPE, hang=3.3)
M = T(7.05, 0, -5.35); [MP(s, M @ T(*q), (*XR, .7), .5, .01, 'E') for s, q in (((.09, 1.9, .09), (-.18, .95, 0)), ((.10, .56, .46), (-.08, 1.35, 0)), ((.03, .48, .38), (-.015, 1.35, 0)), ((.40, .05, .40), (0, .025, 0)))]; B.collide((6.90, .95, -5.35), (.15, .95, .24), 'metal', 'prop')
# ---------------------------------------------------------------- V 觀片室：燈箱還亮著，是這一側唯一的光
def lightbox(cell, axis, at, u, y, sg, keys, w=.40, h=.50, k=1.4, glow=11):
    """觀片燈箱：烘焙時在片子正前方貼一盞面光往牆照，片子的光照貼圖就是亮的；再放一盞往室內照。"""
    n = len(keys); L = n * (w + .035) + .11; H = h + .15; M = wm(axis, at, u, y, sg); nn = M.to_3x3() @ Vector((0, 0, 1)); c = (.40, .42, .40, .6); MP((L, H, .13), M @ T(0, 0, .065), c, .5, .01, cell)
    for i, q in enumerate(keys): decal(cell, q or 'label', M @ T((i - (n - 1) / 2) * (w + .035), 0, 0), w, h, .133, 1.2, (0, 0, 1, 1) if q else (.02, .05, .12, .3))
    for s in (-1, 1): MP((L, .045, .03), M @ T(0, s * (H / 2 - .035), .14), c, .4, .006, cell)
    P = lambda d: [round(v, 4) for v in M @ Vector((0, 0, d))]; col = [.72, .90, 1.0]; lamps.append(dict(type='area', p=P(.26), yaw=0, dir=[-v for v in nn], size=[L - .1, H - .14], power=k * L * H, color=col)); lamps.append(dict(type='area', p=P(.28), yaw=0, dir=list(nn), size=[L - .1, H - .14], power=glow, color=col))
lightbox('V', 'z', 6.7, 4.05, 1.72, 1, ['film2', 'film3', 'film0', None, 'film1'])
def console(cell, x, z, yaw):
    M = T(x, 0, z) @ RY(yaw); c = lambda k=1.: (.25 * k, .28 * k, .26 * k, r.uniform(.5, .8)); b = lambda s, q, k=1., ch=.008: MP(s, M @ q, c(k), .6, ch, cell); b((1.5, .80, .52), T(0, .43, 0)); b((1.44, .06, .46), T(0, .03, 0), .4); b((1.54, .04, .58), T(0, .85, .02), .8); K = T(0, 1.03, -.12) @ RX(-28); b((.86, .42, .16), K, .9, .012); decal(cell, 'panel', M @ K, .52, .39, .083, .8); b((.24, .20, .20), T(.55, .97, .02), .7); q = M.to_quaternion(); B.collide(M @ Vector((0, .45, 0)), (.76, .45, .29), 'metal', 'prop', (q.x, q.y, q.z, q.w))
console('V', 11.9, .50, 0); p('V', 'desk', 10.9, 3.2, 90); p('V', 'cabinet', 13.0, 4.4, 10); rack('V', 8.6, 3.18, 0, ends=True); rack('V', 8.6, 3.62, 180, ends=True); rack('V', 13.3, 1.15, 90, ends=True); rack('V', 13.74, 1.15, -90, ends=True); filing('V', 7.05, 5.55, 90, ((3, .36), (1, .22))); filing('V', 7.05, 5.10, 88, ((2, .3),))
clothscreen('V', 'z', 9.4, 1.35, 1.7); stool('V', 10.0, 3.0); hang('V', (6.72, 2.35, .6), (9.4, 2.3, .13), .12, .004)
for i, (k, t) in enumerate((('film1', .16), ('film3', .34), ('film0', .53), ('film2', .74))): q = Vector((6.72, 2.35, .6)).lerp(Vector((9.4, 2.3, .13)), t); decal('V', k, T(q.x, q.y - .12 * 4 * t * (1 - t) - .24, q.z) @ RY(10) @ RZ(r.uniform(-4, 4)), .36, .45, 0, .8)
for i in range(9): decal('V', f'film{i % 4}', T(r.uniform(7.4, 12.6), .007 + .001 * i, r.uniform(1.9, 5.4)) @ RY(r.uniform(0, 360)) @ RX(-90), .32, .40, 0, .8)
decal('V', 'skull', wm('z', 15, .75, 1.95, -1, 1.5), .72, .9, .01, .8); SK('V', 'sign1', 'x', .1, 8.1, 2.54, 1)
# ---------------------------------------------------------------- R1 器械室、R2 準備室
rack('R1', -9.4, -9.2, 90, fill=boxes); rack('R1', -9.4, -8.1, 90, fill=bottles); vitrine('R1', -10.0, -10.72, 0); vitrine('R1', -12.6, -10.70, 6, 1.0); p('R1', 'steeltable', -11.3, -8.55, 0)
def boiler(cell, x, z, R=.40, L=1.25):
    """滅菌鍋：臥式圓筒、前蓋手輪、壓力表接管。"""
    M = T(x, .98, z) @ RX(90) @ T(0, -L / 2, 0); c = (.36, .38, .36); lathe(cell, 'metalpaint', M, [(.001, -.10), (R * .6, -.07), (R * .95, 0), (R, .02), (R, L), (R * 1.12, L), (R * 1.12, L + .07), (R * .95, L + .11), (.001, L + .14)], 22, (*c, .65), .7, False); [lathe(cell, 'metalpaint', M @ T(0, y, 0), [(R * 1.0, 0), (R * 1.04, 0), (R * 1.04, .05), (R * 1.0, .05)], 22, (.22, .23, .22, .8), .4) for y in (.25, .85)]
    q = M @ T(0, L + .22, 0); ring = [q @ Vector((math.cos(a) * .19, 0, math.sin(a) * .19)) for a in (i / 14 * 6.28318 for i in range(15))]; sweep(cell, 'metalpaint', ring, .014, 6, IRON, .3); [B.cyl(cell, 'metalpaint', q @ Vector((math.cos(a) * .19, 0, math.sin(a) * .19)), q @ Vector((-math.cos(a) * .19, 0, -math.sin(a) * .19)), .010, 5, IRON, .2) for a in (0, 1.047, 2.094)]; B.cyl(cell, 'metalpaint', q @ Vector((0, -.10, 0)), q @ Vector((0, .02, 0)), .03, 8, IRON, .3, True)
    for a in (-1, 1): [MP((.06, .62, .06), T(x + a * .26, .31, z + e * (L / 2 - .15)), IRON, .3, .004, cell) for e in (-1, 1)]
    pipe(cell, [(x, 1.36, z - .3), (x, 2.6, z - .3), (-6.72, 2.6, z - .3)], .03, PIPE); B.cyl(cell, 'metalpaint', (x, 1.36, z + .2), (x, 1.62, z + .2), .012, 6, IRON, .2); lathe(cell, 'metalpaint', T(x, 1.70, z + .19) @ RX(90), [(.001, -.03), (.09, -.03), (.09, .02), (.001, .021)], 14, (.55, .53, .44, .4), .5); B.collide((x, .72, z), (R + .02, .72, L / 2 + .15), 'metal', 'prop')
boiler('R1', -7.35, -9.95); SK('R1', 'sign4', 'z', -13, -10.75, 1.9, 1, .4) if False else None; bucket('R1', -12.6, -9.9); stool('R1', -10.6, -8.0)
for i, x in enumerate((8.45, 9.35, 10.85, 11.75)): p('R2', 'sink', x, -10.72, 0, y=.62); B.cyl('R2', 'metalpaint', (x, .02, -10.80), (x, .66, -10.80), .024, 8, PIPE, .3)
pipe('R2', [(7.0, .98, -10.93), (12.8, .98, -10.93)], .022, (.33, .34, .31, .6)); p('R2', 'steeltable', 9.4, -8.7, 0); rack('R2', 11.2, -7.6, 90, fill=boxes); rack('R2', 12.62, -10.2, -90, .95, 1.9, .40, bottles, 4); bucket('R2', 10.3, -10.6); gas('R2', 8.3, -6.45); gas('R2', 8.56, -6.42, col=(.30, .30, .28))

def rooflight(c, x0, x1, z0, z1, gaps):
    """屋頂缺一小塊：天花挖方洞，上面還剩幾片木板。gaps 是板子之間透光的位置（沿 x 的比例）。"""
    q = A.rooms[c]; H = q['H']; B.grid(c, 'ceil', lambda u, v: (u, H, v), cuts(q['x0'], q['x1'], [x0, x1], 1.1), cuts(q['z0'], q['z1'], [z0, z1], 1.1), (0, -1, 0), lambda p: (.42, .43, .42, A.dmg(Vector(p), .16)), lambda u, v: x0 < u < x1 and z0 < v < z1, .5)
    X0, X1, Z0, Z1 = q['x0'] - .2, q['x1'] + .2, q['z0'] - .2, q['z1'] + .2
    for a, b, s, t in ((X0, x0, Z0, Z1), (x1, X1, Z0, Z1), (x0, x1, Z0, z0), (x0, x1, z1, Z1)): B.collide(((a + b) / 2, H + .12, (s + t) / 2), ((b - a) / 2, .1, (t - s) / 2), 'plaster')
    wd = lambda s, M, l=.4: B.box(c, 'woodpaint', s, M, .003, (.095, .074, .055, r.uniform(.45, .7)), l)
    for k in (.30, .72): wd((.07, .16, z1 - z0 + .3), T(x0 + (x1 - x0) * k, H + .11, (z0 + z1) / 2))
    for a, b in gaps: wd((x1 - x0) * (b - a) and ((x1 - x0) * (b - a), .022, z1 - z0 + .4), T(x0 + (x1 - x0) * (a + b) / 2, H + .21, (z0 + z1) / 2) @ RY(r.uniform(-2, 2)), .3)
    for i in range(10): e = r.choice((0, 1)); wd((r.uniform(.12, .42), .010, .03), T((x0, x1)[e] + (1 - 2 * e) * r.uniform(0, .12), H - .012, r.uniform(z0, z1)) @ RZ(r.uniform(-20, 20)), .2)
bl(-9.1, 3.3, -7.2, 1.5, 1.2); bl(9.5, 3.3, -6.95, 1.5, 1.2)
rooflight('R1', -9.75, -8.55, -7.65, -6.75, ((0, .14), (.62, .76))); rooflight('R2', 8.85, 10.15, -7.40, -6.50, ((.12, .28),))
D.pile('R2', 9.75, -6.95, .55, .16, 26, hit=False)

# ---------------------------------------------------------------- 燈
def tube(c, x, y, z, yaw=0, on=False, power=26, col=(.82, .95, 1.0), M=None):
    M = M or T(x, y, z) @ RY(yaw); MP((1.24, .055, .15), M, (.5, .5, .47, .5), .5, .006, c)
    for d in (-.04, .04): B.cyl(c, 'tube_on' if on else 'tube', M @ Vector((-.58, -.05, d)), M @ Vector((.58, -.05, d)), .013, 8, (1, 1, 1, 1), .2)
    if on: lamps.append(dict(type='area', p=[x, y - .09, z], yaw=yaw, size=[1.16, .1], power=power, color=col))
tube('E', 9.4, 3.22, -3.1, 0, True, 16); tube('E', 13.2, 3.22, -2.9, 90, True, 8); tube('N', 4.4, 3.22, -7.5, 0, True, 9); tube('N', -3.4, 2.62, -7.4, 0, True, 6, M=T(-3.4, 2.92, -7.4) @ RZ(27)); hang('N', (-2.95, 3.28, -7.4), (-2.9, 3.13, -7.4), .0, .008)

for p_, n_, w_, k_, c_ in (((-13.24, 1.15, -8.7), (-1, 0, 0), 1.5, 1.1, (.80, .92, 1.0)), ((-3.5, 1.18, -9.14), (0, 0, -1), 1.4, 1.5, (.80, .92, 1.0)), ((13.24, 1.15, -8.7), (1, 0, 0), 1.5, 1.1, (.80, .92, 1.0)), ((15.24, 1.15, 2.9), (1, 0, 0), 1.5, 1.1, (.85, .95, 1.0)), ((-12.64, 1.18, 7.5), (-1, 0, 0), 1.3, 1.9, (1.0, .92, .80))):
    lamps.append(dict(type='area', p=list(p_), yaw=0, dir=list(n_), size=[w_, 2.1], power=k_, color=list(c_)))   # 前室門口往裡透的光
lamps.append(dict(type='area', p=[4.4, 5.9, -3.7], yaw=0, size=[3.0, 2.4], power=5, color=[.85, .93, 1.0]))   # 手術教室東北角離天窗最遠，補一點天光的反彈

# 前室牆上的管線和配電箱：都貼牆，不佔地。暗處要有幾條線，看過去才像還有一間房
def pitwall(c, ax, at, sg, us, box=None, sheet=None):
    F = lambda u, y, d: wm(ax, at, u, y, sg) @ Vector((0, 0, d)); k = (.30, .31, .29, .6)
    for u, e in us: B.cyl(c, 'metalpaint', F(u, 0, e + .03), F(u, 2.7, e + .03), e, 8, k, .4); [MP((e * 2 + .05, .035, .03), wm(ax, at, u, y, sg) @ T(0, 0, .015), (.16, .15, .14, .8), .3, .003, c) for y in (.45, 1.75)]
    if box: u, y = box; MP((.36, .50, .15), wm(ax, at, u, y, sg) @ T(0, 0, .075), (.34, .36, .33, .7), .5, .008, c); MP((.31, .45, .012), wm(ax, at, u, y, sg) @ T(.012, 0, .158) @ RY(5), (.29, .31, .29, .8), .5, .003, c); B.cyl(c, 'metalpaint', F(u - .08, y + .25, .06), F(u - .08, 2.7, .06), .014, 6, k, .3); B.cyl(c, 'metalpaint', F(u + .08, y - .25, .06), F(u + .08, .0, .06), .014, 6, k, .3)
    if sheet: key, u, y, w, h, t = sheet; decal(c, key, wm(ax, at, u, y, sg, t), w, h, .008, .7)
pitwall('A1', 'z', -15.6, 1, ((-9.95, .055), (-9.78, .03)), (-8.2, 1.55)); pitwall('A1', 'x', -10.2, 1, ((-14.2, .04),)); pitwall('A1', 'x', -7.2, -1, ((-14.5, .04),))
pitwall('A2', 'z', -4.7, 1, ((-9.62, .055), (-9.80, .03)), (-10.45, 1.50)); pitwall('A2', 'z', -2.3, -1, ((-11.6, .04),), None, ('quiet', -10.2, 1.62, .46, .575, 3)); pitwall('A2', 'x', -12, 1, ((-2.62, .055), (-2.80, .03)))
pitwall('A3', 'z', 15.6, -1, ((-9.95, .055), (-9.78, .03)), (-8.2, 1.55)); pitwall('A3', 'x', -10.2, 1, ((14.2, .04),)); pitwall('A3', 'x', -7.2, -1, ((14.5, .04),))
pitwall('A4', 'z', 17.6, -1, ((4.12, .055), (3.95, .03)), (2.35, 1.55)); pitwall('A4', 'x', 1.4, 1, ((16.2, .04),)); pitwall('A4', 'x', 4.4, -1, ((16.4, .04),))
pitwall('A5', 'z', -15, 1, ((8.55, .055), (8.38, .03)), None, ('quiet', 7.05, 1.62, .46, .575, -3)); pitwall('A5', 'x', 6.2, 1, ((-13.9, .04),), (-14.5, 1.5)); pitwall('A5', 'x', 8.8, -1, ((-13.6, .04),))

# 鐵櫃背面是一片平板，又剛好擋在走廊中間：貼上掛圖和紙條
bk = float(D.load('locker')['V'].min(0)[2]) - .006
for c, x, u, k, w, h, t in (('S', -6.6, 6.80, 'muscle', .56, .62, -3), ('S', -6.6, 7.32, 'label', .30, .15, 4), ('S2', 4.9, 6.86, 'eye', .54, .675, 2), ('N', -.9, -7.95, 'warn', .56, .28, -2), ('N', 1.5, -6.90, 'sight', .36, .72, 2)): decal(c, k, wm('z', x + bk, u, 1.22, -1, t), w, h, 0, .7)
decal('E', 'heart', wm('x', -4.4 + bk, 8.46, 1.2, -1, -2), .52, .65, 0, .7)

# ---------------------------------------------------------------- 外牆皮
def skin(c, ax, at, u0, u1, y0, y1, sg, op=None, top=None):
    """牆只有朝房間裡那一面，從窗戶或屋頂洞望出去會看穿到隔壁裡面。看得到的外牆補一層，掛在「看得到它的那間房」底下。"""
    P = W2D(ax, at); k = 0 if y0 > 2 else 2; o = op or (0, 0, 0, 0); inside = lambda u, v: abs(u - o[0]) < o[1] / 2 and o[3] < v - k < o[3] + o[2]   # 貼圖座標往上移，牆裙的漆線才不會出現在外牆
    B.grid(c, 'wall', lambda u, v: P(u, y0 + (v - k - y0) * ((top(u) - y0) / (y1 - y0) if top else 1)), cuts(u0, u1, [o[0] - o[1] / 2, o[0] + o[1] / 2] if op else [], 1.6), cuts(y0 + k, y1 + k, [o[3] + k, o[3] + o[2] + k] if op else [], 1.6), (0, 0, sg) if ax == 'x' else (sg, 0, 0), lambda p: (*A.rooms[c]['up'], .5), inside if op else None, .3)
SLOPE = lambda z: TOP + .1 - (TOP - EAVE) * (z - RIDGE) / (6.0 - RIDGE)
for c, x, sg in (('W', -6.72, -1), ('R1', -6.74, -1), ('R2', 6.72, 1)): skin(c, 'z', x, -6.24, RIDGE, 3.40, TOP + .1, sg); skin(c, 'z', x, RIDGE, 6.2, 3.40, TOP + .1, sg, top=SLOPE)
for c in ('R1', 'R2'): skin(c, 'x', -6.24, -6.74, 6.74, 3.40, TOP + .1, -1)
skin('N', 'z', -6.48, -11.4, -9.2, 0, 3.4, 1); skin('N', 'z', 6.48, -11.4, -9.2, 0, 3.4, -1); skin('N', 'z', -4.92, -12.2, -9.2, 0, 2.95, -1); skin('N', 'z', -2.08, -12.2, -9.2, 0, 2.95, 1); skin('R1', 'z', -4.94, -12.2, -11.2, 0, 2.95, -1)
skin('S2', 'x', 6.22, 12.6, 15.2, 0, 3.4, 1, (13.2, 1.1, 1.9, .95)); skin('S2', 'x', 4.62, 15.2, 17.8, 0, 2.95, 1); skin('V', 'z', 12.62, 6.2, 9.2, 0, 3.6, 1, (7.5, 1.2, 2.0, .85)); skin('W', 'x', -6.98, -15.8, -15.4, 0, 2.95, 1)

# 零星的小材質併掉：每一格每一種材質都是一次繪製
for c in A.rooms: fold(c, 'metal', 'metalpaint')
for c in PITS: fold(c, 'woodpaint', 'concrete'); fold(c, 'metalpaint', 'concrete')
for c in ('E', 'N', 'V', 'W', 'R1', 'R2'): fold(c, 'concrete', 'metalpaint')
sun = dict(dir=[round(v, 4) for v in SUN], color=[1.0, .80, .55], strength=27.0, angle=.6); sky = dict(color=[.80, .90, 1.0], strength=1.08)
D.export('m1', dict(name='手術教室', sun=sun, sky=sky, lamps=lamps), 2048 if FINAL else 1024, 64 if FINAL else 30)
f = ROOT + '/public/assets/levels/' + (os.environ.get('LEVEL_AS') or 'm1') + '/level.json'; m = json.load(open(f, encoding='utf-8')); m['sun']['strength'] = 6.4; m['surf']['deco3'] = 'cloth'; m['probes']['fill'] = 'dark'; m['probes']['dim'] = {'A1': .6, 'A2': .6, 'A3': .6, 'A4': .35, 'A5': .7}; json.dump(m, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))   # 遊戲裡的日光比烘焙弱，光斑裡才看得到漆面；圖集沒登記表面會當成金屬，打布簾會噴火花
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props', len(B.col), 'colliders')
if '--dens' in sys.argv: B.pack(2048, 64)
if '--stat' in sys.argv:
    g = {}
    for (c, k), (a, f_) in B.out.items(): g.setdefault(k if k.startswith('p_') else 'base', []).append((len(f_), c, k))
    for k, v in sorted(g.items(), key=lambda e: -sum(q[0] for q in e[1]))[:40]: print(f'{k:16}{sum(q[0] for q in v):7}  ', ' '.join(f'{c}:{n}' for n, c, _ in sorted(v, reverse=True)[:12]) if k != 'base' else ' '.join(f'{c}/{m_}:{n}' for n, c, m_ in sorted(v, reverse=True)[:40]))
