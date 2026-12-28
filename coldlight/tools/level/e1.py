# -*- coding: utf-8 -*-
"""彩蛋小地圖「地下月台」：大廳（4.1 m）→ 樓梯 → 通道（1.1 m）→ 月台（1.1 m），旁邊是軌道（0 m）。只用內建的牆、樓梯、材質和燈，沒有外部道具。
守點用的入口：月台西端的維修室（A1）和軌道東端的隧道（A2），平常被捲門 west、防水閘門 flood 關著。
執行：blender -b --factory-startup -P tools/level/e1.py（後面加 -- final 出 2048 正式版）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time
from mathutils import Matrix, Vector
from lib import Builder; from arch import Arch; from dress import Dress

t0 = time.time(); FINAL = 'final' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(21); A = Arch(B); D = Dress(A); lamps = []
T = lambda x, y, z: Matrix.Translation((x, y, z))
RX = lambda a: Matrix.Rotation(math.radians(a), 4, 'X')
PY, LY = 1.1, 4.1                       # 月台與通道的地板、大廳的地板（軌道是 0）
TEAL, SAND, GREY = (.110, .160, .165), (.150, .150, .135), (.125, .130, .128)
UP = (.270, .295, .290)
DARK, STEEL, IRON = (.07, .075, .08, .5), (.30, .32, .33, .45), (.14, .15, .15, .7)
CONC, ORANGE, YELLOW = (.34, .335, .31, .45), (.50, .19, .05, .5), (.58, .43, .06, .55)


def box(cell, mat, c, size, col=IRON, ch=.008, lm=.6, hit=None):
    """中心點＋尺寸的方塊；hit 給表面名稱就順便加碰撞。"""
    B.box(cell, mat, size, T(*c), ch, col, lm)
    if hit: B.collide(c, [v / 2 for v in size], hit)


def lamp(kind, p, power, col, **k): lamps.append(dict(type=kind, p=list(p), power=power, color=list(col), **k))


def tube(cell, x, y, z, yaw=0, on=True, power=30, col=(.82, .95, 1.0)):
    """日光燈：on=False 是壞掉的。"""
    M = T(x, y, z) @ Matrix.Rotation(math.radians(yaw), 4, 'Y')
    B.box(cell, 'metalpaint', (1.44, .06, .20), M, .006, (.45, .46, .44, .5), .5)
    for d in (-.05, .05): B.cyl(cell, 'tube_on' if on else 'tube', M @ Vector((-.67, -.055, d)), M @ Vector((.67, -.055, d)), .014, 8, (1, 1, 1, 1), .2)
    if on: lamp('area', (x, y - .10, z), power, col, yaw=yaw, size=[1.34, .12])


def poster(cell, x, y, z, w, h):
    """亮著的燈箱海報（面朝 +Z）：橘色圓形、地平線和幾條色帶，沒有文字。"""
    box(cell, 'emi_ad', (x, y, z), (w, h, .012), (1, 1, 1, 1), .001, .4); r = h * .27
    B.cyl(cell, 'emi_ad2', (x + w * .14, y + h * .08, z + .004), (x + w * .14, y + h * .08, z + .010), r, 28, (1, 1, 1, 1), .3, True)
    for k, (dy, t) in enumerate(((-.16, .05), (-.26, .07), (-.40, .20))): box(cell, 'metalpaint', (x, y + h * dy, z + .010), (w, h * t, .012), ((.05, .12, .14, .1), (.04, .09, .11, .1), (.03, .055, .07, .1))[k], .001, .3)
    box(cell, 'metalpaint', (x - w * .30, y + h * .20, z + .008), (w * .22, h * .05, .008), (.05, .10, .12, .1), .001, .3); box(cell, 'metalpaint', (x - w * .34, y + h * .10, z + .008), (w * .14, h * .035, .008), (.05, .10, .12, .1), .001, .3)


# ───────────── 房間
A.room('L', -7, 7, 10, 20, SAND, 'hall', 'floor_tile', up=UP, H=3.2, wall='walltile', y=LY)
A.room('S', -2.2, 2.2, 3, 10, TEAL, 'hall', 'floor_tile', up=UP, H=6.2, wall='walltile', y=PY)
A.room('C', -2.2, 10.5, 0, 3, TEAL, 'corridor', 'floor_tile', up=UP, H=2.8, wall='walltile', y=PY)
A.room('P', -14, 12, -6, -.4, SAND, 'hall', 'floor_tile', up=UP, H=4.2, wall='walltile', y=PY)
A.room('T', -14, 12, -10, -6, GREY, 'hall', 'floor_conc', up=(.17, .18, .175), H=5.3)
A.room('A1', -18.2, -14.4, -2.9, -.4, GREY, 'corridor', 'floor_conc', up=(.17, .18, .175), H=2.8, y=PY)
A.room('A2', 12.4, 17.0, -10, -7.9, GREY, 'corridor', 'floor_conc', up=(.17, .18, .175), H=3.0)

for q in ((-7, 4.6, 12.0, 1.3, 1.4), (7, 6.6, 18.5, 1.2, 1.1), (-2.2, 1.5, 5.0, 1.1, 1.3), (5.2, 1.4, 0, 1.3, 1.5), (-14, 1.6, -1.2, 1.3, 1.4),
          (3.2, 1.3, -.4, 1.2, 1.2), (-5.0, 4.9, -.4, 1.4, 1.0), (3.0, 1.0, -10, 2.0, 1.5), (9.0, 3.4, -10, 1.8, 1.3), (12, 1.5, -4.4, 1.2, 1.2)): A.blob(*q)

# ───────────── 牆
W = A.wall
win = lambda u: dict(kind='window', u=u, w=2.0, h=1.2, sill=1.65, rows=2)
W('x', 20.2, -7, 7, 'L', None, [win(-4.6), win(4.6)], th=.4, H=3.2, y0=LY)
W('z', -7.2, 10, 20, None, 'L', th=.4, H=3.2, y0=LY); W('z', 7.2, 10, 20, 'L', None, th=.4, H=3.2, y0=LY)
W('x', 9.9, -7, -2.2, None, 'L', H=3.2, y0=LY); W('x', 9.9, 2.2, 7, None, 'L', H=3.2, y0=LY)
W('z', -2.3, 3, 10, None, 'S', H=6.2, y0=PY); W('z', 2.3, 3, 10, 'S', None, H=6.2, y0=PY)
W('x', 3, -2.2, 2.2, None, 'S', H=3.4, y0=PY + 2.8, th=.12)
W('z', -2.3, -.2, 3, None, 'C', H=2.8, y0=PY); W('z', 10.6, -.2, 3.2, 'C', None, H=2.8, y0=PY); W('x', 3.1, 2.2, 10.7, 'C', None, H=2.8, y0=PY)
W('x', -.2, -14.2, 12.2, 'P', 'C', [dict(kind='hole', u=8.7, w=2.6, h=2.5)], th=.4, H=4.2, y0=PY)
W('z', -14.2, -6, -.4, 'A1', 'P', [dict(kind='hole', u=-1.6, w=1.7, h=2.3)], th=.4, H=4.2, y0=PY); W('z', 12.2, -6, -.4, 'P', None, th=.4, H=4.2, y0=PY)
W('x', -10.2, -14.2, 12.2, None, 'T', th=.4, H=5.3, base=.3); W('z', -14.2, -10, -6, None, 'T', th=.4, H=5.3, base=.3); W('z', 12.2, -10, -6, 'T', 'A2', [dict(kind='hole', u=-8.95, w=1.9, h=2.5)], th=.4, H=5.3, base=.3)
W('x', -3.0, -18.4, -14.4, None, 'A1', H=2.8, y0=PY); W('x', -.3, -18.4, -14.4, 'A1', None, H=2.8, y0=PY); W('z', -18.3, -3.1, -.2, None, 'A1', H=2.8, y0=PY)
W('x', -10.1, 12.4, 17.2, None, 'A2', H=3.0, base=.3); W('x', -7.8, 12.4, 17.2, 'A2', None, H=3.0, base=.3); W('z', 17.1, -10.2, -7.7, 'A2', None, H=3.0, base=.3)
W('x', -6, -14, 12, 'T', None, H=PY, th=.12, base=.35)          # 月台側面
A.portal('S', 'L', 'x', 10, 0, 4.4, 3.2, LY); A.portal('C', 'S', 'x', 3, 0, 4.4, 2.6, PY); A.portal('T', 'P', 'x', -6, -1, 26, 4.2, PY)

# ───────────── 樓梯與欄杆
A.stairs('S', 'z', -2.2, 2.2, 4.6, 10, PY, LY, col=CONC)
for s in (-1, 1): A.rail('S', [(s * 2.1, PY + .02, 4.6), (s * 2.1, LY, 9.95)], h=.95, low=.3, col=STEEL)
A.stairs('T', 'z', 10.2, 12, -7.9, -6, 0, PY, col=CONC)
A.rail('T', [(10.14, .02, -7.9), (10.14, PY, -6.05)], low=.3, col=YELLOW)

# ───────────── 大廳：鐵捲門、驗票口、票亭、售票機、柱子
A.gate('entry', 'L', 'x', 19.93, 0, 3.2, 2.5, LY); box('L', 'metalpaint', (0, LY + 2.62, 19.88), (3.5, .28, .24), DARK)
for i in range(6):
    x = -3.5 + i * 1.4; box('L', 'metal', (x, LY + .50, 13), (.28, 1.0, 1.5), (.24, .25, .26, .4), .02, .7, 'metal')
    box('L', 'emi_go' if i in (1, 2, 4) else 'emi_stop', (x, LY + .80, 13.756), (.12, .12, .012), (1, 1, 1, 1), .001, .3)
for s in (-1, 1): A.rail('L', [(s * 3.7, LY, 13), (s * 6.95, LY, 13)], h=1.0, col=STEEL)
box('L', 'metalpaint', (5.7, LY + .55, 16), (2.6, 1.1, 2.4), (.16, .24, .25, .6), .015, .8, 'metal')
box('L', 'metalpaint', (5.7, LY + 2.35, 16), (2.8, .30, 2.6), (.16, .24, .25, .6), .015, .8)
box('L', 'emi_booth', (5.72, LY + 1.65, 16), (2.4, 1.10, 2.2), (1, 1, 1, 1), .002, .3, 'glass')
for x in (4.44, 5.7, 6.94):
    for z in (14.84, 17.16): box('L', 'metalpaint', (x, LY + 1.65, z), (.09, 1.12, .09), STEEL, .006, .4)
for z in (15.6, 16.4): box('L', 'metalpaint', (4.505, LY + 1.65, z), (.03, 1.10, .05), STEEL, .003, .3)
box('L', 'metalpaint', (4.505, LY + 1.32, 16), (.03, .05, 2.2), STEEL, .003, .3)
lamp('area', (4.3, LY + 1.65, 16), 9, (1, .80, .52), yaw=0, dir=[-1, -.1, 0], size=[1.9, .9])
for z in (15.0, 16.1, 17.2):
    box('L', 'metalpaint', (-6.68, LY + .95, z), (.60, 1.9, .92), ORANGE, .02, .8, 'metal'); box('L', 'emi_screen' if z != 16.1 else 'metal', (-6.374, LY + 1.35, z), (.012, .36, .50), (1, 1, 1, 1) if z != 16.1 else DARK, .001, .4)
    box('L', 'metal', (-6.37, LY + .75, z), (.02, .16, .40), DARK, .002, .3)
for s in (-1, 1): box('L', 'concrete', (s * 3.4, LY + 1.6, 16.8 if s < 0 else 11.4), (.60, 3.2, .60), CONC, .03, .9, 'concrete')
tube('L', 0, LY + 3.14, 14.6, 0, True, 20); tube('L', -4.6, LY + 3.14, 11.8, 0, False); tube('L', 4.6, LY + 3.14, 18.4, 0, False)
A.exit_sign('L', 'x', 20.0, 0, LY + 2.95, -1)
box('S', 'metalpaint', (0, LY + 2.72, 9.7), (3.4, .46, .12), DARK, .01, .6); box('S', 'emi_sign', (0, LY + 2.72, 9.764), (3.2, .30, .012), (1, 1, 1, 1), .001, .4)
for k in (-1, 0, 1):    # 指向下方的箭頭（樓梯口）
    for s in (-1, 1): B.box('S', 'metalpaint', (.20, .045, .012), T(k * .9 + s * .062, LY + 2.71, 9.775) @ Matrix.Rotation(math.radians(45 * s), 4, 'Z'), .001, DARK, .3)

# ───────────── 樓梯間與通道
box('C', 'concrete', (0, PY + 2.77, 3), (4.4, .34, .5), CONC, .02, .8)
tube('S', 0, PY + 3.0, 3.10, 0, False)
lamp('area', (0, LY + 3.0, 6.6), 8, (.82, .95, 1), yaw=90, size=[1.34, .12]); B.box('S', 'metalpaint', (.20, .06, 1.44), T(0, LY + 3.14, 6.6), .006, (.45, .46, .44, .5), .5)
for d in (-.05, .05): B.cyl('S', 'tube_on', (d, LY + 3.085, 5.93), (d, LY + 3.085, 7.27), .014, 8, (1, 1, 1, 1), .2)
tube('C', .6, PY + 2.74, 1.5, 0, True, 7); tube('C', 4.6, PY + 2.74, 1.5, 0, False); tube('C', 8.7, PY + 2.74, 1.5, 0, True, 11)
for x0, x1 in ((-2.2, 7.3),): box('C', 'metalpaint', ((x0 + x1) / 2, PY + 1.62, .008), (x1 - x0, .20, .016), ORANGE, .002, .7)
box('C', 'metalpaint', (6.35, PY + 1.62, 2.992), (8.3, .20, .016), ORANGE, .002, .7)
for x, on in ((-.4, 1), (3.0, 0), (5.9, 1)):
    box('C', 'metalpaint', (x, PY + 1.62, .045), (1.7, 1.15, .07), DARK, .01, .6); box('C', 'emi_ad' if on else 'metal', (x, PY + 1.62, .078 if on else .084), (1.54, .99, .012), (1, 1, 1, 1) if on else DARK, .001, .5)
    if on: poster('C', x, PY + 1.62, .086, 1.54, .99); lamp('area', (x, PY + 1.62, .16), 3.5, (.70, .88, 1), yaw=0, dir=[0, 0, 1], size=[1.5, .95])
for z, y in ((2.86, 2.60), (2.74, 2.68)): B.cyl('C', 'metalpaint', (-2.2, PY + y, z), (10.5, PY + y, z), .045, 10, IRON, .5)
D.pile('C', 4.7, .72, .95, .62, 60)
box('C', 'metalpaint', (8.7, PY + 2.56, .02), (2.84, .12, .10), STEEL)
for x in (7.34, 10.06): box('C', 'metalpaint', (x, PY + 1.25, .02), (.12, 2.5, .10), STEEL)

for x in (7.415, 9.985): box('C', 'metalpaint', (x, PY + 1.25, -.2), (.03, 2.5, .42), STEEL, .003, .5)
box('C', 'metalpaint', (8.7, PY + 2.485, -.2), (2.6, .03, .42), STEEL, .003, .5)
A.gate('shut', 'C', 'x', -.2, 8.7, 2.54, 2.46, PY, col=(.30, .31, .28, .6))
box('C|shut', 'metalpaint', (8.7, PY + 1.24, -.2), (2.54, 2.44, .012), (.10, .11, .10, .6), .001, .6)      # 葉片之間有縫，中間襯一片鋼板才不會透光
box('C', 'metalpaint', (10.43, PY + 1.35, 1.5), (.14, .56, .40), YELLOW, .01, .9); box('C', 'emi_go', (10.354, PY + 1.48, 1.5), (.012, .07, .07), (1, 1, 1, 1), .001, .4); box('C', 'metal', (10.345, PY + 1.27, 1.5), (.03, .16, .06), DARK, .006, .4)

# ───────────── 月台
PX = (-11, -6.4, -1.8, 2.8, 7.4)
for x in PX:
    box('P', 'concrete', (x, PY + 2.1, -3.4), (.62, 4.2, .62), CONC, .03, .9, 'concrete'); box('P', 'metalpaint', (x, PY + 1.62, -3.4), (.65, .20, .65), ORANGE, .004, .5)
    box('P', 'concrete', (x, PY + 4.05, -3.2), (.42, .30, 5.6), CONC, .02, .6)
box('P', 'concrete', (-1, PY - .056, -5.90), (26, .13, .36), (.40, .39, .36, .5), .015, .8)
box('P', 'metalpaint', (-1, PY + .005, -5.42), (25.9, .014, .34), YELLOW, .002, .7)
for x0, x1 in ((-14, 7.34), (10.06, 12)): box('P', 'metalpaint', ((x0 + x1) / 2, PY + 1.62, -.408), (x1 - x0, .20, .016), ORANGE, .002, .7)
box('P', 'metalpaint', (8.7, PY + 2.56, -.42), (2.84, .12, .10), STEEL)
for x in (7.34, 10.06): box('P', 'metalpaint', (x, PY + 1.25, -.42), (.12, 2.5, .10), STEEL)
for x, on, pw in ((9.6, 1, 17), (5.1, 0, 0), (.5, 0, 0), (-4.1, 0, 0), (-7.6, 1, 13), (-12.6, 0, 0)): tube('P', x, PY + 4.12, -2.1, 0, bool(on), pw)
for x in (.5, -8.7): box('P', 'metalpaint', (x, PY + 3.0, -4.3), (2.6, .44, .14), DARK, .01, .6); [box('P', 'emi_sign', (x, PY + 3.0, -4.3 + s * .074), (2.44, .28, .012), (1, 1, 1, 1), .001, .4) for s in (-1, 1)]; [B.cyl('P', 'metalpaint', (x + s * 1.1, PY + 3.2, -4.3), (x + s * 1.1, PY + 4.2, -4.3), .016, 6, IRON, .3) for s in (-1, 1)]


def bench(x, z):
    for i in range(4): box('P', 'woodpaint', (x, PY + .46, z - .18 + i * .12), (1.9, .04, .10), (.26, .17, .10, .6), .006, .5)
    for s in (-1, 1): box('P', 'metal', (x + s * .75, PY + .22, z), (.06, .44, .44), DARK, .006, .4)
    B.collide((x, PY + .24, z), (.95, .24, .24), 'wood')


def crate(x, z, w=1.1, h=.95, d=.85, yaw=0, col=(.20, .24, .19, .6)):
    """工程器材箱：低掩體。"""
    M = T(x, PY + h / 2, z) @ Matrix.Rotation(math.radians(yaw), 4, 'Y'); B.box('P', 'metalpaint', (w, h, d), M, .015, col, .8)
    for s in (-1, 1): B.box('P', 'metal', (.05, h + .02, d + .03), M @ T(s * w * .33, 0, 0), .004, DARK, .4)
    q = M.to_quaternion(); B.collide((x, PY + h / 2, z), (w / 2, h / 2, d / 2), 'metal', None, (q.x, q.y, q.z, q.w))


for x in (4.6, -4.2, -9.6): bench(x, -.80)
crate(4.9, -4.5, yaw=8); crate(-.1, -2.3, yaw=-14, col=(.34, .16, .07, .6)); crate(-4.3, -4.7, yaw=4); crate(-8.9, -2.6, yaw=20)
for x, m in ((.2, 'emi_vend'), (1.35, 'metal')):   # 自動販賣機，一台還亮著
    box('P', 'metalpaint', (x, PY + .95, -.80), (1.0, 1.9, .74), (.12, .26, .30, .5), .02, .8, 'metal'); box('P', m, (x - .10, PY + 1.18, -1.176), (.66, 1.16, .012), (1, 1, 1, 1) if m != 'metal' else DARK, .001, .5)
for k in range(4):
    box('P', 'metal', (.10, PY + .70 + k * .29, -1.186), (.66, .03, .02), DARK, .002, .3)
    for i in range(6): box('P', 'metalpaint', (-.17 + i * .108, PY + .80 + k * .29, -1.186), (.055, .16, .012), ((.50, .10, .06, .1), (.10, .30, .14, .1), (.55, .40, .08, .1), (.08, .16, .40, .1))[(i // 2 + k) % 4], .002, .3)
lamp('area', (.1, PY + 1.2, -1.26), 5, (.70, .95, 1), yaw=0, dir=[0, 0, -1], size=[.7, 1.1])
# 月台盡頭的求救電話
box('P', 'metalpaint', (-13.88, PY + 1.35, -3.2), (.22, .80, .60), (.45, .07, .05, .4), .015, .9); box('P', 'emi_stop', (-13.764, PY + 1.60, -3.2), (.012, .08, .36), (1, 1, 1, 1), .001, .4); box('P', 'metal', (-13.76, PY + 1.28, -3.32), (.05, .30, .08), DARK, .01, .4)
lamp('point', (-13.5, PY + 1.75, -3.2), 7, (1, .16, .09), r=.08)
box('P', 'metalpaint', (11.96, PY + 1.1, -2.2), (.08, 2.2, 1.1), (.20, .24, .24, .6), .01, .8); box('P', 'metal', (11.90, PY + 1.05, -2.6), (.05, .05, .16), DARK, .006, .3)

# ───────────── 軌道：枕木、鋼軌、停著的列車、對面燈箱、防水閘門
for i in range(42): B.box('T', 'concrete', (.24, .12, 2.3), T(-13.7 + i * .62, .03, -8.1), .012, (.25, .24, .22, .6), .35)
for z in (-8.82, -7.38): box('T', 'metal', (-1, .16, z), (25.9, .14, .07), (.22, .19, .16, .6), .008, .5)
X0, X1 = -13.9, -4.2; XC, XL = (X0 + X1) / 2, X1 - X0; BODY, BAND = (.36, .38, .39, .45), (.09, .23, .25, .5)
B.collide((XC, 2.05, -8.1), (XL / 2, 2.0, 1.36), 'metal')
box('T', 'metal', (XC, .56, -8.1), (XL - .3, .64, 2.3), DARK, .02, .4); box('T', 'metalpaint', (XC, 1.42, -8.1), (XL, 1.10, 2.72), BODY, .03, .8); box('T', 'metalpaint', (XC, 3.50, -8.1), (XL, .72, 2.72), BODY, .05, .7); box('T', 'metalpaint', (XC, 3.94, -8.1), (XL - .3, .20, 2.2), IRON, .05, .5)
box('T', 'emi_win', (XC, 2.55, -8.1), (XL - .10, 1.20, 2.60), (1, 1, 1, 1), .004, .3)
for i in range(9):   # 窗柱和車門
    x = X0 + .15 + i * (XL - .3) / 8; box('T', 'metalpaint', (x, 2.55, -8.1), (.30, 1.20, 2.72), BODY, .01, .5)
for i in (1, 4, 7):
    x = X0 + .15 + (i - .5) * (XL - .3) / 8; box('T', 'metalpaint', (x, 2.05, -6.735), (1.0, 2.2, .05), (.26, .28, .29, .5), .008, .7)
    for s in (-1, 1): box('T', 'emi_win', (x + s * .24, 2.50, -6.705), (.30, .72, .014), (1, 1, 1, 1), .002, .3)
    box('T', 'metal', (x, 2.05, -6.706), (.02, 2.16, .012), DARK, .001, .3)
for s in (-1, 1): box('T', 'metalpaint', (XC, 1.30, -8.1 + s * 1.364), (XL - .1, .22, .014), BAND, .002, .5)
box('T', 'metalpaint', (X1 + .02, 2.55, -8.1), (.06, 1.24, .20), BODY, .01, .4)
for z in (-8.78, -7.42): box('T', 'metal', (X1 + .012, 2.62, z), (.03, .92, 1.02), (.025, .03, .035, .15), .006, .5)      # 車頭擋風玻璃
box('T', 'emi_sign', (X1 + .012, 3.44, -8.1), (.03, .24, 1.10), (1, 1, 1, 1), .003, .3); box('T', 'metalpaint', (X1 + .012, 1.86, -8.1), (.03, .16, 2.60), ORANGE, .003, .5); box('T', 'metal', (X1 + .10, .72, -8.1), (.24, .26, .50), DARK, .02, .4)
for z in (-9.0, -7.2): box('T', 'emi_head', (X1 + .03, 1.42, z), (.05, .16, .30), (1, 1, 1, 1), .006, .3)
lamp('spot', (X1 + .15, 1.42, -7.2), 260, (1, .93, .78), dir=[1, -.03, .10], angle=64, r=.08); lamp('spot', (X1 + .15, 1.42, -9.0), 200, (1, .93, .78), dir=[1, -.03, -.02], angle=60, r=.08)
lamp('area', (XC, 2.55, -6.62), 20, (1, .78, .48), yaw=0, dir=[0, -.15, 1], size=[XL - .6, .9])
for x, on in ((-1.2, 1), (3.0, 0), (7.2, 1)):
    box('T', 'metalpaint', (x, 2.75, -9.95), (3.0, 1.7, .10), DARK, .01, .5); box('T', 'emi_ad' if on else 'metal', (x, 2.75, -9.894), (2.8, 1.5, .012), (1, 1, 1, 1) if on else DARK, .001, .5)
    if on: poster('T', x, 2.75, -9.886, 2.8, 1.5); lamp('area', (x, 2.75, -9.80), 9, (.70, .88, 1), yaw=0, dir=[0, 0, 1], size=[2.7, 1.4])
for y, rr in ((.75, .05), (.95, .035), (4.5, .07)): B.cyl('T', 'metalpaint', (-14, y, -9.88), (12, y, -9.88), rr, 10, IRON, .4)
# 防水閘門：打開時往上收進牆裡
A.gate('flood', 'T', 'z', 12.10, -8.95, 1.96, 2.54, 0, 'slab', (.40, .30, .07, .6))      # 比洞口大一點，邊緣埋進牆裡才不會透光
box('T', 'metalpaint', (11.96, 2.62, -8.95), (.12, .24, 2.30), (.20, .22, .20, .7), .01, .7)
for z in (-10.0, -7.9): box('T', 'metalpaint', (11.96, 1.25, z), (.12, 2.5, .20), (.20, .22, .20, .7), .01, .7)
box('A2', 'metalpaint', (14.8, 2.92, -8.95), (1.44, .06, .20), (.45, .46, .44, .5), .006, .4)
lamp('area', (14.8, 2.84, -8.95), 6, (1, .55, .22), yaw=0, size=[1.34, .12])
for d in (-.05, .05): B.cyl('A2', 'emi_amber', (14.13, 2.865, -8.95 + d), (15.47, 2.865, -8.95 + d), .014, 8, (1, 1, 1, 1), .2)
for y, z in ((.8, -9.92), (1.1, -9.92), (2.3, -8.0)): B.cyl('A2', 'metalpaint', (12.4, y, z), (17.0, y, z), .05, 10, IRON, .4)
# 月台西端的維修室：捲門後面，亮著紅色警示燈
A.gate('west', 'P', 'z', -14.10, -1.6, 1.76, 2.34, PY, col=(.30, .31, .28, .6))
box('P|west', 'metalpaint', (-14.12, PY + 1.17, -1.6), (.012, 2.34, 1.76), (.10, .11, .10, .6), .001, .6)
box('P', 'metalpaint', (-13.96, PY + 2.36, -1.6), (.10, .14, 2.0), STEEL)
for z in (-2.53, -.67): box('P', 'metalpaint', (-13.96, PY + 1.15, z), (.10, 2.3, .16), STEEL)
box('A1', 'metalpaint', (-18.02, PY + 1.0, -2.3), (.34, 2.0, .9), (.20, .24, .24, .6), .02, .8, 'metal'); box('A1', 'emi_stop', (-17.844, PY + 1.55, -2.3), (.012, .07, .5), (1, 1, 1, 1), .001, .3)
box('A1', 'emi_stop', (-16.4, PY + 2.60, -.45), (.40, .12, .05), (1, 1, 1, 1), .002, .3); lamp('point', (-16.4, PY + 2.45, -.75), 14, (1, .20, .10), r=.10)
for y in (2.35, 2.55): B.cyl('A1', 'metalpaint', (-18.2, PY + y, -2.75), (-14.4, PY + y, -2.75), .045, 10, IRON, .4)
D.pile('T', 7.6, -9.2, .75, .5, 40)

# ───────────── 地板與碎料（每間都要）
D.scatter('L', .7, 8, 1, [(-5.7, 13.6, 1)]); D.scatter('S', .4, 3, 1, []); D.scatter('C', .8, 6, 2, []); D.scatter('P', .6, 12, 2, []); D.scatter('T', 1.3, 4, 3, []); D.scatter('A1', .8, 2, 1, []); D.scatter('A2', .9, 2, 1, [])

sun = dict(dir=[.22, -.50, -.84], color=[1.0, .82, .60], strength=20.0, angle=.6); sky = dict(color=[.71, .84, 1.0], strength=1.10)
EMI = dict(emi_go=dict(base=[.03, .50, .11]), emi_stop=dict(base=[.70, .03, .015]), emi_amber=dict(base=[.60, .26, .07]), emi_booth=dict(base=[.070, .044, .020]), emi_screen=dict(base=[.025, .08, .095]), emi_sign=dict(base=[.08, .12, .125]),
           emi_ad=dict(base=[.030, .055, .068]), emi_ad2=dict(base=[.15, .040, .008]), emi_vend=dict(base=[.045, .090, .10]), emi_win=dict(base=[.085, .050, .020]), emi_head=dict(base=[14, 12.4, 9.4]))
D.export('e1', dict(name='地下月台', sun=sun, sky=sky, lamps=lamps, emi=EMI, albedo={k: (.08, .08, .08) for k in EMI}, probe=dict(step=.8, ys=(.4, 1.4, 2.3, 3.4, 4.5, 5.4, 6.8))),
         size=2048 if FINAL else 1024, dens=64 if FINAL else 32)
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props', len(lamps), 'lamps')
