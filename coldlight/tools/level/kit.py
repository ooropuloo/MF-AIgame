# -*- coding: utf-8 -*-
"""擺設小工具：把第二關（家具、貼片）和第三關（旋轉體、管線）自己長出來的做法收成一份，後面的地圖不用再抄。
用法：globals().update(kit.make(A, D, 圖集名稱, 圖集 json 路徑))，之後直接當函式呼叫；圖集名稱對應 public/assets/tex/props/<名稱>_c.webp。"""
import bpy, math, json, random
import numpy as np
from mathutils import Matrix, Vector
T = lambda x, y, z: Matrix.Translation((x, y, z)); RO = lambda a, k: Matrix.Rotation(math.radians(a), 4, k); RX = lambda a: RO(a, 'X'); RY = lambda a: RO(a, 'Y'); RZ = lambda a: RO(a, 'Z')
I4 = Matrix.Identity(4); pi = math.pi; QUAD = ((0, 0), (1, 0), (1, 1), (0, 1)); IRON = (.20, .215, .195, .6)

def make(A, D, atlas=None, info=None):
    B = A.B; r = B.rng; PM = f"p_{atlas}"; AT = {}
    if atlas: k = json.load(open(info, encoding='utf-8')); D.lib[atlas] = dict(avg=k['avg']); AT.update(k['uv'])
    W2D = lambda axis, at: (lambda u, y, n=0: (u, y, at + n)) if axis == 'x' else (lambda u, y, n=0: (at + n, y, u))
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
    def panel(cell, mat, axis, at, us, ys, sg, col, lm=1., base=.14):
        """一片直立牆面；sg 是面朝的方向，破損跟著 blob 走。"""
        W = W2D(axis, at); B.grid(cell, mat, lambda u, v: W(u, v), us, ys, (0, 0, sg) if axis == 'x' else (sg, 0, 0), lambda p: (*col, A.dmg(Vector(p), base)), lm=lm)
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
    def wm(axis, at, u, y, sg, tilt=0):
        """掛在牆上的座標系：原點在 (u, y)，x 往右、y 往上、z 朝室內。"""
        a, n, c = ((sg, 0, 0), (0, 0, sg), (u, y, at)) if axis == 'x' else ((0, 0, -sg), (sg, 0, 0), (at, y, u)); return Matrix(((a[0], 0, n[0], c[0]), (0, 1, 0, c[1]), (a[2], 0, n[2], c[2]), (0, 0, 0, 1))) @ RO(tilt, 'Z')
    def uvof(key, a, b):
        """分區內的比例座標（左下角是原點）轉成圖集 UV；往內縮半格，不會吃到隔壁的顏色。"""
        x0, y0, x1, y1 = AT[key]; e = .0007; return (x0 + e + (x1 - x0 - 2 * e) * a, y1 - e - (y1 - y0 - 2 * e) * b)
    def decal(cell, key, M, w, h, off=0., lm=.6, sub=(0, 0, 1, 1), col=(1, 1, 1, 1)):
        B.face(B.bucket(cell, PM), [M @ Vector(((a - .5) * w, (b - .5) * h, off)) for a, b in QUAD], M.to_3x3() @ Vector((0, 0, 1)), col, [uvof(key, sub[0] + (sub[2] - sub[0]) * a, sub[1] + (sub[3] - sub[1]) * b) for a, b in QUAD], B.chart(w, h, lm), [(a * w, b * h) for a, b in QUAD])
    def plaque(cell, key, M, w, h, t=.03, mat='woodpaint', rim=(.10, .08, .06, .8), both=False, lm=.6, col=(1, 1, 1, 1)):
        """有厚度的牌子、相框：板子加正面貼圖。"""
        B.box(cell, mat, (w + .02, h + .02, t), M @ T(0, 0, t / 2), .004, rim, .3, skip=((2, 1), (2, -1)) if both else ((2, 1),)); decal(cell, key, M, w, h, t + .001, lm, col=col)
        if both: decal(cell, key, M @ RO(180, 'Y'), w, h, .001, lm, col=col)
    def sw(i): return lambda a, b: uvof('swatch', (i + .25 + .5 * a) / 8, .25 + .5 * b)   # 純色票：0 棕瓶 1 白 2 綠瓶 3 牛皮紙 4 黑 5 米紙 6 暗紅 7 黃銅
    def tbox(cell, size, M, fu, side, lm=.3, col=(1, 1, 1, 1)):
        """貼圖方塊：fu 貼前後兩面、side 貼頂面與左右；底面不做。"""
        h = [k / 2 for k in size]; b = B.bucket(cell, PM); R3 = M.to_3x3()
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
        b = B.bucket(cell, PM); n = 7; M = T(x, y, z) @ (RO(r.uniform(0, 360), 'Y') @ T(0, rr, 0) @ RO(90, 'X') if lying else I4); ch = B.chart(6.283 * rr, h, .3); R3 = M.to_3x3(); cs = [(math.cos(i / n * 6.28318), math.sin(i / n * 6.28318)) for i in range(n + 1)]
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
    def curtain(cell, axis, at, u, w, y0, y1, sg, rip=.35, out=.10, key='curtain'):
        """破窗簾：直褶、下緣撕得高低不齊。"""
        M = wm(axis, at, u, 0, sg); n, m = 12, 5; ph = r.random() * 6; bot = []; k = r.uniform(0, rip)
        for i in range(n + 1): k = max(0, min(.8, k + r.gauss(0, rip * .5))); bot.append(k)
        off = lambda a, t: out + .045 * math.sin(a * 6.283 * 3.2 + ph) * (.45 + .55 * t); b = B.bucket(cell, PM); ch = B.chart(w, y1 - y0, .45); R3 = M.to_3x3()
        V = lambda i, j: (lambda a, t: (M @ Vector(((a - .5) * w * (1 - .05 * t), y1 - t * (y1 - y0), off(a, t))), R3 @ Vector((-(off(a + .01, t) - off(a - .01, t)) / (.02 * w), 0, 1)), uvof(key, a, 1 - t), (a * w, (1 - t) * (y1 - y0))))(i / n, (1 - bot[i]) * j / m)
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
    def fold(cell, a, b):
        """把一格裡零星的材質併進另一種，省一次繪製；頂點色意義要相同（顏色加磨損）。"""
        s = B.parts.pop((cell, a), None)
        if not s: return
        d = B.bucket(cell, b); i = len(d['v'])
        for k in ('v', 'n', 'uv', 'c', 'ch'): d[k] += s[k]
        d['f'] += [tuple(x + i for x in t) for t in s['f']]
    def keep(n, ok):
        """只留道具裡符合條件的連通塊；ok(最小點, 最大點) 回傳真就留。"""
        d = D.load(n); V, F = d['V'], d['F']; _, inv = np.unique(np.round(V * 1000).astype(np.int64), axis=0, return_inverse=True); inv = inv.reshape(-1); p = list(range(inv.max() + 1))
        def f(a):
            while p[a] != a: p[a] = p[p[a]]; a = p[a]
            return a
        for t in inv[F]: a, b, c = (f(k) for k in t); p[b] = a; p[c] = a
        g = np.array([f(inv[t[0]]) for t in F]); m = np.zeros(len(F), bool)
        for k in np.unique(g): q = V[F[g == k].ravel()]; m[g == k] = ok(q.min(0), q.max(0))
        u, inv = np.unique(F[m].ravel(), return_inverse=True); D.lib[n] = {**d, **{k: d[k][u] for k in ('V', 'N', 'UV', 'LM')}, 'F': inv.reshape(-1, 3)}; print('keep', n, len(F), '->', int(m.sum()))
    def hang(cell, a, b, sag=.3, rr=.010, col=(.035, .035, .038, .15), n=8, seg=5):
        """兩點之間垂下來的電線。"""
        a, b = Vector(a), Vector(b); sweep(cell, 'metalpaint', [a.lerp(b, t) - Vector((0, sag * 4 * t * (1 - t), 0)) for t in (i / n for i in range(n + 1))], rr, seg, col, .2)
    q = dict(locals()); return {k: v for k, v in q.items() if callable(v) and k not in ('A', 'D', 'B')}
