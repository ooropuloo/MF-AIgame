# -*- coding: utf-8 -*-
"""第六章「無聲里」：村門外 → 大街 → 練武場 → 機關屋（紅色圓樓裡）→ 後巷 → 鐘臺。黃昏的木造小鎮，原創；三層地面：0、2.4、4.8 公尺。
標竿圖 compare/l6/c_dusk/village.png。建築的積木在 l6kit.py，人頭山在 l6_heads.py。
執行：blender -b --factory-startup -P tools/level/l6.py（後面加 -- final 出 2048 正式版）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time
from mathutils import Matrix, Vector
from lib import Builder, cuts; from make_tex_l6_atlas import ATLAS as AT; from arch import Arch; from dress import Dress
import l6kit as K; from l6kit import *

t0 = time.time(); FINAL = 'final' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(66); A = Arch(B); D = Dress(A); K.use(B); r = B.rng
Y1, Y2 = 2.4, 4.8                        # 中層、上層的地面
CX0 = 14.0                               # 大街的中線，正對紅樓的大門
REDW = (.5, .5, .5, .3)


# ───────────── 小工具
def box(cell, mat, c, size, col=WOOD, ch=.01, lm=.5, hit=None, M=None, uvs=.45):
    m = T(*c) @ (M or Matrix.Identity(4)); B.box(cell, mat, size, m, ch, col, lm, uvs=uvs)
    if hit: q = m.to_quaternion(); B.collide(c, [v / 2 for v in size], hit, None, (q.x, q.y, q.z, q.w) if M else None)


def terrace(cell, axis, at, sg, u0, u1, y0, y1):
    """上層地面的擋土牆：暖色的砂岩塊，頂上壓一排石條。"""
    F = Fr(cell, (u0 + u1) / 2, 0, at, 0 if sg > 0 else 180) if axis == 'x' else Fr(cell, at, 0, (u0 + u1) / 2, 90 * sg); w = u1 - u0
    F.sheet('s_l6_stone', -w / 2, w / 2, y0, y1, 0, STONE, 1.9, .6); F.hit((0, (y0 + y1) / 2, -.2), (w, y1 - y0, .4), 'concrete'); F.box('s_l6_stone', (0, y1 - .05, -.12), (w, .12, .42), STONE, .03, .3)


def lantern(cell, x, y, z, power=115, post=True, group='on'):
    """白紙燈籠：八角柱，上下木圈；掛在木樁的橫臂下。"""
    if post: B.cyl(cell, 's_l6_plank', (x, y, z + .34), (x, y + 2.5, z + .34), .055, 8, DARK, .3); box(cell, 's_l6_plank', (x, y + 2.42, z + .1), (.07, .08, .7), DARK, .006, .2); B.collide((x, y + 1.2, z + .34), (.07, 1.2, .07), 'wood')
    h = y + (1.78 if post else 0); B.cyl(cell, 'emi_paper', (x, h, z), (x, h + .46, z), .17, 8, (1, 1, 1, 1), .25); [B.cyl(cell, 's_l6_plank', (x, h + e, z), (x, h + e + .05, z), .14, 8, DARK, .15, True) for e in (-.04, .45)]; B.cyl(cell, 's_l6_plank', (x, h + .5, z), (x, h + .62, z), .012, 5, DARK, .05); lamp('point', (x, h + .2, z), power, WARM, r=.16, group=group)


# ───────────── 房間
def yard(n, x0, x1, z0, z1, y, fl='floor_l6_sand'): A.room(n, x0, x1, z0, z1, (.12, .12, .12), 'outdoor', fl, up=(.2, .2, .2), H=9, y=y, ceil=False)
yard('B', 6, 22, 58, 72, 0); yard('C', 3, 25, 28, 58, 0); yard('Y', 4, 24, 8, 28, 0)
A.room('K1', 8, 20, -6, 7.8, (.10, .09, .08), 'ward', 'floor_l6_board', up=(.20, .18, .15), H=3.0, y=Y1); A.room('K2', -4, 7.8, -6, 7.8, (.10, .09, .08), 'ward', 'floor_l6_tatami', up=(.20, .18, .15), H=3.0, y=Y1); A.room('K3', -4, 20, -9.8, -6.2, (.10, .09, .08), 'corridor', 'floor_l6_board', up=(.20, .18, .15), H=2.6, y=Y1)
yard('U', -24, -4.2, -12, 7.8, Y1); yard('T', -20, 14, -32, -12.2, Y2)
A.portal('B', 'C', 'x', 58, CX0, 9.6, 9); A.portal('C', 'Y', 'x', 28, CX0, 19, 9); A.portal('U', 'T', 'x', -12.1, -14, 4, 9, Y2)
hole = lambda u, w, h: dict(kind='hole', u=u, w=w, h=h)

# ───────────── 村門：原木大牆、兩扇往外開的綠色大門
GZ = 58.0
palisade('B', -9, 8.4, GZ); palisade('B', 19.6, 37, GZ)
for s in (-1, 1):
    x = CX0 + s * 5.3; B.cyl('B', 's_l6_plank', (x, 0, GZ), (x, 9.3, GZ), .52, 14, (.55, .42, .30, .4), .4); ring('B', 's_l6_plank', x, GZ, [(.52, 9.3), (0, 10.0)], 14, WOOD, lm=.1); B.collide((x, 4.5, GZ), (.5, 4.5, .5), 'wood'); [B.cyl('B', 'metalpaint', (x, h, GZ), (x, h + .3, GZ), .56, 14, IRON, .15, True) for h in (1.2, 3.5, 5.8, 8.2)]; gateleaf('B', x - s * .1, GZ + .85, 4.9, 8.2, -90 + s * 12, 1)
for q in ((5.9, 6.05, 58, 72), (21.95, 22.1, 58, 72), (6, 22, 71.95, 72.1)): fence(*q)
for x, z in ((3.2, 61.5), (1.5, 66), (3.8, 70.4), (8, 75), (14, 76.5), (20.5, 75.5), (24.6, 70), (26, 65.5), (24.4, 61.2), (-3, 63), (31, 63)): tree('B', x, z, 0, r.uniform(7, 9.5), 2.9, 120, 8, r.uniform(.8, 1.1), False, .30)
for n, x, z, a in (('cask', 8.0, 60.6, 0), ('cask', 7.6, 61.7, 40), ('stump', 20.2, 68.6, 0), ('mossrock', 7.0, 69.6, 20)): D.prop('B', n, x, z, a)
F = Fr('B', 20.6, 0, 62.6, -90); crate(F, 0, 0, .95); crate(F, 1.05, .1, .8, yaw=12)

# ───────────── 大街：左手邊第一間是拉麵攤，街尾是紅樓
LX, RX = 6.0, 22.0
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


RED = (.34, .06, .03, .4)
R0 = Fr('C', LX, 0, 53.2, 90)      # 拉麵攤：吧檯朝街（b＋），寬 7.2、深 3.2
F = R0; W2, DP = 3.6, 3.0
for a in (-W2, W2): [F.box('s_l6_plank', (a, 1.5, b), (.20, 3.0, .20), DARK, .012, .3, 'wood') for b in (-DP, 0)]
F.sheet('s_l6_plank', -W2, W2, 0, 3.0, -DP + .05, (.62, .52, .40, .3), 1.8, .8); [F.box('s_l6_plank', (s * W2, 1.5, -DP / 2), (.07, 3.0, DP), WOOD, .01, .5, 'wood') for s in (-1, 1)]; roof(F.sub(0, 0, .2), 7.4, 3.5, 3.05, 1.25, TEAL, 1.0)
F.box('s_l6_plank', (0, .50, -.05), (7.0, 1.0, .12), (.60, .48, .36, .3), .01, .8, 'wood'); F.box('s_l6_plank', (0, 1.04, .06), (7.2, .08, .66), (.86, .68, .48, .2), .02, 1.)
curtain(F, -2.5, 3.5, 2.50, .42, 6, .80)
for i in range(5):      # 五張圓凳、碗筷
    a = -2.5 + i * 1.25; F.cyl('s_l6_plank', (a, .60, .98), (a, .67, .98), .22, 14, (.80, .56, .36, .3), .3, True); [F.cyl('s_l6_plank', (a + x * .17, 0, .98 + y * .17), (a + x * .11, .61, .98 + y * .11), .025, 5, DARK, .1) for x in (-1, 1) for y in (-1, 1)]; F.box('s_l6_plank', (a, .22, .98), (.30, .03, .03), DARK, .004, .05); F.hit((a, .33, .98), (.34, .66, .34))
    if i != 2: F.cyl('s_l6_clay', (a + .1, 1.08, .14), (a + .1, 1.17, .14), .125, 14, (1, .97, .9, .1), .3, True); F.cyl('woodpaint', (a + .1, 1.168, .14), (a + .1, 1.174, .14), .105, 14, (.52, .22, .05, .1), .2, True); [F.cyl('s_l6_plank', (a + .22, 1.185, .02 + k), (a, 1.185, .24 + k), .007, 4, PALE, .05) for k in (0, .03)]
for a in (-.55, .45): F.cyl('metalpaint', (a, .95, -1.35), (a, 1.52, -1.35), .36, 20, (.42, .43, .42, .5), .4, True); F.cyl('metalpaint', (a, 1.50, -1.35), (a, 1.55, -1.35), .39, 20, (.5, .5, .48, .3), .2, True)      # 兩口湯鍋
F.box('s_l6_clay', (-.05, .48, -1.35), (2.3, .95, .9), PALE, .03, .5, 'wood')
for h in (1.45, 2.0): F.box('s_l6_plank', (-.2, h, -DP + .28), (5.6, .05, .42), DARK, .008, .3); [F.cyl('s_l6_clay', (-2.7 + i * .36, h + .03, -DP + .28), (-2.7 + i * .36, h + .03 + .08 * (1 + (i * 7) % 3), -DP + .28), .13, 12, (.98, .94, .86, .1), .2, True) for i in range(15) if (i + int(h)) % 5]
for i in range(5): sign('C', 'cloth', f'm{i}', F.p(1.0 + i * .46, 2.42, -DP + .09), F.n(0, 0, 1), .24, .62)
lamp('area', F.p(0, 2.9, -1.3), 420, (1, .68, .38), dir=[0, -1, 0], size=[2.0, 5.6], group='on'); F.box('emi_paper', (0, 2.93, -1.3), (4.2, .05, .16), (1, 1, 1, 1), .004, .2); red('C', *F.p(3.22, 1.88, .78), 110, 1.6); F.cyl('s_l6_plank', (3.22, 2.30, .78), (3.22, 2.75, .78), .015, 5, DARK, .05); F.cyl('metalpaint', (3.75, 0, .25), (3.75, 3.0, .25), .08, 10, (.34, .35, .34, .5), .2)
F.cyl('metalpaint', (-2.2, 3.4, -2.2), (-2.2, 5.8, -2.2), .17, 10, (.34, .35, .34, .5), .2)

shop(Fr('C', LX - 3.3, 0, 53.4, 90), 8.4, 6.0, 2, BRICK, 1.9, lit=.3, sides=(-1, 1), pents=False, H0=3.6, H1=2.9, extra=('tank',))      # 攤子後面的樓
shop(Fr('C', LX, 0, 44.6, 90), 7.6, 7.2, 2, TERRA, 2.1, doors=(-1.2,), extra=('balcony', 'lamp', 'curtain', 'pipe', 'banner'), lit=.45)
shop(Fr('C', LX, 0, 35.3, 90), 7.4, 7.6, 3, SLATE, 1.9, doors=(1.3,), extra=('awning', 'lamp', 'banner'), lit=.4, hip=True)
shop(Fr('C', LX - .2, 0, 29.6, 90), 3.2, 6.0, 1, TEAL, 1.3, doors=(0,), extra=('lamp',), lit=.3)
shop(Fr('C', RX, 0, 53.0, -90), 8.0, 7.0, 2, BRICK, 1.9, doors=(1.9,), extra=('awning', 'lamp', 'balcony', 'pipe'), lit=.5)
shop(Fr('C', RX, 0, 43.4, -90), 7.8, 7.4, 2, SLATE, 2.0, doors=(-1.6,), extra=('awning', 'lamp', 'banner', 'curtain', 'tank'), lit=.5, hip=True)
shop(Fr('C', RX, 0, 33.6, -90), 8.4, 7.6, 3, TERRA, 2.0, doors=(1.0,), extra=('balcony', 'lamp', 'banner', 'pipe'), lit=.45)
for s, x, zs in ((1, 3.0, ((39.0, 40.8), (48.4, 49.6), (31.2, 31.6))), (-1, 25.0, ((37.8, 39.5), (47.3, 49.0)))):      # 樓跟樓之間的小巷，走到底是木板牆
    for a, b in zs:
        if b - a > 1: G = Fr('C', x, 0, (a + b) / 2, 90 * s); G.box('s_l6_plank', (0, 1.1, 0), (b - a + .3, 2.2, .08), WOOD, .01, .5, 'wood'); G.box('s_l6_plank', (0, 2.2, 0), (b - a + .3, .12, .16), DARK, .01, .15)
        fence(x - .05, x + .05, a - .2, b + .2)
for q in ((3, 6, 57.4, 57.55), (22, 25, 57.1, 57.25)): fence(*q)
for x, z in ((3.3, 57.2), (23.6, 57.3)): Fr('C', x, 0, z - .1, 0).box('s_l6_plank', (0, 1.3, 0), (5.4, 2.6, .1), WOOD, .01, .5)
# 遠一排的樓和圓塔，只看得到屋頂
tower('C', -3.4, 42.5, 3.0, 0, ((3.3, 12.2), (2.7, 2.8)), TEAL); tower('C', 31.6, 44.5, 3.2, 0, ((3.5, 12.4), (2.9, 2.9)), TERRA); tower('C', 32.2, 31.0, 2.8, 0, ((3.0, 13.4), (2.3, 2.5)), SLATE); tower('C', -7.0, 30.5, 2.6, 0, ((2.7, 9.0), (2.1, 2.2)), TERRA)
for x, z, w, d, fl, tn, yw, ex in ((-8.5, 53.5, 8, 7, 3, SLATE, 90, ('tank',)), (-8.0, 38.0, 8, 7, 3, TERRA, 90, ()), (36.5, 42.5, 8, 7, 3, TEAL, -90, ('tank',)), (34.5, 25.0, 9, 7, 2, BRICK, -90, ())): shop(Fr('C', x, 0, z, yw), w, d, fl, tn, 2.0, lit=.3, extra=ex, doors=(), hit=False, hip=fl == 3)
P = [pole('C', 7.0, 48.9, can=True), pole('C', 7.0, 39.9), pole('C', 7.0, 30.9), pole('C', 21.0, 48.3), pole('C', 21.0, 38.6, can=True), pole('C', 21.0, 28.9)]
for a, b in ((0, 1), (1, 2), (3, 4), (4, 5)): [wire('C', P[a][k], P[b][k], .5) for k in range(4)]
for a, b in ((0, 3), (4, 1), (2, 5)): [wire('C', P[a][k], P[b][k + 1], .7) for k in (0, 2)]
[wire('C', P[0][k], (8.9 + k * .2, 8.6, 57.6), .35) for k in (0, 1)]; [wire('C', P[3][k], (19.3 - k * .2, 8.6, 57.6), .35) for k in (0, 1)]
for x, z, h in ((7.5, 40.9, 5.8), (20.7, 47.4, 5.4), (7.3, 31.6, 4.6)): tree('C', x, z, 0, h, 2.0, 230, 9, 1.05, leaf=.19)
# 街上的掩體
G = Fr('C', CX0, 0, 50.0, 0); crate(G, -3.4, 1.2, 1.0); crate(G, -2.4, 1.0, .8, yaw=10); crate(G, -3.2, 1.2, .62, y=1.0, yaw=20); cart(Fr('C', 17.6, 0, 46.4, 0), 0, 0); crate(G, 1.0, -8.6, 1.0, yaw=6); crate(G, 2.05, -8.5, 1.0); crate(G, 1.5, -8.6, .7, y=1.0); crate(G, -3.8, -11.8, 1.0); crate(G, -2.8, -11.9, .9, 1.1, yaw=14); cart(Fr('C', 12.6, 0, 33.2, 180), 0, 0); crate(G, 4.6, -17.6, 1.0); crate(G, 3.6, -17.5, .85, yaw=8)
for n, x, z, a in (('cask', 6.7, 48.0, 0), ('cask', 21.4, 56.4, 30), ('cask', 20.6, 56.6, 90), ('woodpail', 20.9, 50.5, 0), ('wicker', 6.6, 46.9, 20), ('cask', 21.3, 40.2, 0), ('woodpail', 6.8, 38.3, 40), ('cask', 6.7, 32.8, 0), ('woodladder', 21.6, 45.9, 90), ('wicker', 21.3, 36.6, 0), ('cask', 21.4, 29.9, 50)): D.prop('C', n, x, z, a, hit=n == 'cask')

# ───────────── 練武場：木人樁、箭靶、草蓆捆；北側石階上紅樓
TX, TZ, TR = 14.0, 1.2, 9.2      # 紅樓的圓心和半徑
terrace('Y', 'x', 8.0, 1, 4, 12.3, 0, Y1); terrace('Y', 'x', 8.0, 1, 15.7, 24, 0, Y1); A.stairs('Y', 'z', 12, 16, 10.9, 15.1, Y1, 0, 's_l6_stone', STONE, (.62, .52, .38, .6))
for x in (11.75, 16.25): box('Y', 's_l6_stone', (x, .72, 13.0), (.45, 1.44, 4.3), STONE, .04, .6, 'concrete'); box('Y', 's_l6_stone', (x, 1.5, 11.2), (.56, 3.0, .7), STONE, .05, .4, 'concrete')
B.collide((CX0, Y1 / 2, 9.45), (1.9, Y1 / 2, 1.5), 'concrete', 'step'); box('Y', 's_l6_stone', (CX0, Y1 - .08, 9.45), (3.9, .16, 2.95), STONE, .01, .8)
def dummy(x, z, a):
    """木人樁：粗柱、三根橫臂、纏繩。"""
    B.cyl('Y', 's_l6_plank', (x, 0, z), (x, 1.75, z), .15, 12, WOOD, .5, True); B.collide((x, .9, z), (.16, .9, .16), 'wood')
    for y, q in ((1.42, a), (1.15, a + 70), (.72, a + 20)): v = Vector((math.cos(math.radians(q)), 0, math.sin(math.radians(q)))); B.cyl('Y', 's_l6_plank', Vector((x, y, z)) - v * .2, Vector((x, y, z)) + v * .55, .038, 8, DARK, .2, True)
    for y in (.95, 1.0, 1.05, 1.6): B.cyl('Y', 's_l6_thatch', (x, y, z), (x, y + .045, z), .165, 12, PALE, .2)
for q in ((8.2, 15.4, 90), (11.2, 18.6, 200), (15.8, 17.0, 30), (18.4, 19.2, 120), (9.4, 23.4, 300), (14.2, 22.8, 60)): dummy(*q)
lowwall('Y', 'x', 20.4, 6.0, 9.2, 0, 1.0, TERRA); lowwall('Y', 'z', 13.2, 19.0, 21.4, 0, 1.0, TERRA); lowwall('Y', 'x', 14.6, 18.2, 21.2, 0, 1.0, TERRA)
for n, x, z, a in (('bladestand', 20.0, 20.4, -90), ('cask', 22.9, 19.8, 0), ('mossrock', 5.8, 24.4, 60), ('stump', 17.4, 26.0, 0)): D.prop('Y', n, x, z, a, hit=n != 'bladestand')
lantern('Y', 10.7, 0, 15.6); lantern('Y', 17.3, 0, 15.6)
lowwall('Y', 'z', 3.85, 8, 28, 0, 2.3, TEAL); lowwall('Y', 'z', 24.15, 8, 28, 0, 2.3, TEAL)
shop(Fr('Y', 2.0, 0, 22.5, 90), 8.4, 7, 2, SLATE, 2.0, doors=(), extra=('tank',), lit=.3, hit=False); shop(Fr('Y', 2.4, 0, 13.4, 90), 7.0, 7, 2, BRICK, 2.0, doors=(), lit=.3, hit=False, hip=True); shop(Fr('Y', 26.2, 0, 20.6, -90), 8.0, 7, 2, TERRA, 2.0, doors=(), lit=.4, hit=False); shop(Fr('Y', 26.6, 0, 11.0, -90), 7.4, 7, 2, TEAL, 2.0, doors=(), lit=.3, hit=False, hip=True)
for x, z, h in ((5.6, 26.4, 5.6), (22.6, 26.2, 5.8), (22.9, 13.6, 5.0), (5.2, 12.9, 4.8)): tree('Y', x, z, 0, h, 2.0, 220, 9, 1., leaf=.19)

# ───────────── 紅樓外觀：三層圓樓，朱紅灰泥牆、赭黃瓦簷
ring('Y', 's_l6_stone', TX, TZ, [(TR + .55, 0), (TR + .45, Y1 - .15), (TR + .30, Y1)], 56, STONE, 20, 79.5, (1.9, 1.9), .5); ring('Y', 's_l6_stone', TX, TZ, [(TR + .55, 0), (TR + .45, Y1 - .15), (TR + .30, Y1)], 56, STONE, 100.5, 160, (1.9, 1.9), .5)
DA = 8.0      # 大門半張角（度）
for a, b in ((-60, 90 - DA), (90 + DA, 137)): ring('Y', 's_l6_red', TX, TZ, [(TR, Y1), (TR, Y1 + 4.3)], 56, REDW, a, b, lm=.6); ring('Y', 's_l6_plank', TX, TZ, [(TR + .10, Y1), (TR + .10, Y1 + .45)], 56, (.34, .10, .07, .5), a, b, lm=.25)
ring('Y', 's_l6_red', TX, TZ, [(TR, Y1 + 2.9), (TR, Y1 + 4.3)], 56, REDW, 90 - DA, 90 + DA, lm=.6); ring('Y', 's_l6_red', TX, TZ, [(TR, Y1 + 3.1), (TR, Y1 + 4.3)], 56, REDW, 137, 300, lm=.35)
cone('Y', TX, TZ, TR + 1.35, 7.7, Y1 + 4.0, 1.15, OCHRE, 60); ring('Y', 's_l6_red', TX, TZ, [(7.8, Y1 + 4.9), (7.8, Y1 + 7.6)], 48, REDW, lm=.35)
cone('Y', TX, TZ, 7.8 + 1.25, 6.1, Y1 + 7.3, 1.15, OCHRE, 52); ring('Y', 's_l6_red', TX, TZ, [(6.2, Y1 + 8.2), (6.2, Y1 + 10.4)], 40, REDW, lm=.35); cone('Y', TX, TZ, 6.2 + 1.2, .5, Y1 + 10.1, 2.3, OCHRE, 44); B.cyl('Y', 's_l6_tile', (TX, Y1 + 12.3, TZ), (TX, Y1 + 12.9, TZ), .5, 14, tuple(v * .8 for v in OCHRE[:3]) + (.5,), .2, True)
for R_, y, n, s in ((7.8, Y1 + 6.1, 22, 0), (6.2, Y1 + 9.3, 18, 7)):
    for i in range(n): G = at('Y', TX, TZ, R_, i * 360 / n + s, y); G.box('s_l6_plank', (0, .1, .01), (.34, 1.05, .05), (.10, .07, .07, .4), .01, .12); G.box('s_l6_plank', (0, .68, .05), (.55, .12, .12), (.34, .10, .07, .5), .01, .08)
for i, a in enumerate((28, 44, 60, 76.5, 103.5, 120, 136)): G = at('Y', TX, TZ, TR + .18, a, Y1); G.cyl('s_l6_red', (0, 0, 0), (0, 4.0, 0), .26, 14, (.62, .46, .46, .35), .3); G.cyl('s_l6_stone', (0, 0, 0), (0, .35, 0), .36, 14, STONE, .2, True)
for a in (36, 52, 68, 112, 128): G = at('Y', TX, TZ, TR, a, Y1 + 2.3); G.box('s_l6_plank', (0, 0, .01), (.42, 1.3, .05), (.10, .07, .07, .4), .01, .15); G.box('s_l6_plank', (0, .74, .05), (.66, .14, .14), (.34, .10, .07, .5), .01, .1)
for s in (-1, 1):      # 大門：兩扇厚木門敞開，門廳兩側
    G = Fr('Y', CX0 + s * 1.32, Y1, 9.25, -90 * s); G.box('s_l6_red', (0, 1.5, -.1), (2.6, 3.0, .2), REDW, .01, .5, 'plaster'); H_ = at('Y', TX, TZ, TR + .12, 90 - s * (DA + 7.6), Y1); door(H_, 0, 0, 1.3, 2.8, (.42, .30, .20, .5)); [H_.box('metalpaint', (0, h, .12), (1.3, .12, .03), IRON, .006, .08) for h in (.5, 2.2)]
box('Y', 's_l6_plank', (CX0, Y1 + 2.95, 9.25), (2.7, .14, 2.6), DARK, .01, .4); box('Y', 's_l6_plank', (CX0, Y1 + 2.98, 10.42), (3.3, .34, .34), (.34, .10, .07, .5), .02, .4); lantern('Y', CX0, Y1 + 2.05, 9.3, 120, False)
for a in list(range(24, 80, 5)) + list(range(104, 140, 5)): q = math.radians(a + 2.5); B.collide((TX + math.cos(q) * (TR - .05), Y1 + 2, TZ + math.sin(q) * (TR - .05)), (.48, 2, .30), 'concrete'); B.collide((TX + math.cos(q) * (TR + .1), Y1 / 2, TZ + math.sin(q) * (TR + .1)), (.50, Y1 / 2, .45), 'concrete') if TZ + math.sin(q) * TR > 7.2 else None
for x, z, w in ((-4.2, -1, 0),): roof(Fr('Y', 1.9, Y1, 8.1, 0), 12.4, 18.0, 3.15, 2.2, OCHRE, .8, 'b', cream='s_l6_red')      # 西側低翼
roof(Fr('T', 14.2, Y1, -6.1, 0), 12.6, 4.0, 2.75, .9, OCHRE, .5)

# ───────────── 機關屋：前廳、榻榻米間、後廊；翻轉牆是可動件 turn
def wallx(at, u0, u1, n, p, ops=(), H=3.0): A.wall('x', at, u0, u1, n, p, ops, H=H, y0=Y1)
def wallz(at, u0, u1, n, p, ops=(), H=3.0): A.wall('z', at, u0, u1, n, p, ops, H=H, y0=Y1)
wallx(7.9, 8, 20, 'K1', 'Y', [hole(14, 2.0, 2.3)]); wallx(7.9, -4, 8, 'K2', None); wallz(20.1, -10, 8, 'K1', None); wallz(7.9, -6.1, 7.9, 'K2', 'K1', [hole(1.0, 1.8, 2.3)])
wallx(-6.1, -4, 8, 'K3', 'K2', [hole(-1.6, 1.6, 2.2)]); wallx(-6.1, 8, 20.2, 'K3', 'K1'); wallx(-9.9, -4.2, 20.2, None, 'K3'); wallz(-4.1, -6.1, 7.9, None, 'K2'); wallz(-4.1, -9.9, -6.1, 'U', 'K3', [hole(-8.0, 1.6, 2.2)])
A.gate('turn', 'K1', 'z', 7.9, 1.0, 1.78, 2.28, Y1, 'slab', (.16, .13, .11, .5)); A.gate('back', 'K3', 'z', -4.1, -8.0, 1.58, 2.18, Y1, 'slab', (.16, .13, .11, .5))
for c, x0, x1, z0, z1, h in (('K1', 8, 20, -6, 7.8, 3.0), ('K2', -4, 7.8, -6, 7.8, 3.0), ('K3', -4, 20, -9.8, -6.2, 2.6)):      # 露出的梁柱
    for i in range(int((x1 - x0) / 2.8) + 1): box(c, 's_l6_plank', (x0 + .1 + i * 2.8, Y1 + h - .13, (z0 + z1) / 2), (.18, .22, z1 - z0), DARK, .012, .25)
for c, x, z in (('K1', 12, .8), ('K1', 18, .8), ('K2', 2, 1.0), ('K2', -1.4, -3.0)): box(c, 's_l6_plank', (x, Y1 + 1.5, z), (.26, 3.0, .26), DARK, .015, .5, 'wood')
def screen(c, x, z, w, ax='x'): s = (w, 1.5, .06) if ax == 'x' else (.06, 1.5, w); box(c, 's_l6_clay', (x, Y1 + .78, z), s, PALE, .006, .6, 'wood'); [box(c, 's_l6_plank', (x, Y1 + e, z), (s[0] + .04, .07, .09) if ax == 'x' else (.09, .07, s[2] + .04), DARK, .006, .2) for e in (.05, 1.53)]
screen('K1', 15.2, 3.4, 2.0); screen('K1', 18.2, -2.2, 2.0); screen('K1', 10.4, -2.6, 1.8, 'z'); screen('K2', 4.4, -2.0, 1.9); screen('K2', .2, 3.8, 1.9, 'z')
for c, n, x, z, a in (('K1', 'lowtable', 18.4, 3.2, 10), ('K1', 'bladestand', 19.5, -1.0, -90), ('K1', 'cask', 9.0, -5.2, 0), ('K1', 'wicker', 19.3, 6.6, 30), ('K2', 'lowtable', 1.8, -4.0, 80), ('K2', 'wicker', -3.3, 6.8, 0), ('K3', 'cask', 19.2, -7.0, 0), ('K3', 'woodladder', 15.0, -9.6, 0), ('K3', 'cask', 6.0, -9.2, 30)): D.prop(c, n, x, z, a, hit=n not in ('wicker', 'woodladder', 'bladestand'))
for c, x, z, p in (('K1', 14, 5.2, 200), ('K1', 18, -3.6, 190), ('K1', 10.2, .6, 150), ('K2', 3.4, 4.6, 200), ('K2', -1.8, -.6, 190), ('K3', 17.5, -8.0, 110), ('K3', 9.0, -8.0, 120), ('K3', -.8, -8.0, 120)): lantern(c, x, Y1 + 1.95, z, p, False)

def shoji(cell, x, z, sg, n=3, power=70):
    """透光的紙門：木格子後面一整片亮紙。"""
    w = n * .9; box(cell, 'emi_paper', (x, Y1 + 1.12, z + sg * .03), (w, 1.9, .03), (1, 1, 1, 1), .002, .25)
    for i in range(n * 3 + 1): box(cell, 's_l6_plank', (x - w / 2 + i * .3, Y1 + 1.12, z + sg * .065), (.07 if i % 3 == 0 else .024, 1.96, .05), DARK, .003, .15)
    for k in range(7): box(cell, 's_l6_plank', (x, Y1 + .17 + k * .317, z + sg * .062), (w, .08 if k in (0, 6) else .022, .04), DARK, .003, .15)
    lamp('area', (x, Y1 + 1.15, z + sg * .2), power, WARM, dir=[0, 0, sg], size=[w * .9, 1.7], group='on')
shoji('K1', 12.0, -5.92, 1, 3, 105); shoji('K1', 17.6, -5.92, 1, 3, 105); shoji('K1', 17.8, 7.72, -1, 3, 90); shoji('K2', 3.6, 7.72, -1, 3, 100); shoji('K2', 3.0, -5.92, 1, 2, 80)
def target(x, z, yaw):
    """草靶：稻草捆成的圓盤，架在三腳木架上。"""
    R = RO(yaw, 'Y'); f = R @ Vector((0, 0, 1)); c = Vector((x, 1.12, z)); [B.cyl('Y', 's_l6_thatch', c - f * .11, c + f * (.11 + .012 * i), q, 22, (.62 - .2 * (i % 2), .60 - .24 * (i % 2), .52 - .26 * (i % 2), .3), .4, True) for i, q in enumerate((.56, .38, .2))]; sd = R @ Vector((1, 0, 0))
    for e in (-.42, .42): B.cyl('Y', 's_l6_plank', c + sd * e - f * .14 + Vector((0, .55, 0)), Vector((x, 0, z)) + sd * e * 1.3 - f * .05, .035, 6, DARK, .2)
    B.cyl('Y', 's_l6_plank', c - f * .14 + Vector((0, .5, 0)), Vector((x, 0, z)) - f * .9, .035, 6, DARK, .2); B.collide((x, .85, z), (.5, .85, .5), 'wood')
target(22.4, 9.6, 0); target(23.0, 11.4, -35); target(5.6, 10.4, 40)
def stack(cell, x, y, z, n, L=.8, ax='x'):
    """劈好的柴，一層層疊在牆邊。"""
    for i in range(n * 4): a, h = x + (i % n - n / 2) * .17 + r.uniform(-.02, .02), y + .09 + (i // n) * .15; q = r.uniform(.065, .085); B.cyl(cell, 's_l6_plank', (a, h, z - L / 2), (a, h, z + L / 2 + r.uniform(-.06, .06)), q, 7, (.5 + r.uniform(-.1, .1),) * 3 + (.3,), .15, True)
    B.collide((x, y + .32, z), (n * .09, .32, L / 2), 'wood')
stack('Y', 4.6, 0, 18.0, 4); stack('U', -11.9, Y1, .2, 4)

# ───────────── 後巷：兩側樓房，盡頭石階上鐘臺
terrace('U', 'x', 7.9, 1, -24, -4.2, 0, Y1); lowwall('U', 'x', 7.5, -24, -4.3, Y1, .95, TERRA); shop(Fr('U', -24.1, Y1, 1.3, 90), 10.4, 6, 2, TERRA, 2.0, doors=(-2.3,), lit=.4, extra=('balcony', 'lamp', 'banner')); fence(-24.1, -23.95, -12, 7.8, Y1); fence(-4.3, -4.15, -6.1, 7.8, Y1); box('U', 's_l6_stone', (-4.1, Y1 + 1.2, -11.0), (.36, 2.4, 2.4), STONE, .04, .6, 'concrete')
shop(Fr('U', -12.4, Y1, -1.2, 90), 4.8, 4.8, 2, SLATE, 1.7, doors=(0,), lit=.5, extra=('curtain',), back=True, H0=2.9, H1=2.4, hip=True); lowwall('U', 'x', 3.8, -11.4, -8.4, Y1, 1.0, SLATE); lowwall('U', 'z', -8.2, -6.4, -3.8, Y1, 1.0, SLATE); lowwall('U', 'x', -6.2, -21.6, -18.8, Y1, 1.0, SLATE)
terrace('U', 'x', -12.0, 1, -24, -16, Y1, Y2); terrace('U', 'x', -12.0, 1, -12, -4.2, Y1, Y2); A.stairs('U', 'z', -16, -12, -12, -7.8, Y2, Y1, 's_l6_stone', STONE, (.62, .52, .38, .6)); [box('U', 's_l6_stone', (x, Y1 + .9, -9.9), (.4, 1.8, 4.2), STONE, .04, .6, 'concrete') for x in (-16.2, -11.8)]
for x, z in ((-22.6, 5.6), (-10.4, 5.4), (-22.8, -8.6), (-9.6, -10.6)): lantern('U', x, Y1, z)
for n, x, z, a in (('cask', -23.2, -5.0, 0), ('wicker', -18.0, 1.6, 20), ('woodpail', -11.8, -3.0, 0), ('mossrock', -6.4, 5.4, 40)): D.prop('U', n, x, z, a, hit=n in ('cask', 'mossrock'))
G = Fr('U', -17.5, Y1, 4.6, 0); crate(G, 0, 0, .95); crate(G, .95, .1, .75, yaw=15); pole('U', -18.2, -10.6, Y1, 7.4); tree('U', -6.0, 2.2, Y1, 5.2, 1.9, 200, 9, 1., leaf=.19); tree('U', -22.0, -6.4, Y1, 5.0, 1.9, 200, 9, 1., leaf=.19)
# 巷子南邊比較低，望出去是一片屋頂
for x, z, w, d, fl, tn, ex, hp in ((-20.5, 20, 7.5, 7, 2, TEAL, ('tank',), False), (-11.5, 19, 7.5, 7, 1, BRICK, (), False), (-4.2, 20.5, 6.2, 7, 2, SLATE, (), True), (-17.0, 31, 8, 7, 2, TERRA, (), False), (-28.5, 30, 8, 7, 3, SLATE, (), True)): shop(Fr('U', x, 0, z - 7, 180), w, d, fl, tn, 1.9, lit=.4, doors=(), extra=ex, hit=False, hip=hp)
tower('U', -28.6, 17.0, 2.6, 0, ((2.8, 7.6), (2.1, 2.2)), TERRA)

# ───────────── 鐘臺：四柱鐘樓，鐘裡沒有舌
lowwall('T', 'x', -12.45, -20, -16.3, Y2, 1.0); lowwall('T', 'x', -12.45, -11.7, 14, Y2, 1.0); lowwall('T', 'z', -19.75, -32, -12.3, Y2, 1.0); lowwall('T', 'z', 13.75, -32, -12.3, Y2, 1.0); lowwall('T', 'x', -31.75, -20, 14, Y2, 1.0)
BX, BZ = -2.0, -24.0; box('T', 's_l6_stone', (BX, Y2 + .17, BZ), (5.6, .34, 5.6), STONE, .05, .8); B.collide((BX, Y2 + .17, BZ), (2.8, .17, 2.8), 'concrete', 'step')
for sx in (-1, 1):
    for sz in (-1, 1): box('T', 's_l6_plank', (BX + sx * 2.1, Y2 + 2.1, BZ + sz * 2.1), (.34, 3.9, .34), DARK, .02, .6, 'wood')
for s in (-1, 1): box('T', 's_l6_plank', (BX, Y2 + 3.9, BZ + s * 2.1), (5.2, .3, .26), DARK, .02, .4); box('T', 's_l6_plank', (BX + s * 2.1, Y2 + 3.65, BZ), (.26, .3, 5.2), DARK, .02, .4)
box('T', 's_l6_plank', (BX, Y2 + 3.95, BZ), (4.6, .34, .34), DARK, .02, .3); roof(Fr('T', BX, Y2, BZ + 2.3, 0), 4.6, 4.6, 4.15, 1.9, TEAL, 1.1, hip=True)
prof = [(.0, 1.75), (.34, 1.72), (.58, 1.55), (.68, 1.2), (.72, .6), (.80, .16), (.90, .0), (.78, .0), (.66, .5), (.58, 1.4), (.0, 1.55)]; seg = 20
for (a0, h0), (a1, h1) in zip(prof, prof[1:]):      # 鐘身：旋轉體，放在可動件 bell
    ch = B.chart(4.5, .4, .5)
    for i in range(seg):
        a, b = i / seg * 6.28318, (i + 1) / seg * 6.28318; P = lambda R_, h, q: Vector((BX + math.cos(q) * R_, Y2 + 1.55 + h, BZ + math.sin(q) * R_)); q = [P(a0, h0, a), P(a0, h0, b), P(a1, h1, b), P(a1, h1, a)]; q = q[1:] if a0 == 0 else q[:3] if a1 == 0 else q; m = (a + b) / 2; B.face(B.bucket('T|bell', 'metalpaint'), q, (math.cos(m) * (h0 - h1), a1 - a0, math.sin(m) * (h0 - h1)), (.10, .15, .13, .7), [(0, 0), (1, 0), (1, 1), (0, 1)][:len(q)], ch, [(0, 0), (.2, 0), (.2, .2), (0, .2)][:len(q)])
B.collide((BX, Y2 + 2.4, BZ), (.6, .85, .6), 'metal', 'gate:bell'); B.cyl('T', 's_l6_plank', (BX, Y2 + 3.25, BZ), (BX, Y2 + 3.85, BZ), .05, 8, DARK, .2)
lowwall('T', 'x', -17.4, -12.0, -8.8, Y2, 1.0); lowwall('T', 'x', -17.0, 3.2, 6.4, Y2, 1.0); lowwall('T', 'z', -10.6, -26.4, -23.4, Y2, 1.0); lowwall('T', 'z', 7.6, -25.6, -22.4, Y2, 1.0); lowwall('T', 'x', -28.8, -4.0, -.4, Y2, 1.0)
for x, z in ((-17.6, -14.6), (11.6, -14.6), (-17.6, -30.0), (11.6, -30.0)): lantern('T', x, Y2, z, 125)
for n, x, z, a in (('mossrock', -15.8, -21.4, 30), ('mossrock', 11.0, -20.0, 200), ('cask', 12.6, -27.6, 0), ('stump', -6.6, -14.4, 0)): D.prop('T', n, x, z, a)
for x, z, w, d, fl, tn, yw, hp in ((-24.5, -25, 8, 6, 2, TERRA, 90, True), (19.0, -23, 8, 6, 2, SLATE, -90, False)): shop(Fr('T', x, Y2, z, yw), w, d, fl, tn, 1.9, lit=.4, doors=(), hit=False, hip=hp)
for x, z in ((-22.6, -16.5), (-22.4, -31.5), (16.8, -15.4), (16.6, -30.5), (19.5, -12.0)): tree('T', x, z, Y1, r.uniform(7.5, 9), 2.7, 120, 8, r.uniform(.85, 1.05), False, .30)

# ───────────── 紅樓低翼的外牆，門洞留空
def skin(cell, x, z, yaw, w, segs, head=(), y=Y1):
    """segs、head 用沿牆的位置（從中間算）。"""
    F = Fr(cell, x, y, z, yaw)
    for a, b in segs: F.sheet('s_l6_red', a, b, 0, 3.15, 0, REDW); F.box('s_l6_plank', ((a + b) / 2, .2, .04), (b - a, .4, .08), (.34, .10, .07, .5), .01, .25); F.box('s_l6_plank', ((a + b) / 2, 3.04, .05), (b - a, .22, .12), (.34, .10, .07, .5), .01, .2); [F.box('s_l6_plank', (c, 1.58, .04), (.16, 3.15, .10), (.34, .10, .07, .5), .01, .15) for c in cuts(a + .08, b - .08, [], 2.6)]
    for a, b in head: F.sheet('s_l6_red', a, b, 2.25, 3.15, 0, REDW); F.box('s_l6_plank', ((a + b) / 2, 2.32, .07), (b - a + .3, .2, .2), (.34, .10, .07, .5), .01, .2)
skin('Y', 1.9, 8.03, 0, 12.2, [(-6.1, 5.9)]); skin('U', -4.23, -1, -90, 18, [(-9, 6.15), (7.85, 9)], [(6.15, 7.85)]) if False else None
skin('U', -4.23, 0, -90, 18, [(-10, -8.85), (-7.15, 8)], [(-8.85, -7.15)]); skin('T', 8.0, -10.05, 180, 24.4, [(-12.2, 12.2)]); skin('Y', 20.23, -1, 90, 18, [(-9, 9)])
for c, x0, x1, z in (('K1', 8.2, 19.9, -5.96), ('K1', 8.2, 12.9, 7.76), ('K1', 15.1, 19.9, 7.76), ('K2', -3.9, 7.7, 7.76), ('K2', -.7, 7.7, -5.96), ('K3', -3.9, 20, -9.76)): Fr(c, (x0 + x1) / 2, 0, z, 180 if z > 0 else 0).sheet('s_l6_plank', (x0 - x1) / 2, (x1 - x0) / 2, Y1 + .02, Y1 + 1.15, 0, (.66, .62, .56, .3), 1.8, .7); box(c, 's_l6_plank', ((x0 + x1) / 2, Y1 + 1.18, z), (x1 - x0, .09, .07), DARK, .006, .2)
def plaster(c, yaw, at_, segs, h0, h1, holes=()):
    """屋裡的牆面換成灰泥。yaw：0／180 是東西向的牆（at_＝z），90／-90 是南北向（at_＝x）；segs 用世界座標。"""
    for a, b, lo, hi in [(a, b, h0, h1) for a, b in segs] + [(a, b, 2.3, h1) for a, b in holes]: m = (a + b) / 2; G = Fr(c, m if yaw in (0, 180) else at_, Y1, at_ if yaw in (0, 180) else m, yaw); G.sheet('s_l6_cream', (a - b) / 2, (b - a) / 2, lo, hi, 0, CREAM, 2.6, .7)
for c, yaw, a_, segs, h0, h1, ho in (('K1', 90, 8.06, [(-6, .08), (1.92, 7.8)], .02, 3.0, [(.08, 1.92)]), ('K1', -90, 19.94, [(-6, 7.8)], .02, 3.0, ()), ('K2', -90, 7.74, [(-6, .08), (1.92, 7.8)], .02, 3.0, [(.08, 1.92)]), ('K2', 90, -3.94, [(-6, 7.8)], .02, 3.0, ()), ('K1', 0, -5.955, [(8, 20)], 1.2, 3.0, ()), ('K1', 180, 7.755, [(8, 12.95), (15.05, 20)], 1.2, 3.0, [(12.95, 15.05)]), ('K2', 180, 7.755, [(-4, 7.8)], 1.2, 3.0, ()), ('K2', 0, -5.955, [(-.75, 7.8), (-4, -2.45)], 1.2, 3.0, [(-2.45, -.75)]), ('K3', 0, -9.755, [(-4, 20)], 1.2, 2.6, ()), ('K3', 180, -6.24, [(-.75, 20), (-4, -2.45)], .02, 2.6, [(-2.45, -.75)]), ('K3', -90, 19.94, [(-9.8, -6.2)], .02, 2.6, ())): plaster(c, yaw, a_, segs, h0, h1, ho)
def ground(cell, x0, x1, z0, z1, y, lm=.10, st=4):
    """走不到的地方也要有地面。"""
    b = B.bucket(cell, 's_floor_l6_sand'); k = B.chart(x1 - x0, z1 - z0, lm); xs, zs = cuts(x0, x1, [], st), cuts(z0, z1, [], st)
    for a, a1 in zip(xs, xs[1:]):
        for c, c1 in zip(zs, zs[1:]): q = [(a, c1), (a1, c1), (a1, c), (a, c)]; B.face(b, [(u, y, v) for u, v in q], (0, 1, 0), (.5, .5, .5, .25), [(u / 2.4, -v / 2.4) for u, v in q], k, [(u - x0, v - z0) for u, v in q])
for q in (('B', -14, 6, 58, 82, 0), ('B', 22, 42, 58, 82, 0), ('B', 6, 22, 72, 82, 0), ('C', -14, 3, 28, 58, 0), ('C', 25, 42, 28, 58, 0), ('Y', 24, 42, 8, 28, 0), ('U', -40, 4, 7.9, 42, 0), ('Y', 20.2, 24, -10, 8, Y1), ('T', 20.2, 42, -46, -10, Y1), ('U', -40, -24, -12, 7.9, Y1), ('T', -4.2, 20.2, -12.2, -10, Y1), ('T', -40, -20, -46, -12, Y1), ('T', 14, 20.2, -46, -12, Y1), ('T', -20, 14, -46, -32, Y1), ('Y', 24, 42, -10, 8, 0)): ground(*q)
terrace('T', 'x', -12.2, 1, -4.2, 14, Y1, Y2); terrace('T', 'z', -20.0, -1, -32, -12.2, Y1, Y2); terrace('T', 'z', 14.0, 1, -32, -12.2, Y1, Y2); terrace('T', 'x', -32.0, -1, -20, 14, Y1, Y2)
for c, y, x, z, a in (('B', 0, 7.0, 67.0, 0), ('B', 0, 21.2, 65.6, 70), ('Y', 0, 23.2, 15.0, 10), ('U', Y1, -23.3, -11.2, 100), ('U', Y1, -5.0, -5.4, 250), ('T', Y2, -18.9, -24.0, 30)): D.prop(c, 'fern', x, z, a, hit=False)

# ───────────── 人頭山：六個最早借出去的影子，每張臉都是自己設計的
import numpy as np, l6_heads as H
ZC = -46.0; G_ = np.load(H.GRID); HX, HY, gx, gy, gy2, over, dz, nn = (G_[k] for k in ('HX', 'HY', 'gx', 'gy', 'gy2', 'over', 'dz', 'nn'))      # 先跑 python tools/level/l6_heads.py <預覽.png>
mid = (H.BX0 + H.BX1) / 2; ck = B.chart(HX[-1] - HX[0], HY[-1] - HY[0], .13)
def patch(mat, test, uvf):
    b = B.bucket('T:far', mat); ix = {}
    def vid(j, i):
        if (j, i) not in ix: ix[j, i] = len(b['v']); b['v'].append((float(gx[j, i]), float(gy2[j, i]), float(ZC + dz[j, i]))); b['n'].append(tuple(map(float, nn[j, i]))); b['uv'].append(uvf(gx[j, i], gy2[j, i])); b['c'].append((.5, .5, .5, .25)); b['ch'].append((ck, float(gx[j, i] - HX[0]), float(gy[j, i] - HY[0])))
        return ix[j, i]
    for j in range(len(HY) - 1):
        for i in range(len(HX) - 1):
            if over[j, i:i + 2].all() or not test((HX[i] + HX[i + 1]) / 2, (HY[j] + HY[j + 1]) / 2): continue
            s, a, c, d = vid(j, i), vid(j, i + 1), vid(j + 1, i + 1), vid(j + 1, i); b['f'] += [(s, a, c), (s, c, d)]
inb = lambda x, y: H.BX0 < x < H.BX1 and H.BY0 < y < H.BY1; hw = (H.BX1 - H.BX0) / 2; vv = lambda y, k: 1 - k - .5 * (.002 + .996 * (H.BY1 - float(y)) / (H.BY1 - H.BY0))
patch('s_l6_rock', lambda x, y: inb(x, y) and x < mid, lambda x, y: (float(x - H.BX0) / hw * .998 + .001, vv(y, 0))); patch('s_l6_rock', lambda x, y: inb(x, y) and x > mid, lambda x, y: (float(x - mid) / hw * .998 + .001, vv(y, .5))); patch('s_l6_cliff', lambda x, y: not inb(x, y), lambda x, y: (float(x) / 9, float(y) / 9))
for i in range(56):      # 山腳的樹林，圓樓後面那一片
    x = -58 + i * 2.6 + r.uniform(-.9, .9); tree('T:far', x, r.uniform(-41.5, -34.5), Y1, r.uniform(13, 21), r.uniform(4.2, 5.8), 46, 7, r.uniform(.72, 1.1), False, 1.05)
for i in range(26): x = -78 + i * 7 + r.uniform(-2, 2); tree('T:far', x, ZC - r.uniform(1.5, 4), float(H.top(np.array(x))) - 2.4, r.uniform(4, 6.5), r.uniform(2.4, 3.6), 24, 5, r.uniform(.7, 1.), False, .95)
S6 = Fr('T:far', H.CX[5] + 5.0, 0, ZC + 10, 0)      # 第六顆還沒刻完，留著鷹架
for a in (-1, 3.4, 7.8): [S6.cyl('s_l6_plank', (a, 30, b), (a, 60, b), .18, 6, WOOD, .05) for b in (-2.6, 0)]
for h in (34, 40, 46, 52, 58): S6.box('s_l6_plank', (3.4, h, -1.3), (10.4, .18, 2.8), WOOD, .02, .05); [S6.cyl('s_l6_plank', (-1.6, h + 1.1, b), (8.6, h + 1.1, b), .10, 5, WOOD, .03) for b in (0,)]
for h in (34, 46): S6.cyl('s_l6_plank', (-1, h, 0), (7.8, h + 6, 0), .10, 5, WOOD, .03); S6.cyl('s_l6_plank', (7.8, h + 6, 0), (-1, h + 12, 0), .10, 5, WOOD, .03)

# ───────────── 地面與輸出
for n in ('B', 'C', 'Y', 'U', 'T'): A.slab(n, lambda p, R: (0, 0, .5, 1), 1.)
for n in ('K1', 'K2', 'K3'): D.scatter(n, .02, 2, 0, [])
SUND = [.44, -.43, -.79]; SUNC = [1.0, .59, .33]
SC = {'s_l6_rock': [1.1, 1.0], 's_l6_cliff': [1.1, 1.0], 's_l6_tile': [1.1, 1.0], 's_l6_cream': [1.1, 1.0], 's_l6_red': [1.1, 1.0], 's_l6_door': [1.3, 1.0], 's_l6_thatch': [1.3, 1.1], 's_l6_plank': [1.1, .95], 's_l6_clay': [.9, 1.2], 's_l6_stone': [1.3, 1.0], 's_l6_bamboo': [.2, .8], 's_floor_l6_sand': [1.0, 1.0]}
EMI = dict(emi_paper=dict(base=[.05, .04, .03], on=[.95, .46, .15]), emi_red=dict(base=[.03, .004, .002], on=[.80, .028, .006], alb=[.42, .03, .015]), sign_cloth=dict(base=[.035] * 3, on=[1.5, 1.3, 1.1]), sign_board=dict(base=[.03] * 3, on=[.95, .8, .62]))
sun = dict(dir=SUND, color=SUNC, strength=24.0, angle=.6); sky = dict(color=[.92, .80, .82], strength=.80, dome=dict(far='l4_far', dusk=True, tree=(.30, .24, .20), sky=(.46, .46, .46), el=(-6, 50)))
ALB = {'s_l6_rock': (.27, .13, .06), 's_l6_cliff': (.27, .13, .06), 's_l6_tile': (.20, .16, .11), 's_l6_cream': (.44, .36, .24), 's_l6_red': (.30, .05, .03), 's_l6_door': (.07, .17, .09), 'emi_red': (.3, .05, .03), 'sign_cloth': (.25, .06, .04), 'sign_board': (.05, .035, .025), 'woodpaint': (.16, .07, .05), 'metalpaint': (.20, .20, .19), 's_l6_thatch': (.16, .14, .09), 's_l6_plank': (.11, .085, .06), 's_l6_clay': (.34, .29, .22), 's_l6_stone': (.24, .18, .11), 's_l6_bamboo': (.09, .13, .04), 's_floor_l6_sand': (.27, .16, .10), 'floor_l6_sand': (.27, .16, .10), 'floor_l6_tatami': (.20, .19, .14), 'floor_l6_board': (.095, .083, .07), 'emi_paper': (.5, .46, .38)}
for q in lamps: q['power'] *= 5.5 if -4.2 < q['p'][0] < 20.1 and -10 < q['p'][2] < -6 and q['p'][1] > Y1 else 2.4 if -4.2 < q['p'][0] < 20.1 and -10 < q['p'][2] < 7.9 and q['p'][1] > Y1 else 1.0      # 屋裡的燈要撐得起來；街上的只是點綴，主角是夕陽
D.export('l6', dict(look=dict(sat=1.02, tintLo=[1.0, .97, .96], tintHi=[1.05, 1.0, .95], vignette=.26, bloom=.06, ca=.0006), name='無聲里', open=True, far=190, sun=sun, sky=sky, lamps=lamps, on=True, emi=EMI, sign='l6_sign', scan=SC, matSurf={'s_l6_tile': 'concrete', 's_l6_cream': 'plaster', 's_l6_red': 'plaster', 's_l6_door': 'wood', 's_l6_thatch': 'cloth', 's_l6_plank': 'wood', 's_l6_clay': 'cloth', 's_l6_stone': 'concrete', 's_l6_rock': 'concrete', 's_l6_cliff': 'concrete', 's_l6_bamboo': 'cloth', 's_floor_l6_sand': 'dirt'}, floorScale=dict(floor_l6_sand=2.4, floor_l6_tatami=1.8, floor_l6_board=2.0), albedo=ALB, fog=dict(col=(.62, .36, .23), k=.0013, near=14, up=(.75, .5, .7, .3), box=[-4.1, Y1 - .1, -9.95, 20.1, Y1 + 3.05, 7.95]), sight=62, probe=dict(step=1.4, ys=(.4, 1.5, 2.8, 4.0, 5.3, 6.6, 8.4))), size=2048 if FINAL else 1024, dens=44 if FINAL else 20, loose=('plasterloose', 'brickloose', 'paper', 'glass', 'water'))
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props', len(lamps), 'lamps', len(B.col), 'cols', len(B.charts), 'charts')
