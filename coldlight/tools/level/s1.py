# -*- coding: utf-8 -*-
"""狙擊對戰地圖「月下屋頂」：療養院兩棟樓的屋頂隔著中庭對望，東西兩側各有一條空橋。
南棟寫一次，北棟轉 180 度，兩邊條件一樣。屋頂 0 m、水塔平台 2 m、中庭 -8 m（只能看，走不到）。
執行：blender -b --factory-startup -P tools/level/s1.py（後面加 -- final 出 2048 正式版）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time
from mathutils import Matrix, Vector
from lib import Builder; from arch import Arch; from dress import Dress

t0 = time.time(); FINAL = 'final' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(37); A = Arch(B); D = Dress(A); lamps = []; r = B.rng
T = lambda x, y, z: Matrix.Translation((x, y, z))
PH, GY = 2.0, -8.0                      # 水塔平台、中庭地面
CONC, DARK, IRON = (.33, .33, .32, .45), (.07, .075, .08, .5), (.14, .15, .15, .7)
STEEL, GREEN, RUSTY = (.29, .31, .32, .5), (.17, .21, .19, .6), (.30, .17, .10, .85)
LOW, UP = (.150, .155, .150), (.270, .280, .275)


def box(cell, mat, c, size, col=IRON, ch=.008, lm=.6, hit=None):
    B.box(cell, mat, size, T(*c), ch, col, lm)
    if hit: B.collide(c, [v / 2 for v in size], hit)


def fence(x0, x1, z0, z1, y=0):
    """欄杆上方的隱形牆：擋人，不擋子彈。"""
    B.collide(((x0 + x1) / 2, y + 1.9, (z0 + z1) / 2), (max(.03, (x1 - x0) / 2), 1.9, max(.03, (z1 - z0) / 2)), 'clear', 'rail')


def lamp(kind, p, power, col, **k): lamps.append(dict(type=kind, p=list(p), power=power, color=list(col), **k))


def parapet(cell, x0, x1, z0, z1, h=1.05, y=0):
    """女兒牆：混凝土牆身加壓頂。站著可以開槍，蹲下完全擋住。"""
    c = ((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2); s = (x1 - x0, h, z1 - z0); box(cell, 'concrete', c, s, CONC, .012, .9, 'concrete')
    box(cell, 'concrete', (c[0], y + h + .03, c[2]), (s[0] + .08, .07, s[2] + .08), (.40, .40, .38, .5), .012, .7); fence(x0, x1, z0, z1, y)


# ───────────── 中庭：只看得到
A.room('Y', -13.8, 13.8, -19.8, 19.8, (.10, .11, .105), 'outdoor', 'floor_conc', up=(.21, .22, .215), H=8.0, y=GY, ceil=False); A.rooms['Y']['deco'] = True
for q in ((-9, -5, 19.8, 2.2, 1.2), (6, -3, 19.8, 2.6, 1.1), (9, -5, -19.8, 2.2, 1.2), (-6, -3, -19.8, 2.6, 1.1), (0, -1, 19.8, 1.6, .9), (0, -1, -19.8, 1.6, .9)): A.blob(*q)
LIT = {(20, -9.0, 0), (20, 5.4, 1), (-20, 9.0, 0), (-20, -5.4, 1)}      # 幾扇還亮著的窗
for sz in (20, -20):
    us = [-12.6 + 3.6 * i for i in range(8)]
    for f, y0, H in ((0, GY, 3.7), (1, GY + 3.7, 4.3)):
        A.wall('x', sz, -13.8, 13.8, 'Y' if sz > 0 else None, None if sz > 0 else 'Y', [dict(kind='window', u=u, w=1.7, h=1.7, sill=1.1, rows=2) for u in us if abs(u) < 13], th=.4, H=H, y0=y0, base=.25)
        for u in us:
            if abs(u) >= 13: continue
            on = any(k[0] == sz and abs(k[1] - u) < 1.9 and k[2] == f for k in LIT); box('Y', 'emi_win' if on else 'metalpaint', (u, y0 + 1.95, sz + math.copysign(.42, sz)), (2.0, 2.0, .04), (1, 1, 1, 1) if on else (.012, .014, .017, .2), .002, .3)
            if on: lamp('area', (u, y0 + 1.95, sz - math.copysign(.34, sz)), 52, (1, .72, .40), yaw=0, dir=[0, -.15, -math.copysign(1, sz)], size=[1.6, 1.6])
    box('Y', 'concrete', (0, GY + 3.72, sz - math.copysign(.26, sz)), (27.6, .22, .16), CONC, .02, .6); box('Y', 'concrete', (0, -.16, sz - math.copysign(.30, sz)), (27.6, .30, .26), CONC, .02, .7)
    for x in (-13.2, -1.8, 9.0): B.cyl('Y', 'metalpaint', (x, GY, sz - math.copysign(.30, sz)), (x, -.3, sz - math.copysign(.30, sz)), .06, 8, IRON, .3)
A.wall('z', -14.0, -19.8, 19.8, None, 'Y', th=.3, H=7.6, y0=GY, base=.25); A.wall('z', 14.0, -19.8, 19.8, 'Y', None, th=.3, H=7.6, y0=GY, base=.25)      # 空橋下面的側牆
for x, z in ((-4, 6), (5, -7), (7, 9), (-7, -10)): box('Y', 'concrete', (x, GY + .25, z), (2.4, .5, .6), CONC, .03, .5)
box('Y', 'concrete', (0, GY + .35, 0), (4.6, .7, 4.6), CONC, .05, .7); box('Y', 'concrete', (0, GY + 1.2, 0), (1.1, 1.7, 1.1), CONC, .06, .7)      # 乾掉的噴水池
lamp('point', (0, GY + 3.4, 0), 120, (.70, .85, 1), r=.2); B.cyl('Y', 'metalpaint', (0, GY + 2.0, 0), (0, GY + 3.2, 0), .05, 8, IRON, .3); box('Y', 'emi_lamp', (0, GY + 3.4, 0), (.34, .34, .34), (1, 1, 1, 1), .06, .3)


# ───────────── 一棟屋頂：s＝1 南棟、-1 北棟（整個轉 180 度）
def roof(s):
    N = 'S' if s > 0 else 'N'
    def rg(a, b): return (a, b) if s > 0 else (-b, -a)
    def room(n, x0, x1, z0, z1, y=0): (a, b), (c, d) = rg(x0, x1), rg(z0, z1); A.room(N + n, a, b, c, d, LOW, 'outdoor', 'floor_conc', up=UP, H=9, y=y, ceil=False)
    def bx(n, mat, c, size, col=IRON, ch=.008, lm=.6, hit=None): box(N + n, mat, (c[0] * s, c[1], c[2] * s), size, col, ch, lm, hit)
    def par(n, x0, x1, z0, z1, h=1.05, y=0): (a, b), (c, d) = rg(x0, x1), rg(z0, z1); parapet(N + n, a, b, c, d, h, y)
    def cy(n, mat, p, q, rad, seg=10, col=IRON, lm=.5, caps=False): B.cyl(N + n, mat, (p[0] * s, p[1], p[2] * s), (q[0] * s, q[1], q[2] * s), rad, seg, col, lm, caps)
    def drum(n, x, z, rad, y0, y1, col, hit='metal'): cy(n, 'metalpaint', (x, y0, z), (x, y1, z), rad, 26, col, .7, True); B.collide((x * s, (y0 + y1) / 2, z * s), (rad * .86, (y1 - y0) / 2, rad * .86), hit)
    room('F', -14, 14, 20.2, 26.5); room('B', -3, 14, 26.5, 32); room('P', -10, -3, 26.5, 32, PH); room('W', -14, -10, 26.5, 32)
    # 女兒牆：東西兩側各留一個缺口接空橋
    par('F', -14, 14, 20.2, 20.5); par('W', -14, -10, 31.7, 32); par('B', -3, 14, 31.7, 32)
    par('F', -14, -13.7, 20.5, 22.2); par('F', -14, -13.7, 25.2, 26.5); par('W', -14, -13.7, 26.5, 31.7); par('F', 13.7, 14, 20.5, 22.2); par('F', 13.7, 14, 25.2, 26.5); par('B', 13.7, 14, 26.5, 31.7)
    # 水塔平台：三面圍牆，前面矮牆當射擊位；樓梯在東側
    for z in (26.5, 31.9): bx('P', 'concrete', (-6.5, PH / 2 - .01, z if z < 30 else 31.95), (7.0, PH, .10), CONC, .01, .8, 'concrete')
    bx('W', 'concrete', (-10.02, PH / 2, 29.25), (.10, PH, 5.5), CONC, .01, .8, 'concrete')
    bx('B', 'concrete', (-2.98, PH / 2, 27.75), (.10, PH, 2.5), CONC, .01, .8, 'concrete'); bx('B', 'concrete', (-2.98, PH / 2, 31.55), (.10, PH, .8), CONC, .01, .8, 'concrete')
    par('P', -10, -3, 26.55, 26.8, .95, PH); par('P', -10, -9.75, 26.8, 32, .95, PH); par('P', -9.75, -3, 31.75, 32, .95, PH); par('P', -3.25, -3, 26.8, 29.0, .95, PH)
    (a, b), (c, d) = rg(-3, .6), rg(29.1, 31.1); A.stairs(N + 'B', 'x', a, b, c, d, PH if s > 0 else 0, 0 if s > 0 else PH, col=CONC)
    for z in (29.06, 31.14): A.rail(N + 'B', [(-2.95 * s, PH, z * s), (.6 * s, .02, z * s)], h=.95, low=.3, col=STEEL)
    for ax, az in ((-8.3, 28.7), (-6.1, 28.7), (-8.3, 30.7), (-6.1, 30.7)): cy('P', 'metalpaint', (ax, PH, az), (ax * .97 - .2, PH + 1.9, az), .07, 8, RUSTY, .4); B.collide((ax * s, PH + .95, az * s), (.09, .95, .09), 'metal')
    drum('P', -7.2, 29.7, 1.45, PH + 1.9, PH + 4.2, (.24, .23, .20, .85)); cy('P', 'metalpaint', (-7.2, PH + 4.2, 29.7), (-7.2, PH + 4.5, 29.7), .5, 16, RUSTY, .4, True)
    for y in (2.3, 3.1, 3.9): cy('P', 'metalpaint', (-7.2, PH + y, 29.7), (-7.2, PH + y + .06, 29.7), 1.49, 26, RUSTY, .3)
    bx('P', 'emi_red', (-7.2, PH + 4.62, 29.7), (.16, .22, .16), (1, 1, 1, 1), .03, .3); lamp('point', (-7.2 * s, PH + 4.95, 29.7 * s), 18, (1, .12, .06), r=.08)
    # 樓梯間：最高的一塊，擋住中間的長射線
    bx('B', 'concrete', (6.4, 1.45, 29.6), (4.4, 2.9, 3.2), CONC, .02, 1, 'concrete'); bx('B', 'concrete', (6.4, 2.95, 29.6), (4.9, .16, 3.7), (.38, .38, .36, .5), .02, .8)
    bx('B', 'metalpaint', (6.4, 1.03, 27.985), (1.05, 2.06, .05), GREEN, .008, .8); bx('B', 'metal', (6.80, 1.0, 27.94), (.05, .16, .06), STEEL, .006, .3); bx('B', 'metalpaint', (6.4, 2.45, 27.93), (.44, .12, .16), DARK, .01, .4); bx('B', 'emi_lamp', (6.4, 2.37, 27.93), (.36, .04, .12), (1, 1, 1, 1), .004, .3); lamp('area', (6.4 * s, 2.32, 27.88 * s), 32, (1, .74, .42), yaw=0, size=[.4, .16])
    # 前排掩體：空調主機、煙囪、通風口、管線
    for x, z, w, dp, h in ((-9.6, 22.6, 2.2, 1.0, 1.35), (2.6, 23.4, 1.9, 1.1, 1.45), (9.4, 22.3, 2.0, .95, 1.2)):
        bx('F', 'metalpaint', (x, h / 2 + .06, z), (w, h, dp), (.26, .28, .27, .65), .02, .9, 'metal'); bx('F', 'metal', (x, .04, z), (w + .1, .08, dp + .1), DARK, .01, .3)
        for i in range(7): bx('F', 'metalpaint', (x, .28 + i * (h - .4) / 6, z - dp / 2 - .012), (w - .24, .035, .03), DARK, .004, .3)
        cy('F', 'metalpaint', (x - w * .22, h + .06, z), (x - w * .22, h + .13, z), .32, 20, DARK, .4, True); cy('F', 'metalpaint', (x + w * .24, h + .06, z), (x + w * .24, h + .13, z), .32, 20, DARK, .4, True)
    for x, z, h in ((-3.6, 21.9, 2.7), (6.2, 24.9, 3.1)):
        bx('F', 'brickjag', (x, h / 2, z), (1.1, h, .85), (.55, .42, .38, .6), .012, .9, 'brick'); bx('F', 'concrete', (x, h + .06, z), (1.32, .14, 1.06), CONC, .02, .5)
        for e in (-.26, .26): cy('F', 'metalpaint', (x + e, h + .12, z), (x + e, h + .52, z), .13, 14, RUSTY, .4, True)
    for x, z in ((-6.6, 24.9), (12.2, 24.0), (-.3, 21.8)):
        cy('F', 'metalpaint', (x, 0, z), (x, .82, z), .21, 16, STEEL, .5); cy('F', 'metalpaint', (x, .82, z), (x, 1.02, z), .36, 18, STEEL, .5, True); B.collide((x * s, .5, z * s), (.24, .5, .24), 'metal')
    for z in (25.75, 25.95): cy('F', 'metalpaint', (-13.6, .16, z), (-3.4, .16, z), .055, 10, RUSTY, .4)
    pr = lambda n, name, x, z, yaw=0, y=0, **k: D.prop(N + n, name, x * s, z * s, yaw + (0 if s > 0 else 180), y, **k)
    for i, (x, z, a) in enumerate(((10.9, 28.4, 8), (12.2, 28.2, -14))): pr('B', 'crate', x, z, a); pr('B', 'crate', x + .04, z, a + 5, .39, hit=True); (pr('B', 'oldcrate', x, z, a - 9, .78) if i == 0 else None)
    bx('B', 'metalpaint', (11.7, .55, 30.6), (2.4, 1.1, .8), GREEN, .02, .8, 'metal'); bx('W', 'metalpaint', (-12.2, .5, 29.0), (1.5, 1.0, .9), (.26, .28, .27, .65), .02, .8, 'metal')
    pr('B', 'cabinet', 1.6, 27.6, 12); pr('B', 'ecabinet', 3.95, 30.0, 90); pr('B', 'powerbox', 5.0, 27.92, 180, 1.15, hit=False); pr('B', 'barrel', 8.95, 28.7); pr('B', 'barrel', 9.1, 29.5, 70); pr('B', 'bench', 4.6, 27.2, 178)
    pr('F', 'chair', -2.3, 21.35, 160); pr('F', 'ammobox', -1.75, 20.95, 72); pr('F', 'suitcase', -2.35, 20.95, 8, hit=False, tilt=('X', 90)); pr('F', 'crate', 4.6, 21.0, 3); pr('F', 'ammobox', 4.7, 21.0, 80, .39, hit=False)
    pr('F', 'motor', 11.6, 21.4, 20); pr('F', 'valve', -12.9, 26.2, 90); pr('F', 'radiator', -9.0, 26.42, 0, hit=False); pr('P', 'chair', -4.9, 27.4, 200); pr('P', 'ammobox', -5.6, 27.1, 60); pr('P', 'jerrycan', -9.3, 27.3, 40); pr('W', 'barrow', -11.4, 31.0, 65); pr('W', 'jerrycan', -13.2, 28.1, 10)
    for x0, x1, y, z in ((-8.4, -4.9, .22, 23.0), (3.6, 8.3, .16, 23.7)): cy('F', 'metalpaint', (x0, y, z), (x1, y, z), .07, 12, STEEL, .5); [bx('F', 'concrete', (x0 + (x1 - x0) * k, y / 2, z), (.16, y, .26), CONC, .01, .3) for k in (.2, .8)]
    for x in (-12.6, 1.0, 12.9): cy('F', 'metalpaint', (x, 1.1, 20.35), (x, 2.5, 20.35), .02, 6, STEEL, .2)
    for a, b_ in ((-12.6, 1.0), (1.0, 12.9)):      # 晾在桿子上的電線，往下垂一點
        q = [(a + (b_ - a) * k / 12, 2.45 - .5 * (1 - (k / 6 - 1) ** 2), 20.35) for k in range(13)]; [cy('F', 'metalpaint', u, v, .008, 5, DARK, .1) for u, v in zip(q, q[1:])]

    # 天線架
    for a in (0, 1): cy('B', 'metalpaint', (7.4 + a * .5, 3.0, 30.2), (7.4 + a * .5, 5.6, 30.2), .025, 6, STEEL, .3)
    for i in range(5): cy('B', 'metalpaint', (7.0, 3.6 + i * .42, 30.2), (8.3, 3.6 + i * .42, 30.2), .014, 5, STEEL, .3)
roof(1); roof(-1)

# ───────────── 兩條空橋：半身牆加幾處掩體，中間有一段壞掉的燈
for n, s in (('E', 1), ('V', -1)):
    a, b = (14.0, 17.4) if s > 0 else (-17.4, -14.0); A.room(n, a, b, -26.0, 26.0, LOW, 'outdoor', 'floor_conc', up=UP, H=9, y=0, ceil=False); o = b if s > 0 else a; i = a if s > 0 else b
    for z0, z1 in ((-26.0, 26.0),): parapet(n, min(o, o - s * .28), max(o, o - s * .28), z0, z1)
    parapet(n, min(i, i + s * .22), max(i, i + s * .22), -22.2, 22.2, 1.0)
    for z in (-26.0, 26.0): parapet(n, a + .3, b - .3, *((z - .28, z) if z > 0 else (z, z + .28)))
    for z, w in ((-15.4 * s, 1.35), (-7.2 * s, 1.35), (.6 * s, 1.5), (7.8 * s, 1.35), (15.4 * s, 1.35)):
        side = 1 if round(z * s) % 2 else -1; x = (a + b) / 2 + side * .62; box(n, 'metalpaint', (x, .95, z), (w, 1.9, .5), (.24, .26, .25, .65), .02, .9, 'metal'); box(n, 'metalpaint', (x, 1.94, z), (w + .08, .06, .58), DARK, .01, .4)
    for z in range(-24, 25, 8): B.cyl(n, 'metalpaint', (o - s * .14, 1.05, z), (o - s * .14, 3.0, z), .035, 8, IRON, .3); B.cyl(n, 'metalpaint', (o - s * .14, 3.0, z), (o - s * .8, 3.08, z), .028, 8, IRON, .3)
    for z in (-16, 16): box(n, 'emi_lamp', (o - s * .82, 3.04, z), (.30, .06, .16), (1, 1, 1, 1), .006, .3); lamp('area', (o - s * .82, 2.98, z), 18, (1, .74, .42), yaw=0, size=[.28, .14])
    for z in (-20.05, 20.05): box(n, 'metal', ((a + b) / 2, .006, z), (3.0, .012, .30), IRON, .002, .5)

# ───────────── 地面碎料與積水
for N in 'SN': D.scatter(N + 'F', .5, 5, 4, []); D.scatter(N + 'B', .5, 3, 2, []); D.scatter(N + 'W', .5, 1, 1, []); D.scatter(N + 'P', .3, 0, 1, [])
for n in 'EV': D.scatter(n, .4, 2, 3, [])
D.scatter('Y', .25, 6, 4, [])

sun = dict(dir=[.74, -.62, .16], color=[.60, .76, 1.0], strength=5.0, angle=.6); sky = dict(color=[.42, .60, 1.0], strength=.11, dome=dict(far='l4_far', tree=(.006, .008, .011), sky=(.026, .038, .058), el=(-13, 20)))
EMI = dict(emi_win=dict(base=[11, 6.0, 2.3]), emi_lamp=dict(base=[80, 56, 30]), emi_red=dict(base=[90, 5, 2]))
D.export('s1', dict(name='月下屋頂', open=True, sun=sun, sky=sky, lamps=lamps, emi=EMI, albedo={k: (.08, .08, .08) for k in EMI}, fog=dict(col=(.018, .028, .046), k=.006, near=6), sight=80, probe=dict(step=1.2, ys=(.4, 1.5, 2.6, 3.8, 6.4))),
         size=2048 if FINAL else 1024, dens=40 if FINAL else 20)
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props', len(lamps), 'lamps', len(B.col), 'cols')
