# -*- coding: utf-8 -*-
"""第六章「無聲里」：竹徑 → 水車院 → 練武場 → 機關屋（室內）→ 上坡巷 → 鐘臺。原創的深山隱村，三層梯田：0、2.4、4.8 公尺。
執行：blender -b --factory-startup -P tools/level/l6.py（後面加 -- final 出 2048 正式版）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time
from mathutils import Matrix, Vector
from lib import Builder, cuts; from make_tex_l6_atlas import ATLAS as AT; from arch import Arch; from dress import Dress

t0 = time.time(); FINAL = 'final' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(66); A = Arch(B); D = Dress(A); lamps = []; r = B.rng
T = lambda x, y, z: Matrix.Translation((x, y, z)); RO = lambda a, k: Matrix.Rotation(math.radians(a), 4, k)
Y1, Y2 = 2.4, 4.8                        # 中層、上層的地面
WOOD, DARK, PALE, STONE, THATCH = (.5, .5, .5, .4), (.34, .33, .33, .5), (.62, .60, .56, .35), (.5, .5, .5, .5), (.5, .5, .5, .35)
WARM, MOON, MOSS = (1, .66, .34), (.60, .76, 1), (.42, .60, .26, .2)


# ───────────── 小工具
def box(cell, mat, c, size, col=WOOD, ch=.01, lm=.5, hit=None, M=None, uvs=.45):
    m = T(*c) @ (M or Matrix.Identity(4)); B.box(cell, mat, size, m, ch, col, lm, uvs=uvs)
    if hit: q = m.to_quaternion(); B.collide(c, [v / 2 for v in size], hit, None, (q.x, q.y, q.z, q.w) if M else None)


def fence(x0, x1, z0, z1, y=0, h=4.2): B.collide(((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2), (max(.03, (x1 - x0) / 2), h / 2, max(.03, (z1 - z0) / 2)), 'clear', 'rail')


def lamp(kind, p, power, col, **k): lamps.append(dict(type=kind, p=list(p), power=power, color=list(col), **k))


def sheet(cell, mat, axis, at, sg, u0, u1, y0, y1, col=STONE, scale=2., lm=.8):
    """一整片掃描材質的牆，朝 sg 那一側。"""
    W = (lambda u, y: (u, y, at)) if axis == 'x' else (lambda u, y: (at, y, u)); o = (r.random(), r.random()); k = B.chart(u1 - u0, y1 - y0, lm); b = B.bucket(cell, mat); us, vs = cuts(u0, u1, [], 1.5), cuts(y0, y1, [], 1.2)
    for a, a1 in zip(us, us[1:]):
        for c, c1 in zip(vs, vs[1:]):
            q = [(a, c), (a1, c), (a1, c1), (a, c1)]; B.face(b, [W(*p) for p in q], (0, 0, sg) if axis == 'x' else (sg, 0, 0), [(*col[:3], min(1, col[3] + .35 * max(0, 1 - (p[1] - y0) / .8))) for p in q], [(p[0] / scale + o[0], p[1] / scale + o[1]) for p in q], k, [(p[0] - u0, p[1] - y0) for p in q])


def terrace(cell, axis, at, sg, u0, u1, y0, y1):
    """石垣：上層地面的擋土牆，頂上壓一排石條。"""
    sheet(cell, 's_l6_stone', axis, at, sg, u0, u1, y0, y1, scale=1.9); c = ((u0 + u1) / 2, (y0 + y1) / 2, at - sg * .2) if axis == 'x' else (at - sg * .2, (y0 + y1) / 2, (u0 + u1) / 2); h = ((u1 - u0) / 2, (y1 - y0) / 2, .2) if axis == 'x' else (.2, (y1 - y0) / 2, (u1 - u0) / 2); B.collide(c, h, 'concrete')
    box(cell, 's_l6_stone', (c[0], y1 + .05, c[2]), (u1 - u0, .14, .5) if axis == 'x' else (.5, .14, u1 - u0), STONE, .03, .5)


def parapet(cell, axis, at, u0, u1, y, h=1.0):
    """矮石牆：掩體，也擋人不掉下去。"""
    c = ((u0 + u1) / 2, y + h / 2, at) if axis == 'x' else (at, y + h / 2, (u0 + u1) / 2); s = (u1 - u0, h, .42) if axis == 'x' else (.42, h, u1 - u0); box(cell, 's_l6_stone', c, s, STONE, .04, .7, 'concrete')
    box(cell, 's_l6_stone', (c[0], y + h + .05, c[2]), (s[0] + .06, .12, .58) if axis == 'x' else (.58, .12, s[2] + .06), STONE, .03, .5); box(cell, 's_floor_l6_earth', (c[0], y + h + .115, c[2]), (s[0] - .05, .05, .46) if axis == 'x' else (.46, .05, s[2] - .05), MOSS, .02, .4); fence(c[0] - s[0] / 2, c[0] + s[0] / 2, c[2] - s[2] / 2, c[2] + s[2] / 2, y)


def roof(cell, x0, x1, z0, z1, y, rise, axis='x', over=.9, t=.42, gable=True):
    """厚茅草頂：兩片斜面加屋脊；axis 是屋脊的方向。"""
    w, d = (x1 - x0, z1 - z0) if axis == 'x' else (z1 - z0, x1 - x0); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; hd = d / 2 + over; a = math.degrees(math.atan2(rise, d / 2)); L = hd / math.cos(math.radians(a)); R = Matrix.Identity(4) if axis == 'x' else RO(90, 'Y')
    for s in (-1, 1):
        m = T(cx, y + rise - math.tan(math.radians(a)) * hd / 2 + t / 2, cz) @ R @ T(0, 0, s * hd / 2) @ RO(s * a, 'X'); B.box(cell, 's_l6_thatch', (w + over * 1.6, t, L), m, .09, THATCH, .55, uvs=.42)
        for i in range(int((w + 1) / .9)): B.cyl(cell, 's_l6_plank', *(T(cx, y + rise - math.tan(math.radians(a)) * hd / 2 - .02, cz) @ R @ T(-w / 2 - .4 + i * .9, 0, s * hd / 2) @ RO(s * a, 'X') @ Vector((0, 0, e * L / 2 * .97)) for e in (-1, 1)), .045, 6, DARK, .15)
    for e in (-1, 1) if gable else ():
        P = [T(cx, 0, cz) @ R @ Vector(q) for q in ((e * w / 2, y - .05, -d / 2), (e * w / 2, y - .05, d / 2), (e * w / 2, y + rise, 0))]; n = R @ Vector((e, 0, 0)); P = P if (P[1] - P[0]).cross(P[2] - P[0]).dot(n) > 0 else [P[1], P[0], P[2]]; B.face(B.bucket(cell, 's_l6_wall'), P, tuple(n), WOOD, [(0, 0), (d / 1.8, 0), (d / 3.6, rise / 1.8)], B.chart(d, rise, .6), [(0, 0), (d, 0), (d / 2, rise)])
    box(cell, 's_l6_thatch', (cx, y + rise + t * .95, cz), (w + over * 1.7, .34, .8) if axis == 'x' else (.8, .34, w + over * 1.7), (.40, .40, .40, .6), .10, .4)
    for i in range(max(2, int(w / 1.6))):      # 屋脊上交叉的壓木，形狀是自己設計的短叉
        u = -w / 2 + (i + .5) * w / max(2, int(w / 1.6))
        for s in (-1, 1): m = T(cx, y + rise + t + .28, cz) @ R @ T(u, 0, 0) @ RO(s * 52, 'X'); B.box(cell, 's_l6_plank', (.10, .09, 1.15), m, .01, DARK, .15, uvs=.5)


def front(cell, axis, at, sg, u0, u1, y, H, doors=(), lit=()):
    """黑木板屋的一面：板牆、柱、橫木、格子窗。doors、lit＝沿牆的位置；lit 是透光的紙窗。"""
    W = (lambda u, v, n: (u, v, at + sg * n)) if axis == 'x' else (lambda u, v, n: (at + sg * n, v, u)); S = (lambda a, b, d: (a, b, d)) if axis == 'x' else (lambda a, b, d: (d, b, a)); N = (0, 0, sg) if axis == 'x' else (sg, 0, 0)
    sheet(cell, 's_l6_wall', axis, at, sg, u0, u1, y, y + H, WOOD, 1.8); box(cell, 's_l6_stone', W((u0 + u1) / 2, y + .16, .1), S(u1 - u0, .32, .24), STONE, .03, .5); box(cell, 's_l6_plank', W((u0 + u1) / 2, y + H - .12, .07), S(u1 - u0, .22, .16), DARK, .01, .3); n = max(1, round((u1 - u0) / 2.3))
    for i in range(n + 1): box(cell, 's_l6_plank', W(u0 + (u1 - u0) * i / n, y + H / 2, .07), S(.18, H, .16), DARK, .012, .35)
    for u in doors:
        box(cell, 's_l6_plank', W(u, y + 1.06, .06), S(1.5, 2.1, .08), (.42, .40, .38, .6), .01, .6); [box(cell, 's_l6_plank', W(u + k * .25, y + 1.06, .115), S(.04, 2.0, .03), DARK, .004, .15) for k in range(-2, 3)]
    for u in lit:
        box(cell, 'emi_paper', W(u, y + 1.62, .05), S(1.3, 1.0, .03), (1, 1, 1, 1), .002, .25); [box(cell, 's_l6_plank', W(u + k * .26, y + 1.62, .085), S(.035, 1.04, .03), DARK, .003, .1) for k in range(-2, 3)]; [box(cell, 's_l6_plank', W(u, y + 1.62 + k * .33, .088), S(1.34, .035, .03), DARK, .003, .1) for k in (-1, 0, 1)]; lamp('area', W(u, y + 1.62, .2), 22, WARM, dir=list(N), size=[1.2, .9], group='on')


def house(cell, x0, x1, z0, z1, y, H=2.9, rise=2.4, axis='x', faces='s', doors=(), lit=()):
    """背景的屋子：只做看得到的面，走不進去。faces＝朝哪幾邊（n s e w）。"""
    for f in faces: ax, at, sg, a, b = dict(s=('x', z1, 1, x0, x1), n=('x', z0, -1, x0, x1), e=('z', x1, 1, z0, z1), w=('z', x0, -1, z0, z1))[f]; front(cell, ax, at, sg, a, b, y, H, [d for g, d in doors if g == f], [d for g, d in lit if g == f])
    B.collide(((x0 + x1) / 2, y + H / 2, (z0 + z1) / 2), ((x1 - x0) / 2, H / 2, (z1 - z0) / 2), 'wood'); roof(cell, x0, x1, z0, z1, y + H, rise, axis)


def lantern(cell, x, y, z, power=115, post=True, group='on'):
    """白紙燈籠：八角柱，上下木圈；掛在木樁的橫臂下。"""
    if post: B.cyl(cell, 's_l6_plank', (x, y, z + .34), (x, y + 2.5, z + .34), .055, 8, DARK, .3); box(cell, 's_l6_plank', (x, y + 2.42, z + .1), (.07, .08, .7), DARK, .006, .2); B.collide((x, y + 1.2, z + .34), (.07, 1.2, .07), 'wood')
    h = y + (1.78 if post else 0); B.cyl(cell, 'emi_paper', (x, h, z), (x, h + .46, z), .17, 8, (1, 1, 1, 1), .25); [B.cyl(cell, 's_l6_plank', (x, h + e, z), (x, h + e + .05, z), .14, 8, DARK, .15, True) for e in (-.04, .45)]; B.cyl(cell, 's_l6_plank', (x, h + .5, z), (x, h + .62, z), .012, 5, DARK, .05); lamp('point', (x, h + .2, z), power, WARM, r=.16, group=group)


def bamboo(cell, x0, x1, z0, z1, y, n, h=(7, 10.5)):
    """竹叢：細長的竹竿加竹節與斜葉片。只當背景，外面另有隱形牆。"""
    for _ in range(n):
        x, z = r.uniform(x0, x1), r.uniform(z0, z1); H = r.uniform(*h); a = r.random() * 6.28; lean = r.uniform(.2, 1.1); p = Vector((x, y - .1, z)); k = r.uniform(.7, 1.15); c = (.15 * k, .19 * k, .085 * k, .3); e = Vector((math.cos(a) * lean, 0, math.sin(a) * lean)); pt = [p + Vector((0, H * t, 0)) + e * t * t for t in (0, .3, .6, .85, 1)]
        for i, (u, v) in enumerate(zip(pt, pt[1:])): B.cyl(cell, 'woodpaint', u, v, .048 - .009 * i, 5, c, .12)
        for _ in range(20):
            t = r.uniform(.36, 1); q = p + Vector((0, H * t, 0)) + e * t * t; b = r.random() * 6.28; o = Vector((math.cos(b), r.uniform(-.55, .1), math.sin(b))); s = Vector((-math.sin(b), 0, math.cos(b))) * r.uniform(.07, .13); L = r.uniform(.6, 1.2); g = r.uniform(.5, 1.1); ch = B.chart(.1, .1, .1); B.face(B.bucket(cell, 's_l6_bamboo'), [q, q + o * L * .45 + s, q + o * L, q + o * L * .45 - s], (0, 1, 0), (.17 * g, .30 * g, .11 * g, .2), [(0, 0), (.1, .2), (0, .4), (-.1, .2)], ch, [(0, 0), (.1, 0), (.1, .1), (0, .1)])


# ───────────── 房間
def yard(n, x0, x1, z0, z1, y, fl='floor_l6_earth'): A.room(n, x0, x1, z0, z1, (.12, .12, .12), 'outdoor', fl, up=(.2, .2, .2), H=9, y=y, ceil=False)
yard('B', -26, -20, 14, 34, 0); yard('C', -20, 4, 12, 28, 0, 'floor_l6_path'); yard('Y', 4, 24, 8, 28, 0)
A.room('K1', 8, 22, -6, 7.8, (.10, .09, .08), 'ward', 'floor_l6_board', up=(.20, .18, .15), H=3.0, y=Y1); A.room('K2', -4, 7.8, -6, 7.8, (.10, .09, .08), 'ward', 'floor_l6_tatami', up=(.20, .18, .15), H=3.0, y=Y1); A.room('K3', -4, 22, -9.8, -6.2, (.10, .09, .08), 'corridor', 'floor_l6_board', up=(.20, .18, .15), H=2.6, y=Y1)
yard('U', -24, -4.2, -12, 7.8, Y1, 'floor_l6_path'); yard('T', -20, 14, -32, -12.2, Y2, 'floor_l6_path')
A.portal('B', 'C', 'z', -20, 18, 4.4, 9); A.portal('C', 'Y', 'z', 4, 20, 16, 9); A.portal('U', 'T', 'x', -12.1, -14, 4, 9, Y2)
hole = lambda u, w, h: dict(kind='hole', u=u, w=w, h=h)

# ───────────── 竹徑
bamboo('B', -29.5, -26.3, 13, 35, 0, 60); bamboo('B', -19.7, -17, 28.6, 35, 0, 26); bamboo('B', -26, -20, 34.4, 37, 0, 26); bamboo('B', -26, -20, 10.5, 13.6, 0, 7)
for q in ((-26.1, -25.95, 14, 34), (-20.05, -19.9, 20.2, 34), (-20.05, -19.9, 14, 15.8), (-26, -20, 33.95, 34.1), (-26, -20, 13.9, 14.05)): fence(*q)
for x, z, a in ((-24.6, 27.6, 20), (-21.2, 22.6, 130)): D.prop('B', 'mossrock', x, z, a)
lantern('B', -21.0, 0, 30.0); lantern('B', -25.2, 0, 19.0)

# ───────────── 水車院：南側水渠，中間矮牆
house('C', -18.5, -9.5, 7.2, 11.9, 0, axis='x', faces='s', doors=[('s', -14)], lit=[('s', -11.4)]); house('C', -7.5, 2.5, 7.4, 11.9, 0, 2.7, 2.2, faces='s', lit=[('s', 1.2)]); fence(-20, 4, 11.9, 12.05)
parapet('C', 'x', 25.2, -19.8, 3.9, 0, .8); box('C', 'water', (-8, .10, 26.7), (23.6, .04, 2.5), (1, 1, 1, 1), .002, .3); bamboo('C', -19, 4, 28.8, 31, 0, 46); fence(-20, 4, 27.9, 28.05)
WX, WZ = -8.0, 26.9      # 水車
for s in (-.42, .42):
    for i in range(16): a, b = i / 16 * 6.2832, (i + 1) / 16 * 6.2832; [B.cyl('C', 's_l6_plank', (WX + math.cos(a) * R_, 1.7 + math.sin(a) * R_, WZ + s), (WX + math.cos(b) * R_, 1.7 + math.sin(b) * R_, WZ + s), .07, 6, DARK, .2) for R_ in (2.1, 1.3)]
    for i in range(8): a = i / 8 * 6.2832; B.cyl('C', 's_l6_plank', (WX, 1.7, WZ + s), (WX + math.cos(a) * 2.1, 1.7 + math.sin(a) * 2.1, WZ + s), .05, 6, DARK, .2)
for i in range(16): a = i / 16 * 6.2832; box('C', 's_l6_plank', (WX + math.cos(a) * 2.0, 1.7 + math.sin(a) * 2.0, WZ), (.5, .05, .9), WOOD, .006, .2, M=RO(math.degrees(a), 'Z'))
B.cyl('C', 's_l6_plank', (WX, 1.7, WZ - 1.1), (WX, 1.7, WZ + 1.1), .13, 10, DARK, .3, True); [box('C', 's_l6_plank', (WX + e, .85, WZ + s), (.16, 1.9, .16), DARK, .01, .3) for e in (-.3, .3) for s in (-1, 1)]
parapet('C', 'z', -12.6, 14.6, 17.4, 0, 1.05); parapet('C', 'x', 20.6, -7.6, -4.4, 0, 1.05); parapet('C', 'z', .2, 16.4, 19.4, 0, 1.05)
for n, x, z, a in (('cask', -17.6, 13.0, 0), ('cask', -16.6, 12.8, 40), ('woodpail', -15.9, 13.2, 10), ('wicker', -8.6, 12.7, 30), ('cask', 3.0, 13.0, 15), ('woodladder', -8.5, 12.2, 0), ('stump', -3.0, 23.6, 20)): D.prop('C', n, x, z, a, hit=n not in ('woodladder', 'wicker', 'woodpail'))
lantern('C', -14.8, 0, 22.4)

# ───────────── 練武場：木人樁、箭靶、草蓆捆；北側石階上機關屋
terrace('Y', 'x', 8.0, 1, 4, 12, 0, Y1); terrace('Y', 'x', 8.0, 1, 16, 24, 0, Y1); A.stairs('Y', 'z', 12, 16, 8, 12.2, Y1, 0, 's_l6_stone', STONE, (.42, .42, .42, .6))
for x in (11.8, 16.2): box('Y', 's_l6_stone', (x, .9, 10.1), (.4, 1.8, 4.2), STONE, .04, .6, 'concrete')
bamboo('Y', 24.6, 27, 8, 29, 0, 46); bamboo('Y', 4, 24, 28.8, 31, 0, 40); fence(23.95, 24.1, 8, 28); fence(4, 24, 27.95, 28.1); house('Y', 20.6, 23.9, 21, 27.6, 0, 2.6, 2.0, 'z', 'w', [('w', 24.4)], [('w', 22.4)])
def dummy(x, z, a):
    """木人樁：粗柱、三根橫臂、纏繩。"""
    B.cyl('Y', 's_l6_plank', (x, 0, z), (x, 1.75, z), .15, 12, WOOD, .5, True); B.collide((x, .9, z), (.16, .9, .16), 'wood')
    for y, q in ((1.42, a), (1.15, a + 70), (.72, a + 20)): v = Vector((math.cos(math.radians(q)), 0, math.sin(math.radians(q)))); B.cyl('Y', 's_l6_plank', Vector((x, y, z)) - v * .2, Vector((x, y, z)) + v * .55, .038, 8, DARK, .2, True)
    for y in (.95, 1.0, 1.05, 1.6): B.cyl('Y', 's_l6_thatch', (x, y, z), (x, y + .045, z), .165, 12, PALE, .2)
for q in ((8.2, 15.4, 90), (11.2, 18.6, 200), (15.6, 16.2, 30), (18.4, 19.2, 120), (9.4, 23.4, 300), (14.2, 22.8, 60)): dummy(*q)
parapet('Y', 'x', 20.4, 6.0, 9.2, 0, 1.05); parapet('Y', 'z', 13.2, 19.0, 21.4, 0, 1.05); parapet('Y', 'x', 14.0, 17.8, 21.0, 0, 1.05)
for n, x, z, a in (('bladestand', 20.0, 20.4, -90), ('cask', 22.9, 19.8, 0), ('mossrock', 5.8, 26.4, 60), ('stump', 17.4, 26.0, 0)): D.prop('Y', n, x, z, a, hit=n != 'bladestand')
lantern('Y', 10.9, 0, 12.6); lantern('Y', 17.1, 0, 12.6)

# ───────────── 機關屋：前廳、榻榻米間、後廊；翻轉牆是可動件 turn
def wallx(at, u0, u1, n, p, ops=(), H=3.0): A.wall('x', at, u0, u1, n, p, ops, H=H, y0=Y1)
def wallz(at, u0, u1, n, p, ops=(), H=3.0): A.wall('z', at, u0, u1, n, p, ops, H=H, y0=Y1)
wallx(7.9, 8, 22, 'K1', 'Y', [hole(14, 2.0, 2.3)]); wallx(7.9, -4, 8, 'K2', None); wallz(22.1, -10, 8, 'K1', None); wallz(7.9, -6.1, 7.9, 'K2', 'K1', [hole(1.0, 1.8, 2.3)])
wallx(-6.1, -4, 8, 'K3', 'K2', [hole(-1.6, 1.6, 2.2)]); wallx(-6.1, 8, 22.2, 'K3', 'K1'); wallx(-9.9, -4.2, 22.2, None, 'K3'); wallz(-4.1, -6.1, 7.9, None, 'K2'); wallz(-4.1, -9.9, -6.1, 'U', 'K3', [hole(-8.0, 1.6, 2.2)])
A.gate('turn', 'K1', 'z', 7.9, 1.0, 1.78, 2.28, Y1, 'slab', (.16, .13, .11, .5)); A.gate('back', 'K3', 'z', -4.1, -8.0, 1.58, 2.18, Y1, 'slab', (.16, .13, .11, .5)); roof('Y', -4.2, 22.2, -10, 8, Y1 + 3.15, 5.8, 'x')
for c, x0, x1, z0, z1, h in (('K1', 8, 22, -6, 7.8, 3.0), ('K2', -4, 7.8, -6, 7.8, 3.0), ('K3', -4, 22, -9.8, -6.2, 2.6)):      # 露出的梁柱
    for i in range(int((x1 - x0) / 2.8) + 1): box(c, 's_l6_plank', (x0 + .1 + i * 2.8, Y1 + h - .13, (z0 + z1) / 2), (.18, .22, z1 - z0), DARK, .012, .25)
for c, x, z in (('K1', 12, .8), ('K1', 18, .8), ('K2', 2, 1.0), ('K2', -1.4, -3.0)): box(c, 's_l6_plank', (x, Y1 + 1.5, z), (.26, 3.0, .26), DARK, .015, .5, 'wood')
def screen(c, x, z, w, ax='x'): s = (w, 1.5, .06) if ax == 'x' else (.06, 1.5, w); box(c, 's_l6_clay', (x, Y1 + .78, z), s, PALE, .006, .6, 'wood'); [box(c, 's_l6_plank', (x, Y1 + e, z), (s[0] + .04, .07, .09) if ax == 'x' else (.09, .07, s[2] + .04), DARK, .006, .2) for e in (.05, 1.53)]
screen('K1', 15.2, 3.4, 2.0); screen('K1', 19.0, -2.2, 2.0); screen('K1', 10.4, -2.6, 1.8, 'z'); screen('K2', 4.4, -2.0, 1.9); screen('K2', .2, 3.8, 1.9, 'z')
for c, n, x, z, a in (('K1', 'lowtable', 19.2, 3.2, 10), ('K1', 'bladestand', 21.4, -1.0, -90), ('K1', 'cask', 9.0, -5.2, 0), ('K1', 'wicker', 20.8, 6.6, 30), ('K2', 'lowtable', 1.8, -4.0, 80), ('K2', 'wicker', -3.3, 6.8, 0), ('K3', 'cask', 21.0, -7.0, 0), ('K3', 'woodladder', 15.0, -9.6, 0), ('K3', 'cask', 6.0, -9.2, 30)): D.prop(c, n, x, z, a, hit=n not in ('wicker', 'woodladder', 'bladestand'))
for c, x, z, p in (('K1', 14, 5.2, 200), ('K1', 18, -3.6, 190), ('K1', 10.2, .6, 150), ('K2', 3.4, 4.6, 200), ('K2', -1.8, -.6, 190), ('K3', 17.5, -8.0, 110), ('K3', 9.0, -8.0, 120), ('K3', -.8, -8.0, 120)): lantern(c, x, Y1 + 1.95, z, p, False)

def shoji(cell, x, z, sg, n=3, power=70):
    """透光的紙門：木格子後面一整片亮紙。"""
    w = n * .9; box(cell, 'emi_paper', (x, Y1 + 1.12, z + sg * .03), (w, 1.9, .03), (1, 1, 1, 1), .002, .25)
    for i in range(n * 3 + 1): box(cell, 's_l6_plank', (x - w / 2 + i * .3, Y1 + 1.12, z + sg * .065), (.07 if i % 3 == 0 else .024, 1.96, .05), DARK, .003, .15)
    for k in range(7): box(cell, 's_l6_plank', (x, Y1 + .17 + k * .317, z + sg * .062), (w, .08 if k in (0, 6) else .022, .04), DARK, .003, .15)
    lamp('area', (x, Y1 + 1.15, z + sg * .2), power, WARM, dir=[0, 0, sg], size=[w * .9, 1.7], group='on')
shoji('K1', 12.0, -5.92, 1, 3, 105); shoji('K1', 19.0, -5.92, 1, 3, 105); shoji('K1', 18.4, 7.72, -1, 3, 90); shoji('K2', 3.6, 7.72, -1, 3, 100); shoji('K2', 3.0, -5.92, 1, 2, 80)
def target(x, z, yaw):
    """草靶：稻草捆成的圓盤，架在三腳木架上。"""
    R = RO(yaw, 'Y'); f = R @ Vector((0, 0, 1)); c = Vector((x, 1.12, z)); [B.cyl('Y', 's_l6_thatch', c - f * .11, c + f * (.11 + .012 * i), q, 22, (.62 - .2 * (i % 2), .60 - .24 * (i % 2), .52 - .26 * (i % 2), .3), .4, True) for i, q in enumerate((.56, .38, .2))]; sd = R @ Vector((1, 0, 0))
    for e in (-.42, .42): B.cyl('Y', 's_l6_plank', c + sd * e - f * .14 + Vector((0, .55, 0)), Vector((x, 0, z)) + sd * e * 1.3 - f * .05, .035, 6, DARK, .2)
    B.cyl('Y', 's_l6_plank', c - f * .14 + Vector((0, .5, 0)), Vector((x, 0, z)) - f * .9, .035, 6, DARK, .2); B.collide((x, .85, z), (.5, .85, .5), 'wood')
target(21.4, 9.4, 0); target(19.4, 9.2, 8); target(5.6, 11.6, 60)
def stack(cell, x, y, z, n, L=.8, ax='x'):
    """劈好的柴，一層層疊在牆邊。"""
    for i in range(n * 4): a, h = x + (i % n - n / 2) * .17 + r.uniform(-.02, .02), y + .09 + (i // n) * .15; q = r.uniform(.065, .085); B.cyl(cell, 's_l6_plank', (a, h, z - L / 2), (a, h, z + L / 2 + r.uniform(-.06, .06)), q, 7, (.5 + r.uniform(-.1, .1),) * 3 + (.3,), .15, True)
    B.collide((x, y + .32, z), (n * .09, .32, L / 2), 'wood')
stack('C', -12.2, 0, 12.5, 9); stack('C', .6, 0, 12.5, 8); stack('U', -11.9, Y1, .2, 4)
for x0, x1, z in ((-17.6, -13.4, 24.4),):      # 曬布竿：三條洗到褪色的長布
    for x in (x0, x1): B.cyl('C', 's_l6_plank', (x, 0, z), (x, 2.5, z), .05, 8, DARK, .3); B.collide((x, 1.2, z), (.06, 1.2, .06), 'wood')
    B.cyl('C', 's_l6_plank', (x0 - .3, 2.42, z), (x1 + .3, 2.42, z), .035, 8, DARK, .2)
    for i, c in enumerate(((.20, .23, .30), (.42, .41, .37), (.15, .17, .21))): box('C', 's_l6_clay', (x0 + .8 + i * 1.3, 1.62, z + r.uniform(-.04, .04)), (.72, 1.56, .025), (*c, .3), .004, .5)
# 圍牆外的遠屋：只看得到屋頂和窗
house('T', -33, -26.4, -29, -22, Y2, 2.6, 2.6, 'z', 'e', [], [('e', -27.0), ('e', -24.2)]); house('T', 19.6, 25.4, -27, -20, Y2, 2.6, 2.6, 'z', 'w', [], [('w', -23.5)]); house('T', -14, -6, -39.6, -35.4, Y2, 2.6, 2.4, 'x', 's', [], [('s', -8.4), ('s', -11.6)]); house('U', -36, -30.6, -14, -7, Y1, 2.8, 2.4, 'z', 'e', [], [('e', -9.0)])

# ───────────── 上坡巷：兩側黑木屋，盡頭石階上鐘臺
terrace('C', 'x', 7.9, 1, -24, -4.2, 0, Y1); parapet('U', 'x', 7.5, -24, -4.3, Y1, .95); house('U', -29, -24.1, -4, 6.5, Y1, 3.0, 2.4, 'z', 'e', [('e', 3.6)], [('e', .6), ('e', -2.4)]); fence(-24.1, -23.95, -12, 7.8, Y1); fence(-4.3, -4.15, -6.1, 7.8, Y1); box('U', 's_l6_stone', (-4.1, Y1 + 1.2, -11.0), (.36, 2.4, 2.4), STONE, .04, .6, 'concrete')
house('U', -17.2, -12.4, -3.6, 1.2, Y1, 2.7, 2.1, 'x', 'nsew', [('e', -1.2)], [('s', -14.8), ('n', -14.8)]); parapet('U', 'x', 3.8, -11.4, -8.4, Y1, 1.05); parapet('U', 'z', -8.2, -6.4, -3.8, Y1, 1.05); parapet('U', 'x', -6.2, -21.6, -18.8, Y1, 1.05)
terrace('U', 'x', -12.0, 1, -24, -16, Y1, Y2); terrace('U', 'x', -12.0, 1, -12, -4.2, Y1, Y2); A.stairs('U', 'z', -16, -12, -12, -7.8, Y2, Y1, 's_l6_stone', STONE, (.42, .42, .42, .6)); [box('U', 's_l6_stone', (x, Y1 + .9, -9.9), (.4, 1.8, 4.2), STONE, .04, .6, 'concrete') for x in (-16.2, -11.8)]
for x, z in ((-22.6, 5.6), (-10.4, 5.4), (-22.8, -8.6), (-9.6, -10.6)): lantern('U', x, Y1, z)
for n, x, z, a in (('cask', -23.2, -5.0, 0), ('wicker', -18.0, 1.6, 20), ('woodpail', -11.8, -3.0, 0), ('mossrock', -6.4, 5.4, 40)): D.prop('U', n, x, z, a, hit=n in ('cask', 'mossrock'))

# ───────────── 鐘臺：四柱鐘樓，鐘裡沒有舌
parapet('T', 'x', -12.45, -20, -16.3, Y2, 1.0); parapet('T', 'x', -12.45, -11.7, 14, Y2, 1.0); parapet('T', 'z', -19.75, -32, -12.3, Y2, 1.0); parapet('T', 'z', 13.75, -32, -12.3, Y2, 1.0); parapet('T', 'x', -31.75, -20, 14, Y2, 1.0)
BX, BZ = -2.0, -24.0; box('T', 's_l6_stone', (BX, Y2 + .17, BZ), (5.6, .34, 5.6), STONE, .05, .8); B.collide((BX, Y2 + .17, BZ), (2.8, .17, 2.8), 'concrete', 'step')
for sx in (-1, 1):
    for sz in (-1, 1): box('T', 's_l6_plank', (BX + sx * 2.1, Y2 + 2.1, BZ + sz * 2.1), (.34, 3.9, .34), DARK, .02, .6, 'wood')
for s in (-1, 1): box('T', 's_l6_plank', (BX, Y2 + 3.9, BZ + s * 2.1), (5.2, .3, .26), DARK, .02, .4); box('T', 's_l6_plank', (BX + s * 2.1, Y2 + 3.65, BZ), (.26, .3, 5.2), DARK, .02, .4)
box('T', 's_l6_plank', (BX, Y2 + 3.95, BZ), (4.6, .34, .34), DARK, .02, .3); roof('T', BX - 2.3, BX + 2.3, BZ - 2.3, BZ + 2.3, Y2 + 4.1, 2.2, 'x', 1.0, gable=False)
prof = [(.0, 1.75), (.34, 1.72), (.58, 1.55), (.68, 1.2), (.72, .6), (.80, .16), (.90, .0), (.78, .0), (.66, .5), (.58, 1.4), (.0, 1.55)]; seg = 20
for (a0, h0), (a1, h1) in zip(prof, prof[1:]):      # 鐘身：旋轉體，放在可動件 bell
    ch = B.chart(4.5, .4, .5)
    for i in range(seg):
        a, b = i / seg * 6.28318, (i + 1) / seg * 6.28318; P = lambda R_, h, q: Vector((BX + math.cos(q) * R_, Y2 + 1.55 + h, BZ + math.sin(q) * R_)); q = [P(a0, h0, a), P(a0, h0, b), P(a1, h1, b), P(a1, h1, a)]; q = q[1:] if a0 == 0 else q[:3] if a1 == 0 else q; m = (a + b) / 2; B.face(B.bucket('T|bell', 'metalpaint'), q, (math.cos(m) * (h0 - h1), a1 - a0, math.sin(m) * (h0 - h1)), (.10, .15, .13, .7), [(0, 0), (1, 0), (1, 1), (0, 1)][:len(q)], ch, [(0, 0), (.2, 0), (.2, .2), (0, .2)][:len(q)])
B.collide((BX, Y2 + 2.4, BZ), (.6, .85, .6), 'metal', 'gate:bell'); B.cyl('T', 's_l6_plank', (BX, Y2 + 3.25, BZ), (BX, Y2 + 3.85, BZ), .05, 8, DARK, .2)
parapet('T', 'x', -17.4, -12.0, -8.8, Y2, 1.05); parapet('T', 'x', -17.0, 3.2, 6.4, Y2, 1.05); parapet('T', 'z', -10.6, -26.4, -23.4, Y2, 1.05); parapet('T', 'z', 7.6, -25.6, -22.4, Y2, 1.05); parapet('T', 'x', -28.8, -4.0, -.4, Y2, 1.05)
for x, z in ((-17.6, -14.6), (11.6, -14.6), (-17.6, -30.0), (11.6, -30.0)): lantern('T', x, Y2, z, 125)
for n, x, z, a in (('mossrock', -15.8, -21.4, 30), ('mossrock', 11.0, -20.0, 200), ('cask', 12.6, -27.6, 0), ('stump', -6.6, -14.4, 0)): D.prop('T', n, x, z, a)
bamboo('T', -23.5, -20.4, -33, -13, Y1, 44); bamboo('T', 14.4, 17.5, -33, -13, Y1, 44); bamboo('T', -20, 14, -35, -32.4, Y1, 16)

# ───────────── 機關屋外牆：黑木板，門洞留空
def skin(cell, axis, at, sg, segs, head=()):
    for a, b in segs: front(cell, axis, at, sg, a, b, Y1, 3.15)
    for a, b in head: sheet(cell, 's_l6_wall', axis, at, sg, a, b, Y1 + 2.3, Y1 + 3.15, WOOD, 1.8); c = ((a + b) / 2, Y1 + 2.34, at + sg * .09) if axis == 'x' else (at + sg * .09, Y1 + 2.34, (a + b) / 2); box(cell, 's_l6_plank', c, (b - a + .3, .2, .2) if axis == 'x' else (.2, .2, b - a + .3), DARK, .01, .3)
skin('Y', 'x', 8.03, 1, [(-4.2, 12.95), (15.05, 22.2)], [(12.95, 15.05)]); skin('U', 'z', -4.23, -1, [(-10, -8.85), (-7.15, 8)], [(-8.85, -7.15)]); skin('T', 'x', -10.05, -1, [(-4.2, 22.2)]); skin('Y', 'z', 22.23, 1, [(-10, 8)])
for c, x0, x1, z in (('K1', 8.2, 21.9, -5.96), ('K1', 8.2, 12.9, 7.76), ('K1', 15.1, 21.9, 7.76), ('K2', -3.9, 7.7, 7.76), ('K2', -.7, 7.7, -5.96), ('K3', -3.9, 22, -9.76)): sheet(c, 's_l6_plank', 'x', z, -1 if z > 0 else 1, x0, x1, Y1 + .02, Y1 + 1.15, (.66, .62, .56, .3), 1.8, .7); box(c, 's_l6_plank', ((x0 + x1) / 2, Y1 + 1.18, z), (x1 - x0, .09, .07), DARK, .006, .2)
def ground(cell, x0, x1, z0, z1, y):
    """走不到的地方也要有地面，竹子才不會浮在半空。"""
    b = B.bucket(cell, 's_floor_l6_earth'); k = B.chart(x1 - x0, z1 - z0, .22); xs, zs = cuts(x0, x1, [], 3), cuts(z0, z1, [], 3)
    for a, a1 in zip(xs, xs[1:]):
        for c, c1 in zip(zs, zs[1:]): q = [(a, c1), (a1, c1), (a1, c), (a, c)]; B.face(b, [(u, y, v) for u, v in q], (0, 1, 0), (.46, .50, .42, .3), [(u / 2.4, -v / 2.4) for u, v in q], k, [(u - x0, v - z0) for u, v in q])
for q in (('B', -36, -26, 6, 40, 0), ('B', -26, -14, 34, 40, 0), ('B', -20, -14, 28, 34, 0), ('B', -26, -20, 7.9, 14, 0), ('C', -14, 4, 28, 38, 0), ('C', -20, 4, 7.9, 12, 0), ('Y', 4, 34, 28, 38, 0), ('Y', 24, 34, -12, 28, 0), ('U', -36, -24, -12, 7.9, Y1), ('T', -4.2, 24, -12.2, -10, Y1), ('T', -36, -20, -40, -12, Y1), ('T', 14, 26, -40, -12, Y1), ('T', -20, 14, -40, -32, Y1)): ground(*q)
sheet('C', 's_l6_stone', 'x', 8.0, 1, -4.2, 4, 0, Y1, STONE, 1.9, .6); sheet('U', 's_l6_stone', 'z', -4.23, -1, 7.9, 8.0, 0, Y1, STONE, 1.9, .2); sheet('Y', 's_l6_stone', 'z', 22.23, 1, -10, 8, 0, Y1, STONE, 1.9, .2); sheet('T', 's_l6_stone', 'x', -12.2, 1, -4.2, 14, Y1, Y2, STONE, 1.9, .4); sheet('B', 's_l6_stone', 'x', 7.95, 1, -36, -24, 0, Y1, STONE, 1.9, .3)
for c, x, y, z, a in (('B', -25.3, 0, 23.6, 0), ('B', -20.7, 0, 28.2, 70), ('C', -19.2, 0, 24.3, 140), ('C', -6.4, 0, 24.5, 20), ('C', -18.9, 0, 12.6, 200), ('Y', 5.0, 0, 9.0, 50), ('Y', 23.2, 0, 12.0, 10), ('U', -23.3, Y1, -11.2, 100), ('U', -5.0, Y1, -5.4, 250), ('T', -18.9, Y2, -24.0, 30)): D.prop(c, 'fern', x, z, a, hit=False)
def wet(n, base, pools, dens=.02, pud=2):
    """濕石板：在地面的頂點色上加一個濕度底值。"""
    sl = A.slab; A.slab = lambda room, colf, step=.5: sl(room, lambda p, R: (lambda c: (c[0] * .45, min(1, max(c[1], base + .16 * math.sin(p[0] * .9 + 1.3 * p[2]) * math.sin(p[2] * .7 - p[0] * .3))), c[2], c[3]))(colf(p, R)), step); D.scatter(n, dens, 0, pud, [], pools); A.slab = sl

# ───────────── 村門、拉麵店、人頭山
def sign(cell, grp, key, c, n, w, h, part=(0, 1), tint=(1, 1, 1), lean=0.):
    """一片有字的面：中心 c、朝向 n（水平）；part 是只取圖的哪一段。"""
    n = Vector(n).normalized(); R_ = Vector((0, 1, 0)).cross(n); x, y, a, b = AT[key]; x, a = x + a * part[0], a * (part[1] - part[0]); e = .01; Q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    B.face(B.bucket(cell, 'sign_' + grp), [Vector(c) + R_ * (w / 2 * i) + Vector((0, h / 2 * j, 0)) + n * (lean if j < 0 else 0) for i, j in Q], n, (*tint, 1.), [((x + e + (a - 2 * e) * (i + 1) / 2) / 16, 1 - (y + e + (b - 2 * e) * (1 - j) / 2) / 16) for i, j in Q], B.chart(.12, .12, .5), [(0, 0), (.12, 0), (.12, .12), (0, .12)])


def red(cell, x, y, z, power=0, k=1.):
    """紅燈籠：圓鼓形，上下黑圈。"""
    for (a, p), (b, q) in zip(((-.25, .10), (-.17, .17), (0, .20), (.17, .17)), ((-.17, .17), (0, .20), (.17, .17), (.25, .10))):
        for i in range(10):
            s, t = i / 10 * 6.28318, (i + 1) / 10 * 6.28318; P = lambda A, r_, h: Vector((x + math.cos(A) * r_ * k, y + h * k, z + math.sin(A) * r_ * k)); m = (s + t) / 2; B.face(B.bucket(cell, 'emi_red'), [P(s, p, a), P(s, q, b), P(t, q, b), P(t, p, a)], (math.cos(m), 0, math.sin(m)), (1, 1, 1, 1), [(0, 0), (0, 1), (1, 1), (1, 0)], B.chart(.1, .1, .2), [(0, 0), (0, .1), (.1, .1), (.1, 0)])
    for h in (-.28, .25): B.cyl(cell, 's_l6_plank', (x, y + h * k, z), (x, y + (h + .04) * k, z), .10 * k, 8, DARK, .1, True)
    if power: lamp('point', (x, y, z + .02), power, (1, .30, .12), r=.2, group='on')


VERM = (.30, .045, .025, .45)
for z in (15.5, 20.5):      # 村門：朱紅大柱、兩道橫梁、厚茅草頂
    B.cyl('B', 'woodpaint', (-20, 0, z), (-20, 5.3, z), .30, 16, VERM, .6); B.cyl('B', 's_l6_stone', (-20, 0, z), (-20, .5, z), .42, 14, STONE, .5, True); B.collide((-20, 2.6, z), (.32, 2.6, .32), 'wood')
    for s in (-1, 1): box('B', 'woodpaint', (-20 + s * .85, 1.5, z), (.22, 3.0, .22), VERM, .02, .4)
    box('B', 'woodpaint', (-20, 2.6, z), (2.0, .2, .16), VERM, .02, .3); box('B', 'woodpaint', (-20, 1.0, z), (2.0, .2, .16), VERM, .02, .3)
box('B', 'woodpaint', (-20, 4.0, 18), (.30, .36, 6.6), VERM, .03, .5); box('B', 'woodpaint', (-20, 5.1, 18), (.34, .42, 7.4), VERM, .03, .5); roof('B', -21.0, -19.0, 14.6, 21.4, 5.3, 1.0, 'z', .55, .34, False)
box('B', 's_l6_plank', (-20.24, 4.55, 18), (.10, 1.0, 2.1), DARK, .02, .4); sign('B', 'board', 'gate', (-20.30, 4.55, 18), (-1, 0, 0), 2.0, .92); lamp('area', (-20.9, 4.6, 18), 14, WARM, dir=[1, 0, 0], size=[1.6, .5], group='on')
for z in (16.5, 19.5): red('B', -20.35, 3.45, z, 75, 1.5)

SX0, SX1, SZ = -6.8, -1.0, 14.3      # 拉麵店：開放式小攤，吧檯朝路
for x in (SX0, SX1): [box('C', 's_l6_plank', (x, 1.45, z), (.18, 2.9, .18), DARK, .012, .4, 'wood') for z in (12.1, SZ)]
sheet('C', 's_l6_plank', 'x', 12.02, 1, SX0, SX1, 0, 2.8, (.66, .58, .48, .3), 1.8, .8); roof('C', SX0, SX1, 12.0, SZ, 2.85, 1.0, 'x', .75, .34)
for x, s in ((SX0, 1), (SX1, -1)): box('C', 's_l6_plank', (x, .9, 13.2), (.07, 1.8, 2.1), WOOD, .01, .5, 'wood')
xm = (SX0 + SX1) / 2; box('C', 's_l6_plank', (xm, .50, SZ - .05), (SX1 - SX0 - .2, 1.0, .12), (.58, .50, .42, .3), .01, .8, 'wood'); box('C', 's_l6_plank', (xm, 1.04, SZ + .05), (SX1 - SX0 + .1, .08, .62), (.78, .66, .52, .2), .02, 1.)
for i in range(5):      # 布簾、圓凳、碗筷
    w = (SX1 - SX0 - .1) / 5; x = SX0 + .05 + (i + .5) * w; sign('C', 'cloth', 'noren', (x, 2.22, SZ + .30), (0, 0, 1), w - .05, .74, (i / 5, (i + 1) / 5), lean=(.05, -.03, .07, .02, -.04)[i]); sign('C', 'cloth', 'noren', (x, 2.22, SZ + .285), (0, 0, -1), w - .05, .74, (.02, .16), (.5, .5, .5))
    B.cyl('C', 's_l6_plank', (x, 0, SZ + .95), (x, .50, SZ + .95), .05, 8, DARK, .2); B.cyl('C', 'woodpaint', (x, .50, SZ + .95), (x, .58, SZ + .95), .20, 14, VERM, .3, True); B.collide((x, .29, SZ + .95), (.17, .29, .17), 'wood')
    if i != 2: B.cyl('C', 'porcelain' if False else 's_l6_clay', (x + .1, 1.08, SZ + .12), (x + .1, 1.17, SZ + .12), .115, 14, (.95, .93, .88, .1), .3, True); B.cyl('C', 'woodpaint', (x + .1, 1.168, SZ + .12), (x + .1, 1.174, SZ + .12), .098, 14, (.42, .19, .05, .1), .2, True); [B.cyl('C', 's_l6_plank', (x + .2, 1.185, SZ + .0 + k), (x - .02, 1.185, SZ + .22 + k), .006, 4, PALE, .05) for k in (0, .03)]
B.cyl('C', 's_l6_plank', (SX0 - .2, 2.62, SZ + .30), (SX1 + .2, 2.62, SZ + .30), .035, 8, DARK, .2)
box('C', 's_l6_plank', (xm, 3.12, SZ + .74), (4.3, .92, .10), DARK, .02, .4); sign('C', 'board', 'board', (xm, 3.12, SZ + .80), (0, 0, 1), 4.1, .82); lamp('area', (xm, 3.2, SZ + 1.35), 12, WARM, dir=[0, -.1, -1], size=[3.6, .3], group='on')
for i in range(5): sign('C', 'cloth', f'm{i}', (SX0 + 1.0 + i * .5, 2.0, 12.07), (0, 0, 1), .26, .78)
for x in (-2.9, -2.1): B.cyl('C', 'metalpaint', (x, .95, 12.75), (x, 1.5, 12.75), .29, 18, (.16, .16, .17, .5), .4, True)      # 兩口湯鍋
box('C', 's_l6_clay', (-2.5, .48, 12.75), (1.9, .95, .9), PALE, .03, .5, 'wood'); box('C', 's_l6_plank', (-5.2, 1.5, 12.2), (2.6, .05, .32), DARK, .008, .3); [B.cyl('C', 's_l6_clay', (-6.3 + i * .27, 1.53, 12.2), (-6.3 + i * .27, 1.53 + .07 * (1 + i % 3), 12.2), .10, 12, (.9, .88, .82, .1), .2, True) for i in range(9)]
lamp('area', (xm, 2.65, 13.2), 260, (1, .72, .42), dir=[0, -1, 0], size=[4.8, 1.4], group='on'); box('C', 'emi_paper', (xm, 2.70, 13.2), (3.6, .05, .16), (1, 1, 1, 1), .004, .2)
for i, x in enumerate((SX0 - .25, SX0 + 1.1, SX1 - 1.1, SX1 + .25)): red('C', x, 2.15 if i in (0, 3) else 2.9, SZ + (.55 if i in (0, 3) else .95), 60, 1.25)
B.cyl('C', 's_l6_plank', (SX0 - .75, 0, SZ + .9), (SX0 - .75, 3.1, SZ + .9), .03, 6, DARK, .2); B.cyl('C', 's_l6_plank', (SX0 - .75, 3.05, SZ + .9), (SX0 - .15, 3.05, SZ + .9), .02, 6, DARK, .1); [sign('C', 'cloth', 'flag', (SX0 - .44, 1.95, SZ + .9 + k * .004), (0, 0, k), .55, 2.1) for k in (1, -1)]
for a, b, n, y0 in (((-19.5, 4.0, 15.9), (-7.4, 3.6, 14.9), 9, 0), ((-.6, 3.7, 14.9), (3.8, 4.3, 19.0), 5, 0)):      # 橫過院子的一串紅燈籠
    a, b = Vector(a), Vector(b); P = [a.lerp(b, i / n) - Vector((0, .55 * math.sin(i / n * math.pi), 0)) for i in range(n + 1)]; [B.cyl('C', 's_l6_plank', u, v, .010, 4, DARK, .05) for u, v in zip(P, P[1:])]; [red('C', p.x, p.y - .26, p.z, 26 if i % 2 else 0, .8) for i, p in enumerate(P[1:-1])]

import numpy as np, l6_heads as H                     # 人頭山：六個最早借出去的影子，每張臉都是自己設計的
q = .5; HX, HY = np.arange(H.X0, H.X1 + .01, q), np.arange(H.Y0, 43.5, q); gx, gy = np.meshgrid(HX, HY); tp = H.top(gx) - np.clip(np.abs(gx + 5) - 37, 0, None) ** 2 * .22; over = gy > tp + q; gy2 = np.minimum(gy, tp); dz = H.relief(gx, gy2) - np.clip(np.abs(gx + 5) - 38, 0, None) ** 2 * .10
Zc = -46.5 + dz; gu, gv = np.gradient(dz, q); nn = np.dstack([-gv, -gu, np.ones_like(dz)]); nn /= np.linalg.norm(nn, axis=2, keepdims=True); b = B.bucket('T', 's_l6_rock'); i0 = len(b['v']); W_, H_ = HX[-1] - HX[0], HY[-1] - HY[0]; ck = B.chart(W_, H_, .2); nx = len(HX)
b['v'] += [(float(x), float(y), float(z)) for x, y, z in zip(gx.ravel(), gy2.ravel(), Zc.ravel())]; b['n'] += [tuple(map(float, v)) for v in nn.reshape(-1, 3)]; b['uv'] += [((float(x) - H.X0) / (H.X1 - H.X0), (float(y) - H.Y0) / H.HH) for x, y in zip(gx.ravel(), gy2.ravel())]; b['c'] += [(.5, .5, .5, .4)] * gx.size; b['ch'] += [(ck, float(x - HX[0]), float(y - HY[0])) for x, y in zip(gx.ravel(), gy.ravel())]
b['f'] += [t for j in range(len(HY) - 1) for i in range(nx - 1) if not over[j, i:i + 2].all() for s in [i0 + j * nx + i] for t in ((s, s + 1, s + nx + 1), (s, s + nx + 1, s + nx))]
for cx, cy in zip(H.CX, H.CY): lamp('area', (cx, cy - 13.5, -36.5), 110, (1, .58, .28), dir=[0, .62, -.78], size=[5, 1.5], group='on'); [box('T', 'emi_paper', (cx + e, cy - 14.4, -40.2), (.7, .5, .5), (1, 1, 1, 1), .05, .1) for e in (-1.6, 1.6)]      # 山腳的火盆往上照
ground('T', -50, 40, -47, -40, Y1)

# ───────────── 地面與輸出
wet('B', .40, [(-22.4, 25, 1.2)]); wet('C', .58, [(-15.4, 21.8, 1.9), (-9.0, 16.2, 1.6), (-3.4, 18.2, 1.8), (1.8, 23.0, 1.6)], pud=4); wet('Y', .44, [(7.4, 18.0, 1.5), (14, 13.6, 1.8), (17.0, 21.6, 1.5)], pud=3); wet('U', .58, [(-20.6, 2.6, 1.7), (-10.2, .6, 1.8), (-14, -5.8, 1.9), (-7.0, -8.6, 1.3)], pud=3); wet('T', .55, [(-14, -15.4, 1.8), (-6.0, -20.4, 1.9), (4.6, -21.0, 1.9), (2.0, -28.6, 1.6)], pud=3)
for n in ('K1', 'K2', 'K3'): D.scatter(n, .02, 2, 0, [])
SC = {'s_l6_rock': [1.0, 1.0], 's_l6_thatch': [1.3, 1.1], 's_l6_wall': [1.1, 1.0], 's_l6_plank': [1.1, .95], 's_l6_clay': [.9, 1.5], 's_l6_stone': [1.3, 1.0], 's_l6_bamboo': [.6, .9], 's_floor_l6_earth': [1.2, 1.0]}
EMI = dict(emi_paper=dict(base=[0, 0, 0], on=[7.6, 4.9, 2.5]), emi_red=dict(base=[0, 0, 0], on=[5.2, .62, .22]), sign_cloth=dict(base=[.035] * 3, on=[1.5, 1.3, 1.1]), sign_board=dict(base=[.03] * 3, on=[.95, .8, .62]))
sun = dict(dir=[.55, -.62, -.56], color=list(MOON), strength=3.0, angle=.6); sky = dict(color=[.40, .58, 1.0], strength=.095, dome=dict(far='l4_far', tree=(.006, .008, .012), sky=(.024, .036, .058), el=(-6, 34)))
ALB = {'s_l6_rock': (.13, .13, .13), 'emi_red': (.3, .05, .03), 'sign_cloth': (.25, .06, .04), 'sign_board': (.05, .035, .025), 'woodpaint': (.16, .07, .05), 'metalpaint': (.12, .12, .12), 's_l6_thatch': (.12, .118, .11), 's_l6_wall': (.06, .06, .06), 's_l6_plank': (.09, .08, .068), 's_l6_clay': (.24, .22, .19), 's_l6_stone': (.11, .115, .118), 's_l6_bamboo': (.06, .09, .05), 's_floor_l6_earth': (.075, .075, .05), 'floor_l6_path': (.12, .115, .108), 'floor_l6_tatami': (.20, .19, .14), 'floor_l6_earth': (.085, .073, .06), 'floor_l6_board': (.095, .083, .07), 'emi_paper': (.5, .46, .38), 'water': (.02, .025, .03)}
D.export('l6', dict(name='無聲里', open=True, sun=sun, sky=sky, lamps=lamps, on=True, emi=EMI, sign='l6_sign', scan=SC, matSurf={'s_l6_thatch': 'cloth', 's_l6_wall': 'wood', 's_l6_plank': 'wood', 's_l6_clay': 'plaster', 's_l6_stone': 'concrete', 's_l6_rock': 'concrete', 's_l6_bamboo': 'wood', 's_floor_l6_earth': 'dirt'}, floorScale=dict(floor_l6_path=2.2, floor_l6_tatami=1.8, floor_l6_earth=2.4, floor_l6_board=2.0), albedo=ALB, fog=dict(col=(.013, .020, .034), k=.010, near=8, box=[-4.1, Y1 - .1, -9.95, 22.1, Y1 + 3.05, 7.95]), sight=70, probe=dict(step=1.3, ys=(.4, 1.5, 2.8, 4.0, 5.3, 6.6, 8.4))), size=2048 if FINAL else 1024, dens=44 if FINAL else 20, loose=('plasterloose', 'brickloose', 'paper', 'glass', 'water'))
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props', len(lamps), 'lamps', len(B.col), 'cols')
