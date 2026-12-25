# -*- coding: utf-8 -*-
"""低倍率瞄準鏡（自製）。+Z 是目鏡朝射手，單位公尺；比例照標竿量：外緣＝1，鏡片 .55、深褐環 .60、車削亮環 .63～.79、近黑環帶 .82～.96、外緣細亮線。
頂點色：r＝邊緣磨損、g＝材質（0 陽極鋁、1 橡膠、2/3 刻字白、1.0 深褐）、b＝金屬面（.5 拋光、1 車削）、a＝遮蔽（腳本自己射線烤的）。
執行：blender -b --factory-startup -P tools/weapon/scope.py，再把 bake/weapon/scope.glb 複製到 public/assets/weapon/"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); random.seed(4); bpy.ops.wm.read_factory_settings(use_empty=True)
mm = .001; V = []; F = []; C = []; SM = []
def add(vs, fs, wear, g, smooth=True, M=Matrix.Identity(4), b=0.):
    i = len(V); V.extend([M @ Vector(v) for v in vs]); F.extend([tuple(i + k for k in f) for f in fs]); C.extend([(w, g, b) for w in wear]); SM.extend(smooth if isinstance(smooth, list) else [smooth] * len(fs))
def lathe(prof, seg=72, g=0, M=Matrix.Identity(4), rmod=None, b=0.):
    """prof: [(z, r, wear)]；相鄰兩點重複代表硬邊。外側面 z 由小到大、內側面由大到小，法線才會朝外。rmod(角序, 段序) 改半徑，做滾花用。"""
    vs = []; w = []; fs = []; n = len(prof)
    for i, (z, r, e) in enumerate(prof):
        for k in range(seg): a = k / seg * 2 * math.pi; q = r * (rmod(k, i) if rmod else 1); vs.append((math.cos(a) * q * mm, math.sin(a) * q * mm, z * mm)); w.append(e)
    for i in range(n - 1):
        if abs(prof[i][0] - prof[i + 1][0]) < 1e-6 and abs(prof[i][1] - prof[i + 1][1]) < 1e-6: continue
        for k in range(seg): p, q = i * seg + k, i * seg + (k + 1) % seg; fs.append((p, q, q + seg, p + seg))
    add(vs, fs, w, g, True, M, b)
def bev(pts, b=.5):
    """把折線轉成帶小倒角的輪廓，倒角點標磨損。"""
    out = []
    for i, (z, r) in enumerate(pts):
        if i in (0, len(pts) - 1): out.append((z, r, .1)); continue
        p = Vector((z, r)); a, c = Vector(pts[i - 1]), Vector(pts[i + 1]); da, dc = (a - p), (c - p); t = min(b, da.length * .4, dc.length * .4); q, s = p + da.normalized() * t, p + dc.normalized() * t
        out += [(q.x, q.y, .15), (q.x, q.y, .9), (s.x, s.y, .9), (s.x, s.y, .15)]
    return out
def box(sz, M, b=.8, g=0, f=0., w=(.85, .1)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=[x * mm for x in sz], verts=bm.verts); r = bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b * mm, segments=2, affect='EDGES', profile=.5); nf = set(r['faces']); bm.verts.ensure_lookup_table(); bm.verts.index_update()
    for q in bm.faces: vs = [v.co[:] for v in q.verts]; add(vs, [tuple(range(len(vs)))], [w[0] if q in nf else w[1]] * len(vs), g, False, M, f)
    bm.free()
def post(w, d, h, M, g=1, b=1.5):
    """圓頭立柱：正面輪廓是半圓頂，前後緣倒角。原點在圓頂最高點。"""
    bm = bmesh.new(); r = w / 2; pts = [(-r, -h), (r, -h)] + [(math.cos(a) * r, math.sin(a) * r - r) for a in [k / 18 * math.pi for k in range(19)]]
    f = bm.faces.new([bm.verts.new((x * mm, y * mm, -d / 2 * mm)) for x, y in pts]); e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, d * mm), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ed = [q for q in bm.edges if abs(q.verts[0].co.z - q.verts[1].co.z) < 1e-7]; n = bmesh.ops.bevel(bm, geom=ed, offset=b * mm, segments=4, affect='EDGES', profile=.5); nf = set(n['faces']); bm.verts.ensure_lookup_table(); bm.verts.index_update()
    wear = [0.] * len(bm.verts)
    for q in nf:
        for v in q.verts: wear[v.index] = max(wear[v.index], .26)
    fs = [tuple(v.index for v in q.verts) for q in bm.faces]; sm = [len(q.verts) == 4 for q in bm.faces]; add([v.co[:] for v in bm.verts], fs, wear, g, sm, M); bm.free()
T = Matrix.Translation; X = lambda x, y, z: T((x * mm, y * mm, z * mm))
# 主鏡身：z 由前（負）到後（正），目鏡面在 z=0；短胖型，轉鈕靠近目鏡，開鏡時會從鏡圈上緣露出來
body = [(-138, 14.6), (-138, 18.4), (-112, 18.4), (-107, 16.0), (-34, 16.0), (-30, 18.2)]
lathe(bev(body, .8), 96); lathe(bev([(-126, 13.4), (-128, 13.4), (-138, 14.6)], .4), 96)
lathe([(-124, 18.3, .2), (-123.6, 18.9, .6), (-117.4, 18.9, .6), (-117, 18.3, .2)], 144, 1, rmod=lambda k, i: 1.0 if (k % 4) < 2 else .98)
# 目鏡：外筒 → 外緣細亮線（輪廓光滑，內側 56 個小缺口只負責閃點） → 近黑淺錐 → 車削亮環（微凸） → 深褐內壁
lathe(bev([(-31, 18.4), (-27, 21.4), (-10, 22.5), (-2.4, 22.75), (-2.2, 22.3)], .45), 144)
lathe([(-24.5, 21.7, .2), (-24, 22.4, .5), (-12.5, 23.2, .5), (-12, 22.5, .2)], 240, 1, rmod=lambda k, i: 1.0 if (k % 5) < 3 else .986)
lathe([(-2.3, 22.5, .8), (-1.5, 23.1, 1), (-.55, 23.15, 1), (-.05, 22.75, 1), (-.05, 22.45, 1), (-.5, 22.1, .8)], 336, 0, rmod=lambda k, i: (.988 if (k % 6) == 0 else 1.) if i in (3, 4) else 1., b=.5)
lathe([(-.5, 22.1, .1), (-1.0, 21.2, .05), (-1.7, 20.0, .05), (-2.5, 18.9, .05), (-3.0, 18.55, .3)], 144)
lathe([(-3.0, 18.5, .4), (-2.35, 18.25, .6), (-1.9, 17.75, .5), (-1.7, 17.1, .5), (-1.75, 16.4, .5), (-2.05, 15.8, .5), (-2.6, 15.3, .5), (-3.4, 15.0, .6), (-4.0, 14.95, .4)], 192, 0, b=1.)
lathe([(-4.0, 14.95, .2), (-4.6, 14.75, .5), (-7.4, 14.62, .1), (-7.4, 14.45, .5), (-13, 14.4, .1)], 144, 1.)
SZ = -53; box((34, 36, 36), X(0, 1.4, SZ), 3.6)
def turret(M, h, r):
    """扁轉鈕：下段細滾花，靠頂端留一圈平面刻白線，頂緣倒角會亮一條"""
    lathe(bev([(0, r + 1.8), (3.2, r + 1.8), (3.2, r - .4), (4.6, r - .4)], .4), 96, 0, M); t = h - 7.2
    lathe([(4.6, r - .6, .1), (5.2, r + .7, .5), (5.2, r + .7, .2), (t - .5, r + .7, .2), (t - .5, r + .7, .5), (t, r + .1, .3)], 264, 0, M, rmod=lambda k, i: 1.0 if (k % 4) < 2 or i in (0, 5) else .972)
    lathe([(t, r + .1, .1), (h - 1.5, r + .1, .1), (h - 1.5, r + .1, .5), (h - 1.2, r + .75, .6)], 96, 0, M); lathe([(h - 1.2, r + .75, .9), (h - .35, r + .75, 1), (h, r + .3, 1), (h, r - .5, .8)], 192, 0, M, rmod=lambda k, i: .985 if (k % 4) == 0 and i < 2 else 1., b=.5); lathe([(h, r - .5, .3), (h - .5, r - 1.2, .15), (h - .5, .01, .1)], 96, 0, M)
    for k in range(36): a = k / 36 * 2 * math.pi; L = 2.3 if k % 3 else 3.6; p = M @ Matrix.Rotation(a, 4, 'Z') @ X(r + .17, 0, t + .55 + L / 2); add([(0, y * .21 * mm, z * L / 2 * mm) for y, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], [.5] * 4, 2, False, p)
UP = Matrix.Rotation(-math.pi / 2, 4, 'X'); RT = Matrix.Rotation(math.pi / 2, 4, 'Y'); LT = Matrix.Rotation(-math.pi / 2, 4, 'Y')
turret(X(0, 18.8, SZ) @ UP, 21.4, 15.2); turret(X(16.8, 0, SZ) @ RT, 20.2, 12.6); turret(X(-16.8, 0, SZ) @ LT, 19.4, 12.2)
# 鏡架：前環、快拆扳手
for z in (-96,):
    lathe(bev([(z - 8, 16.1), (z - 8, 20.0), (z + 8, 20.0), (z + 8, 16.1)], .8), 96, 0); box((46, 7.5, 16), X(0, 0, z), 1.2); box((27, 19, 16), X(0, -24.5, z), 1.6)
    for sx in (-1, 1): lathe([(0, 2.6, .8), (1.6, 2.6, .8), (1.6, 1.4, .3), (.4, 1.3, .3), (.4, .01, .1)], 20, 0, X(sx * 20.4, 3.6, z) @ UP)
box((30, 16, 34), X(0, -24, SZ), 2.0); box((25, 9, 100), X(0, -31.5, -62), 1.4); box((5.5, 13, 34), X(-17, -35.5, -46), 1.8); box((5.5, 11, 26), X(-17, -35.5, -80), 1.8)
# 鏡下：近黑的鏡座、往後伸的底板、尾端三道細稜（兩頭各一塊亮鐵片）、左右圓頭護翼，右邊多一顆轉軸
box((25.5, 13.5, 30), X(0, -27.6, -25), 1.2); box((34, 3.4, 118), X(0, -39.0, -48), .8)
for k in range(12): box((34, 3.6, 5.0), X(0, -36.0, 7.6 - k * 10), .55, 0, 0., (.9, .1))   # 導軌的橫齒
for k in range(3): box((35.2 + k * .8, 1.0, 3.4), X(0, -35.6 - k * 2.0, 11.2 + k * .5), .28, 0, 0., (1., .2))
for sx in (-1, 1): box((3.6, 1.7, 3.4), X(sx * 17.2, -35.5, 11.9), .4, 0, .5)
post(11.4, 9.5, 34, X(-20.8, -24.0, 1.0) @ Matrix.Rotation(-.06, 4, 'Z')); post(11.0, 9.5, 34, X(21.2, -21.6, 1.0) @ Matrix.Rotation(.05, 4, 'Z'))
lathe([(0, 2.7, .3), (.8, 2.7, .8), (1.1, 2.3, .8), (1.1, .9, .2)], 28, 0, X(20.8, -28.0, 5.6)); lathe([(1.0, .95, 1), (1.45, .7, 1), (1.6, .01, 1)], 16, 0, X(20.8, -28.0, 5.6), b=.5)
me = bpy.data.meshes.new('scope'); me.from_pydata([v[:] for v in V], [], F); me.polygons.foreach_set('use_smooth', SM); me.update()
# 遮蔽：每個頂點往半球射 72 條，45 mm 內擋到就算；鏡座底下另放一塊假槍身，貼著導軌的地方才會暗
G = [(-30, -41.5, -140), (30, -41.5, -140), (30, -41.5, 40), (-30, -41.5, 40)]; bv = BVHTree.FromPolygons([v[:] for v in V] + [tuple(c * mm for c in g) for g in G], F + [tuple(len(V) + k for k in range(4))]); N = 72; D = []
for k in range(N): u = (k + .5) / N; a = k * 2.399963; r = math.sqrt(u); D.append(Vector((math.cos(a) * r, math.sin(a) * r, math.sqrt(1 - u))))
nr = [Vector((0, 0, 0)) for _ in V]
for p in me.polygons:
    for i in p.vertices: nr[i] += p.normal * p.area
AO = []; MAX = 45 * mm
for i, v in enumerate(V):
    n = nr[i].normalized() if nr[i].length > 0 else Vector((0, 0, 1)); q = n.to_track_quat('Z', 'Y').to_matrix(); o = v + n * .12 * mm; s = 0
    for d in D: h = bv.ray_cast(o, q @ d, MAX); s += 0 if h[3] is None else 1 - (h[3] / MAX) ** .7
    AO.append(max(.06, 1 - s / N))
ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
for i, (w, g, b) in enumerate(C): ca.data[i].color = (w, g if g == 1. and isinstance(g, float) else g / 3, b, AO[i])
uv = me.uv_layers.new(name='UVMap')
for p in me.polygons:
    n = p.normal; ax = max(range(3), key=lambda k: abs(n[k])); o = [k for k in range(3) if k != ax]
    for l in p.loop_indices: c = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (c[o[0]] * 12, c[o[1]] * 12)
me.materials.append(bpy.data.materials.new('scope')); o = bpy.data.objects.new('ScopeBody', me); bpy.context.scene.collection.objects.link(o)
def disc(name, r, z, bulge):
    vs = [(0, 0, z * mm + bulge * mm)]; fs = []; uvs = [(.5, .5)]
    for j in range(1, 7):
        for k in range(48): a = k / 48 * 2 * math.pi; q = j / 6; vs.append((math.cos(a) * r * q * mm, math.sin(a) * r * q * mm, (z + bulge * (1 - q * q)) * mm)); uvs.append((.5 + math.cos(a) * q * .5, .5 + math.sin(a) * q * .5))
    for k in range(48): fs.append((0, 1 + k, 1 + (k + 1) % 48))
    for j in range(5):
        for k in range(48): a, b = 1 + j * 48 + k, 1 + j * 48 + (k + 1) % 48; fs.append((a, a + 48, b + 48, b))
    m = bpy.data.meshes.new(name); m.from_pydata(vs, [], fs); m.polygons.foreach_set('use_smooth', [True] * len(fs)); u = m.uv_layers.new(name='UVMap')
    for l in m.loops: u.data[l.index].uv = uvs[l.vertex_index]
    m.materials.append(bpy.data.materials.new(name)); b = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(b); return b
disc('LensRear', 14.4, -11.6, 1.6)
f = disc('LensFront', 13.6, -127, 1.4); f.data.transform(Matrix.Translation((0, 0, -127 * mm)) @ Matrix.Rotation(math.pi, 4, 'Y') @ Matrix.Translation((0, 0, 127 * mm)))
tris = sum(len(p.vertices) - 2 for p in me.polygons); print('SCOPE tris', tris, 'verts', len(V), 'AO %.2f~%.2f' % (min(AO), max(AO)))
# Blender 是 Z 朝上：匯出時不轉軸，模型本來就照遊戲座標建
bpy.ops.export_scene.gltf(filepath=R + '/bake/weapon/scope.glb', export_format='GLB', export_yup=False, export_attributes=True, export_vertex_color='ACTIVE', export_apply=True); print('ok')
