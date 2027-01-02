# -*- coding: utf-8 -*-
"""第六章的積木：灰泥木樑的樓房、彩瓦屋頂、圓塔、電線桿、水塔、闊葉樹。每棟都在自己的座標裡蓋（a＝沿著門面、h＝高、b＝朝外），再轉到街上。"""
import math
from mathutils import Matrix, Vector
from lib import cuts
T = lambda x, y, z: Matrix.Translation((x, y, z)); RO = lambda a, k: Matrix.Rotation(math.radians(a), 4, k)
WOOD, DARK, PALE, STONE, CREAM = (.56, .50, .42, .35), (.36, .32, .28, .45), (.74, .68, .56, .3), (.70, .58, .42, .4), (.5, .5, .5, .25)
TEAL, TERRA, BRICK, SLATE, OCHRE = (.11, .44, .38, .25), (.74, .27, .11, .25), (.60, .15, .09, .25), (.17, .25, .40, .25), (.78, .47, .15, .25)
WARM = (1, .62, .30); IRON = (.10, .095, .09, .5)
B = r = None; lamps = []; LOW = [False]      # LOW：背景的房子，省掉窗格和瓦當
def use(b): global B, r; B = b; r = b.rng
def lamp(kind, p, power, col=WARM, **k): lamps.append(dict(type=kind, p=list(p), power=power, color=list(col), **k))


class Fr:
    """一個立面的座標。yaw：0 朝南（+z）、90 朝東（+x）、-90 朝西、180 朝北。"""
    def __init__(s, cell, x, y, z, yaw=0): s.c = cell; s.yaw = yaw; s.M = T(x, y, z) @ RO(yaw, 'Y')
    def sub(s, a, h, b, yaw=0, cell=None): q = s.p(a, h, b); return Fr(cell or s.c, *q, s.yaw + yaw)
    def p(s, a, h, b): return s.M @ Vector((a, h, b))
    def n(s, a, h, b): return s.M.to_3x3() @ Vector((a, h, b))
    def box(s, mat, c, size, col=WOOD, ch=.01, lm=.3, hit=None, rot=None, uvs=.45, skip=()):
        B.box(s.c, mat, size, s.M @ T(*c) @ (rot or Matrix.Identity(4)), ch if min(size) > .19 else 0, col, lm, uvs=uvs, skip=skip)
        if hit: s.hit(c, size, hit)
    def trim(s, mat, c, size, col=DARK, ch=0, lm=.2, rot=None):
        """貼在牆上的木條：沒有倒角、不做背面。"""
        s.box(mat, c, size, col, ch, lm, rot=rot, skip=((2, -1),))
    def hit(s, c, size, surf='wood', tag=None):
        k = abs(round(s.yaw) % 180 - 90) < 1; B.collide(s.p(*c), (size[2] / 2, size[1] / 2, size[0] / 2) if k else [v / 2 for v in size], surf, tag)
    def cyl(s, mat, p, q, rad, seg=8, col=WOOD, lm=.2, caps=False): B.cyl(s.c, mat, s.p(*p), s.p(*q), rad, seg, col, lm, caps)
    def quad(s, mat, P, n, col, uvs, lm=.5):
        W = [s.p(*q) for q in P]; st = [(0, 0)]; u = (W[1] - W[0]); L = u.length or 1; u = u / L; v = (W[2] - W[0]) - u * (W[2] - W[0]).dot(u); v = v.normalized(); st = [((w - W[0]).dot(u), (w - W[0]).dot(v)) for w in W]; lo = min(a for a, _ in st); st = [(a - lo, b) for a, b in st]
        B.face(B.bucket(s.c, mat), W, s.n(*n), col, uvs, B.chart(max(a for a, _ in st), max(b for _, b in st), lm), st)
    def sheet(s, mat, a0, a1, h0, h1, b=0., col=CREAM, sc=2.6, lm=.6, sg=1):
        o = (r.random(), r.random()); k = B.chart(a1 - a0, h1 - h0, lm); bk = B.bucket(s.c, mat); us, vs = cuts(a0, a1, [], 1.8), cuts(h0, h1, [], 1.3)
        for u, u1 in zip(us, us[1:]):
            for v, v1 in zip(vs, vs[1:]): q = [(u, v), (u1, v), (u1, v1), (u, v1)]; B.face(bk, [s.p(x, y, b) for x, y in q], s.n(0, 0, sg), [(*col[:3], min(1, col[3] + .32 * max(0, 1 - (y - h0) / .7))) for _, y in q], [(x / sc + o[0], y / sc + o[1]) for x, y in q], k, [(x - a0, y - h0) for x, y in q])


def fence(x0, x1, z0, z1, y=0, h=4.2): B.collide(((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2), (max(.03, (x1 - x0) / 2), h / 2, max(.03, (z1 - z0) / 2)), 'clear', 'rail')


# ───────────── 屋頂
def roof(F, w, d, y, rise, tint, over=.7, along='a', hip=False, t=.11, side=.5, cream='s_l6_cream'):
    """瓦頂，蓋在 b＝0 到 -d 的房子上。along＝屋脊沿門面（a）或往裡（b）；hip＝四面斜。"""
    G = F.sub(0, 0, -d / 2, 0 if along == 'a' else 90); w, d = (w, d) if along == 'a' else (d, w); hd = d / 2 + over; ew = w / 2 + (over if hip else side); ye = y - rise * over / (d / 2); L = math.hypot(hd, rise + y - ye); rw = max(.05, w / 2 - d / 2) if hip else ew; dark = tuple(v * .8 for v in tint[:3]) + (.5,); o = r.random()
    for s in (-1, 1):
        up = (0, hd, s * (y + rise - ye)); us = cuts(-1, 1, [], .5)
        for dy, mat, c, n in ((t, 's_l6_tile', tint, up), (0, 's_l6_plank', DARK, tuple(-v for v in up))): P = [(-ew, ye + dy, s * hd), (ew, ye + dy, s * hd), (rw, y + rise + dy, 0), (-rw, y + rise + dy, 0)]; G.quad(mat, P, n, c, [(-ew / 1.5 + o, 0), (ew / 1.5 + o, 0), (rw / 1.5 + o, L / 1.4), (-rw / 1.5 + o, L / 1.4)], .45 if dy else .2)
        G.box('s_l6_tile', (0, ye + t * .55, s * hd), (ew * 2, .15, .07), dark, .02, .2)
        for i in range(0 if LOW[0] else int(ew * 2 / .25)): a = -ew + .125 + i * .25; G.cyl('s_l6_tile', (a, ye + t + .01, s * (hd - .05)), (a, ye + t - .01, s * (hd + .07)), .07, 6, tint, .06, True)
        if hip: E = ew; G.quad('s_l6_tile', [(s * E, ye + t, hd), (s * E, ye + t, -hd), (s * rw, y + rise + t, 0)], (s * (y + rise - ye), E - rw, 0), tint, [(-hd / 1.5, 0), (hd / 1.5, 0), (0, L / 1.4)], .45); G.quad('s_l6_plank', [(s * E, ye, hd), (s * E, ye, -hd), (s * rw, y + rise, 0)], (-s * (y + rise - ye), -(E - rw), 0), DARK, [(-hd, 0), (hd, 0), (0, L)], .2); G.box('s_l6_tile', (s * E, ye + t * .55, 0), (.07, .15, hd * 2), dark, .02, .2); [G.cyl('s_l6_tile', (s * E, ye + t, q * hd), (s * rw, y + rise + t, 0), .09, 6, dark, .15) for q in (-1, 1)]
        else:
            G.quad(cream, [(s * w / 2, y - .02, -d / 2), (s * w / 2, y - .02, d / 2), (s * w / 2, y + rise, 0)], (s, 0, 0), CREAM, [(0, 0), (d / 2.6, 0), (d / 5.2, rise / 2.6)], .5); an = math.degrees(math.atan2(y + rise - ye, hd))
            for q in (-1, 1): G.box('s_l6_plank', (s * (ew - .03), (ye + y + rise) / 2 + .02, q * hd / 2), (.07, .24, L), DARK, .01, .2, rot=RO(q * an, 'X'))
            G.box('s_l6_plank', (s * (w / 2 + .03), y + .04, 0), (.1, .18, d), DARK, .01, .2); G.box('s_l6_plank', (s * (w / 2 + .03), y + rise / 2, 0), (.1, rise, .14), DARK, .01, .2)
    G.cyl('s_l6_tile', (-rw, y + rise + t + .04, 0), (rw, y + rise + t + .04, 0), .13, 8, dark, .2, True)
    for s in (-1, 1): G.cyl('s_l6_tile', (s * (rw - .1), y + rise + t + .06, 0), (s * (rw + .05), y + rise + t + .10, 0), .19, 8, dark, .1, True)


def pent(F, a0, a1, y, dep, tint, fall=.42):
    """一、二樓之間的短瓦簷。"""
    L = math.hypot(dep, fall); o = r.random(); F.quad('s_l6_tile', [(a0, y - fall, dep), (a1, y - fall, dep), (a1, y, 0), (a0, y, 0)], (0, dep, fall), tint, [(a0 / 1.5 + o, 0), (a1 / 1.5 + o, 0), (a1 / 1.5 + o, L / 1.4), (a0 / 1.5 + o, L / 1.4)], .5); F.quad('s_l6_plank', [(a0, y - fall - .07, dep), (a1, y - fall - .07, dep), (a1, y - .07, 0), (a0, y - .07, 0)], (0, -dep, -fall), DARK, [(a0, 0), (a1, 0), (a1, L), (a0, L)], .25)
    F.box('s_l6_plank', ((a0 + a1) / 2, y - fall - .05, dep), (a1 - a0, .11, .06), DARK, .01, .2)
    for i in range(0 if LOW[0] else int((a1 - a0) / .25)): a = a0 + .125 + i * .25; F.cyl('s_l6_tile', (a, y - fall + .01, dep - .05), (a, y - fall - .01, dep + .06), .065, 6, tint, .08, True)
    for a in cuts(a0 + .15, a1 - .15, [], 1.9): F.box('s_l6_plank', (a, y - fall * .75 - .12, dep * .45), (.08, .09, dep), DARK, .006, .15)


def ring(cell, mat, cx, cz, prof, seg, col, a0=0., a1=360., uv=(2.6, 2.6), lm=.4):
    """旋轉面：prof＝[(半徑, 高)…] 由下往上、由外往內，面朝外。"""
    b = B.bucket(cell, mat); rm = max(p[0] for p in prof); arc = math.radians(a1 - a0); n = max(3, round(seg * (a1 - a0) / 360)); v0 = 0.
    for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
        L = math.hypot(r1 - r0, y1 - y0); ra = max(r0, r1); k = B.chart(ra * arc, L, lm); nr, ny = (y1 - y0) / L, (r0 - r1) / L
        for i in range(n):
            A, C = math.radians(a0) + arc * i / n, math.radians(a0) + arc * (i + 1) / n; f = lambda q, R_, y: Vector((cx + math.cos(q) * R_, y, cz + math.sin(q) * R_)); nn = lambda q: Vector((math.cos(q) * nr, ny, math.sin(q) * nr)); P = [f(A, r0, y0), f(C, r0, y0), f(C, r1, y1), f(A, r1, y1)]; N = [nn(A), nn(C), nn(C), nn(A)]; S = [(A, 0), (C, 0), (C, L), (A, L)]
            if r1 < 1e-3: P, N, S = P[:3], N[:3], S[:3]
            m = (A + C) / 2; B.face(b, P, nn(m), col, [(q * ra / uv[0], (v0 + l) / uv[1]) for q, l in S], k, [((q - math.radians(a0)) * ra, l) for q, l in S], N)
        v0 += L


def at(cell, cx, cz, R_, ang, y): a = math.radians(ang); return Fr(cell, cx + math.cos(a) * R_, y, cz + math.sin(a) * R_, 90 - ang)
def cone(cell, cx, cz, R_, r1, y, rise, tint, seg=28, t=.13, a0=0, a1=360):
    """圓塔上的一圈瓦簷，簷口有一圈瓦當。"""
    ring(cell, 's_l6_tile', cx, cz, [(R_, y), (R_, y + t), (R_ * .55 + r1 * .45, y + t + rise * .40), (r1, y + t + rise)], seg, tint, a0, a1, (1.5, 1.4), .4); ring(cell, 's_l6_plank', cx, cz, [(r1, y + .1), (R_, y)], seg, DARK, a0, a1, (2, 2), .15)
    n = 0 if LOW[0] else int(math.radians(a1 - a0) * R_ / .30)
    for i in range(n): F = at(cell, cx, cz, R_, a0 + (a1 - a0) * (i + .5) / n, y + t); F.cyl('s_l6_tile', (0, .02, -.06), (0, 0, .07), .08, 6, tint, .07, True)


def tower(cell, x, z, R_, y, tiers, tint, mat='s_l6_cream', lit=.3):
    """圓塔：一層層往上縮的灰泥圓筒，每層戴一圈瓦簷，頂上一支煙囪。tiers＝[(半徑, 高)…]"""
    LOW[0] = True
    for i, (R_, h) in enumerate(tiers):
        ring(cell, mat, x, z, [(R_, y), (R_, y + h)], 24, CREAM, lm=.35); ring(cell, 's_l6_plank', x, z, [(R_ + .07, y + h - .30), (R_ + .07, y + h - .08)], 24, DARK, lm=.12)
        for k in range(7): window(at(cell, x, z, R_, k * 51 + i * 20 + 8, y + h * .56), 0, 0, .62, .85, r.random() < lit, False)
        last = i == len(tiers) - 1; r1 = .32 if last else tiers[i + 1][0] - .05; cone(cell, x, z, R_ + .75, r1, y + h - .05, (R_ - r1) * (.55 if last else .5) + .35, tint, 24); y += h + (R_ - r1) * .5 + .30
    B.cyl(cell, 'metalpaint', (x, y - .3, z), (x, y + 1.0, z), .26, 12, (.30, .31, .30, .4), .2, True); ring(cell, 'metalpaint', x, z, [(.42, y + 1.0), (.0, y + 1.3)], 12, (.30, .31, .30, .4), lm=.1); LOW[0] = False


# ───────────── 立面
def window(F, a, h, w, H, lit=False, glow=True):
    """木框格子窗；lit＝裡面點著燈。"""
    F.trim('emi_paper' if lit else 's_l6_plank', (a, h, .02), (w, H, .03), (1, 1, 1, 1) if lit else (.15, .15, .17, .2), .002, .12)
    for e in (-1, 1): F.trim('s_l6_plank', (a + e * w / 2, h, .05), (.09, H + .1, .10), DARK, .006, .12); F.trim('s_l6_plank', (a, h + e * H / 2, .05), (w + .1, .09, .11), DARK, .006, .12)
    if LOW[0]: F.trim('s_l6_plank', (a, h, .045), (.05, H, .03), DARK, .003, .06); F.trim('s_l6_plank', (a, h, .047), (w, .05, .03), DARK, .003, .06)
    for i in () if LOW[0] else range(1, 4): F.trim('s_l6_plank', (a - w / 2 + w * i / 4, h, .045), (.028, H, .03), DARK, .003, .06)
    for i in () if LOW[0] else (1, 2): F.trim('s_l6_plank', (a, h - H / 2 + H * i / 3, .047), (w, .028, .03), DARK, .003, .06)
    if lit and glow: lamp('area', F.p(a, h, .16), 30, dir=list(F.n(0, 0, 1)), size=[w * .9, H * .9], group='on')


def door(F, a, h, w=1.5, H=2.15, col=(.44, .36, .28, .5)):
    F.trim('s_l6_plank', (a, h + H / 2, .04), (w, H, .07), col, .01, .4); [F.trim('s_l6_plank', (a + i * w / 6, h + H / 2, .09), (.04, H - .08, .03), DARK, .004, .08) for i in range(-3, 4)]; F.trim('s_l6_plank', (a, h + H + .07, .08), (w + .3, .16, .18), DARK, .01, .15)


def facade(F, w, y, H, ground=False, doors=(), wins=(), mat='s_l6_cream', brace=True):
    """一層樓的一面：灰泥、木柱、橫樑；ground 多一圈木板腰牆。wins＝[(位置, 亮不亮)…]"""
    F.sheet(mat, -w / 2, w / 2, y, y + H); n = max(1, round(w / 2.1)); F.trim('s_l6_plank', (0, y + H - .11, .05), (w + .1, .22, .14), DARK, .012, .25)
    for i in range(n + 1): F.trim('s_l6_plank', (-w / 2 + w * i / n, y + H / 2, .045), (.17, H, .13), DARK, .012, .25)
    if ground: F.sheet('s_l6_plank', -w / 2, w / 2, y, y + .95, .03, WOOD, 1.9, .5); F.trim('s_l6_plank', (0, y + .97, .06), (w, .09, .12), DARK, .01, .2); F.trim('s_l6_stone', (0, y + .08, .09), (w + .1, .18, .22), STONE, .03, .25)
    else: F.trim('s_l6_plank', (0, y + .08, .05), (w + .1, .16, .14), DARK, .01, .2)
    if brace and not ground and not wins:
        for s in (-1, 1): F.trim('s_l6_plank', (s * (w / 2 - w / n / 2), y + H / 2, .035), (.12, H * 1.02, .09), DARK, .01, .15, rot=RO(s * 32, 'Z'))
    for a in doors: door(F, a, y)
    for a, l in wins: window(F, a, y + (1.62 if ground else 1.45), 1.15, 1.05, l)


def awning(F, a, w, y, dep=1.5, col=(.95, .86, .68, .2)):
    """斜的布遮棚，前緣垂一段。"""
    F.box('s_l6_clay', (a, y - .24, dep / 2), (w, .035, dep * 1.05), col, .01, .5, rot=RO(18, 'X')); F.box('s_l6_clay', (a, y - .60, dep), (w, .28, .03), tuple(v * .92 for v in col[:3]) + (.2,), .008, .4)
    for s in (-1, 1): F.cyl('s_l6_plank', (a + s * (w / 2 - .08), 0, dep - .05), (a + s * (w / 2 - .08), y - .46, dep - .05), .04, 6, DARK, .15); F.hit((a + s * (w / 2 - .08), y / 2, dep - .05), (.09, y, .09))


def balcony(F, a, w, y, dep=.95):
    F.box('s_l6_plank', (a, y, dep / 2), (w, .12, dep), WOOD, .01, .4); F.box('s_l6_plank', (a, y + .95, dep - .05), (w + .06, .08, .1), DARK, .01, .15); [F.box('s_l6_plank', (a, y + h, dep - .05), (w, .05, .05), DARK, .006, .1) for h in (.35, .62)]
    for i in range(int(w / .9) + 1): F.box('s_l6_plank', (a - w / 2 + i * w / int(w / .9), y + .5, dep - .05), (.08, .95, .08), DARK, .008, .1)
    for s in (-1, 1): [F.box('s_l6_plank', (a + s * w / 2, y + h, dep / 2), (.05, .05, dep), DARK, .006, .08) for h in (.35, .62, .95)]; F.box('s_l6_plank', (a + s * (w / 2 - .2), y - .38, dep * .42), (.1, .1, dep * 1.05), DARK, .01, .12, rot=RO(-38, 'X'))


def banner(F, a, h, b=1.05, H=2.7, col=(.97, .93, .84, .15)):
    """直掛的空白布幡，上面沒有字。"""
    F.cyl('s_l6_plank', (a, h + .06, 0), (a, h + .06, b + .08), .03, 6, DARK, .1); F.box('s_l6_clay', (a, h - H / 2, b / 2 + .1), (.02, H, .80), col, .004, .5)


def curtain(F, a0, a1, h, b, n=5, H=.62, col=(1, .96, .88, .1)):
    """門口的白布簾，一片一片、微微前後錯開。"""
    F.cyl('s_l6_plank', (a0 - .1, h + .02, b), (a1 + .1, h + .02, b), .03, 6, DARK, .1); w = (a1 - a0) / n
    for i in range(n): F.box('s_l6_clay', (a0 + (i + .5) * w, h - H / 2, b + r.uniform(-.01, .01)), (w - .035, H, .016), col, .004, .6, rot=RO(r.uniform(-4, 4), 'X'))


def walllamp(F, a, h):
    F.box('s_l6_plank', (a, h + .2, .16), (.07, .06, .32), DARK, .006, .06); F.box('emi_paper', (a, h - .04, .26), (.18, .30, .18), (1, 1, 1, 1), .01, .1); [F.box('s_l6_plank', (a, h + e, .26), (.24, .04, .24), DARK, .006, .06) for e in (-.20, .13)]; lamp('point', F.p(a, h - .04, .42), 60, r=.1, group='on')


def shop(F, w, d, fl=2, tint=TERRA, rise=1.9, along='a', hip=False, lit=.4, doors=(0,), wins=None, extra=(), back=False, sides=(-1, 1), H0=3.1, H1=2.7, pents=True, hit=True, low=None):
    """一棟樓房：門面朝 b＋，往裡 d 公尺。extra：'awning' 'balcony' 'banner' 'curtain' 'lamp' 'tank' 'pipe'。回傳屋簷高度。"""
    LOW[0] = not hit if low is None else low; y = 0; n = max(1, round(w / 2.1)); mid = [-w / 2 + w * (i + .5) / n for i in range(n)]
    for k in range(fl):
        H = H0 if k == 0 else H1; W_ = [(a, r.random() < lit) for a in mid if not (k == 0 and any(abs(a - q) < 1.35 for q in doors))] if wins is None or k else wins; facade(F, w, y, H, k == 0, doors if k == 0 else (), W_)
        for s in sides: S = F.sub(s * w / 2, 0, -d / 2, 90 * s); facade(S, d, y, H, k == 0, (), [(a, r.random() < lit * .6) for a in (-d / 4, d / 4)] if k else ())
        if back: facade(F.sub(0, 0, -d, 180), w, y, H, k == 0, (), [(a, r.random() < lit) for a in mid])
        y += H
        if k == 0 and fl > 1 and pents: pent(F, -w / 2 - .25, w / 2 + .25, y + .22, 1.0, tint)
    if hit: F.hit((0, y / 2, -d / 2), (w, y, d))
    roof(F, w, d, y, rise, tint, along=along, hip=hip)
    if 'awning' in extra: awning(F, mid[-1], min(2.6, w / n * 1.3), 2.75, 1.5, (.62, .16, .11, .2) if r.random() < .5 else (.95, .84, .62, .2))
    if 'balcony' in extra: balcony(F, 0, w * .72, H0 + .30)
    if 'banner' in extra: banner(F, -w / 2 + .1, y - .5)
    if 'curtain' in extra: curtain(F, doors[0] - .72, doors[0] + .72, 2.1, .16, 4)
    if 'lamp' in extra: walllamp(F, doors[0] + 1.15, 2.05)
    if 'pipe' in extra: F.cyl('metalpaint', (w / 2 - .12, .2, .14), (w / 2 - .12, y - .1, .14), .055, 8, (.34, .35, .34, .5), .12)
    if 'tank' in extra: tank(F.c, *F.p(-w * .18, y + .2, -d * .5))
    LOW[0] = False
    return y


def tank(cell, x, y, z, R_=1.05, H=1.7, leg=1.9):
    """屋頂的圓柱水塔。"""
    c = (.44, .46, .45, .45)
    for a in (45, 135, 225, 315): q = math.radians(a); B.cyl(cell, 's_l6_plank', (x + math.cos(q) * R_ * .85, y, z + math.sin(q) * R_ * .85), (x + math.cos(q) * R_ * .8, y + leg, z + math.sin(q) * R_ * .8), .06, 6, DARK, .1)
    Fr(cell, x, y, z).box('s_l6_plank', (0, leg, 0), (R_ * 2.1, .12, R_ * 2.1), DARK, .01, .15); ring(cell, 'metalpaint', x, z, [(R_, y + leg + .06), (R_, y + leg + H), (.0, y + leg + H + .38)], 18, c, lm=.25); [ring(cell, 'metalpaint', x, z, [(R_ + .025, y + leg + H * k), (R_ + .025, y + leg + H * k + .07)], 18, (.3, .31, .3, .6), lm=.06) for k in (.1, .5, .92)]
    B.cyl(cell, 'metalpaint', (x + R_ * .9, y + leg, z), (x + R_ * .9, y - .5, z), .05, 6, c, .08)


def pole(cell, x, z, y=0, H=8.2, yaw=0, can=False):
    """木電線桿，兩道橫擔、白瓷礙子。"""
    F = Fr(cell, x, y, z, yaw); F.cyl('s_l6_plank', (0, 0, 0), (0, H, 0), .13, 9, WOOD, .3); F.hit((0, H / 2, 0), (.24, H, .24)); ins = []
    for h, w in ((H - .5, 1.9), (H - 1.15, 1.4)):
        F.box('s_l6_plank', (0, h, .1), (w, .12, .1), DARK, .01, .12)
        for a in (-.45, .45): F.cyl('s_l6_clay', (a * w, h + .05, .1), (a * w, h + .2, .1), .045, 6, (.95, .95, .9, .1), .05, True); ins.append(F.p(a * w, h + .2, .1))
    for i in range(5): F.cyl('metalpaint', (-.2, 2.6 + i * .5, 0), (.2, 2.6 + i * .5, 0), .014, 5, IRON, .04)
    if can: F.cyl('metalpaint', (0, H - 2.3, .34), (0, H - 1.5, .34), .21, 12, (.34, .35, .34, .4), .2, True)
    return ins


def wire(cell, a, b, sag=.5, n=6):
    a, b = Vector(a), Vector(b); P = [a.lerp(b, i / n) - Vector((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)]; [B.cyl(cell, 'metalpaint', u, v, .016, 4, (.03, .03, .03, .2), .02) for u, v in zip(P, P[1:])]


def tree(cell, x, z, y=0., h=6.5, R_=2.3, n=64, puffs=8, tone=1., hit=True, leaf=.30):
    """闊葉樹：彎一點的樹幹、一球一球的葉子；每球有小小的深色芯，外面插滿葉片。"""
    p = Vector((x, y - .1, z)); q = p + Vector((0, h * .36, 0)); c = Vector((x, y + h * .68, z)) + Vector((r.uniform(-.3, .3), 0, r.uniform(-.3, .3))); col = (.46, .38, .30, .5); ring(cell, 's_l6_plank', x, z, [(.046 * h, y - .1), (.033 * h, y + .05 * h), (.027 * h, y + .18 * h), (.021 * h, y + .36 * h), (.002, y + .385 * h)], 9, col, lm=.25); C = []; up = min(R_ * .62, h * .24)
    if hit: B.collide((x, y + 1.3, z), (.20, 1.3, .20), 'wood')
    for i in range(puffs): k = (i + .5) / puffs; e = math.asin(1 - 1.55 * k); a = i * 2.39996 + r.uniform(-.3, .3); C.append((c + Vector((math.cos(a) * math.cos(e) * R_ * .60, math.sin(e) * up, math.sin(a) * math.cos(e) * R_ * .60)), R_ * r.uniform(.44, .58)))
    for u, s in C[1::2]: B.cyl(cell, 's_l6_plank', q, u, .012 * h, 5, col, .08)
    b = B.bucket(cell, 's_l6_bamboo'); E = [math.radians(v) for v in (-90, -42, 0, 42, 90)]
    for u, s in C:
        ring(cell, 's_l6_bamboo', u.x, u.z, [(max(.001, math.cos(e) * s * .52), u.y + math.sin(e) * s * .46) for e in E], 8, (.15 * tone, .24 * tone, .06 * tone, .35), lm=.06); ck = B.chart(2, 1, .30); g0 = r.uniform(.8, 1.18) * tone
        for _ in range(n):
            a = r.random() * 6.2832; e = math.asin(r.uniform(-.85, 1)); d = Vector((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))); o = u + Vector((d.x, d.y * .88, d.z)) * s * r.uniform(.50, 1.04); t = d.orthogonal().normalized(); t = (Matrix.Rotation(r.random() * 6.28, 3, d) @ t + d * r.uniform(.0, .9)).normalized(); w = t.cross(d).normalized(); L = leaf * r.uniform(.75, 1.35); g = g0 * r.uniform(.66, 1.3); y_ = r.uniform(.85, 1.25); st = (a / 6.2832 * 1.9 + .02, (math.sin(e) + 1) / 2 * .92 + .02)
            B.face(b, [o, o + t * L * .5 + w * L * .36, o + t * L, o + t * L * .5 - w * L * .36], d, (.48 * g * y_, .62 * g, .14 * g, .10), [(0, 0), (.1, .1), (0, .2), (-.1, .1)], ck, [st, (st[0] + .05, st[1]), (st[0] + .05, st[1] + .05), (st[0], st[1] + .05)], [d] * 4)


# ───────────── 掩體和雜物
def crate(F, a, b, s=.9, h=None, yaw=0, y=0):
    """木箱：四面木板加外框。"""
    h = h or s; G = F.sub(a, y, b, yaw); G.box('s_l6_plank', (0, h / 2, 0), (s, h, s), WOOD, .01, .5); e = s / 2 - .035
    for u in (-1, 1):
        for v in (-1, 1): G.box('s_l6_plank', (u * e, h / 2 + .01, v * e), (.12, h + .02, .12), DARK, 0, .3, skip=((1, -1),))
        for k in (.055, h - .045): G.box('s_l6_plank', (0, k, u * (e + .01)), (s - .17, .11, .09), DARK, 0, .3, skip=((2, -u), (0, -1), (0, 1))); G.box('s_l6_plank', (u * (e + .01), k, 0), (.09, .11, s - .17), DARK, 0, .3, skip=((0, -u), (2, -1), (2, 1)))
    q = s * (1.0 if abs(yaw) < 8 else 1.12); F.hit((a, y + h / 2, b), (q, h, q))


def lowwall(cell, axis, at_, u0, u1, y=0, h=1.0, tint=SLATE):
    """灰泥矮牆，牆頭蓋瓦：掩體，也擋人不掉下去。"""
    F = Fr(cell, (u0 + u1) / 2, y, at_) if axis == 'x' else Fr(cell, at_, y, (u0 + u1) / 2, 90); w = u1 - u0; F.box('s_l6_cream', (0, h / 2, 0), (w, h, .30), CREAM, .02, .6, uvs=.38); F.hit((0, h / 2 + .06, 0), (w, h + .12, .34), 'concrete'); F.box('s_l6_stone', (0, .09, 0), (w + .06, .20, .42), STONE, .03, .2)
    for s in (-1, 1): F.quad('s_l6_tile', [(-w / 2 - .08, h + .0, s * .34), (w / 2 + .08, h + .0, s * .34), (w / 2 + .08, h + .17, 0), (-w / 2 - .08, h + .17, 0)], (0, .34, s * .17), tint, [(-w / 3, 0), (w / 3, 0), (w / 3, .28), (-w / 3, .28)], .35)
    F.box('s_l6_plank', (0, h - .02, 0), (w + .1, .05, .6), DARK, .01, .2); F.cyl('s_l6_tile', (-w / 2 - .1, h + .19, 0), (w / 2 + .1, h + .19, 0), .07, 7, tuple(v * .8 for v in tint[:3]) + (.5,), .12, True)
    for s in (-1, 1): F.box('s_l6_plank', (s * (w / 2 - .06), h / 2, 0), (.14, h, .36), DARK, .01, .2)
    if h < 1.6: fence(*((u0, u1, at_ - .15, at_ + .15) if axis == 'x' else (at_ - .15, at_ + .15, u0, u1)), y) if y > 0 else None


def cart(F, a, b):
    """兩輪板車。"""
    F.box('s_l6_plank', (a, .62, b), (1.9, .10, 1.0), WOOD, .01, .5); [F.box('s_l6_plank', (a, .86, b + s * .48), (1.9, .38, .05), WOOD, .01, .3) for s in (-1, 1)]; F.box('s_l6_plank', (a - .93, .86, b), (.05, .38, .95), WOOD, .01, .3); [F.box('s_l6_plank', (a + 1.5, .60, b + s * .40), (1.3, .07, .07), DARK, .01, .12) for s in (-1, 1)]
    for s in (-1, 1):
        for i in range(14): u, v = i / 14 * 6.2832, (i + 1) / 14 * 6.2832; F.cyl('s_l6_plank', (a - .2 + math.cos(u) * .48, .5 + math.sin(u) * .48, b + s * .6), (a - .2 + math.cos(v) * .48, .5 + math.sin(v) * .48, b + s * .6), .045, 6, DARK, .06)
        for i in range(6): u = i / 6 * 6.2832; F.cyl('s_l6_plank', (a - .2, .5, b + s * .6), (a - .2 + math.cos(u) * .46, .5 + math.sin(u) * .46, b + s * .6), .025, 5, DARK, .05)
    for i in range(3): F.cyl('s_l6_thatch', (a - .6 + i * .55, .67, b - .1), (a - .6 + i * .55, 1.22, b - .1), .26, 10, (.72, .62, .42, .3), .25, True)
    F.hit((a, .62, b), (1.95, 1.24, 1.15))


def palisade(cell, x0, x1, z, H=8.6, k=.56):
    """原木大牆：一根根削尖的圓木，兩道鐵箍。"""
    n = round((x1 - x0) / k)
    for i in range(n): x = x0 + (i + .5) * (x1 - x0) / n; h = H + r.uniform(-.25, .25); g = r.uniform(.85, 1.15); c = (.60 * g, .46 * g, .33 * g, .35); B.cyl(cell, 's_l6_plank', (x, -.1, z), (x, h, z), .31, 9, c, .22); ring(cell, 's_l6_plank', x, z, [(.31, h), (.0, h + .55)], 9, c, lm=.08)
    for y in (1.3, 4.3, 7.3): Fr(cell, (x0 + x1) / 2, y, z).box('metalpaint', (0, 0, 0), (x1 - x0, .24, .74), IRON, .02, .15)
    B.collide(((x0 + x1) / 2, H / 2, z), ((x1 - x0) / 2, H / 2, .32), 'wood')


def gateleaf(cell, x, z, w, H, yaw, s):
    """一扇剝漆的綠色大木門，鐵箍加鉚釘。門上沒有字。s＝門往哪一邊伸（±1）"""
    F = Fr(cell, x, 0, z, yaw); n = round(w / .46)
    for i in range(n): a = s * (i + .5) * w / n; g = r.uniform(.82, 1.15); F.box('s_l6_door', (a, H / 2 + .1, 0), (w / n - .018, H, .15), (.15 * g, .40 * g, .20 * g, .55), .012, .5, uvs=.36)
    for h in (.9, 3.2, 5.5, H - .5):
        F.box('metalpaint', (s * w / 2, h, 0), (w, .34, .22), IRON, .02, .2)
        for i in range(int(w / .7)): a = s * (.35 + i * .7); [F.cyl('metalpaint', (a, h, e * .10), (a, h, e * .15), .06, 8, (.17, .16, .15, .4), .04, True) for e in (-1, 1)]
    F.box('s_l6_plank', (s * .12, H / 2 + .1, 0), (.28, H + .1, .26), DARK, .02, .2)
    for i in range(6): a = s * (i + .5) * w / 6; q = F.p(a, 0, 0); B.collide((q.x, H / 2, q.z), (max(.1, abs(math.cos(math.radians(yaw))) * w / 12 + .05), H / 2, max(.1, abs(math.sin(math.radians(yaw))) * w / 12 + .05)), 'wood')
