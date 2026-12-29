# -*- coding: utf-8 -*-
"""第五章「不夜城」：雨巷 → 不夜街 → 借物行（室內）→ 電梯 → 屋頂 → 有頂天橋 → 通訊塔。
地面 0 m；屋頂 14 m（街道北側那排樓的樓頂，從女兒牆可以直接看到下面的街）。電梯兩個車廂一模一樣，腳本把人從 E1 平移到 E2。
光照兩套：base＝全城停電（只剩電池燈與天光），on＝霓虹亮著。遊戲裡平常是 on，結局才整座城熄掉。
執行：blender -b --factory-startup -P tools/level/l5.py（後面加 -- final 出 2048 正式版）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time
from mathutils import Matrix, Vector
from lib import Builder, cuts; from arch import Arch; from dress import Dress

t0 = time.time(); FINAL = 'final' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(52); A = Arch(B); D = Dress(A); lamps = []; r = B.rng
T = lambda x, y, z: Matrix.Translation((x, y, z)); RY = lambda a: Matrix.Rotation(math.radians(a), 4, 'Y'); RX = lambda a: Matrix.Rotation(math.radians(a), 4, 'X')
RF = 14.0                                # 屋頂高度
CONC, DARK, IRON = (.30, .31, .32, .5), (.045, .048, .055, .4), (.12, .13, .14, .6)
STEEL, TEAL, RUSTY, WHITE = (.25, .27, .29, .45), (.10, .16, .17, .6), (.26, .15, .10, .85), (.42, .43, .43, .45)
MAG, CY, AMB, GRN, RED = (1, .10, .46), (.12, .72, 1), (1, .60, .24), (.30, 1, .52), (1, .10, .06)
UP = Vector((0, 1, 0))
# 招牌圖集（跟 make_tex_l5.py 同一張表）：欄、列、寬、高，16×16 格
AT = dict(v_lend=(0, 0, 2, 6), v_inn=(2, 0, 2, 6), v_drug=(4, 0, 2, 6), v_pawn=(6, 0, 2, 6), h_lend=(8, 0, 8, 2), h_noodle=(8, 2, 4, 1), h_repair=(12, 2, 4, 1), h_24=(8, 3, 4, 1), h_no=(12, 3, 4, 1), h_exit=(8, 4, 4, 2), h_feed=(12, 4, 4, 2),
          ad_eye=(0, 6, 8, 4), ad_face=(8, 6, 4, 4), ad_mast=(12, 6, 4, 4), ad_chair=(0, 10, 4, 4), w0=(4, 10, 2, 2), w1=(6, 10, 2, 2), w2=(8, 10, 2, 2), w3=(10, 10, 2, 2), w4=(4, 12, 2, 2), w5=(6, 12, 2, 2), vend=(12, 10, 2, 4), notice=(14, 10, 2, 2), tag=(14, 12, 2, 1), blank=(0, 15, 1, 1))


# ───────────── 小工具
def box(cell, mat, c, size, col=IRON, ch=.008, lm=.5, hit=None, M=None, skip=()):
    m = T(*c) @ (M or Matrix.Identity(4)); B.box(cell, mat, size, m, ch, col, lm, skip=skip)
    if hit: q = m.to_quaternion(); B.collide(c, [v / 2 for v in size], hit, None, (q.x, q.y, q.z, q.w) if M else None)


def lamp(kind, p, power, col, **k): lamps.append(dict(type=kind, p=list(p), power=power, color=list(col), **k))


def fence(x0, x1, z0, z1, y=0, h=3.8): B.collide(((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2), (max(.03, (x1 - x0) / 2), h / 2, max(.03, (z1 - z0) / 2)), 'clear', 'rail')


def sign(cell, grp, key, c, n, w, h, tint=(1, 1, 1), fl=1.):
    """一片發光面：中心 c、朝向 n。fl 小於 1＝接觸不良（數值是閃爍的種子）。"""
    n = Vector(n).normalized(); R = UP.cross(n) if abs(n.y) < .9 else Vector((1, 0, 0)); U = n.cross(R); c = Vector(c); x, y, a, b = AT[key]; e = .004
    q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; uv = [((x + e + (a - 2 * e) * (i + 1) / 2) / 16, 1 - (y + e + (b - 2 * e) * (1 - (j + 1) / 2)) / 16) for i, j in q]
    B.face(B.bucket(cell, 'sign_' + grp), [c + R * (w / 2 * i) + U * (h / 2 * j) for i, j in q], n, (*tint, fl), uv, B.chart(.12, .12, .5), [(0, 0), (.12, 0), (.12, .12), (0, .12)])


MIR = {}                                # 名稱 → 濕地倒影要算的招牌
def panel_sign(cell, grp, key, c, n, w, h, power, col, t=.12, two=False, fl=1., rim=DARK):
    """有厚度的招牌：鐵框＋發光面＋一盞同色的面光（復電才亮）。c 是牌面中心；two＝背面也有字。"""
    n = Vector(n).normalized(); c = Vector(c); m = c - n * t / 2; s = (w + .1, h + .1, t) if abs(n.z) > .5 else (t, h + .1, w + .1); box(cell, 'metalpaint', m, s, rim, .012, .25)
    x_, y_, a_, b_ = AT[key]; gi = ('neon', 'ad', 'win').index(grp); MIR[f'{cell}:{key}'] = dict(c=[round(v, 3) for v in c] + [gi], r=[round(n.z, 4), round(-n.x, 4), w / 2, h / 2], u=[x_ / 16, 1 - (y_ + b_) / 16, a_ / 16, b_ / 16], f=[255 if fl >= 1 else round(fl * 255), int(two)])
    for k in ((1, -1) if two else (1,)):
        p = c + n * .006 if k > 0 else c - n * (t + .006); sign(cell, grp, key, p, n * k, w, h, fl=fl)
        if power: lamp('area', p + n * k * .10, power, col, group='on', dir=list(n * k), size=[w * .9, h * .9])


def sheet(cell, mat, axis, at, sg, u0, u1, y0, y1, col, scale=1., lm=1., holes=(), step=1.5):
    """一整片掃描材質的牆：朝 sg 那一側，scale＝一張貼圖是幾公尺；holes＝[(u0,u1,y0,y1)]。"""
    W = (lambda u, y: (u, y, at)) if axis == 'x' else (lambda u, y: (at, y, u)); n = (0, 0, sg) if axis == 'x' else (sg, 0, 0); b = B.bucket(cell, mat); k = B.chart(u1 - u0, y1 - y0, lm); o = (r.random(), r.random())
    us, vs = cuts(u0, u1, [e for h in holes for e in h[:2]], step), cuts(y0, y1, [e for h in holes for e in h[2:]], step)
    for a, a1 in zip(us, us[1:]):
        for c, c1 in zip(vs, vs[1:]):
            if any(h[0] < (a + a1) / 2 < h[1] and h[2] < (c + c1) / 2 < h[3] for h in holes): continue
            q = [(a, c), (a1, c), (a1, c1), (a, c1)]; B.face(b, [W(*p) for p in q], n, [col(*p) if callable(col) else col for p in q], [(p[0] / scale + o[0], p[1] / scale + o[1]) for p in q], k, [(p[0] - u0, p[1] - y0) for p in q])


def facade(cell, axis, at, sg, u0, u1, H, lit=.16, gf='shut', holes=(), solid=True, ac=.35, lod=1., y0=0., deep=.4):
    """一段街屋立面。每 6～9 公尺換一棟：磚色、窗型、外凸程度都不同。底層鐵捲門，樓上窗戶少數亮著，外掛冷氣與水管。"""
    W = (lambda u, y, n: (u, y, at + sg * n)) if axis == 'x' else (lambda u, y, n: (at + sg * n, y, u)); S = (lambda a, b, d: (a, b, d)) if axis == 'x' else (lambda a, b, d: (d, b, a)); N = (0, 0, sg) if axis == 'x' else (sg, 0, 0); yaw = (0 if sg > 0 else 180) if axis == 'x' else (90 if sg > 0 else -90)
    e = [u0]
    while u1 - e[-1] > 11: e.append(e[-1] + r.uniform(5.6, 8.6))
    e.append(u1); clear = lambda u, y, w=.9, h=.9: not any(a - w < u < b + w and c - h < y < d + h for a, b, c, d in holes)
    for i, (a, b) in enumerate(zip(e, e[1:])):
        tn = .5 * r.uniform(.55, 1.05); hue = r.choice(((1, 1, 1), (.86, .95, 1.05), (1.06, .96, .88), (.82, .98, .94))); G = 3.5; D_ = lambda u, y: (tn * hue[0], tn * hue[1], tn * hue[2], min(1, .42 + .4 * max(0, 1 - (y - y0) / 2.2) + .25 * max(0, (y - H + 2) / 2)))
        for lo, hi, k in ((y0, min(y0 + 4.2, H), .85), (min(y0 + 4.2, H), min(y0 + 8.4, H), .5 * lod), (min(y0 + 8.4, H), H, .32 * lod)):
            if hi - lo > .05: sheet(cell, 's_l5_tile', axis, at, sg, a, b, lo, hi, D_, 2.2, k, holes)
        if i: box(cell, 'concrete', W(a, (y0 + H) / 2, .10), S(.34, H - y0, .20), (.24 * hue[0], .24 * hue[1], .25 * hue[2], .5), .012, .45)
        n = max(1, round((b - a) / 2.9)); bw = (b - a) / n; ww, wh = r.choice(((1.7, 1.5), (1.25, 1.75), (2.1, 1.25)))
        for j in range(n):
            u = a + bw * (j + .5)
            if gf == 'shut' and y0 == 0 and clear(u, 1.6, bw * .55, 1.6):      # 底層
                w = min(bw - .5, 2.7); k = r.random()
                if k < .80:
                    box(cell, 'metalpaint', W(u, 2.86, .13), S(w + .16, .34, .30), DARK, .01, .4); sheet(cell, 's_l5_shut', axis, at + sg * .055, sg, u - w / 2, u + w / 2, .02, 2.7, (.5 * r.uniform(.5, .9), .5 * r.uniform(.6, .9), .5 * r.uniform(.6, .95), r.uniform(.4, .85)), 1.9, .9, step=3)
                    for s_ in (-1, 1): box(cell, 'metalpaint', W(u + s_ * (w / 2 + .04), 1.36, .06), S(.09, 2.72, .12), IRON, .006, .3)
                else:
                    box(cell, 'metalpaint', W(u, 1.12, .05), S(1.02, 2.2, .08), TEAL, .01, .8); box(cell, 'metal', W(u + .38, 1.05, .11), S(.05, .16, .05), STEEL, .004, .2); box(cell, 'concrete', W(u, 2.32, .10), S(1.3, .14, .24), CONC, .01, .4)
            y = y0 + (G if y0 == 0 else .4)
            while y + 2.6 < H - .1:
                c = y + 1.45
                if clear(u, c, ww / 2 + .1, wh / 2 + .1) and r.random() < .93:
                    on = r.random() < lit; box(cell, 'metalpaint', W(u, c, .015), S(ww + .14, wh + .14, .05), IRON, .004, .22, skip=((2 if axis == 'x' else 0, -sg),)); fl = r.choice((1, 1, 1, .2, .37)) if on else 1
                    sign(cell, 'win', r.choice(('w0', 'w1', 'w2', 'w3', 'w4', 'w5')) if on else 'blank', W(u, c, .045), N, ww, wh, (r.uniform(.5, 1),) * 3 if on else (1, 1, 1), fl)
                    if not on: box(cell, 'metalpaint', W(u + r.choice((-.18, 0, .18)) * ww, c, .055), S(.06, wh, .035), (.20, .21, .21, .7), 0, .15); box(cell, 'metalpaint', W(u, c + wh * .22, .055), S(ww, .05, .035), (.20, .21, .21, .7), 0, .15); r.random() < .35 and box(cell, 'metalpaint', W(u, c + wh * .5 - wh * .18, .05), S(ww, wh * .36, .02), (.12, .12, .11, .4), 0, .2); box(cell, 'concrete', W(u, c - wh / 2 - .1, .07), S(ww + .3, .07, .16), CONC, .008, .25)
                    if on and y < 8: lamp('area', W(u, c, .16), 9, (1, .62, .32), group='on', dir=list(N), size=[ww * .9, wh * .9])
                    if r.random() < ac and y < 9.5: v = u + r.choice((-1, 1)) * (ww / 2 + .02) * .3; aircon(cell, W, S, v, c - wh / 2 - .74)
                y += 3.05
        if r.random() < .85:      # 排水管
            u = a + .32; B.cyl(cell, 'metalpaint', W(u, y0 + .1, .09), W(u, H - .2, .09), .055, 8, r.choice((IRON, RUSTY, STEEL)), .25); [box(cell, 'metalpaint', W(u, q, .05), S(.16, .05, .10), IRON, .004, .12) for q in (y0 + 1.2, y0 + 4.2, y0 + 7.4) if q < H]
        if y0 == 0 and H > 6: box(cell, 'concrete', W((a + b) / 2, 3.42, .13), S(b - a - .02, .16, .26), (.25, .25, .26, .6), .012, .45)
        box(cell, 'concrete', W((a + b) / 2, H - .10, .12), S(b - a, .20, .24), (.25, .25, .26, .55), .012, .3)
    if solid:
        k = [(u0, u1, y0, H)] if not holes else [(u0, holes[0][0], y0, H), (holes[0][1], u1, y0, H), (holes[0][0], holes[0][1], holes[0][3], H)]
        for a, b, c, d in k: m = W((a + b) / 2, (c + d) / 2, -deep / 2); h = S((b - a) / 2, (d - c) / 2, deep / 2); B.collide(m, h, 'plaster')


def aircon(cell, W, S, u, y):
    """外掛冷氣：外殼、扇葉護網、托架。全在三公尺以上，不需要更細。"""
    box(cell, 'metalpaint', W(u, y + .28, .25), S(.86, .56, .32), r.choice(((.36, .37, .36, .7), (.28, .30, .31, .8), (.40, .37, .31, .9))), .012, .35); B.cyl(cell, 'metalpaint', W(u - .14, y + .28, .40), W(u - .14, y + .28, .425), .22, 14, (.02, .022, .025, .3), .2, True)
    for k in (-.12, 0, .12): box(cell, 'metalpaint', W(u - .14, y + .28 + k, .43), S(.44, .018, .012), STEEL, 0, .08)
    for s_ in (-1, 1): box(cell, 'metalpaint', W(u + s_ * .3, y - .03, .22), S(.04, .05, .42), RUSTY, 0, .15)


def cable(cell, p, q, sag=.5, rad=.012, n=8):
    p, q = Vector(p), Vector(q); a = [p.lerp(q, k / n) - UP * sag * (1 - (2 * k / n - 1) ** 2) for k in range(n + 1)]; [B.cyl(cell, 'metalpaint', u, v, rad, 5, DARK, .06) for u, v in zip(a, a[1:])]


def grate(cell, axis, at, u0, u1):
    """路邊排水溝蓋：一條深色鐵柵。"""
    W = (lambda u, n: (u, .008, at + n)) if axis == 'x' else (lambda u, n: (at + n, .008, u)); S = (lambda a, d: (a, .014, d)) if axis == 'x' else (lambda a, d: (d, .014, a)); box(cell, 'metal', W((u0 + u1) / 2, 0), S(u1 - u0, .34), (.03, .03, .035, .6), .002, .4)
    u = u0 + .06
    while u < u1: box(cell, 'metal', (W(u, 0)[0], .017, W(u, 0)[2]), S(.03, .32), IRON, .002, .05); u += .16


def vend(cell, x, z, n, power=26):
    """自動販賣機。"""
    n = Vector(n); s = (1.0, 1.86, .72) if abs(n.z) > .5 else (.72, 1.86, 1.0); box(cell, 'metalpaint', (x, .95, z), s, (.10, .13, .15, .5), .02, .7, 'metal'); c = Vector((x, 1.0, z)) + n * .365; sign(cell, 'win', 'vend', c, n, .92, 1.72, (1.5, 1.5, 1.5)); lamp('area', c + n * .1, power, (.45, .85, 1), group='on', dir=list(n), size=[.8, 1.5])


def stall(cell, x, z, yaw, key='h_noodle', col=AMB):
    """路邊攤：檯面、棚架、燈箱。棚頂是髒帆布。"""
    M = T(x, 0, z) @ RY(yaw); R3 = M.to_3x3(); P = lambda a, b, c: tuple(M @ Vector((a, b, c)))
    def bx(mat, c, s, k, hit=None, M2=Matrix.Identity(4), lm=.5): m = M @ T(*c) @ M2; B.box(cell, mat, s, m, .01, k, lm); q = m.to_quaternion(); hit and B.collide(m.translation, [v / 2 for v in s], hit, None, (q.x, q.y, q.z, q.w))
    bx('metalpaint', (0, .48, 0), (2.4, .96, .78), TEAL, 'metal'); bx('metal', (0, .98, 0), (2.5, .05, .88), STEEL, None); [bx('metalpaint', (a, 1.15, b), (.05, 2.3, .05), IRON) for a in (-1.2, 1.2) for b in (-.42, .62)]
    bx('metalpaint', (0, 2.34, .22), (2.8, .035, 1.75), (.20, .05, .09, .7), None, RX(9)); c = P(0, 2.02, .70); n = R3 @ Vector((0, 0, 1)); m = M @ T(0, 2.02, .64); B.box(cell, 'metalpaint', (1.9, .46, .10), m, .01, DARK, .2); sign(cell, 'neon', key, c, n, 1.8, .40, (.5, .5, .5)); lamp('area', Vector(c) + n * .1, 14, col, group='on', dir=list(n), size=[1.6, .35])
    B.cyl(cell, 'emi_bulb', P(.3, 1.86, .05), P(.3, 1.98, .05), .05, 10, (1, 1, 1, 1), .2, True); lamp('point', P(.3, 1.78, .05), 34, col, group='on', r=.05)
    for a in (-.7, -.2): B.cyl(cell, 'metal', P(a, 1.0, -.05), P(a, 1.22, -.05), .15, 14, STEEL, .3, True)
    return P


def awning(cell, axis, at, sg, u, w, y, d=.95, col=(.10, .11, .13, .6)):
    m = T(*((u, y, at + sg * d / 2) if axis == 'x' else (at + sg * d / 2, y, u))); R = (RX(12 * sg) if axis == 'x' else Matrix.Rotation(math.radians(-12 * sg), 4, 'Z')); B.box(cell, 'metalpaint', (w, .04, d) if axis == 'x' else (d, .04, w), m @ R, .006, col, .5)


def parapet(cell, x0, x1, z0, z1, h=1.05, y=RF):
    c = ((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2); s = (x1 - x0, h, z1 - z0); box(cell, 'concrete', c, s, CONC, .012, .8, 'concrete'); box(cell, 'concrete', (c[0], y + h + .03, c[2]), (s[0] + .08, .07, s[2] + .08), (.36, .37, .37, .5), .012, .6); fence(x0, x1, z0, z1, y)


def bigac(cell, x, z, w, dp, h, y=RF):
    """屋頂空調主機：掩體。"""
    box(cell, 'metalpaint', (x, y + h / 2 + .06, z), (w, h, dp), (.22, .25, .26, .6), .02, .8, 'metal')
    for i in range(6):
        for s in (-1, 1): box(cell, 'metalpaint', (x, y + .28 + i * (h - .4) / 5, z + s * (dp / 2 + .012)), (w - .24, .035, .03), DARK, .004, .2)
    for a in (-.24, .24): B.cyl(cell, 'metalpaint', (x + w * a, y + h + .06, z), (x + w * a, y + h + .14, z), min(.34, dp * .36), 18, DARK, .3, True)


# ───────────── 房間
def room(n, x0, x1, z0, z1, fl='floor_l5_asph', H=16., y=0., low=(.14, .15, .155), zone='city', **k): A.room(n, x0, x1, z0, z1, low, zone, fl, up=(.22, .24, .25), H=H, y=y, ceil=False, **k)
room('A1', -33, -29.4, 6, 26, 'floor_l5_pave'); room('A2', -33, -20, 1.6, 6, 'floor_l5_pave')
room('S1', -20, -6, -6, 6); room('S2', -6, 8, -6, 6); room('S3', 8, 22, -6, 6)
A.room('M1', 22.2, 30, -7, 7, (.105, .135, .140), 'ward', 'floor_tile', up=(.25, .28, .28), H=4.0, clm=.5); A.room('M2', 30.2, 37, -7, 7, (.13, .135, .135), 'basement', 'floor_conc', up=(.24, .26, .26), H=4.0, clm=.5)
A.room('E1', 32.0, 34.6, -9.8, -7.2, (.1, .1, .1), 'corridor', 'floor_conc', H=2.6); A.room('E2', 14.7, 17.3, -28.9, -26.3, (.1, .1, .1), 'corridor', 'floor_conc', H=2.6, y=RF)
room('R1', 9.8, 22, -26, -6.2, 'floor_conc', 9, RF); room('R2', -20, 4, -30, -6.2, 'floor_conc', 9, RF); A.room('BR', 4, 9.8, -19.6, -16.4, (.12, .15, .16), 'corridor', 'floor_conc', up=(.22, .25, .26), H=2.7, y=RF)
for n in ('R1', 'R2'): A.rooms[n]['flm'] = .8
A.portal('A2', 'A1', 'x', 6, -31.2, 3.6, 14); A.portal('A2', 'S1', 'z', -20, 3.8, 4.4, 14); A.portal('S1', 'S2', 'z', -6, 0, 12, 16); A.portal('S2', 'S3', 'z', 8, 0, 12, 16)
for a, b, x0, x1 in (('R2', 'S1', -20, -6), ('R2', 'S2', -6, 4), ('R1', 'S2', 9.0, 9.8), ('R1', 'S3', 9.8, 22)):
    if b != 'S2' or a == 'R2': A.portal(a, b, 'x', -6.1, (x0 + x1) / 2, x1 - x0, 9, RF, only=a)      # 從街上抬頭只看得到女兒牆外側（畫在街道那幾間）
A.portal('R1', 'R2', 'z', 6.9, -13, 26, 9, RF)      # 兩片屋頂隔著空隙互相看得到
A.doors.append(dict(c=[22.1, 1.5, 0], w=3.2, h=3.0, a='S3', b='M1', ax='z', y0=0, kind='hole', gate='shop'))

# ───────────── 雨巷
facade('A1', 'z', -33, 1, 6, 26, 11, lit=.10, ac=.6); facade('A1', 'z', -29.4, -1, 6, 26, 12, lit=.10, ac=.6); facade('A1', 'x', 26, -1, -33, -29.4, 9, lit=0, gf='')
facade('A2', 'z', -33, 1, 1.6, 6, 11, lit=.1); facade('A2', 'x', 1.6, 1, -33, -20, 11, lit=.12, ac=.5); facade('A2', 'x', 6, -1, -29.4, -20, 12, lit=.12, ac=.5)
for x0, x1, z, y in ((-33, -29.4, 20.5, 6.4), (-33, -29.4, 13.2, 5.6), (-33, -29.4, 9.4, 7.2)): cable('A1', (x0, y, z), (x1, y + .5, z + .8), .35); cable('A1', (x0, y + .3, z + .3), (x1, y + .2, z - .5), .5)
for i in range(6): cable('A2', (-31 + i * 2.1, 5.6 + r.random() * 2, 1.6), (-30.2 + i * 2.1, 5.8 + r.random() * 2, 6), .4)
panel_sign('A1', 'neon', 'v_inn', (-32.12, 4.3, 14.6), (0, 0, 1), .85, 2.55, 34, CY, two=True); box('A1', 'metalpaint', (-32.8, 5.2, 14.54), (.5, .06, .06), IRON); box('A1', 'metalpaint', (-32.8, 3.5, 14.54), (.5, .06, .06), IRON)
panel_sign('A2', 'neon', 'v_drug', (-26.4, 4.6, 2.35), (1, 0, 0), .8, 2.4, 40, MAG, two=True); box('A2', 'metalpaint', (-26.46, 5.4, 1.8), (.06, .06, .5), IRON); box('A2', 'metalpaint', (-26.46, 3.8, 1.8), (.06, .06, .5), IRON)
panel_sign('A2', 'neon', 'h_24', (-32.86, 3.0, 3.6), (1, 0, 0), 2.0, .5, 16, CY, .08, fl=.3)
box('A1', 'emi_lamp', (-29.62, 3.0, 23.4), (.30, .08, .16), (1, 1, 1, 1), .006, .2); box('A1', 'metalpaint', (-29.52, 3.08, 23.4), (.34, .07, .2), DARK); lamp('area', (-29.66, 2.92, 23.4), 24, (.75, .9, 1), group='on', yaw=0, size=[.28, .14])
box('A2', 'emi_red', (-21.0, 3.1, 5.82), (.12, .12, .12), (1, 1, 1, 1), .02, .2); lamp('point', (-21.0, 3.1, 5.6), 5, RED, r=.05)
vend('A1', -29.80, 11.2, (-1, 0, 0)); vend('A2', -23.6, 5.62, (0, 0, -1), 20)
for n, x, z, a in (('trashbag', -32.5, 21.4, 20), ('trashbag', -32.3, 20.7, 140), ('trashbag', -29.9, 17.2, 60), ('pcrate', -32.6, 18.0, 88), ('monobloc', -29.95, 19.4, -70), ('trashbag', -32.4, 8.0, 80), ('trashbag', -31.9, 2.2, 10), ('trashbag', -32.5, 2.6, 200), ('monobloc', -25.2, 5.3, 160), ('monobloc', -27.4, 5.2, 200)): D.prop('A1' if z > 6 else 'A2', n, x, z, a)
D.prop('A1', 'pcrate', -32.6, 18.0, 82, .28, hit=False); D.prop('A1', 'utilbox', -32.55, 11.6, 90); D.prop('A1', 'trashcan', -29.8, 8.4, 90); D.prop('A1', 'crate', -30.2, 14.4, 8); D.prop('A1', 'crate', -30.2, 14.4, 2, .39, hit=True); D.prop('A2', 'utilbox', -21.0, 1.98, 0); D.prop('A1', 'manhole', -31.3, 16.0, 12, -.045, hit=False); D.prop('A2', 'manhole', -24.8, 3.8, 40, -.045, hit=False)
stall('A2', -28.6, 2.5, 0); D.prop('A1', 'cctv', -29.62, 25.2, -90, 3.4, hit=False); grate('A1', 'z', -29.75, 6.2, 25.8); grate('A2', 'x', 5.7, -29, -20.2)

# ───────────── 不夜街：東端整面牆是一隻眼睛
facade('S1', 'z', -20, 1, -6, 1.6, 14, lit=.2)
for n, a, b in (('S1', -20, -6), ('S2', -6, 8), ('S3', 8, 22)):
    facade(n, 'x', -6, 1, a, b, RF - .1, lit=.17); facade(n, 'x', 6, -1, a, b, 11, lit=.15); grate(n, 'x', -5.1, a, b); grate(n, 'x', 5.1, a, b)
    box(n, 'concrete', ((a + b) / 2, 11.0, 10), (b - a, .3, 8), (.12, .125, .13, .5), .02, .25)      # 南側樓頂，從屋頂看得到
    for x, w, h in ((a + 3, 2.2, 1.3), (a + 9.5, 3.0, 2.2)): box(n, 'metalpaint', (x, 11.1 + h / 2, 10.5 + r.random()), (w, h, 1.6), r.choice((TEAL, IRON, STEEL)), .03, .3)
facade('S3', 'z', 22, -1, -6, 6, RF - .1, lit=.0, gf='', holes=[(-1.6, 1.6, 0, 3.0)], deep=.05); box('S3', 'concrete', (26.0, 11.0, 0), (8, .3, 12), (.12, .125, .13, .5), .02, .2)
sign('S3', 'ad', 'ad_eye', (21.70, 7.9, 0), (-1, 0, 0), 9.6, 4.8); MIR['S3:ad_eye'] = dict(c=[21.7, 7.9, 0, 1], r=[0, 1, 4.8, 2.4], u=[0, 1 - 10 / 16, .5, .25], f=[255, 0]); lamp('area', (21.55, 7.9, 0), 520, (.22, 1, .42), group='on', dir=[-1, -.12, 0], size=[9.2, 4.5])
for y in (5.42, 10.38): box('S3', 'metalpaint', (21.80, y, 0), (.36, .16, 9.9), DARK, .01, .3)
for z in (-4.88, 4.88): box('S3', 'metalpaint', (21.80, 7.9, z), (.36, 5.1, .16), DARK, .01, .3)
panel_sign('S3', 'neon', 'h_lend', (21.72, 3.92, 0), (-1, 0, 0), 4.0, 1.0, 70, MAG)
for s in (-1, 1): box('S3', 'concrete', (21.86, 1.5, s * 1.78), (.34, 3.0, .34), CONC, .015, .6)
A.gate('shop', 'S3', 'z', 21.98, 0, 3.2, 3.0, col=(.15, .18, .19, .7))
panel_sign('S1', 'neon', 'v_pawn', (-13.1, 6.0, -4.95), (-1, 0, 0), 1.15, 3.45, 70, CY, two=True); panel_sign('S1', 'neon', 'v_lend', (-17.6, 5.8, 5.0), (-1, 0, 0), 1.1, 3.3, 66, MAG, two=True, fl=.45)
panel_sign('S2', 'neon', 'v_drug', (3.6, 6.4, 4.95), (-1, 0, 0), 1.15, 3.45, 70, MAG, two=True); panel_sign('S3', 'neon', 'v_inn', (12.6, 6.6, -4.95), (-1, 0, 0), 1.1, 3.3, 66, CY, two=True, fl=.6)
for n, x, y, z in (('S1', -13.16, 6.0, -5.75), ('S1', -17.66, 5.8, 5.75), ('S2', 3.54, 6.4, 5.75), ('S3', 12.54, 6.6, -5.75)):
    for d in (-1.2, 1.2): box(n, 'metalpaint', (x, y + d, z), (.07, .07, .6), IRON, .004, .15)
panel_sign('S1', 'neon', 'h_repair', (-9.4, 3.1, 5.70), (0, 0, -1), 2.4, .6, 22, CY, .14); panel_sign('S2', 'neon', 'h_24', (-2.4, 3.1, -5.70), (0, 0, 1), 2.4, .6, 20, CY, .12, fl=.7); panel_sign('S3', 'neon', 'h_noodle', (17.2, 3.1, 5.70), (0, 0, -1), 2.4, .6, 26, AMB, .14)
panel_sign('S1', 'ad', 'ad_chair', (-19.78, 7.4, -2.4), (1, 0, 0), 4.2, 4.2, 95, MAG, .2); panel_sign('S1', 'ad', 'ad_face', (-12.0, 14.0, 8.6), (0, 0, -1), 5.4, 5.4, 150, MAG, .24)
for x in (-14.2, -9.8): B.cyl('S1', 'metalpaint', (x, 11.1, 9.0), (x, 16.4, 9.0), .08, 8, IRON, .15); B.cyl('S1', 'metalpaint', (x, 11.1, 10.6), (x, 15.6, 9.0), .06, 8, IRON, .15)
# 橫跨街道的鋼架
for x in (1.2, 1.9):
    for y in (5.5, 6.5): box('S2', 'metalpaint', (x, y, 0), (.12, .12, 11.9), IRON, .01, .3)
for i in range(12): z = -5.5 + i; box('S2', 'metalpaint', (1.2, 6.0, z), (.06, 1.36, .06), IRON, .006, .12, M=RX(42 if i % 2 else -42)); box('S2', 'metalpaint', (1.55, 5.5, z), (.7, .05, .06), IRON, .006, .1)
panel_sign('S2', 'neon', 'h_no', (1.06, 5.0, -1.6), (-1, 0, 0), 3.0, .75, 26, RED, .16)
for i in range(9): x = -18.5 + i * 4.6 + r.uniform(-.8, .8); cable('S1' if x < -6 else 'S2' if x < 8 else 'S3', (x, 6.6 + r.random() * 2.4, -6), (x + r.uniform(-1.6, 1.6), 6.6 + r.random() * 2.4, 6), r.uniform(.4, .9), .014)
for n, x, z, a in (('S1', -7.6, -5.3, 0), ('S3', 9.6, 5.3, 180)):      # 路燈
    D.prop(n, 'lamppost', x, z + (1.0 if a == 0 else -1.0), a, hit=False); B.collide((x, 1.6, z), (.12, 1.6, .12), 'metal'); s = 1 if a == 0 else -1; lamp('spot', (x, 4.85, z + s * 1.75), 120, (.78, .90, 1), group='on', dir=[0, -1, .08 * s], angle=118, r=.12)
# 掩體與雜物
for n, x, z, a in (('S1', -13.8, -2.7, 84), ('S2', 2.6, 3.0, 97), ('S3', 14.4, -2.8, 80)): D.prop(n, 'covcar', x, z, a)
for n, x, z, a in (('S1', -6.9, .6, 88), ('S1', -7.1, -1.6, 97), ('S2', -1.6, -1.3, 12), ('S3', 9.4, 1.4, 92), ('S3', 9.2, -.8, 84), ('S3', 18.6, 2.5, 70), ('S3', 18.9, -2.4, 104)): D.prop(n, 'barrier', x, z, a, col=(.52, .55, .58))
stall('S1', -11.4, 3.4, 180, 'h_noodle'); stall('S2', 5.4, -3.6, 0, 'h_repair', CY); vend('S1', -15.6, 5.55, (0, 0, -1)); vend('S2', -4.6, -5.55, (0, 0, 1)); vend('S3', 20.9, -5.45, (0, 0, 1), 20)
for n, x, z, a in (('trashbag', -19.3, -5.2, 0), ('trashbag', -18.6, -5.4, 90), ('trashcan', -9.0, -5.4, 0), ('pcrate', -10.0, 2.3, 10), ('monobloc', -12.4, 1.9, 190), ('monobloc', -10.6, 1.6, 150), ('utilbox', -4.0, 5.55, 180), ('trashbag', -2.7, 5.4, 30), ('trashbag', -2.2, 5.2, 120), ('pcrate', 6.9, -4.9, 40), ('monobloc', 4.4, -2.0, -20), ('utilbox', 11.0, 5.55, 180), ('trashcan', 13.2, 5.4, 180), ('trashbag', 16.0, -5.3, 50), ('crate', 16.6, 4.7, 4), ('carton', 15.5, 4.9, 30)): D.prop('S1' if x < -6 else 'S2' if x < 8 else 'S3', n, x, z, a)
D.prop('S3', 'crate', 16.6, 4.7, 12, .39)
for n, x, z in (('S1', -16.2, .6), ('S2', -3.2, 1.8), ('S3', 12.2, .4)): D.prop(n, 'manhole', x, z, 20, -.045, hit=False)
for n, x, z, a in (('S1', -8.2, 5.8, 180), ('S2', 6.2, -5.8, 0), ('S3', 21.6, 5.4, -90)): D.prop(n, 'cctv', x, z, a, 3.75, hit=False)
sign('S1', 'win', 'notice', (-15.6 - 1.4, 1.6, 5.86), (0, 0, -1), .7, .7, (.5, .5, .5))

# ───────────── 借物行：前面是店，後面是倉庫。架上掛的都是「可借出」
A.blob(29.9, 3.2, -4.5, 1.1, .9); A.blob(36.9, .5, 3.5, 1.3, 1.1); A.blob(26, 4, 6.9, 1.2, 1.0)
hole = lambda u, w, h: dict(kind='hole', u=u, w=w, h=h)
A.wall('z', 22.1, -7, 7, None, 'M1', [hole(0, 3.2, 3.0)], th=.2, H=4.0); A.wall('x', -7.1, 22.2, 30.1, None, 'M1', H=4.0); A.wall('x', 7.1, 22.2, 37.1, 'M1', None, H=4.0); A.wall('z', 30.1, -7, 7, 'M1', 'M2', [dict(kind='door', u=3.2, w=1.7, h=2.4, leaf=[]), hole(-4.4, 2.0, 2.3)], H=4.0); D.jag('M2', 'z', 30.1, hole(-4.4, 2.0, 2.3), .2)
A.wall('x', 7.1, 30.1, 37.1, 'M2', None, H=4.0, faces=True); A.wall('z', 37.1, -7, 7, 'M2', None, H=4.0); A.wall('x', -7.1, 30.1, 37.1, 'E1', 'M2', [hole(33.3, 1.7, 2.3)], H=4.0)
for x, z, w in ((26.2, -3.4, 3.2), (26.2, 3.2, 3.2)): box('M1', 'metalpaint', (x, 3.92, z), (w, .06, .22), DARK, .006, .3); box('M1', 'emi_tube', (x, 3.87, z), (w - .2, .05, .12), (1, 1, 1, 1), .01, .2); lamp('area', (x, 3.82, z), 42, (.62, .95, 1), group='on', yaw=0, size=[w - .2, .12])
box('M2', 'emi_tube', (33.4, 3.87, 1.6), (.12, .05, 3.0), (1, 1, 1, 1), .01, .2); box('M2', 'metalpaint', (33.4, 3.93, 1.6), (.24, .06, 3.2), DARK, .006, .3); lamp('area', (33.4, 3.82, 1.6), 30, (.62, .95, 1), group='on', yaw=0, size=[.12, 2.8])
panel_sign('M1', 'neon', 'h_lend', (29.93, 3.2, 0), (-1, 0, 0), 3.2, .8, 26, MAG, .08); box('M1', 'woodpaint', (28.4, .52, -.4), (.7, 1.04, 4.2), (.13, .10, .09, .6), .012, .9, 'wood'); box('M1', 'woodpaint', (28.4, 1.06, -.4), (.86, .05, 4.36), (.20, .16, .13, .5), .01, .8)
for z, n, a in ((-6.7, 'shelf', 0), (6.7, 'shelf', 180)):
    for x in (24.0, 25.2, 26.4, 27.6): D.prop('M1', n, x, z, a); sign('M1', 'win', 'tag', (x, 2.24, z + (.27 if a == 0 else -.27)), (0, 0, 1 if a == 0 else -1), .42, .21, (.5, .5, .5))
for x, z, a in ((25.0, -2.6, 90), (25.0, 2.4, 90)): D.prop('M1', 'bookcase', x, z, a); D.prop('M1', 'bookcase', x + .64, z, a + 180)
for n, x, z, a, y in (('suitcase', 24.0, -6.62, 5, .82), ('medbox', 25.2, -6.65, 0, 1.25), ('suitcase', 26.4, 6.62, 180, .82), ('ammobox', 27.6, -6.62, 90, .82), ('medbox', 28.35, -1.4, 80, 1.09), ('ammobox', 28.3, .9, 20, 1.09)): D.prop('M1', n, x, z, a, y, hit=False)
for n, x, z, a in (('monobloc', 29.3, .4, -90), ('carton', 23.0, 5.9, 20), ('carton', 23.4, -6.2, 70), ('wheelchair', 27.4, 4.6, 130)): D.prop('M1', n, x, z, a)
sign('M1', 'win', 'notice', (29.98, 1.7, 1.7), (-1, 0, 0), .8, .8, (.5, .5, .5))
for z in (5.7, 1.0, -1.0, -5.4): D.prop('M2', 'locker', 36.6, z, -90)
for n, x, z, a in (('ecabinet', 30.65, -1.6, 90), ('ecabinet', 30.65, .2, 90), ('trolley', 32.6, 4.2, 20), ('crate', 33.2, -1.2, 86), ('crate', 33.3, -2.4, 95), ('gurney', 34.0, 5.6, 4), ('barrel', 31.0, 6.4, 0), ('carton', 32.0, 6.5, 40), ('utilbox', 31.4, -6.72, 0)): D.prop('M2', n, x, z, a)
D.prop('M2', 'crate', 33.25, -1.3, 80, .39); box('M2', 'emi_red', (35.0, 1.35, -6.96), (.10, .16, .05), (1, 1, 1, 1), .01, .2); box('M2', 'metalpaint', (35.0, 1.35, -6.985), (.18, .30, .05), STEEL, .008, .3); lamp('point', (35.0, 1.35, -6.75), 2.5, RED, r=.04); sign('M2', 'bat', 'h_exit', (33.3, 2.72, -6.97), (0, 0, 1), 1.0, .5); lamp('area', (33.3, 2.72, -6.85), 5, GRN, dir=[0, -.3, 1], size=[.9, .4])


def cabin(n, x0, z0, y, gate):
    """電梯車廂：兩個一模一樣，門都朝南。"""
    x1, z1 = x0 + 2.6, z0 + 2.6; cx = (x0 + x1) / 2; k = (.20, .22, .23, .35)
    for x in (x0 + .02, x1 - .02): box(n, 'metalpaint', (x, y + 1.3, (z0 + z1) / 2), (.04, 2.6, 2.6), k, .004, .8); B.collide((x + (.13 if x > cx else -.13), y + 1.3, (z0 + z1) / 2), (.15, 1.3, 1.5), 'plaster')
    box(n, 'metalpaint', (cx, y + 1.3, z0 + .02), (2.6, 2.6, .04), k, .004, .8); B.collide((cx, y + 1.3, z0 - .11), (1.6, 1.3, .15), 'plaster')
    for x in (x0 + .07, x1 - .07): B.cyl(n, 'metal', (x, y + .95, z0 + .2), (x, y + .95, z1 - .3), .022, 8, STEEL, .2)
    B.cyl(n, 'metal', (x0 + .2, y + .95, z0 + .08), (x1 - .2, y + .95, z0 + .08), .022, 8, STEEL, .2); box(n, 'emi_cab', (cx, y + 2.57, (z0 + z1) / 2), (1.3, .03, .5), (1, 1, 1, 1), .004, .3); lamp('area', (cx, y + 2.53, (z0 + z1) / 2), 26, (.86, .95, 1), yaw=0, size=[1.2, .45])
    box(n, 'metalpaint', (x1 - .06, y + 1.25, z1 - .45), (.04, .5, .22), STEEL, .006, .4); [box(n, 'emi_cab', (x1 - .085, y + 1.1 + i * .1, z1 - .45), (.01, .04, .04), (1, 1, 1, 1), .002, .05) for i in range(4)]; sign(n, 'bat', 'notice', (x0 + .05, 1.6 + y, z0 + 1.3), (1, 0, 0), .5, .5, (.35, .35, .35)); D.scatter(n, .15, 0, 0, [])
    A.gate(gate, n, 'x', z1 + .10, cx, 1.7, 2.3, y, 'slab', (.24, .26, .27, .4)); A.doors[-1 if gate == 'lift1' else -1]['gate'] = gate
cabin('E1', 32.0, -9.8, 0, 'lift1')
A.wall('x', -26.2, 9.8, 22, 'E2', 'R1', [hole(16.0, 1.7, 2.3)], H=3.4, y0=RF); cabin('E2', 14.7, -28.9, RF, 'lift2')

# ───────────── 屋頂：下電梯的這一棟
box('R1', 'concrete', (15.9, RF + 3.48, -26.35), (12.6, .16, .9), CONC, .02, .4); sign('R1', 'bat', 'h_exit', (16.0, RF + 2.75, -26.07), (0, 0, 1), 1.0, .5); lamp('area', (16.0, RF + 2.75, -25.9), 7, GRN, dir=[0, -.3, 1], size=[.9, .4])
parapet('S3', 9.8, 22, -6.5, -6.2); parapet('R1', 21.7, 22, -26, -6.5); parapet('R1', 9.8, 10.1, -26, -19.8); parapet('R1', 9.8, 10.1, -16.2, -6.5)
bigac('R1', 18.6, -20.2, 2.4, 1.1, 1.4); bigac('R1', 13.0, -20.8, 2.0, 1.1, 1.25); bigac('R1', 16.4, -14.2, 2.6, 1.2, 1.45); bigac('R1', 12.2, -10.4, 1.9, 1.0, 1.2)
box('R1', 'concrete', (19.8, RF + .55, -10.6), (1.6, 1.1, 3.0), CONC, .02, .7, 'concrete'); box('R1', 'concrete', (13.6, RF + .5, -16.8), (.4, 1.0, 2.6), CONC, .02, .7, 'concrete')
for z in (-23.5, -8.4): B.cyl('R1', 'metalpaint', (10.6, RF + .16, z), (21.2, RF + .16, z), .06, 8, RUSTY, .25)
for n, x, z, a in (('monobloc', 20.8, -24.6, 40), ('trashbag', 21.0, -25.3, 0), ('crate', 11.2, -23.2, 86), ('utilbox', 20.4, -25.55, 0), ('barrel', 11.0, -7.4, 0)): D.prop('R1', n, x, z, a)
box('R1', 'emi_lamp', (10.6, RF + 2.9, -25.95), (.30, .08, .16), (1, 1, 1, 1), .006, .2); lamp('area', (10.6, RF + 2.82, -25.8), 26, (.75, .9, 1), group='on', yaw=0, size=[.28, .14])
# 空隙：往下看是黑的
for x, s, z0, z1 in ((3.98, 1, -30, -6.2), (9.82, -1, -26, -6.2)): sheet('BR', 's_l5_tile', 'z', x, s, z0, z1, 3, RF - .05, (.30, .32, .34, .7), 2.2, .3); B.collide((x - s * .15, (3 + RF) / 2 - .1, (z0 + z1) / 2), (.14, (RF - 3) / 2 - .1, (z1 - z0) / 2), 'plaster')
box('BR', 'concrete', (6.9, 3.0, -16), (5.8, .1, 20), (.03, .03, .035, .6), .01, .15); [sign('BR', 'win', f'w{i % 6}', (4.02, 6 + i % 3 * 2.6, -28 + i * 2.6), (1, 0, 0), 1.3, 1.3, (.6, .6, .6)) for i in range(8) if i % 3]
# ───────────── 有頂天橋：兩側是整排窗
win = lambda u: dict(kind='window', u=u, w=1.15, h=1.35, sill=.95, rows=1)
for z, a, b in ((-19.7, None, 'BR'), (-16.3, 'BR', None)): A.wall('x', z, 4, 9.8, a, b, [win(4.9), win(6.3), win(7.7), win(9.0)], H=2.7, y0=RF)
for x, a, b, u0, u1 in ((3.9, 'R2', 'BR', -19.8, -16.2), (9.9, 'BR', 'R1', -19.8, -16.2)): A.wall('z', x, u0, u1, a, b, [hole(-18.0, 1.8, 2.3)], th=.2, H=2.7, y0=RF)
box('BR', 'concrete', (6.9, RF + 2.86, -18), (6.2, .2, 3.7), CONC, .02, .4); B.grid('BR', 'ceil', lambda u, v: (u, RF + 2.69, v), cuts(4, 9.8, [], 1), cuts(-19.6, -16.4, [], 1), (0, -1, 0), lambda p: (.3, .31, .31, .5)); box('BR', 'concrete', (6.9, RF - .2, -18), (6.0, .36, 3.6), CONC, .02, .4)
box('BR', 'emi_tube', (6.9, RF + 2.62, -18), (1.4, .05, .12), (1, 1, 1, 1), .01, .2); lamp('area', (6.9, RF + 2.57, -18), 14, (.62, .95, 1), group='on', yaw=0, size=[1.3, .12]); D.prop('BR', 'trashbag', 8.9, -19.2, 10); D.prop('BR', 'cctv', 9.65, -16.7, -90, 2.35, hit=False)

# ───────────── 通訊塔
TX, TZ = -9.0, -18.5
parapet('S1', -20, -6, -6.5, -6.2); parapet('S2', -6, 4, -6.5, -6.2); parapet('R2', -20, 4, -30, -29.7); parapet('R2', -20, -19.7, -29.7, -6.5); parapet('R2', 3.7, 4, -29.7, -19.8); parapet('R2', 3.7, 4, -16.2, -6.5)
box('R2', 'concrete', (TX, RF + .4, TZ), (4.0, .8, 4.0), CONC, .03, .9, 'concrete'); box('R2', 'concrete', (TX, RF + .86, TZ), (3.4, .14, 3.4), (.36, .37, .37, .5), .02, .7); fence(TX - 1.8, TX + 1.8, TZ - 1.8, TZ + 1.8, RF + .8, 3)
TH = 17.0; leg = lambda i, h: Vector((TX + (-1, 1, 1, -1)[i] * (1.45 - 1.1 * h), RF + .9 + TH * h, TZ + (-1, -1, 1, 1)[i] * (1.45 - 1.1 * h)))
for i in range(4): B.cyl('R2', 'metalpaint', leg(i, 0), leg(i, 1), .075, 8, (.30, .10, .08, .6), .25)
for k in range(11):
    a, b = k / 11, (k + 1) / 11
    for i in range(4): j = (i + 1) % 4; B.cyl('R2', 'metalpaint', leg(i, a), leg(j, b), .028, 5, IRON, .08); B.cyl('R2', 'metalpaint', leg(i, b), leg(j, b), .028, 5, IRON, .08)
for h, i in ((.46, 0), (.46, 2), (.66, 1), (.66, 3), (.8, 0)):      # 碟形天線
    p = leg(i, h); o = Vector((p.x - TX, 0, p.z - TZ)).normalized(); B.cyl('R2', 'metalpaint', p + o * .12, p + o * .42, .52, 18, WHITE, .3, True)
for h in (.35, .60, .85): c = [leg(i, h) for i in range(4)]; [B.cyl('R2', 'emi_sig', c[i] + (c[i] - Vector((TX, c[i].y, TZ))) * .12, c[(i + 1) % 4] + (c[(i + 1) % 4] - Vector((TX, c[i].y, TZ))) * .12, .035, 6, (1, 1, 1, 1), .1) for i in range(4)]
for h in (.35, .60): lamp('point', (TX, RF + .9 + TH * h, TZ), 150, CY, group='on', r=.5)
B.cyl('R2', 'metalpaint', leg(0, 1).lerp(leg(2, 1), .5), leg(0, 1).lerp(leg(2, 1), .5) + UP * 2.4, .05, 8, IRON, .1); box('R2', 'emi_red', (TX, RF + .9 + TH + 2.5, TZ), (.2, .28, .2), (1, 1, 1, 1), .04, .2); lamp('point', (TX, RF + 5.4, TZ), 16, RED, r=.1); box('R2', 'emi_red', (TX, RF + 5.0, TZ), (.16, .16, .16), (1, 1, 1, 1), .03, .2)
D.prop('R2', 'ecabinet', TX, TZ + 2.26, 0); sign('R2', 'bat', 'notice', (TX + .75, RF + 1.1, TZ + 2.01), (0, 0, 1), .4, .4, (.4, .4, .4))      # 總開關
FEED = [(-18.4, -9.4, 90), (1.6, -9.0, -90), (-17.6, -28.6, 0)]
for i, (x, z, a) in enumerate(FEED):      # 三座饋線箱：打壞才關得掉塔
    D.prop(f'R2|feed{i + 1}', 'utilbox', x, z, a, sc=(1.15, 1.15, 1.15)); f = RY(a) @ Vector((0, 0, 1)); p = Vector((x, RF + 1.98, z)) - f * .06; box('R2', 'metalpaint', p - f * .06, (1.1, .5, .1) if abs(f.z) > .5 else (.1, .5, 1.1), DARK, .01, .2); [B.cyl('R2', 'metalpaint', (x + (s if abs(f.z) > .5 else 0) - f.x * .33, RF, z + (0 if abs(f.z) > .5 else s) - f.z * .33), (x + (s if abs(f.z) > .5 else 0) - f.x * .33, RF + 2.2, z + (0 if abs(f.z) > .5 else s) - f.z * .33), .035, 8, IRON, .15) for s in (-.62, .62)]
    sign('R2', 'neon', 'h_feed', p, f, 1.0, .5, (.6, .6, .6)); lamp('area', p + f * .1, 16, (1, .5, .14), group='on', dir=list(f - UP * .4), size=[.9, .4])
    q0, q1 = Vector((x, RF + .05, z)), Vector((TX, RF + .05, TZ)); m = Vector((x, RF + .05, TZ + (2.3 if z > TZ else -2.3))); m2 = Vector((TX + (2.2 if x > TX else -2.2), RF + .05, m.z)); [B.cyl('R2', 'metalpaint', u + Vector((o, 0, o)), v + Vector((o, 0, o)), .045, 7, (.03, .03, .03, .2) if o else (.30, .20, .03, .5), .12) for u, v in ((q0, m), (m, m2)) for o in (0, .12)]
bigac('R2', -14.2, -13.2, 2.6, 1.2, 1.45); bigac('R2', -4.4, -10.6, 2.4, 1.1, 1.35); bigac('R2', -2.6, -23.6, 2.6, 1.2, 1.45); bigac('R2', -13.0, -25.2, 2.2, 1.1, 1.3); bigac('R2', .4, -14.0, 2.0, 1.1, 1.25)
box('R2', 'concrete', (-9.4, RF + .5, -9.6), (3.0, 1.0, .4), CONC, .02, .7, 'concrete'); box('R2', 'concrete', (-15.8, RF + .5, -19.6), (.4, 1.0, 3.0), CONC, .02, .7, 'concrete'); box('R2', 'concrete', (-7.0, RF + .5, -27.0), (2.6, 1.0, .4), CONC, .02, .7, 'concrete'); box('R2', 'concrete', (-2.2, RF + .5, -18.6), (.4, 1.0, 2.8), CONC, .02, .7, 'concrete')
panel_sign('S1', 'ad', 'ad_mast', (-14.4, RF + 4.0, -6.55), (0, 0, 1), 5.0, 5.0, 130, CY, .24)
for x in (-16.4, -12.4): B.cyl('S1', 'metalpaint', (x, RF, -6.95), (x, RF + 6.3, -6.95), .08, 8, IRON, .2); B.cyl('S1', 'metalpaint', (x, RF, -8.6), (x, RF + 5.2, -6.95), .06, 8, IRON, .2); B.collide((x, RF + 1, -7.2), (.1, 1, .35), 'metal')
for n, x, z, a in (('crate', -19.0, -16.0, 86), ('crate', 2.9, -27.4, 90), ('barrel', 3.0, -28.6, 0), ('trashbag', -19.1, -28.9, 0), ('monobloc', -11.8, -8.0, 170), ('utilbox', 3.2, -20.8, -90), ('pcrate', -11.0, -8.2, 40)): D.prop('R2', n, x, z, a)
for x, z, s in ((-19.4, -13.2, 1), (3.4, -13.0, -1), (3.4, -24.8, -1)): B.cyl('R2', 'metalpaint', (x, RF, z), (x, RF + 3.0, z), .04, 8, IRON, .2); box('R2', 'emi_lamp', (x + s * .22, RF + 2.98, z), (.34, .06, .16), (1, 1, 1, 1), .006, .2); lamp('area', (x + s * .22, RF + 2.92, z), 34, (.75, .9, 1), group='on', yaw=0, size=[.3, .14])

# ───────────── 地面：雨剛停，低的地方積水
def wet(n, base, pools, dens=.12, papers=2, pud=2):
    """整片潮濕：在 scatter 的頂點色上加一個底值。"""
    sl = A.slab
    def w(room, colf, step=.5): sl(room, lambda p, R: (lambda c: (c[0] * .45, min(1, max(c[1], base + .16 * math.sin(p[0] * .9 + 1.3 * p[2]) * math.sin(p[2] * .7 - p[0] * .3))), c[2], c[3]))(colf(p, R)), step)
    A.slab = w; D.scatter(n, dens, papers, pud, [], pools); A.slab = sl
wet('A1', .52, [(-30.9, 21.5, 1.3), (-31.4, 12.6, 1.5), (-31.0, 8.2, 1.1)], .22, 5); wet('A2', .52, [(-25.6, 4.2, 1.5), (-22.2, 3.6, 1.1)], .2, 4)
awning('S1', 'x', 6, -1, -14.4, 3.4, 2.95, 1.2, (.16, .05, .08, .7)); awning('S2', 'x', -6, 1, 2.0, 3.0, 2.95, 1.1, (.06, .12, .13, .7)); awning('S3', 'x', 6, -1, 12.2, 3.4, 2.95, 1.2, (.06, .11, .12, .7))
wet('S1', .60, [(-17.2, 2.6, 1.8), (-10.6, -1.0, 2.0), (-7.6, 3.6, 1.4)], .10, 4); wet('S2', .60, [(-3.6, .6, 2.0), (4.0, -.8, 2.1)], .10, 4); wet('S3', .60, [(11.6, -1.2, 1.9), (16.6, 1.0, 2.2), (20.4, -.4, 1.6)], .10, 4)
D.scatter('M1', .35, 14, 0, []); D.scatter('M2', .5, 8, 1, [], [(35, -3.6, 1.1)]); D.scatter('BR', .4, 3, 0, [])
wet('R1', .42, [(17.4, -17.2, 1.8), (12.0, -13.6, 1.3)], .2, 1); wet('R2', .42, [(-9.0, -13.4, 2.0), (-3.4, -14.6, 1.6), (-17.0, -23.6, 1.6), (-5.6, -25.0, 1.4)], .2, 2)
for n, p in dict(A1=(-31.2, 2.2, 14), A2=(-26, 2.4, 3.9), S1=(-12, 3.2, .4), S2=(-1, 3.2, 0), S3=(15, 3.2, 0), R1=(15.6, RF + 2.6, -17), R2=(-9, RF + 2.8, -12.6)).items(): A.rooms[n]['env'] = p

EMI = dict(emi_lamp=dict(base=[0, 0, 0], on=[46, 58, 66]), emi_tube=dict(base=[0, 0, 0], on=[26, 38, 40]), emi_bulb=dict(base=[0, 0, 0], on=[90, 54, 22]), emi_cab=dict(base=[22, 25, 27], on=[22, 25, 27]), emi_red=dict(base=[60, 4, 2], on=[60, 4, 2]), emi_sig=dict(base=[0, 0, 0], on=[4, 34, 46]))
SG = dict(sign_neon=dict(base=[0, 0, 0], on=[15, 15, 15]), sign_ad=dict(base=[0, 0, 0], on=[7, 7, 7]), sign_win=dict(base=[0, 0, 0], on=[5, 5, 5]), sign_bat=dict(base=[6, 6, 6], on=[6, 6, 6]))
sun = dict(dir=[.3, -.8, .4], color=[.6, .76, 1.0], strength=0, angle=2); sky = dict(color=[.34, .52, 1.0], strength=.035, dome=dict(far='l5_sky', tree=(.004, .005, .008), sky=(.030, .038, .062), el=(-10, 38), city=dict(base=[.10, 0, 0], on=[.42, .75, .8])))
M_ = lambda *k: [MIR[n] for n in k]
mirror = dict(A1=M_('A1:v_inn'), A2=M_('A2:v_drug', 'A2:h_24', 'S1:v_lend'), S1=M_('S3:ad_eye', 'S1:v_pawn', 'S1:v_lend', 'S1:ad_chair', 'S2:v_drug', 'S1:h_repair', 'S2:h_no', 'S1:ad_mast'), S2=M_('S3:ad_eye', 'S2:v_drug', 'S1:v_pawn', 'S3:v_inn', 'S1:ad_chair', 'S2:h_no', 'S2:h_24', 'S3:h_lend'), S3=M_('S3:ad_eye', 'S3:v_inn', 'S3:h_lend', 'S2:v_drug', 'S3:h_noodle', 'S1:ad_chair', 'S1:v_pawn'), M1=M_('M1:h_lend'), R2=M_('S1:ad_face'), R1=M_('S1:ad_face'))
ys = tuple(.4 + 1.36 * i for i in range(13))
D.export('l5', dict(name='不夜城', sun=sun, sky=sky, lamps=lamps, on=True, emi={**EMI, **SG}, sign='l5_sign', mirror=mirror, envRes=256, scan={'s_l5_tile': [1.1, .80], 's_l5_shut': [1.2, .85]}, floorScale=dict(floor_l5_asph=2.6, floor_l5_pave=1.8), albedo={**{k: (.05, .05, .05) for k in EMI}, **{k: (.03, .03, .03) for k in SG}, 'floor_l5_asph': (.05, .05, .052), 'floor_l5_pave': (.10, .098, .095), 's_l5_tile': (.105, .108, .11), 's_l5_shut': (.08, .085, .09), 'metalpaint': (.15, .16, .165), 'concrete': (.24, .245, .25), 'floor_tile': (.12, .12, .115)}, nav=[[-12, .5], [15.9, -24.6]], fog=dict(col=(.016, .019, .034), k=.016, near=5), sight=52, probe=dict(step=1.25, ys=ys)), size=2048 if FINAL else 1024, dens=44 if FINAL else 22)
print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props', len(lamps), 'lamps', len(B.col), 'cols')
