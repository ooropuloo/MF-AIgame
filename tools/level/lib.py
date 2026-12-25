# -*- coding: utf-8 -*-
"""場景幾何產生器（Blender 背景執行）。座標用遊戲座標：X 東、Y 上、Z 南。
光照 UV 由這裡切片排版：每個面片（chart）知道自己的公尺尺寸，密度才可控；碎料直接借用地板的光照座標。"""
import bpy, math, random, json, gzip
import numpy as np
from mathutils import Matrix, Vector

SG = (-1, 1)

class Builder:
    def __init__(s, seed=1):
        s.parts = {}; s.col = []; s.rng = random.Random(seed); s.charts = []; s.floors = {}
    def bucket(s, cell, mat): return s.parts.setdefault((cell, mat), dict(v=[], n=[], uv=[], c=[], ch=[], f=[]))
    def chart(s, w, h, k=1.0): s.charts.append((w, h, k)); return len(s.charts) - 1
    def face(s, b, pts, n, col, uvs, chart, st, ns=None):
        a, c, d = (Vector(p) for p in pts[:3]); n = Vector(n).normalized(); many = isinstance(col[0], (tuple, list))
        if (c - a).cross(d - a).dot(n) < 0:
            pts = pts[::-1]; uvs = uvs[::-1]; st = st[::-1]; col = col[::-1] if many else col; ns = ns[::-1] if ns else None
        i = len(b['v']); m = len(pts); b['v'] += [tuple(p) for p in pts]; b['n'] += [tuple(x) for x in ns] if ns else [tuple(n)] * m
        b['uv'] += uvs; b['c'] += list(col) if many else [tuple(col)] * m; b['ch'] += [(chart, *x) for x in st]
        for k in range(1, m - 1): b['f'].append((i, i + k, i + k + 1))
    def collide(s, c, h, surface, tag=None, q=None):
        s.col.append(dict(c=[round(x, 4) for x in c], h=[round(abs(x), 4) for x in h], s=surface, **({'t': tag} if tag else {}), **({'q': [round(x, 5) for x in q]} if q else {})))
    def box(s, cell, mat, size, M=None, ch=0.006, col=(1, 1, 1, 0.3), lm=0.7, uvs=1.0, floor=None, skip=()):
        """倒角方塊。UV 沿最長邊走，木紋方向才對；倒角併入相鄰大面的光照片。skip 列出 (軸, ±1) 就不做那幾面，永遠看不到的面不必佔光照貼圖。"""
        M = M or Matrix.Identity(4); b = s.bucket(cell, mat); h = [x / 2 for x in size]; c = min(ch, min(h) * 0.45)
        off = (s.rng.random() * 3, s.rng.random() * 3); ctr = M @ Vector((0, 0, 0)); R = M.to_3x3()
        fl = s.floor_chart(floor, ctr) if floor else None; charts = {}
        def cid(ax, d):
            if fl: return None
            if (ax, d) not in charts:
                o = [k for k in range(3) if k != ax]; charts[(ax, d)] = s.chart(size[o[0]], size[o[1]], lm)
            return charts[(ax, d)]
        def P(sx, sy, sz, ax):
            p = [sx * h[0], sy * h[1], sz * h[2]]
            for k in range(3):
                if k != ax: p[k] -= math.copysign(c, p[k])
            return p
        def emit(pl, nl, ax, d):
            o = [k for k in range(3) if k != ax]; u = o if size[o[0]] >= size[o[1]] else o[::-1]; k = cid(ax, d)
            s.face(b, [M @ Vector(p) for p in pl], R @ Vector(nl), col, [(p[u[0]] * uvs + off[0], p[u[1]] * uvs + off[1]) for p in pl],
                   fl[0] if fl else k, [fl[1]] * len(pl) if fl else [(p[o[0]] + h[o[0]], p[o[1]] + h[o[1]]) for p in pl])
        for ax in range(3):
            for d in SG:
                if (ax, d) in skip: continue
                o = [k for k in range(3) if k != ax]; q = []
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)): t = [0, 0, 0]; t[ax] = d; t[o[0]] = u; t[o[1]] = v; q.append(P(*t, ax))
                n = [0, 0, 0]; n[ax] = d; emit(q, n, ax, d)
        if c > 0.0015:
            for ax in range(3):
                o = [k for k in range(3) if k != ax]; big = o[0] if size[o[1]] >= size[o[0]] else o[1]
                for u in SG:
                    for v in SG:
                        a = [0, 0, 0]; a[o[0]] = u; a[o[1]] = v; q = []
                        for e, k in ((-1, o[0]), (1, o[0]), (1, o[1]), (-1, o[1])): t = a[:]; t[ax] = e; q.append(P(*t, k))
                        emit(q, a, big, a[big])
            for x in SG:
                for y in SG:
                    for z in SG: emit([P(x, y, z, 0), P(x, y, z, 1), P(x, y, z, 2)], (x, y, z), 1, y)
    def cyl(s, cell, mat, p0, p1, r, seg=10, col=(1, 1, 1, .3), lm=0.5, caps=False):
        a, b_ = Vector(p0), Vector(p1); d = b_ - a; L = d.length; d.normalize(); t = d.orthogonal().normalized(); u = d.cross(t); b = s.bucket(cell, mat); o = s.rng.random()
        ring = [(math.cos(i / seg * 2 * math.pi), math.sin(i / seg * 2 * math.pi)) for i in range(seg + 1)]; k = s.chart(L, 2 * math.pi * r, lm)
        for i in range(seg):
            q = []; uv = []; st = []; ns = []
            for e, l, j in ((a, 0, i), (a, 0, i + 1), (b_, L, i + 1), (b_, L, i)):
                nn = t * ring[j][0] + u * ring[j][1]; q.append(e + nn * r); ns.append(nn); uv.append((l, o + j / seg * 2 * math.pi * r)); st.append((l, j / seg * 2 * math.pi * r))
            s.face(b, q, ns[0] + ns[1], col, uv, k, st, ns)
        if caps:
            for e, n in ((a, -d), (b_, d)): s.face(b, [e + (t * x + u * y) * r for x, y in ring[:-1]], n, col, [(x * r, y * r) for x, y in ring[:-1]], s.chart(2 * r, 2 * r, lm), [(x * r + r, y * r + r) for x, y in ring[:-1]])
    def grid(s, cell, mat, W, us, vs, n, colf, hole=None, lm=1.0, floor=None):
        b = s.bucket(cell, mat); k = s.chart(us[-1] - us[0], vs[-1] - vs[0], lm)
        if floor: s.floors[floor] = (k, us[0], vs[0], us[-1], vs[-1])
        for i in range(len(us) - 1):
            for j in range(len(vs) - 1):
                if hole and hole((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2): continue
                c4 = [(us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1])]; pts = [W(*c) for c in c4]
                s.face(b, pts, n, [colf(p) for p in pts], c4, k, [(a - us[0], c - vs[0]) for a, c in c4])
    def floor_chart(s, room, p):
        k, x0, z0, x1, z1 = s.floors[room]; return k, (min(max(p[0], x0), x1) - x0, min(max(p[2], z0), z1) - z0)
    def mesh(s, cell, mat, V, N, UV, F, M, col=(1, 1, 1, 1), lmuv=None, side=1.0, lm=0.6, floor=None):
        """放入外部網格。lmuv 是 0..1 的光照展開、side 是它代表的公尺邊長；floor 有給就借地板座標。"""
        b = s.bucket(cell, mat); i = len(b['v']); m4 = np.array(M); m3 = np.linalg.inv(m4[:3, :3]).T
        v = V @ m4[:3, :3].T + m4[:3, 3]; n = N @ m3.T; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        if floor: k, st = s.floor_chart(floor, m4[:3, 3]); ch = [(k, *st)] * len(V)
        else: k = s.chart(side, side, lm); ch = [(k, a * side, c * side) for a, c in lmuv]
        flip = np.linalg.det(m4[:3, :3]) < 0; f = (F[:, ::-1] if flip else F) + i
        b['v'] += map(tuple, v.tolist()); b['n'] += map(tuple, n.tolist()); b['uv'] += map(tuple, UV.tolist()); b['c'] += [tuple(col)] * len(V); b['ch'] += ch; b['f'] += map(tuple, f.tolist())

    def pack(s, size, dens):
        """遞減高度貨架排版；放不下就降密度重來。"""
        while True:
            R = []
            for i, (w, h, k) in enumerate(s.charts):
                a, c = max(2, math.ceil(w * dens * k) + 1), max(2, math.ceil(h * dens * k) + 1); r = c > a
                R.append((max(a, c), min(a, c), i, r))
            R.sort(key=lambda t: (-t[1], -t[0])); shelves = []; y = 1; pos = {}; ok = True
            for w, h, i, r in R:
                for sh in shelves:
                    if sh[1] >= h and sh[2] + w + 1 <= size: pos[i] = (sh[2], sh[0], w, h, r); sh[2] += w + 1; break
                else:
                    if y + h + 1 > size or w + 2 > size: ok = False; break
                    shelves.append([y, h, 1 + w + 1]); pos[i] = (1, y, w, h, r); y += h + 1
            if ok: print('pack', size, 'dens', round(dens, 2), 'charts', len(R), 'used', round(sum(w * h for w, h, _, _ in R) / size ** 2, 3), 'rows', y); s.pos = pos; s.size = size; s.dens = dens; return
            dens *= .97
    def uv1(s, ch, e=.5):
        """執行期 e=.5：取樣點落在圖塊最外圈像素的中心，不會混到隔壁。
        烘焙時 e=.02：撐滿整格，踢腳板頂面這種不到一格寬的面才一定烘得到，不會被補成隔壁的顏色。"""
        o = np.empty((len(ch), 2), np.float32)
        for j, (i, a, c) in enumerate(ch):
            w, h, _ = s.charts[i]; x, y, pw, ph, r = s.pos[i]; a = a / w if w > 1e-9 else 0; c = c / h if h > 1e-9 else 0
            if r: a, c = c, a
            o[j] = ((x + e + a * (pw - 2 * e)) / s.size, (y + e + c * (ph - 2 * e)) / s.size)
        return o
    def finish(s):
        s.out = {}
        for key, d in s.parts.items():
            a = np.hstack([np.array(d['v'], np.float32), np.array(d['n'], np.float32), np.array(d['uv'], np.float32), s.uv1(d['ch']), np.clip(np.array(d['c'], np.float32), 0, 1), s.uv1(d['ch'], .02)])
            q = np.round(a * 1e5).astype(np.int64); _, i, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
            f = inv.reshape(-1)[np.array(d['f'], np.int64)]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]   # 退化三角形會讓 Blender 算自訂法線時當掉
            order = np.full(len(i), -1, np.int64); u, first = np.unique(f.ravel(), return_index=True); order[u[np.argsort(first)]] = np.arange(len(u))
            va = np.empty((len(u), a.shape[1]), np.float32); va[order[u]] = a[i[u]]; s.out[key] = (va, order[f].astype(np.uint32))
    def write(s, path, meta):
        """位置 float32、法線與顏色 int8/uint8、UV1 uint16：幾何檔 gzip 後約原來 1/4。"""
        head = []; blobs = []; off = 0
        def put(a):
            nonlocal off
            b = a.tobytes(); b += b'\0' * (-len(b) % 4); blobs.append(b); o = off; off += len(b); return o
        for (cell, mat), (a, f) in sorted(s.out.items()):
            lo, hi = a[:, :3].min(0), a[:, :3].max(0); q = np.zeros((len(a), 4), np.uint16); q[:, :3] = np.round((a[:, :3] - lo) / np.maximum(hi - lo, 1e-6) * 65535)
            n = np.zeros((len(a), 4), np.int8); n[:, :3] = np.round(a[:, 3:6] * 127); idx = f.astype(np.uint16 if len(a) < 65536 else np.uint32)
            head.append(dict(cell=cell, mat=mat, nv=len(a), ni=int(f.size), i32=len(a) >= 65536, p=put(q), n=put(n), u0=put(a[:, 6:8].astype(np.float16)),
                u1=put(np.round(np.clip(a[:, 8:10], 0, 1) * 65535).astype(np.uint16)), c=put(np.round(a[:, 10:14] * 255).astype(np.uint8)), i=put(idx),
                box=[float(x) for x in (*lo, *hi)]))
        raw = b''.join(blobs); open(path + '/geo.bin.gz', 'wb').write(gzip.compress(raw, 6)); meta['geo'] = head
        json.dump(meta, open(path + '/level.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'), default=float)
        print('geo', len(head), 'groups', sum(h['nv'] for h in head), 'verts', sum(h['ni'] for h in head) // 3, 'tris', len(raw) // 1024, 'KB raw')
    def blender(s, name, keys, mats):
        """合成單一 mesh 給 Cycles 烘焙，一次 bake 就能寫完整張圖。"""
        V = []; F = []; U = []; C = []; N = []; MI = []; off = 0; mn = sorted({k[1] for k in keys})
        for k in keys: a, f = s.out[k]; V.append(a[:, :3]); N.append(a[:, 3:6]); U.append(a[:, 14:16]); C.append(a[:, 10:14]); F.append(f + off); MI.append(np.full(len(f), mn.index(k[1]), np.int32)); off += len(a)
        V, N, U, C, F, MI = map(np.concatenate, (V, N, U, C, F, MI)); V = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1); N = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1)
        me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32))
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, np.int32)); me.polygons.foreach_set('material_index', MI)
        uv = me.uv_layers.new(name='UV1'); uv.data.foreach_set('uv', (U * [1, 1])[F.ravel()].astype(np.float32).ravel())
        ca = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT'); ca.data.foreach_set('color', C.astype(np.float32).ravel())
        me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.normals_split_custom_set_from_vertices(N.tolist())
        for m in mn: me.materials.append(mats(m))
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def cuts(a, b, extra, step):
    e = sorted({round(x, 5) for x in [a, b, *extra] if a - 1e-6 <= x <= b + 1e-6}); out = [e[0]]
    for x, y in zip(e, e[1:]):
        k = max(1, math.ceil((y - x) / step - 1e-6)); out += [x + (y - x) * i / k for i in range(1, k + 1)]
    return out
