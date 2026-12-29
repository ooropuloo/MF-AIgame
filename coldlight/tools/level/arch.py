# -*- coding: utf-8 -*-
"""建築構件：牆（含門窗洞）、門框門扇、窗、地板、天花、踢腳、管線、碎料。"""
import math
from mathutils import Matrix, Vector
from lib import cuts

WHITE = (0.52, 0.51, 0.47)
def T(x, y, z): return Matrix.Translation((x, y, z))
def RY(a): return Matrix.Rotation(a, 4, 'Y')

class Arch:
    def __init__(s, B, H=3.4): s.B = B; s.H = H; s.blobs = []; s.doors = []; s.rooms = {}; s.ramps = []; s.slabs = {}
    def room(s, name, x0, x1, z0, z1, low, zone='ward', floor='floor_conc', up=(0.305, 0.338, 0.340), H=None, wall='wall', y=0, ceil=True, clm=1.0):
        """y 是地板高度、H 是淨高；ceil=False 不做天花（天窗、戶外）；clm 是天花的光照密度倍率。房間在平面上不可重疊。"""
        s.rooms[name] = dict(x0=x0, x1=x1, z0=z0, z1=z1, low=low, zone=zone, floor=floor, up=up, H=H or s.H, wall=wall, y=y, ceil=ceil, **({'clm': clm} if clm != 1 else {}))
    def blob(s, x, y, z, r, a=1.0): s.blobs.append((Vector((x, y, z)), r, a))
    def dmg(s, p, base=0.12):
        d = base
        for c, r, a in s.blobs:
            q = (p - c).length / r
            if q < 1: d = max(d, a * (1 - q * q))
        return d
    def wall(s, axis, at, u0, u1, neg, pos, ops=(), th=0.2, H=None, base=0.12, y0=0, upper=None, faces=True):
        """y0 是牆底高度，門窗的 sill 從牆底算；兩側房間地板不同高時，較高那側的牆面從自己的地板開始。
        upper=(高度, 倍率)：這個高度以上的牆面降低光照密度，挑高的房間才不會吃光貼圖。
        faces=False 只做門窗、碰撞和踢腳板，牆面由呼叫端自己鋪（同一面牆分好幾段時鋪成一整片，光照才沒有接縫）。"""
        B, H, Y = s.B, H or s.H, y0; W = (lambda u, y, n: (u, y + Y, at + n)) if axis == 'x' else (lambda u, y, n: (at + n, y + Y, u))
        nd = (0, 0, 1) if axis == 'x' else (1, 0, 0); eu = (1, 0, 0) if axis == 'x' else (0, 0, 1)
        eu_ = [e for o in ops for e in (o['u'] - o['w'] / 2, o['u'] + o['w'] / 2)]; ev_ = [e for o in ops for e in (o.get('sill', 0), o.get('sill', 0) + o['h'])] + [1.5] + ([upper[0] - Y] if upper else [])
        hole = lambda u, v: any(abs(u - o['u']) < o['w'] / 2 and o.get('sill', 0) < v < o.get('sill', 0) + o['h'] for o in ops)
        for sg, cell in ((-1, neg), (1, pos)):
            if not cell or not faces: continue
            R = s.rooms[cell]; lo, hi = (R['x0'], R['x1']) if axis == 'x' else (R['z0'], R['z1'])
            # 牆面只做到房間邊界：多出來的一截會藏在隔壁牆體裡，照到戶外光後從牆角滲回來
            us = cuts(max(u0, lo), min(u1, hi), eu_, .5); vs = cuts(max(0, R['y'] - Y), min(H, R['y'] + R['H'] - Y), [e for e in ev_ if e < H], .5)
            def colf(p, R=R): return (*R['low'], s.dmg(Vector(p), base))
            for vp, lk in ([(vs, 1.0)] if not upper else [([v for v in vs if v <= upper[0] - Y + 1e-5], 1.0), ([v for v in vs if v >= upper[0] - Y - 1e-5], upper[1])]):
                if len(vp) > 1: B.grid(cell, R['wall'], lambda u, v, f=sg * th / 2: W(u, v, f), us, vp, tuple(sg * k for k in nd), colf, hole, lk)
        room = pos or neg
        for o in ops:
            a, b, y0, y1 = o['u'] - o['w'] / 2, o['u'] + o['w'] / 2, o.get('sill', 0), o.get('sill', 0) + o['h']
            bk = B.bucket(room, 'wall'); c = (*s.rooms[room]['up'], .55 if o['kind'] == 'hole' else .2); n0, n1 = -th / 2, th / 2
            un = Vector(eu)
            def rev(pts, n, L): st = [(0, 0), (0, th), (L, th), (L, 0)]; B.face(bk, pts, n, c, st, B.chart(L, th, .8), st)
            rev([W(a, y0, n0), W(a, y0, n1), W(a, y1, n1), W(a, y1, n0)], un, y1 - y0); rev([W(b, y0, n0), W(b, y0, n1), W(b, y1, n1), W(b, y1, n0)], -un, y1 - y0)
            rev([W(a, y1, n0), W(a, y1, n1), W(b, y1, n1), W(b, y1, n0)], (0, -1, 0), b - a)
            if y0 > 0: rev([W(a, y0, n0), W(a, y0, n1), W(b, y0, n1), W(b, y0, n0)], (0, 1, 0), b - a)
            else: B.box(room, 'woodpaint' if o['kind'] == 'door' else 'concrete', (b - a, .03, th + .02) if axis == 'x' else (th + .02, .03, b - a), Matrix.Translation(W((a + b) / 2, -.003, 0)), .004, (.2, .17, .13, .8), .6)
            fr = (Matrix.Identity(4) if axis == 'x' else Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))))
            M = Matrix.Translation(W(o['u'], y0, 0)) @ fr
            if neg and pos: s.doors.append(dict(c=[round(k, 3) for k in W(o['u'], (y0 + y1) / 2, 0)], w=o['w'], h=o['h'], a=neg, b=pos, ax=axis, y0=y0 + Y, kind=o['kind']))
            if o['kind'] == 'door': s.door(room, M, o, th, neg, pos)
            elif o['kind'] == 'window': s.window(room, M, o, th, 1 if neg else -1)
        def cbox(a, b, y0, y1, tag=None, surf='plaster', t=th): B.collide(W((a + b) / 2, (y0 + y1) / 2, 0), ((b - a) / 2, (y1 - y0) / 2, t / 2) if axis == 'x' else (t / 2, (y1 - y0) / 2, (b - a) / 2), surf, tag)
        e = u0
        for o in sorted(ops, key=lambda o: o['u']):
            a, b, y0, y1 = o['u'] - o['w'] / 2, o['u'] + o['w'] / 2, o.get('sill', 0), o.get('sill', 0) + o['h']
            if a > e: cbox(e, a, 0, H)
            if y0 > 0: cbox(a, b, 0, y0)
            if y1 < H: cbox(a, b, y1, H)
            if o['kind'] == 'window': cbox(a, b, y0, y1, 'glass', 'glass', .04)
            e = b
        if e < u1: cbox(e, u1, 0, H)
        for sg, cell in ((-1, neg), (1, pos)):
            if not cell or s.rooms[cell]['wall'] != 'wall': continue
            fl = s.rooms[cell]['y'] - Y
            if fl < 0 or fl > H - .3: continue
            gaps = sorted((o['u'] - o['w'] / 2 - .1, o['u'] + o['w'] / 2 + .1) for o in ops if abs(o.get('sill', 0) - fl) < .05); e = u0
            for a, b in gaps + [(u1, u1)]:
                x = e
                while x < a - .15:
                    L = min(B.rng.uniform(1.2, 2.4), a - x)
                    if B.rng.random() < .82: B.box(cell, 'woodpaint', (L - .004, .11, .018), Matrix.Translation(W(x + L / 2, fl + .055, sg * (th / 2 + .009))) @ fr0(axis), .004, (.16, .17, .16, B.rng.uniform(.3, .7)), .5)
                    x += L
                e = b
    def portal(s, a, b, axis, at, u, w, h, y0=0, only=None):
        """兩個房間之間沒有牆（挑空大廳接平台、樓梯接走道）時，登記一個開口，遊戲才知道彼此看得到。only＝只有從這一間才看得過去。"""
        s.doors.append(dict(c=[u, y0 + h / 2, at] if axis == 'x' else [at, y0 + h / 2, u], w=w, h=h, a=a, b=b, ax=axis, y0=y0, kind='open', **(dict(only=only) if only else {})))
    def exit_sign(s, cell, axis, at, u, y, sg):
        """出口燈：貼在 axis 方向、座標 at 的牆上，sg 是面朝的正負方向。用電池，停電也亮。"""
        B = s.B; W = (lambda a, b, n: (a, b, at + n)) if axis == 'x' else (lambda a, b, n: (at + n, b, a)); k = sg if axis == 'x' else -sg
        B.box(cell, 'metal', (.56, .24, .05) if axis == 'x' else (.05, .24, .56), Matrix.Translation(W(u, y, sg * .025)), .006, (.10, .10, .10, .4), .4)
        B.grid(cell, 'exit', lambda a, b: W(a, b, sg * .053), [u - .26, u + .26], [y - .10, y + .10], (0, 0, sg) if axis == 'x' else (sg, 0, 0), lambda p: (((p[0] if axis == 'x' else p[2]) - u) / .52 * k + .5, (p[1] - y) / .2 + .5, 0, 1))
    def stairs(s, cell, axis, x0, x1, z0, z1, y0, y1, mat='concrete', col=(.42, .41, .38, .4), nose=(.30, .29, .26, .6), solid=True, skip=()):
        """直跑樓梯：沿 axis（'x' 或 'z'）從座標小的一端 y0 走到大的一端 y1（y0>y1 就是反方向）。碰撞與導航用斜面，走起來才順。"""
        B = s.B; L = (x1 - x0) if axis == 'x' else (z1 - z0); wd = (z1 - z0) if axis == 'x' else (x1 - x0); n = max(2, round(abs(y1 - y0) / .172)); rise = (y1 - y0) / n; run = L / n; lo = min(y0, y1)
        for i in range(n):
            top = y0 + rise * (i + (1 if rise > 0 else 0)); a = (x0 if axis == 'x' else z0) + run * (i + .5); h = max(.05, top - lo) if solid else .17; c = (a, top - h / 2, (z0 + z1) / 2) if axis == 'x' else ((x0 + x1) / 2, top - h / 2, a)
            B.box(cell, mat, (run + .002, h, wd) if axis == 'x' else (wd, h, run + .002), Matrix.Translation(c), .0012, col, .8, skip=skip); e = a - math.copysign(run / 2 - .02, rise); q = (e, top + .003, (z0 + z1) / 2) if axis == 'x' else ((x0 + x1) / 2, top + .003, e)
            B.box(cell, mat, (.045, .012, wd - .02) if axis == 'x' else (wd - .02, .012, .045), Matrix.Translation(q), .003, nose, .3)
        ang = math.atan2(y1 - y0, L); hyp = math.hypot(L, y1 - y0); mid = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); R = Matrix.Rotation(ang, 4, 'Z') if axis == 'x' else Matrix.Rotation(-ang, 4, 'X'); q = R.to_quaternion(); nrm = R @ Vector((0, 1, 0)); c = mid - nrm * .15 + Vector((0, rise * .25, 0))
        B.collide(c, (hyp / 2, .15, wd / 2) if axis == 'x' else (wd / 2, .15, hyp / 2), 'concrete', 'ramp', (q.x, q.y, q.z, q.w))
        s.ramps.append(dict(x0=x0, x1=x1, z0=z0, z1=z1, ax=axis, y0=y0, y1=y1))
        for i in range(4):   # 階梯側面擋住視線與子彈以外的角色
            a, b = i / 4, (i + 1) / 4; h = lo + 0; t = min(y0 + (y1 - y0) * a, y0 + (y1 - y0) * b) - .12
            if t - h < .15: continue
            u0, u1 = (x0 + L * a, x0 + L * b) if axis == 'x' else (z0 + L * a, z0 + L * b); B.collide(((u0 + u1) / 2, (h + t) / 2, (z0 + z1) / 2) if axis == 'x' else ((x0 + x1) / 2, (h + t) / 2, (u0 + u1) / 2), ((u1 - u0) / 2, (t - h) / 2, wd / 2) if axis == 'x' else (wd / 2, (t - h) / 2, (u1 - u0) / 2), 'concrete', 'ramp')
    def rail(s, cell, pts, h=1.02, mat='metalpaint', col=(.16, .17, .16, .75), gap=.13, broken=0., low=.12):
        """欄杆：沿折線 pts=[(x,y,z)...]；broken 是缺一根直桿的機率，low 是下橫桿的高度比例（樓梯要高一點才不會插進踏步）。碰撞是一片薄牆，擋人不擋子彈。"""
        B = s.B
        for p, q in zip(pts, pts[1:]):
            p, q = Vector(p), Vector(q); d = q - p; L = d.length; n = max(1, int(L / gap)); up = Vector((0, h, 0))
            for y, r in ((h, .024), (h * low, .014)): B.cyl(cell, mat, p + Vector((0, y, 0)), q + Vector((0, y, 0)), r, 8, col, .4)
            for i in range(n + 1):
                if B.rng.random() < broken: continue
                a = p + d * (i / n); post = i % 9 == 0; B.cyl(cell, mat, a, a + up * (1 if post else .99), .02 if post else .008, 6, col, .25)
            yaw = math.atan2(-d.z, d.x); Q = Matrix.Rotation(yaw, 4, 'Y').to_quaternion(); m = (p + q) / 2; B.collide((m.x, m.y + h / 2, m.z), (Vector((d.x, 0, d.z)).length / 2, h / 2 + abs(d.y) / 2, .03), 'metal', 'rail', (Q.x, Q.y, Q.z, Q.w))
    def gate(s, name, room, axis, at, u, w, h, y=0, kind='shutter', col=(.17, .20, .19, .6)):
        """執行期可以打開的門：幾何放在「房間|名稱」這格，碰撞盒標 gate:名稱。kind：shutter 捲門、slab 鋼板門。烘焙時是關著的。"""
        B = s.B; c = f'{room}|{name}'; W = (lambda a, b, n: (a, b, at + n)) if axis == 'x' else (lambda a, b, n: (at + n, b, a)); S = (lambda a, b, d: (a, b, d)) if axis == 'x' else (lambda a, b, d: (d, b, a))
        if kind == 'shutter':
            n = round(h / .105)
            for i in range(n): B.box(c, 'metalpaint', S(w - .02, h / n - .012, .035), Matrix.Translation(W(u, y + h * (i + .5) / n, 0)), .012, (*col[:3], min(1, col[3] + B.rng.uniform(-.2, .25))), .6)
            B.box(c, 'metalpaint', S(w - .02, .09, .06), Matrix.Translation(W(u, y + .045, 0)), .008, col, .5)
        else:
            B.box(c, 'metalpaint', S(w - .02, h - .01, .07), Matrix.Translation(W(u, y + h / 2, 0)), .01, col, 1)
            for i in range(4): B.box(c, 'metalpaint', S(w - .1, .07, .10), Matrix.Translation(W(u, y + h * (i + .5) / 4, 0)), .008, col, .4)
            for e in (-1, 1): B.box(c, 'metalpaint', S(.07, h - .04, .10), Matrix.Translation(W(u + e * (w / 2 - .06), y + h / 2, 0)), .008, col, .4)
        B.collide(W(u, y + h / 2, 0), S(w / 2, h / 2, .05), 'metal', 'gate:' + name)
    def door(s, cell, M, o, th, neg, pos):
        B, w, h = s.B, o['w'], o['h']; c = lambda: (*WHITE, B.rng.uniform(.25, .6)); jt = .03
        for sx in (-1, 1): B.box(cell, 'woodpaint', (jt, h, th + .02), M @ T(sx * (w / 2 - jt / 2), h / 2, 0), .004, c())
        B.box(cell, 'woodpaint', (w - 2 * jt, jt, th + .02), M @ T(0, h - jt / 2, 0), .004, c())
        for sn, cl in ((-1, neg), (1, pos)):
            if not cl: continue
            z = sn * (th / 2 + .014); aw = .115
            for sx in (-1, 1): B.box(cl, 'woodpaint', (aw, h + aw, .028), M @ T(sx * (w / 2 + aw / 2 - .012), (h + aw) / 2 - .012, z), .006, c())
            B.box(cl, 'woodpaint', (w - .024, aw, .028), M @ T(0, h + aw / 2 - .012, z), .006, c())
        for k, lf in enumerate(o.get('leaf', [])): s.leaf(cell, M, w - 2 * jt, h - jt - .008, th, lf)
    def leaf(s, cell, M, w, h, th, lf):
        """門扇：四框加三片凹板。hinge=-1/1，ang 是打開角度，side=1 往正法線側開。"""
        B, hg, ang, sd = s.B, lf.get('hinge', -1), math.radians(lf.get('ang', 60)), lf.get('side', 1); W = lf.get('w', w); t = .042
        col = lf.get('col', WHITE); cc = lambda: (*col, B.rng.uniform(.3, .65))
        L = M @ T(hg * w / 2, 0, sd * (th / 2 - .01)) @ RY(hg * sd * ang) @ T(-hg * W / 2, .006, -sd * t / 2) if not lf.get('M') else lf['M']
        st = .115; P = lambda x, y, sx, sy, tt, ch: B.box(cell, 'woodpaint', (sx, sy, tt), L @ T(x, y, 0), ch, cc(), .8)
        for sx in (-1, 1): P(sx * (W / 2 - st / 2), h / 2, st, h, t, .004)
        ys = [0, .2, .86, .98, h - .12 - .0, h]; iw = W - 2 * st
        P(0, .1, iw, .2, t, .003); P(0, .92, iw, .12, t, .003); P(0, h - .06, iw, .12, t, .003)
        for y0, y1 in ((.2, .86), (.98, h - .12)):
            if lf.get('broken') and y0 > .9: continue
            P(0, (y0 + y1) / 2, iw, y1 - y0, t - .024, .001); P(0, (y0 + y1) / 2, iw - .09, y1 - y0 - .09, t - .012, .006)
        for sn in (-1, 1): B.box(cell, 'metal', (.035, .17, .006), L @ T(-hg * (W / 2 - .06), 1.0, sn * (t / 2 + .003)), .002, (.09, .085, .075, .4), .3); B.box(cell, 'metal', (.115, .018, .018), L @ T(-hg * (W / 2 - .115), 1.03, sn * (t / 2 + .045)), .006, (.12, .11, .1, .35), .3)
        if not lf.get('M'):
            c = L @ Vector((0, h / 2, 0)); q = L.to_quaternion(); B.collide(c, (W / 2, h / 2, t / 2), 'wood', 'leaf', (q.x, q.y, q.z, q.w))
    def window(s, cell, M, o, th, out):
        """木窗：外框、兩扇、橫檔。out 是室外方向；panes 決定每格玻璃狀態。"""
        B, w, h = s.B, o['w'], o['h']; c = lambda: (*WHITE, B.rng.uniform(.35, .7)); z = out * (th / 2 - .13); f = .06
        for sx in (-1, 1): B.box(cell, 'woodpaint', (f, h, .09), M @ T(sx * (w / 2 - f / 2), h / 2, z), .005, c())
        for y in (f / 2, h - f / 2): B.box(cell, 'woodpaint', (w - 2 * f, f, .09), M @ T(0, y, z), .005, c())
        B.box(cell, 'woodpaint', (.075, h - 2 * f, .085), M @ T(0, h / 2, z), .005, c())
        rows = o.get('rows', 3); ih = h - 2 * f; pw = (w - 2 * f - .075) / 2
        for sx in (-1, 1):
            cx = sx * (.0375 + pw / 2)
            for e in (-1, 1): B.box(cell, 'woodpaint', (.04, ih, .045), M @ T(cx + e * (pw / 2 - .02), h / 2, z), .004, c())
            for r in range(rows + 1): B.box(cell, 'woodpaint', (pw - .08, .045 if r in (0, rows) else .028, .042), M @ T(cx, f + ih * r / rows + (.0225 if r == 0 else -.0225 if r == rows else 0), z), .004, c())
            for r in range(rows):
                k = B.rng.random(); st = 'full' if k < .5 else 'shard' if k < .85 else 'none'
                if st == 'none': continue
                x0, x1 = cx - pw / 2 + .03, cx + pw / 2 - .03; y0, y1 = f + ih * r / rows + .01, f + ih * (r + 1) / rows - .01; b = B.bucket(cell, 'glass')
                P = lambda x, y: tuple(M @ Vector((x, y, z)))
                if st == 'full': B.face(b, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], (M.to_3x3() @ Vector((0, 0, -out))), (1, 1, 1, B.rng.uniform(.2, 1)), [(0, 0), (1, 0), (1, 1), (0, 1)], B.chart(.1, .1, .1), [(0, 0), (.1, 0), (.1, .1), (0, .1)])
                else:
                    cn = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]; m = (B.rng.uniform(x0, x1), B.rng.uniform(y0, y1))
                    for i in range(4):
                        if B.rng.random() < .3: continue
                        a, d = Vector(cn[i]), Vector(cn[(i + 1) % 4]); t = a.lerp(d, B.rng.uniform(.3, .7)).lerp(Vector(m), B.rng.uniform(.35, .85))
                        B.face(b, [P(*a), P(*d), P(*t)], (M.to_3x3() @ Vector((0, 0, -out))), (1, 1, 1, B.rng.uniform(.2, 1)), [(0, 0), (1, 0), (.5, .6)], B.chart(.1, .1, .1), [(0, 0), (.1, 0), (.05, .1)])
        ins = -out; B.box(cell, 'woodpaint', (w + .16, .035, .2 + th * .3), M @ T(0, -.012, ins * (th / 2 - .02)), .008, c(), .8)
        B.box(cell, 'concrete', (w + .1, .05, .18), M @ T(0, -.02, out * (th / 2 + .05)), .01, (.4, .4, .4, .5), .3)
    def span(s, name, e):
        """房間地板往外伸 e 公尺的範圍（補門檻的縫）；沒有牆的那一側不伸，不然平台邊緣會多出一道坎、也會擋住烘焙的光。"""
        R = s.rooms[name]; q = dict(x0=e, x1=e, z0=e, z1=e)
        for d in s.doors:
            if d['kind'] != 'open' or name not in (d['a'], d['b']): continue
            k = 'z' if d['ax'] == 'x' else 'x'; at = d['c'][2 if k == 'z' else 0]
            for sd in (k + '0', k + '1'):
                if abs(R[sd] - at) < .35: q[sd] = 0
        for r in s.ramps:
            for sd, o in (('x0', 'x1'), ('x1', 'x0'), ('z0', 'z1'), ('z1', 'z0')):
                k = 'z' if sd[0] == 'x' else 'x'
                if abs(R[sd] - r[o]) < .05 and r[k + '1'] > R[k + '0'] and r[k + '0'] < R[k + '1']: q[sd] = 0
        return R['x0'] - q['x0'], R['x1'] + q['x1'], R['z0'] - q['z0'], R['z1'] + q['z1']
    def slab(s, name, floorc, step=.5):
        R = s.rooms[name]; B = s.B; us, vs = cuts(R['x0'], R['x1'], [], step), cuts(R['z0'], R['z1'], [], step)
        B.grid(name, R['floor'], lambda u, v: (u, R['y'], v), us, vs, (0, 1, 0), lambda p: floorc(p, R), lm=R.get('flm', 1.0), floor=name); top = R['y'] + R['H']
        if R['ceil']: B.grid(name, 'ceil', lambda u, v: (u, top, v), cuts(R['x0'], R['x1'], [], 1), cuts(R['z0'], R['z1'], [], 1), (0, -1, 0), lambda p: (.42, .43, .42, s.dmg(Vector(p), .16)), lm=R.get('clm', 1.0))
        cx, cz, hx, hz = (R['x0'] + R['x1']) / 2, (R['z0'] + R['z1']) / 2, (R['x1'] - R['x0']) / 2, (R['z1'] - R['z0']) / 2
        s.slabs[name] = len(B.col); B.collide((cx, R['y'] - .1, cz), (hx + .2, .1, hz + .2), 'tile' if 'tile' in R['floor'] else 'concrete', 'floor')
        if R['ceil']: B.collide((cx, top + .1, cz), (hx + .2, .1, hz + .2), 'plaster', 'ceil')

def fr0(axis): return Matrix.Identity(4) if axis == 'x' else Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1)))
