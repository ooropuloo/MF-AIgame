# -*- coding: utf-8 -*-
"""頭目戰車第一步：拆件、減面、刪掉看不到的面、展 UV（本機背景跑 Blender，約 1 分鐘）。
模型「T-34 85 Tank」julianrijken（CC BY 4.0），沒有貼圖；貼圖由 tank_bake.py 在 GPU 主機烘。
座標：車頭朝 −Y、公尺、原點在履帶底面中心；輸出時 (x,y,z) → 遊戲 (x,z,−y)，所以遊戲裡車頭朝 +Z。
輸出 bake/tank/tank.blend（T＝要烘的、Rest＝只拿來算遮蔽的另一側）與 bake/tank/geo.npz。"""
import bpy, bmesh, math, json, os, re, sys, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); O = R + '/bake/tank'; os.makedirs(O, exist_ok=True)
K, XC, YC = 1.47, -.425, -1.0115
M = Matrix.Scale(K, 4) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Translation((-XC, -YC, 0))
PARTS = ['hull', 'turret', 'gun', 'wheel', 'idler', 'sprocket', 'link', 'pod']; DENS = [1., 1.2, 1., 1.55, 1.4, 1.4, 1.4, 1.3]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=R + '/assets_src/obja/ca24cc25.glb'); C = bpy.context
def part(n, c):
    if n.startswith('RupsBand') and abs(c.y - YC) > .6: return 'link'   # 其餘四節是掛在車身上的備用履帶
    if n.startswith('pasted__'): return 'wheel'
    if n.startswith(('SIde_Wheels1', 'SIde_Wheels2', 'WheelGears1', 'WheelGears2')): return 'idler'
    if n.startswith(('SIde_Wheels3', 'pCylinder56_', 'WheelGears3', 'WheelGears4')): return 'sprocket'
    if n.startswith(('Cannon_Barrle', 'Cannon_Body1_', 'pCylinder248', 'pCylinder249', 'pCylinder250', 'pCylinder251')): return 'gun'
    return 'turret' if c.z > 1.28 else 'hull'
RATIO = [('pasted__', .5), ('RupsBand', .42), ('Bars', .34), ('pTorus', .28), ('pCylinder181', .25), ('pCylinder182', .25), ('WheelGears', .6), ('SIde_', .7), ('pCylinder56_', .7), ('pSphere', .4), ('Antena', .4)]
its, links = [], []
for o in [o for o in C.scene.objects if o.type == 'MESH']:
    n, W = o.name, o.matrix_world.copy(); me = o.data.copy(); o.data = me; me.transform(W); o.parent = None; o.matrix_world = Matrix(); neg = W.determinant() < 0
    if neg: me.flip_normals()
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); c = Vector(((co.min(0) + co.max(0)) / 2).tolist()); p = part(n, c); me.transform(M); c = M @ c
    its.append([o, p, c]); 
    if p == 'link': links.append([c, o])
for o, p, c in its:   # 減面：小把手、鉚釘環、路輪、履帶節在遊戲距離看不出差別
    k = next((v for q, v in RATIO if o.name.startswith(q)), 1)
    if k < 1: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = k; d.use_collapse_triangulate = True; C.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active = o
    if k < 1 or neg: 
        if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
# 履帶路徑：一側的履帶節中心依序連成一圈（前進方向 fwd＝−Y，高度＝Z）
A = []
for l in links:
    if l[0].x < 0 and all((l[0] - q[0]).length > .06 for q in A): A.append(l)
pts = [a[0] for a in A]; cy = sum(p.y for p in pts) / len(pts); order = sorted(range(len(pts)), key=lambda j: math.atan2(pts[j].z - .55, -(pts[j].y - cy)))   # 逆時針：上面往後、下面往前
g0 = min(range(len(pts)), key=lambda j: (pts[j].z > .2, abs(pts[j].y))); k0 = order.index(g0); order = order[k0:] + order[:k0]
path = [[round(-pts[j].y, 4), round(pts[j].z, 4)] for j in order]; seg = [math.dist(path[k], path[k - 1]) for k in range(len(path))]; print('履帶', len(A), '節，節距', round(min(seg), 3), round(max(seg), 3), '總長', round(sum(seg), 3), flush=True)
rep = {'link': A[order[0]][1], 'wheel': min((o for o, p, c in its if p == 'wheel' and c.x < 0), key=lambda o: abs(sum((v.co.y for v in o.data.vertices), 0.) / len(o.data.vertices)))}
meta = {'track': path, 'trackX': round(abs(pts[0].x), 4), 'wheels': [], 'wheelR': 0}
def cent(o): co = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); return (co.min(0) + co.max(0)) / 2, co.max(0) - co.min(0)
for o, p, c in its:
    if p == 'wheel' and c.x < 0: a, s = cent(o); meta['wheels'].append(round(float(-a[1]), 4)); meta['wheelR'] = round(float(s[1] / 2), 4); meta['wheelAt'] = [round(float(a[0]), 4), round(float(a[2]), 4)]
for k, n in (('idler', 'SIde_Wheels1'), ('sprocket', 'pCylinder56_')): o = next(o for o, p, c in its if o.name.startswith(n)); a, s = cent(o); meta[k] = [round(float(a[0]), 4), round(float(a[2]), 4), round(float(-a[1]), 4), round(float(s[1] / 2), 4)]
piv = {'link': cent(rep['link'])[0], 'wheel': cent(rep['wheel'])[0], 'idler': [meta['idler'][0], -meta['idler'][2], meta['idler'][1]], 'sprocket': [meta['sprocket'][0], -meta['sprocket'][2], meta['sprocket'][1]]}
def P(x, y, z): return M @ Vector((x, y, z))
t = P(-.70, YC, 1.10); g = P(-1.50, -1., 1.383); piv['turret'] = [0, t.y, t.z]; piv['gun'] = [0, g.y, g.z]; piv['hull'] = [0, 0, 0]; piv['pod'] = piv['turret']; mz = P(-3.806, -1., 1.381); meta['muzzle'] = round(float(g.y - mz.y), 3); meta['bore'] = round(float(mz.z - g.z), 3)
# 感測頭（綠眼）：後加裝的鏡頭座，裝在砲塔頂前緣
def lathe(bm, prof, at, axis, seg=28):
    Q = Matrix.Translation(at) @ (Matrix.Rotation(math.pi / 2, 4, 'X') if axis == 'y' else Matrix()); rs = []
    for r, h in prof: rs.append([bm.verts.new(Q @ Vector((r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), h))) for k in range(seg)])
    for a, b in zip(rs, rs[1:]):
        for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bm.faces.new(rs[0][::-1]); bm.faces.new(rs[-1])
def box(bm, at, s): v = [bm.verts.new(Vector(at) + Vector((x * s[0] / 2, y * s[1] / 2, z * s[2] / 2))) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; [bm.faces.new([v[i] for i in f]) for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
e = P(-1.17, YC, 0); eye = Vector((0, e.y, 2.70)); bm = bmesh.new()
lathe(bm, [(.060, -.20), (.120, -.20), (.150, -.17), (.158, -.13), (.158, .10), (.166, .105), (.166, .16), (.158, .165), (.158, .235), (.150, .245), (.128, .245), (.124, .20), (.124, .17), (.02, .17)], eye, 'y'); lathe(bm, [(.10, 2.40), (.10, 2.455), (.062, 2.47), (.062, 2.56)], (0, e.y + .02, 0), 'z', 20)
for s in (-1, 1): box(bm, (s * .178, e.y + .02, 2.63), (.022, .15, .20))
box(bm, (0, e.y + .02, 2.53), (.38, .15, .022)); box(bm, (0, e.y + .16, 2.70), (.13, .10, .13)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
me = bpy.data.meshes.new('pod'); bm.to_mesh(me); pod = bpy.data.objects.new('pod', me); C.collection.objects.link(pod); bpy.ops.object.select_all(action='DESELECT'); pod.select_set(True); C.view_layer.objects.active = pod; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
cu = bpy.data.curves.new('cable', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .013; cu.bevel_resolution = 2; cu.resolution_u = 8; sp = cu.splines.new('BEZIER'); H = [(0, e.y + .20, 2.66), (.05, e.y + .36, 2.47), (.02, e.y + .56, 2.52)]; sp.bezier_points.add(2)
for b, h in zip(sp.bezier_points, H): b.co = h; b.handle_left_type = b.handle_right_type = 'AUTO'
ob = bpy.data.objects.new('cable', cu); C.collection.objects.link(ob); C.view_layer.update(); cb = bpy.data.objects.new('cable', bpy.data.meshes.new_from_object(ob.evaluated_get(C.evaluated_depsgraph_get()))); C.collection.objects.link(cb); bpy.data.objects.remove(ob); its += [[pod, 'pod', eye], [cb, 'pod', eye]]
meta['eye'] = [0, round(float(eye.z - t.z), 4), round(float(t.y - eye.y + .176), 4), .122]
# 只留一套會重複用的零件，其餘放進 Rest 算遮蔽
keep, rest = [], []
for o, p, c in its:
    k = p in ('hull', 'turret', 'gun', 'pod') or o is rep.get(p) or (p in ('idler', 'sprocket') and c.x < 0); (keep if k else rest).append((o, p))
for o, p in keep: a = o.data.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', np.full(len(o.data.polygons), PARTS.index(p), np.int32))
def join(L, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o, p in L: o.data.materials.clear(); o.select_set(True)
    C.view_layer.objects.active = L[0][0]; bpy.ops.object.join(); o = C.view_layer.objects.active; o.name = name; return o
T, Q = join(keep, 'T'), join(rest, 'Rest')
# 看不到的面刪掉、朝內的面翻正
vs, fs = [], []
for o in (T, Q): b = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [[b + i for i in p.vertices] for p in o.data.polygons]
bvh = BVHTree.FromPolygons(vs, fs); rng = np.random.default_rng(3); D = rng.normal(size=(56, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; D = [Vector(d) for d in D]
def esc(p, n):
    for d in D:
        if d.dot(n) < .06: continue
        h = bvh.ray_cast(p + n * .004, d, 9.)
        if h[0] is None: return True
    return False
bm = bmesh.new(); bm.from_mesh(T.data); bm.faces.ensure_lookup_table(); lay = bm.faces.layers.int['part']; kl, fl = [], []
for f in bm.faces:
    if PARTS[f[lay]] == 'link': continue
    c, n = f.calc_center_median(), f.normal; pp = [c] + [c.lerp(v.co, .75) for v in f.verts]
    if any(esc(p, n) for p in pp): continue
    (fl if any(esc(p, -n) for p in pp) else kl).append(f)
print('面', len(bm.faces), '看不到', len(kl), '朝內', len(fl), flush=True); bmesh.ops.reverse_faces(bm, faces=fl); bmesh.ops.delete(bm, geom=kl, context='FACES'); bm.to_mesh(T.data); bm.free(); me = T.data
# 展 UV：先等比展開，再依零件調密度，最後排進一張
for l in list(me.uv_layers): me.uv_layers.remove(l)
me.uv_layers.new(name='UV'); bpy.ops.object.select_all(action='DESELECT'); T.select_set(True); C.view_layer.objects.active = T; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0., area_weight=0., scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
pa = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', pa); lt = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', lt); lp = np.repeat(pa, lt); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['UV'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
#   每個 UV 島依看得到的程度給密度（車底、輪子後面的側壁幾乎看不到，不必占貼圖）
def seen(p, n): return sum(1 for d in D if d.dot(n) > .06 and d.z > -.12 and bvh.ray_cast(p + n * .004, d, 9.)[0] is None) / max(1, sum(1 for d in D if d.dot(n) > .06))
vis = np.array([1. if PARTS[pa[f.index]] == 'link' else seen(f.center, f.normal) for f in me.polygons]); af = np.array([f.area for f in me.polygons]); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); key = np.unique(np.hstack([vi[:, None], np.round(uv * 1e4).astype(np.int64)]), axis=0, return_inverse=True)[1].ravel()
fi = np.repeat(np.arange(len(lt)), lt); isl = np.arange(len(lt))
while True:   # 標籤擴散：共用（頂點＋UV）的面算同一島
    m_ = np.full(key.max() + 1, len(lt)); np.minimum.at(m_, key, isl[fi]); n_ = isl.copy(); np.minimum.at(n_, fi, m_[key])
    if (n_ == isl).all(): break
    isl = n_
isl = np.unique(isl, return_inverse=True)[1]; w = np.bincount(isl, af) + 1e-9; iv = np.bincount(isl, af * vis) / w; fd = np.clip(.28 + 1.9 * iv, .28, 1.)[isl]
print('UV 島', isl.max() + 1, '低密度面積', round(float(af[fd < .7].sum()), 1), 'm²'); uv = uv * (np.array(DENS)[pa] * fd)[fi][:, None]; me.uv_layers['UV'].data.foreach_set('uv', uv.astype(np.float32).ravel())
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0008, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
me.calc_loop_triangles(); n = len(me.loops); t3 = len(me.loop_triangles); L = np.empty(t3 * 3, np.int32); me.loop_triangles.foreach_get('loops', L); pi = np.empty(t3, np.int32); me.loop_triangles.foreach_get('polygon_index', pi); vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi)
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nn = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3); uv = np.empty(n * 2, np.float32); me.uv_layers['UV'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
out = {}; tp = pa[pi]; L = L.reshape(-1, 3); a3 = co[vi][L]; ar = np.linalg.norm(np.cross(a3[:, 1] - a3[:, 0], a3[:, 2] - a3[:, 0]), axis=1) / 2; u3 = uv[L]; ua = np.abs((u3[:, 1, 0] - u3[:, 0, 0]) * (u3[:, 2, 1] - u3[:, 0, 1]) - (u3[:, 1, 1] - u3[:, 0, 1]) * (u3[:, 2, 0] - u3[:, 0, 0])) / 2
for i, p in enumerate(PARTS):
    q = L[tp == i].ravel(); A_ = np.hstack([co[vi[q]] - np.array(piv[p]), nn[q], uv[q]]); uq, inv = np.unique(np.round(A_, 5), axis=0, return_inverse=True); out[p + '_v'] = uq.astype(np.float32); out[p + '_f'] = inv.reshape(-1, 3).astype(np.uint32); s = ar[tp == i].sum(); print(f'{p:9s} 面 {len(q)//3:6d} 頂點 {len(uq):6d} 面積 {s:6.2f} m² 密度 {math.sqrt(ua[tp == i].sum() / max(s, 1e-9)) * 2048:5.0f} px/m', [round(float(x), 2) for x in co[vi[q]].min(0)], [round(float(x), 2) for x in co[vi[q]].max(0)])
hi = fd[pi] > .9; print('看得到的面', round(float(ar[hi].sum()), 1), 'm² 密度', round(math.sqrt(ua[hi].sum() / ar[hi].sum()) * 2048), 'px/m', '｜其餘', round(float(ar[~hi].sum()), 1), 'm²', round(math.sqrt(ua[~hi].sum() / ar[~hi].sum()) * 2048), 'px/m'); print('UV 使用率', round(float(ua.sum()), 3), '總面', t3, '全車（含重複）', sum(len(out[p + '_f']) * {'wheel': 10, 'idler': 2, 'sprocket': 2, 'link': 2 * len(A)}.get(p, 1) for p in PARTS)); meta['piv'] = {k: [round(float(v[0]), 4), round(float(v[2]), 4), round(float(-v[1]), 4)] for k, v in piv.items()}; meta['parts'] = PARTS
np.savez_compressed(O + '/geo.npz', meta=json.dumps(meta), **out); print(json.dumps({k: v for k, v in meta.items() if k != 'track'}))
# 履帶節單獨拿到旁邊烘，才不會只烘到壓在地上的那一面
bm = bmesh.new(); bm.from_mesh(me); lay = bm.faces.layers.int['part']; vv = {v for f in bm.faces if f[lay] == PARTS.index('link') for v in f.verts}
for v in vv: v.co += Vector((0, 30, 3))
bm.to_mesh(me); bm.free(); bpy.data.orphans_purge(); bpy.ops.wm.save_as_mainfile(filepath=O + '/tank.blend', compress=True)
