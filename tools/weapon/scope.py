# -*- coding: utf-8 -*-
"""低倍率瞄準鏡（自製）。+Z 是目鏡朝射手，單位公尺；頂點色 r＝邊緣磨損、g＝材質（0 陽極鋁、1 橡膠、2/3 刻字白）。
執行：blender -b --factory-startup -P tools/weapon/scope.py"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); random.seed(4); bpy.ops.wm.read_factory_settings(use_empty=True)
mm = .001; V = []; F = []; C = []; SM = []
def add(vs, fs, wear, g, smooth=True, M=Matrix.Identity(4)):
    i = len(V); V.extend([M @ Vector(v) for v in vs]); F.extend([tuple(i + k for k in f) for f in fs]); C.extend([(w, g) for w in wear]); SM.extend([smooth] * len(fs))
def lathe(prof, seg=72, g=0, M=Matrix.Identity(4), rmod=None):
    """prof: [(z, r, wear)]；相鄰兩點重複代表硬邊。rmod(角序, 段序) 改半徑，做滾花用。"""
    vs = []; w = []; fs = []; n = len(prof)
    for i, (z, r, e) in enumerate(prof):
        for k in range(seg): a = k / seg * 2 * math.pi; q = r * (rmod(k, i) if rmod else 1); vs.append((math.cos(a) * q * mm, math.sin(a) * q * mm, z * mm)); w.append(e)
    for i in range(n - 1):
        if abs(prof[i][0] - prof[i + 1][0]) < 1e-6 and abs(prof[i][1] - prof[i + 1][1]) < 1e-6: continue
        for k in range(seg): a, b = i * seg + k, i * seg + (k + 1) % seg; fs.append((a, b, b + seg, a + seg))
    add(vs, fs, w, g, True, M)
def bev(pts, b=.5):
    """把折線轉成帶小倒角的輪廓，倒角點標磨損。"""
    out = []
    for i, (z, r) in enumerate(pts):
        if i in (0, len(pts) - 1): out.append((z, r, .1)); continue
        p = Vector((z, r)); a, c = Vector(pts[i - 1]), Vector(pts[i + 1]); da, dc = (a - p), (c - p); t = min(b, da.length * .4, dc.length * .4); q, s = p + da.normalized() * t, p + dc.normalized() * t
        out += [(q.x, q.y, .15), (q.x, q.y, .9), (s.x, s.y, .9), (s.x, s.y, .15)]
    return out
def box(sz, M, b=.8, g=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=[x * mm for x in sz], verts=bm.verts); r = bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b * mm, segments=2, affect='EDGES', profile=.5); nf = set(r['faces']); bm.verts.ensure_lookup_table(); bm.verts.index_update()
    for f in bm.faces: vs = [v.co[:] for v in f.verts]; add(vs, [tuple(range(len(vs)))], [.85 if f in nf else .1] * len(vs), g, False, M)
    bm.free()
T = Matrix.Translation; X = lambda x, y, z: T((x * mm, y * mm, z * mm))
# 主鏡身：z 由前（負）到後（正），目鏡面在 z=0；短胖型，轉鈕靠近目鏡，開鏡時會從鏡圈上緣露出來
body = [(-138, 14.6), (-138, 18.4), (-112, 18.4), (-107, 16.0), (-34, 16.0), (-30, 18.2)]
lathe(bev(body, .8)); lathe(bev([(-138, 14.6), (-128, 13.4), (-126, 13.4)], .4), g=0)
lathe([(-124, 18.3, .2), (-123.6, 18.9, .6), (-117.4, 18.9, .6), (-117, 18.3, .2)], 96, 1, rmod=lambda k, i: 1.0 if (k % 4) < 2 else .975)
lathe(bev([(-31, 18.4), (-27, 21.4), (-10, 22.8), (-3.2, 23.1), (0, 21.6), (0, 19.8), (-3.0, 18.4), (-9.5, 16.2), (-10.2, 14.6), (-13, 14.0)], .45), 96, 0)
lathe([(-24.5, 21.9, .2), (-24, 22.7, .5), (-12.5, 23.5, .5), (-12, 22.8, .2)], 144, 1, rmod=lambda k, i: 1.0 if (k % 6) < 4 else .985)
lathe([(-9.8, 15.0, .9), (-9.4, 14.4, .9), (-10.6, 13.9, .4)], 96, 0)
SZ = -53; box((34, 36, 36), X(0, 1.4, SZ), 3.6)
def turret(M, h, r):
    lathe(bev([(0, r + 1.8), (3.2, r + 1.8), (3.2, r - .4), (5.0, r - .4)], .4), 72, 0, M); lathe([(5.0, r - .6, .1), (5.7, r + .8, .55), (5.7, r + .8, .2), (h - 1.8, r + .8, .2), (h - 1.8, r + .8, .6), (h - .4, r - .8, .62), (h, r - 2.0, .15), (h, 0.01, .1)], 128, 0, M, rmod=lambda k, i: 1.0 if (k % 4) < 2 or i in (0, 6, 7) else .955)
    for k in range(30): a = k / 30 * 2 * math.pi; L = 1.6 if k % 5 else 2.6; p = M @ Matrix.Rotation(a, 4, 'Z') @ X(r + 1.84, 0, 1.6 + (0 if k % 5 else .1)); box((.10, .30, L), p, .02, 2)
UP = Matrix.Rotation(-math.pi / 2, 4, 'X'); RT = Matrix.Rotation(math.pi / 2, 4, 'Y')
turret(X(0, 18.8, SZ) @ UP, 23.5, 17.4); turret(X(16.8, 0, SZ) @ RT, 19.5, 14.6)
lathe(bev([(0, 13), (8.5, 13), (10.0, 11.4), (10.0, .01)], .5), 64, 0, X(-16.8, 0, SZ) @ Matrix.Rotation(-math.pi / 2, 4, 'Y'))
# 鏡架：前後環、底座、快拆扳手，尾端護翼（開鏡時在鏡圈下方左右各露一塊）
for z in (-96,):
    lathe(bev([(z - 8, 16.1), (z - 8, 20.0), (z + 8, 20.0), (z + 8, 16.1)], .8), 72, 0); box((46, 7.5, 16), X(0, 0, z), 1.2); box((27, 19, 16), X(0, -24.5, z), 1.6)
    for sx in (-1, 1): lathe([(0, 2.6, .8), (1.6, 2.6, .8), (1.6, 1.4, .3), (.4, 1.3, .3), (.4, .01, .1)], 20, 0, X(sx * 20.4, 3.6, z) @ UP)
box((30, 16, 34), X(0, -24, SZ), 2.0); box((25, 9, 100), X(0, -31.5, -62), 1.4); box((29, 7, 104), X(0, -37.5, -62), 1.6); box((5.5, 13, 34), X(-17, -35.5, -46), 1.8); box((5.5, 11, 26), X(-17, -35.5, -80), 1.8)
box((50, 9, 11), X(0, -38, -4), 1.6)
for sx in (-1, 1): box((6.2, 25, 12), X(sx * 24.2, -30.5, -4) @ Matrix.Rotation(sx * -.09, 4, 'Z'), 2.6); box((2.4, 5, 5), X(sx * 27.6, -27, -4), .8)
me = bpy.data.meshes.new('scope'); me.from_pydata([v[:] for v in V], [], F); me.polygons.foreach_set('use_smooth', SM); ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
for i, (w, g) in enumerate(C): ca.data[i].color = (w, g / 3, 0, 1)
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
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
tris = sum(len(p.vertices) - 2 for p in me.polygons); print('SCOPE tris', tris)
# Blender 是 Z 朝上：匯出時不轉軸，模型本來就照遊戲座標建
bpy.ops.export_scene.gltf(filepath=R + '/bake/weapon/scope.glb', export_format='GLB', export_yup=False, export_attributes=True, export_vertex_color='ACTIVE', export_apply=True); print('ok')
