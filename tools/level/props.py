# -*- coding: utf-8 -*-
"""把下載的道具正規化成遊戲用：公尺尺寸、原點在底部中心、減面、材質合成一組貼圖、另展光照 UV。
用法：blender -b --factory-startup -P props.py -- <name> [...]"""
import bpy, sys, os, math, glob, json
import numpy as np
from mathutils import Matrix, Vector
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OB = R + '/assets_src/obja/'; PH = R + '/assets_src/ph/mdl/'
# 名稱: (檔案, 最長邊公尺, 面數上限, 貼圖邊長, 繞 Z 旋轉, 排除名稱)
SPEC = {
 'bed': (OB+'f8c13a19.glb', 2.02, 4000, 1024, 0, ()), 'gurney': (OB+'bd69f5a9.glb', 2.05, 5500, 1024, 0, ()), 'stretcher': (OB+'a74239ec.glb', 2.0, 3600, 1024, 0, ()),
 'wheelchair': (OB+'54911b7d.glb', 1.12, 5200, 1024, 180, ()), 'radiator': (OB+'8a1a2e02.glb', 1.05, 2800, 1024, 0, ()), 'sink': (OB+'4e8ce1e0.glb', .56, 2000, 512, 0, ()), 'toilet': (OB+'389d5427.glb', .82, 2200, 512, 0, ()),
 'locker': (OB+'ed00cf5e.glb', 1.85, 3600, 1024, 0, ()), 'filing': (OB+'619484b7.glb', 1.32, 700, 1024, 0, ()), 'optable': (OB+'e3a45122.glb', 2.9, 9000, 1024, 0, ()), 
 'powerbox': (OB+'383a234d.glb', .62, 1400, 512, 0, ()), 'trolley': (OB+'7a520914.glb', .95, 4500, 512, 0, ('floor',)),
 'desk': (PH+'metal_office_desk/metal_office_desk.gltf', 2.0, 3000, 1024, 0, ()), 'cabinet': (PH+'painted_wooden_cabinet/painted_wooden_cabinet.gltf', 1.195, 2200, 1024, 0, ()), 'wardrobe': (PH+'painted_wooden_cabinet_02/painted_wooden_cabinet_02.gltf', 2.3, 966, 1024, 0, ()),
 'chair': (PH+'painted_wooden_chair_01/painted_wooden_chair_01.gltf', .956, 724, 512, 0, ()), 'schoolchair': (PH+'SchoolChair_01/SchoolChair_01.gltf', .9, 1800, 512, 0, ()), 'shelf': (PH+'steel_frame_shelves_01/steel_frame_shelves_01.gltf', 2.1, 2200, 1024, 0, ()),
 'medbox': (PH+'medical_box/medical_box.gltf', .42, 1200, 512, 0, ()), 'crate': (PH+'wooden_military_crate/wooden_military_crate.gltf', 1.05, 2600, 1024, 0, ()), 'carton': (PH+'cardboard_box_01/cardboard_box_01.gltf', .52, 900, 512, 0, ()), 'barrel': (PH+'Barrel_01/Barrel_01.gltf', .88, 1400, 1024, 0, ()),
}
SMOOTH = {}   # 第 9 欄（可省略）：小於這個角度的折邊重新做成圓滑；低面數的圓筒才不會一片一片
for _f in sorted(glob.glob(os.path.dirname(os.path.abspath(__file__)) + '/spec_*.json')):   # 各關新增的道具寫在自己的 spec_<關>.json
    for _n, _s in json.load(open(_f, encoding='utf-8')).items(): SMOOTH[_n] = _s[8] if len(_s) > 8 else None; SPEC[_n] = (R + '/' + _s[0], _s[1], _s[2], _s[3], _s[4], tuple(_s[5]))
def px(img, s):
    """影像轉成 s×s float RGBA；Blender 影像原點在左下，跟 UV 同向。"""
    if img is None: return None
    if not img.has_data: img.pixels[0]
    w, h = img.size; a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(h, w, 4)
    ys, xs = (np.arange(s) + .5) * h / s, (np.arange(s) + .5) * w / s; k = max(1, w // s)
    if k > 1 and w % s == 0 and h % s == 0: return a.reshape(s, h // s, s, w // s, 4).mean((1, 3))
    return a[np.minimum(ys.astype(int), h - 1)][:, np.minimum(xs.astype(int), w - 1)]
def src(m, *names):
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); e = next((n for n in m.node_tree.nodes if n.type in ('EMISSION',)), None)
    def walk(sock, d=0):
        if not sock or d > 5: return None, None
        if not sock.is_linked: return None, sock.default_value
        n = sock.links[0].from_node; ch = sock.links[0].from_socket.name
        if n.type == 'TEX_IMAGE': return n.image, ch
        for i in n.inputs:
            if i.is_linked:
                r = walk(i, d + 1)
                if r[0]: return r[0], (ch if n.type == 'SEPARATE_COLOR' else r[1])
        return None, None
    if b is None: return {'base': walk(e.inputs['Color'])} if e else {}
    f = 1.0
    for n in m.node_tree.nodes:
        if n.type == 'MIX' and getattr(n, 'blend_type', '') == 'MULTIPLY':
            for i in n.inputs:
                if not i.is_linked and i.type == 'RGBA': f = np.array(i.default_value[:3])
    return {'base': walk(b.inputs['Base Color']), 'rough': walk(b.inputs['Roughness']), 'metal': walk(b.inputs['Metallic']), 'normal': walk(b.inputs['Normal']), 'f': f}
def run(name):
    f, size, budget, ts, rz, skip = SPEC[name]; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    os_ = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not any(k in o.name or (k[:4] == 'mat:' and any(m and m.name == k[4:] for m in o.data.materials)) for k in skip)]   # 'mat:材質名' 排除整個用該材質的物件（玻璃罩之類）
    for o in list(bpy.context.scene.objects):
        if o not in os_ and o.type == 'MESH': bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in os_: o.select_set(True); o.data = o.data.copy()
    bpy.context.view_layer.objects.active = os_[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply()
    if len(os_) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; me = o.data
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); lo, hi = co.min(0), co.max(0); k = size / (hi - lo).max()
    me.transform(Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))))
    tri = sum(len(p.vertices) - 2 for p in me.polygons)
    if tri > budget * 1.05: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = budget / tri; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    if SMOOTH.get(name): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.mesh.customdata_custom_splitnormals_clear(); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(SMOOTH[name]))
    me = o.data; uvn = me.uv_layers[0].name
    for l in list(me.uv_layers)[1:]: me.uv_layers.remove(l)
    mats = [m for m in me.materials]; g = math.ceil(math.sqrt(len(mats))); cell = ts // g if g > 1 else ts
    C = np.zeros((ts, ts, 4), np.float32); D = np.zeros((ts, ts, 4), np.float32); C[..., 3] = 1; D[...] = (.5, .5, .7, 0)
    for i, m in enumerate(mats):
        s = src(m) if m and m.use_nodes else {}; y, x = (i // g) * cell, (i % g) * cell; q = np.s_[y:y + cell, x:x + cell]
        im, v = s.get('base', (None, (.6, .6, .6, 1))); a = px(im, cell); fac = s.get('f', 1.0)
        if a is not None: lin = np.where(a[..., :3] <= .04045, a[..., :3] / 12.92, ((a[..., :3] + .055) / 1.055) ** 2.4) * fac; C[q][..., :3] = np.where(lin <= .0031308, lin * 12.92, 1.055 * np.maximum(lin, 1e-6) ** (1 / 2.4) - .055)
        else: c = np.array(v[:3] if v is not None and not isinstance(v, str) else (.6, .6, .6)); C[q][..., :3] = 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055
        n = px(s.get('normal', (None, None))[0], cell)
        if n is not None: D[q][..., :2] = n[..., :2]
        for ch, key, df in ((2, 'rough', .7), (3, 'metal', 0.)):
            im, v = s.get(key, (None, df)); a = px(im, cell)
            D[q][..., ch] = a[..., {'Red': 0, 'Green': 1, 'Blue': 2}.get(v, 1 if key == 'rough' else 2)] if a is not None else (v if isinstance(v, float) else df)
    n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    if g > 1:
        for p in me.polygons:
            ls = list(p.loop_indices); u = uv[ls]; u = u - np.floor(u.mean(0)); i = p.material_index; uv[ls] = (np.clip(u, .002, .998) + (i % g, i // g)) / g
        me.uv_layers[0].data.foreach_set('uv', uv.ravel())
    lm = me.uv_layers.new(name='LM'); me.uv_layers.active = lm; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=.012, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    me.calc_loop_triangles(); T = len(me.loop_triangles); L = np.empty(T * 3, np.int32); me.loop_triangles.foreach_get('loops', L); vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nn = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3)
    u0, u1 = np.empty(n * 2, np.float32), np.empty(n * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u0); me.uv_layers['LM'].data.foreach_get('uv', u1)
    A = np.hstack([co[vi], nn, u0.reshape(-1, 2), u1.reshape(-1, 2)])[L]; uq, inv = np.unique(np.round(A, 5), axis=0, return_inverse=True); area = float(sum(p.area for p in me.polygons))
    V = np.stack([uq[:, 0], uq[:, 2], -uq[:, 1]], 1); N = np.stack([uq[:, 3], uq[:, 5], -uq[:, 4]], 1)
    np.savez_compressed(f'{R}/bake/props/{name}.npz', V=V, N=N, UV=np.stack([uq[:, 6], 1 - uq[:, 7]], 1), LM=uq[:, 8:10], F=inv.reshape(-1, 3), side=math.sqrt(area / .55), avg=(C[..., :3].reshape(-1, 3) ** 2.2).mean(0))
    for a, t in ((C, 'c'), (D, 'n')):
        im = bpy.data.images.new(t, ts, ts, alpha=True); im.alpha_mode = 'CHANNEL_PACKED'; im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.clip(a, 0, 1).ravel()); im.filepath_raw = f'{R}/bake/props/{name}_{t}.png'; im.file_format = 'PNG'; im.save()
    b = V.max(0) - V.min(0); print('PROP', name, 'tris', T, 'verts', len(V), 'mats', len(mats), 'size', [round(float(x), 2) for x in b], 'area', round(area, 2), flush=True)
for n in sys.argv[sys.argv.index('--') + 1:]:
    try: run(n)
    except Exception as e: import traceback; print('FAIL', n, e); traceback.print_exc()
