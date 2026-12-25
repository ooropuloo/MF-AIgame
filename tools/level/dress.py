# -*- coding: utf-8 -*-
"""道具擺放、碎料散佈、探針格點與輸出，各關共用。"""
import bpy, bmesh, math, os, json, random, glob
import numpy as np
from mathutils import Matrix, Vector
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SURF = dict(bed='cloth', gurney='metal', stretcher='cloth', wheelchair='metal', radiator='metal', sink='tile', toilet='tile', locker='metal', filing='metal', optable='metal', rubblepile='concrete', powerbox='metal', trolley='metal', desk='metal', cabinet='wood', wardrobe='wood', chair='wood', schoolchair='wood', shelf='metal', medbox='metal', crate='wood', carton='wood', barrel='metal')
FLAT = set()   # 夠大塊、貼得住彈孔的道具（新道具才需要列；舊道具寫在 world.js）
for _f in sorted(glob.glob(os.path.dirname(os.path.abspath(__file__)) + '/spec_*.json')):   # 各關新增的道具：{名稱: [檔案, 最長邊公尺, 面數上限, 貼圖邊長, 繞 Z 旋轉, [排除名稱], 表面, 貼彈孔]}
    for _n, _s in json.load(open(_f, encoding='utf-8')).items(): SURF[_n] = _s[6]; FLAT |= {_n} if _s[7] else set()

class Dress:
    def __init__(s, A): s.A = A; s.B = A.B; s.lib = {}; s.placed = []; s.hull = [s.mkhull(random.Random(i), 9 + i % 5) for i in range(14)]
    def load(s, n):
        if n not in s.lib: s.lib[n] = dict(np.load(f'{R}/bake/props/{n}.npz'))
        return s.lib[n]
    def prop(s, cell, n, x, z, yaw=0, y=0, sc=(1, 1, 1), tilt=None, col=(1, 1, 1, 1), hit=True, lm=.55, shrink=.94):
        col = (*col, 1)[:4]; rm = cell.split('|')[0]; y += s.A.rooms[rm]['y'] if rm in s.A.rooms else 0; d = s.load(n); M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Y')
        if tilt: M = M @ Matrix.Rotation(math.radians(tilt[1]), 4, tilt[0])
        M = M @ Matrix.Diagonal((*sc, 1)); V = d['V']; lo, hi = V.min(0), V.max(0)
        if tilt:
            c = [M @ Vector((a, b, e)) for a in (lo[0], hi[0]) for b in (lo[1], hi[1]) for e in (lo[2], hi[2])]; M = Matrix.Translation((0, y - min(p.y for p in c), 0)) @ M
        s.B.mesh(cell, 'p_' + n, V, d['N'], d['UV'], d['F'], M, col, d['LM'], float(d['side']) * (sc[0] * sc[1] * sc[2]) ** (1 / 3), lm)
        if hit:
            c = M @ Vector(((lo + hi) / 2).tolist()); q = M.to_quaternion(); h = [(hi[i] - lo[i]) / 2 * sc[i] * shrink for i in range(3)]; s.B.collide(c, h, SURF.get(n, 'metal'), 'gate:' + cell.split('|')[1] if '|' in cell else 'prop', (q.x, q.y, q.z, q.w))
        s.placed.append(n); return M
    @staticmethod
    def mkhull(r, n):
        bm = bmesh.new()
        for _ in range(n):
            v = Vector((r.gauss(0, 1), r.gauss(0, .62), r.gauss(0, .8))); bm.verts.new(v.normalized() * r.uniform(.55, 1))
        g = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.triangulate(bm, faces=bm.faces); V = []; N = []; F = []; U = []
        for f in bm.faces:
            i = len(V); f.normal_update()
            for l in f.loops: V.append(l.vert.co[:]); N.append(f.normal[:]); U.append((l.vert.co.x * .5 + l.vert.co.y * .3, l.vert.co.z * .5 + l.vert.co.y * .4))
            F.append((i, i + 1, i + 2))
        bm.free(); return tuple(np.array(a, np.float32) for a in (V, N, U)) + (np.array(F, np.int64),)
    def chunk(s, room, mat, x, y, z, r, col, lit=None):
        B = s.B; V, N, U, F = B.rng.choice(s.hull); q = Matrix.Rotation(B.rng.random() * 6.3, 4, 'Y') @ Matrix.Rotation(B.rng.gauss(0, .35), 4, 'X')
        B.mesh(room, mat, V, N, U * r * 6 + B.rng.random(), F, Matrix.Translation((x, y + r * .28, z)) @ q @ Matrix.Diagonal((r, r * B.rng.uniform(.4, .8), r * B.rng.uniform(.6, 1), 1)), col, floor=lit or room)
    def brick(s, room, x, y, z, half=False, flat=True, lit=None):
        B = s.B; M = Matrix.Translation((x, y + .033, z)) @ Matrix.Rotation(B.rng.random() * 6.3, 4, 'Y') @ Matrix.Rotation(B.rng.gauss(0, .12) if flat else B.rng.random(), 4, 'X')
        B.box(room, 'brickloose', (B.rng.uniform(.09, .14) if half else .235, .064, .112), M, .006, (B.rng.uniform(.75, 1.1), B.rng.uniform(.8, 1), B.rng.uniform(.8, 1), .5), uvs=4, floor=lit or room)
    def paper(s, room, x, z, y=.004):
        B = s.B; y += s.A.rooms[room]['y']; b = B.bucket(room, 'paper'); a = B.rng.random() * 6.3; c, d = math.cos(a), math.sin(a); w, h = .21, .297; curl = B.rng.uniform(.0, .035); tone = B.rng.uniform(.55, 1); k, st = B.floor_chart(room, (x, y, z)); t = B.rng.randrange(4)
        P = lambda i, j: (x + (i - .5) * w * c - (j / 2 - .5) * h * d, y + curl * ((i - .5) ** 2 * 4 * (.3 + .7 * j / 2)) + B.rng.random() * .002, z + (i - .5) * w * d + (j / 2 - .5) * h * c)
        g = [[P(i, j) for i in (0, 1)] for j in range(3)]
        for j in range(2): B.face(b, [g[j][0], g[j][1], g[j + 1][1], g[j + 1][0]], (0, 1, 0), (tone, tone * .97, tone * .88, 1), [((t + .03) / 4, j / 2), ((t + .97) / 4, j / 2), ((t + .97) / 4, (j + 1) / 2), ((t + .03) / 4, (j + 1) / 2)], k, [st] * 4)
    def scatter(s, room, dens=1.0, papers=10, puddles=1, keep=(), pools=()):
        """碎料密度依牆邊距離與破損處決定；地板頂點色與它同源，畫面才一致。pools＝指定位置的積水 [(x, z, 半徑)…]。"""
        A, B = s.A, s.B; Q = A.rooms[room]; r = B.rng; near = [(c, rr, a) for c, rr, a in A.blobs if Q['x0'] - .3 < c.x < Q['x1'] + .3 and Q['z0'] - .3 < c.z < Q['z1'] + .3 and -.3 < c.y - Q['y'] < 1.6]; fy = Q['y']
        def w(x, z):
            e = min(x - Q['x0'], Q['x1'] - x, z - Q['z0'], Q['z1'] - z); d = .55 * math.exp(-e / .32) + .05
            for c, rr, a in near: d = max(d, a * math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (rr * 1.1) ** 2))
            return d
        s.fw = getattr(s, 'fw', {}); pud = [(r.uniform(Q['x0'] + 1, Q['x1'] - 1), r.uniform(Q['z0'] + .8, Q['z1'] - .8), r.uniform(.5, 1.3)) for _ in range(puddles)] + list(pools)
        def colf(p, R_): 
            wet = max([math.exp(-((p[0] - a) ** 2 + (p[2] - b) ** 2) / c ** 2) for a, b, c in pud] or [0]); return (min(1, w(p[0], p[2]) * 1.15 + r.uniform(-.04, .05)), wet, r.uniform(.3, .7), 1)
        A.slab(room, colf); area = (Q['x1'] - Q['x0']) * (Q['z1'] - Q['z0'])
        def put(n, f):
            k = 0
            for _ in range(int(n * 6)):
                if k >= n: break
                x, z = r.uniform(Q['x0'] + .04, Q['x1'] - .04), r.uniform(Q['z0'] + .04, Q['z1'] - .04)
                if r.random() < w(x, z) and not any(abs(x - a) < c and abs(z - b) < c for a, b, c in keep): f(x, z); k += 1
        g = lambda: (lambda t: (t, t * .98, t * .93, .6))(r.uniform(.35, .75))
        put(area * 7 * dens, lambda x, z: s.chunk(room, 'plasterloose', x, fy, z, r.uniform(.008, .022), g())); put(area * 1.8 * dens, lambda x, z: s.chunk(room, 'plasterloose', x, fy, z, r.uniform(.025, .065), g()))
        for c, rr, a in near:
            if a > .75:
                for _ in range(int(9 * rr * a * dens)): s.brick(room, min(max(c.x + r.gauss(0, rr * .5), Q['x0'] + .08), Q['x1'] - .08), fy, min(max(c.z + r.gauss(0, rr * .45), Q['z0'] + .08), Q['z1'] - .08), r.random() < .55)
        for _ in range(papers): s.paper(room, r.uniform(Q['x0'] + .3, Q['x1'] - .3), r.uniform(Q['z0'] + .3, Q['z1'] - .3))
    def pile(s, room, x, z, rad, h, n=70, hit=True):
        """塌下來的磚石堆：連續的碎料坡面，加上散在表面的磚塊與灰泥塊。"""
        B = s.B; r = B.rng; fy = s.A.rooms[room]['y'] if room in s.A.rooms else 0; ph = [r.random() * 6.3 for _ in range(6)]; seg, ring = 36, 9
        def H(a, t): return h * max(0, 1 - t ** 1.5) * (1 + .22 * math.sin(2 * a + ph[0]) * t + .14 * math.sin(5 * a + ph[1]) * t) * (.92 + .10 * math.sin(9 * t + 3 * a + ph[2])) + .004
        def E(a): return rad * (1 + .16 * math.sin(2 * a + ph[3]) + .08 * math.sin(5 * a + ph[4]))
        P = lambda a, t: Vector((math.cos(a) * E(a) * t, H(a, t), math.sin(a) * E(a) * t)); V = []; N = []; U = []; L = []; F = []
        for j in range(ring + 1):
            for i in range(seg + 1):
                a, t = i / seg * 2 * math.pi, max(j / ring, .004); p = P(a, t); q = (P(a + .02, t) - P(a - .02, t)).cross(P(a, min(t + .02, 1)) - P(a, t - .003)); q = q if q.y > 0 else -q
                V.append(p[:]); N.append(q.normalized()[:]); U.append((x + p.x, z + p.z)); L.append((.5 + p.x / (2.6 * rad), .5 + p.z / (2.6 * rad)))
        for j in range(ring):
            for i in range(seg): a, b = j * (seg + 1) + i, (j + 1) * (seg + 1) + i; F += [(a, a + 1, b + 1), (a, b + 1, b)]
        B.mesh(room, 'floor_conc', *(np.array(k, np.float32) for k in (V, N, U)), np.array(F, np.int64), Matrix.Translation((x, fy, z)), (1, 0, .45, 1), np.array(L, np.float32), 2.6 * rad, 1)
        # 散在表面的磚塊借石堆自己的光照；借地板的會是黑的，因為地板被石堆壓住
        lit = f'_pile{len(B.charts)}'; B.floors[lit] = (len(B.charts) - 1, x - 1.3 * rad, z - 1.3 * rad, x + 1.3 * rad, z + 1.3 * rad)
        g = lambda: (lambda t: (t, t * .97, t * .9, .6))(r.uniform(.4, .8))
        for _ in range(n):
            a, t = r.random() * 6.3, math.sqrt(r.random()) * 1.12; p = P(a, min(t, 1)); w = (x + math.cos(a) * E(a) * t, fy + max(0, p.y - .02), z + math.sin(a) * E(a) * t); e = r.random()
            if e < .42: s.brick(room, w[0], w[1], w[2], r.random() < .4, False, lit)
            else: s.chunk(room, 'plasterloose', *w, r.uniform(.05, .17) if e < .7 else r.uniform(.02, .05), g(), lit)
        if hit: B.collide((x, fy + h * .36, z), (rad * .62, h * .36, rad * .62), 'concrete', 'prop'); B.collide((x, fy + h * .14, z), (rad * .9, h * .14, rad * .9), 'concrete', 'prop')
    def jag(s, cell2, axis, at, o, th):
        """破牆洞邊緣的參差磚塊。"""
        B = s.B; a, b, h = o['u'] - o['w'] / 2, o['u'] + o['w'] / 2, o['h']; y = .035; col = lambda: (B.rng.uniform(.8, 1.1), B.rng.uniform(.85, 1), .9, .5); W = lambda u, y, n: (u, y, at + n) if axis == 'x' else (at + n, y, u)
        while y < h + .02:
            for e, d in ((a, 1), (b, -1)):
                L = B.rng.uniform(.04, .26); B.box(cell2, 'brickjag', (L, .066, th * B.rng.uniform(.85, 1.02)) if axis == 'x' else (th * B.rng.uniform(.85, 1.02), .066, L), Matrix.Translation(W(e + d * L / 2 - d * .02, y, 0)), .006, col(), uvs=4, lm=.8)
            y += .075
        u = a
        while u < b:
            L = B.rng.uniform(.1, .22); d = B.rng.uniform(.03, .24); B.box(cell2, 'brickjag', (L, d, th * .95) if axis == 'x' else (th * .95, d, L), Matrix.Translation(W(u + L / 2, h - d / 2 + .02, 0)), .006, col(), uvs=4, lm=.8); u += L + .005
    def probes(s, step=.8, ys=(.3, 1.2, 2.1, 3.0)):
        rs = s.A.rooms.values(); x0, x1, z0, z1 = min(r['x0'] for r in rs) - .2, max(r['x1'] for r in rs) + .2, min(r['z0'] for r in rs) - .2, max(r['z1'] for r in rs) + .2
        nx, nz = math.ceil((x1 - x0) / step) + 1, math.ceil((z1 - z0) / step) + 1; xs = np.linspace(x0, x1, nx); zs = np.linspace(z0, z1, nz); bx = [c for c in s.B.col if c.get('t') not in ('glass', 'leaf', 'rail')]
        P = np.array([(x, y, z) for y in ys for z in zs for x in xs], np.float32); ok = np.zeros(len(P), bool)
        for r in [q for q in rs if q.get('hf')]: ok |= (P[:, 0] > r['x0'] + .02) & (P[:, 0] < r['x1'] - .02) & (P[:, 2] > r['z0'] + .02) & (P[:, 2] < r['z1'] - .02) & (P[:, 1] > s.terrain(P[:, 0], P[:, 2]) + .03)   # 戶外：地形以上就是有效點
        for r in [q for q in rs if not q.get('hf')]: ok |= (P[:, 0] > r['x0'] + .02) & (P[:, 0] < r['x1'] - .02) & (P[:, 2] > r['z0'] + .02) & (P[:, 2] < r['z1'] - .02) & (P[:, 1] > r['y'] + .02) & (P[:, 1] < r['y'] + r['H'] - .05)
        for c in bx:
            q = Matrix.Identity(3) if 'q' not in c else __import__('mathutils').Quaternion((c['q'][3], *c['q'][:3])).to_matrix(); d = np.abs((P - np.array(c['c'])) @ np.array(q)); ok &= ~np.all(d < np.array(c['h']) + .02, axis=1)
        s.pr = dict(n=[nx, len(ys), nz], min=[float(x0), float(ys[0]), float(z0)], max=[float(x1), float(ys[-1]), float(z1)]); n = len(P) * 6; W = math.ceil(math.sqrt(n)); V = []; UV = []; ax = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]; e = .006
        for i, p in enumerate(P):
            for k, d in enumerate(ax):
                d = Vector(d); t = Vector((0, 1, 0)) if abs(d.y) < .5 else Vector((1, 0, 0)); u = t.cross(d).normalized(); v = d.cross(u); c = Vector(p) + d * e * 1.05; j = i * 6 + k; x, y = j % W, j // W
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): q = c + u * a * e + v * b * e; V.append((q.x, -q.z, q.y)); UV.append(((x + .5 + a * .5) / W, (y + .5 + b * .5) / W))
        me = bpy.data.meshes.new('PROBES'); me.from_pydata(V, [], [tuple(range(i, i + 4)) for i in range(0, len(V), 4)]); uv = me.uv_layers.new(name='UV1'); uv.data.foreach_set('uv', np.array(UV, np.float32).ravel()); me.materials.append(bpy.data.materials.new('probe')); o = bpy.data.objects.new('PROBES', me); bpy.context.scene.collection.objects.link(o)
        s.pr['w'] = W; s.ok = ok; print('probes', len(P), 'valid', int(ok.sum()), 'img', W)
    def export(s, name, meta, size=2048, dens=64, loose=('plasterloose', 'brickloose', 'paper', 'glass')):
        B = s.B; A = s.A
        for n, i in A.slabs.items(): x0, x1, z0, z1 = A.span(n, .2); c = B.col[i]; c['c'][0], c['c'][2], c['h'][0], c['h'][2] = (round(float(v), 4) for v in ((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2))
        name = os.environ.get('LEVEL_AS') or name   # 有人正在玩或測這一關時，先匯到別的名字，烤好再換過去
        out = f'{R}/public/assets/levels/{name}'; bk = f'{R}/bake/{name}'; os.makedirs(out, exist_ok=True); os.makedirs(bk, exist_ok=True); B.pack(size, dens); B.finish(); s.probes(**meta.pop('probe', {}))
        surf = {n: SURF.get(n, 'metal') for n in set(s.placed)}; meta.update(rooms=s.A.rooms, doors=s.A.doors, ramps=s.A.ramps, surf=surf, flat=[n for n in surf if n in FLAT], colliders=B.col, probes=s.pr, lm=dict(size=B.size, dens=B.dens)); np.save(bk + '/probe_ok.npy', s.ok); B.write(out, meta)
        keys = [k for k in B.out if k[1] not in loose]; B.blender('BAKE', keys, lambda m: bpy.data.materials.get(m) or bpy.data.materials.new(m)); avg = {k: [float(x) for x in v['avg']] for k, v in s.lib.items()}
        # 只擋光、不出現在遊戲裡：牆體填實、地板底下墊實，烘焙時才不會從縫隙進光
        e = .006; bx = [(c['c'], [max(.004, v - e) for v in c['h']]) for c in B.col if c['s'] == 'plaster' and not c.get('t') and not c.get('q')]
        for n, q in A.rooms.items():
            if q.get('hf'): continue   # 戶外房間底下是地形，不能墊擋光板
            x0, x1, z0, z1 = A.span(n, .1); bx.append((((x0 + x1) / 2, q['y'] - .16, (z0 + z1) / 2), ((x1 - x0) / 2, .152, (z1 - z0) / 2)))
        V = []; F = []
        for c, h in bx: i = len(V); V += [(c[0] + a * h[0], -(c[2] + d * h[2]), c[1] + b * h[1]) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]; F += [tuple(i + k for k in f) for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
        for v, f in getattr(s, 'occl', []): i = len(V); V += [(a, -c, b) for a, b, c in v]; F += [tuple(i + k for k in t) for t in f]   # 額外的擋光體：樹幹、地形底盤
        me = bpy.data.meshes.new('BLOCK'); me.from_pydata(V, [], F); me.materials.append(bpy.data.materials.new('blocker')); bpy.context.scene.collection.objects.link(bpy.data.objects.new('BLOCK', me)); print('blockers', len(bx))
        json.dump(dict(size=B.size, probeW=s.pr['w'], avg=avg, albedo=meta.get('albedo', {}), **{k: meta[k] for k in ('sun', 'sky', 'lamps')}), open(bk + '/bake.json', 'w'), default=float); bpy.ops.wm.save_as_mainfile(filepath=bk + '/scene.blend', compress=True)
