# -*- coding: utf-8 -*-
"""Cycles 光照烘焙（111 執行）。每個 pass 輸出一張 EXR：
  光源組 sun＝只取太陽的間接光（直射由遊戲即時算）；sky＝天光加燈具的直接與間接光；on＝只有 group 為 on 的燈（復電後才亮，疊加在 sky 上）。
  法線組 0＝幾何法線；1..3＝往三個切線方向傾斜，用來還原方向性光照貼圖。
用法：blender -b scene.blend -P bake.py -- <out_dir> <spp> <pass,...>；pass 例：sun0 sky2 probe"""
import bpy, sys, os, json, math, time, ctypes, glob
import numpy as np
from mathutils import Matrix, Vector
out, spp, passes = sys.argv[sys.argv.index('--') + 1:][:3]; spp = int(spp); cfg = json.load(open(os.path.join(os.path.dirname(bpy.data.filepath), 'bake.json'))); os.makedirs(out, exist_ok=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'CUDA'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'CUDA'
c = S.cycles; c.device = 'GPU'; c.use_adaptive_sampling = False; c.use_denoising = False; c.max_bounces = 10; c.diffuse_bounces = 8; c.glossy_bounces = 2; c.transmission_bounces = 2; c.sample_clamp_indirect = 12; c.caustics_reflective = False; c.caustics_refractive = False; c.seed = 3
g = lambda v: Vector((v[0], -v[2], v[1])); TILT = math.radians(52)
def mk(n): m = bpy.data.materials[n]; m.use_nodes = True; t = m.node_tree; t.nodes.clear(); return m, t
FLAT = dict(woodpaint=(.42, .41, .37), metalpaint=(.33, .33, .3), metal=(.1, .1, .1), concrete=(.33, .32, .3), brickjag=(.33, .16, .1), floor_conc=(.17, .16, .14), floor_tile=(.13, .13, .125), ceil=(.4, .41, .4), tube=(.6, .6, .6), tube_on=(.8, .8, .8), exit=(.3, .02, .02)); FLAT.update({k: tuple(v) for k, v in cfg.get('albedo', {}).items()})
imgs = {}; PVM = ('pv0', 'pv1', 'pv2', 'pv3')
def image(n, s):
    if n not in imgs: imgs[n] = bpy.data.images.new(n, s, s, alpha=False, float_buffer=True); imgs[n].colorspace_settings.name = 'Non-Color'
    return imgs[n]
def tilt(N, L, b, k):
    # 只在第一次命中（烘焙點）換成傾斜法線，後續反彈仍用真實法線
    ge = N.new('ShaderNodeNewGeometry'); s = N.new('ShaderNodeVectorMath'); s.operation = 'ABSOLUTE'; L.new(ge.outputs['Normal'], s.inputs[0]); sx = N.new('ShaderNodeSeparateXYZ'); L.new(s.outputs[0], sx.inputs[0]); gz = N.new('ShaderNodeMath'); gz.operation = 'GREATER_THAN'; gz.inputs[1].default_value = .9; L.new(sx.outputs[2], gz.inputs[0])
    up = N.new('ShaderNodeMix'); up.data_type = 'VECTOR'; L.new(gz.outputs[0], up.inputs['Factor']); up.inputs[4].default_value = (0, 0, 1); up.inputs[5].default_value = (1, 0, 0)
    def vm(op, *i):
        n = N.new('ShaderNodeVectorMath'); n.operation = op
        for q, v in enumerate(i):
            if isinstance(v, (int, float)): n.inputs['Scale'].default_value = v
            else: L.new(v, n.inputs[q])
        return n.outputs[0]
    nr = ge.outputs['Normal']; T = vm('NORMALIZE', vm('CROSS_PRODUCT', up.outputs[1], nr)); Bt = vm('CROSS_PRODUCT', nr, T); ph = (k - 1) * 2 * math.pi / 3
    v = vm('ADD', vm('SCALE', nr, math.cos(TILT)), vm('ADD', vm('SCALE', T, math.sin(TILT) * math.cos(ph)), vm('SCALE', Bt, math.sin(TILT) * math.sin(ph)))); lp = N.new('ShaderNodeLightPath'); sw = N.new('ShaderNodeMix'); sw.data_type = 'VECTOR'; L.new(lp.outputs['Is Camera Ray'], sw.inputs['Factor']); L.new(nr, sw.inputs[4]); L.new(v, sw.inputs[5]); L.new(sw.outputs[1], b.inputs['Normal'])
def setup(img, k):
    for m in bpy.data.materials:
        if m.name == 'probe' or m.name in PVM or m.users == 0: continue
        m, t = mk(m.name); N = t.nodes; L = t.links; o = N.new('ShaderNodeOutputMaterial'); b = N.new('ShaderNodeBsdfDiffuse'); L.new(b.outputs[0], o.inputs[0])
        if m.name in ('wall', 'walltile'):
            a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; ge = N.new('ShaderNodeNewGeometry'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(ge.outputs['Position'], sp.inputs[0]); gt = N.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 1.5; L.new(sp.outputs[2], gt.inputs[0])
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(gt.outputs[0], mx.inputs['Factor']); L.new(a.outputs['Color'], mx.inputs['A']); mx.inputs['B'].default_value = (*FLAT.get('wallup', (.40, .42, .41)), 1) if m.name == 'wall' else (*FLAT.get('tileup', (.4, .43, .42)), 1); L.new(mx.outputs['Result'], b.inputs['Color'])
            mx.inputs['A'].default_value = (.1, .13, .15, 1)
        else: b.inputs['Color'].default_value = (*(cfg['avg'].get(m.name[2:], (.3, .3, .3)) if m.name.startswith('p_') else FLAT.get(m.name, (.3, .3, .3))), 1)
        if k: tilt(N, L, b, k)
        ti = N.new('ShaderNodeTexImage'); ti.image = img; N.active = ti
    m, t = mk('probe'); o = t.nodes.new('ShaderNodeOutputMaterial'); b = t.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs['Color'].default_value = (.5, .5, .5, 1); t.links.new(b.outputs[0], o.inputs[0]); ti = t.nodes.new('ShaderNodeTexImage'); ti.image = img; t.nodes.active = ti
def lights(kind):
    for o in [o for o in S.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    w = S.world or bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[1].default_value = 0
    def add(n, t): l = bpy.data.lights.new(n, t); o = bpy.data.objects.new(n, l); S.collection.objects.link(o); return l, o
    if kind in ('sun', 'all'): q = cfg['sun']; l, o = add('sun', 'SUN'); l.energy = q['strength']; l.color = q['color']; l.angle = math.radians(q['angle']); o.rotation_euler = g(q['dir']).to_track_quat('-Z', 'Y').to_euler()
    if kind in ('sky', 'on', 'all'):
        q = cfg['sky']; bg.inputs[0].default_value = (*q['color'], 1); bg.inputs[1].default_value = 0 if kind == 'on' else q['strength']
        for i, q in enumerate(cfg['lamps']):
            if kind != 'all' and (q.get('group') == 'on') != (kind == 'on'): continue
            l, o = add(f'l{i}', q['type'].upper()); l.energy = q['power']; l.color = q['color']; o.location = g(q['p'])
            if q['type'] == 'area': l.shape = 'RECTANGLE'; l.size, l.size_y = q['size']; o.rotation_euler = g(q['dir']).to_track_quat('-Z', 'Y').to_euler() if 'dir' in q else (0, 0, math.radians(q['yaw']))
            elif q['type'] == 'point': l.shadow_soft_size = q.get('r', .06)
            else:
                l.spot_size = math.radians(q['angle']); l.spot_blend = .6; l.shadow_soft_size = q.get('r', .15)
                if 'dir' in q: o.rotation_euler = g(q['dir']).to_track_quat('-Z', 'Y').to_euler()
def oidn(a):
    """用 Blender 內附的 OIDN 降噪；有 RTLightmap 權重就用它，沒有就退回一般 HDR 濾鏡。"""
    so = sorted(glob.glob(os.path.join(os.path.dirname(bpy.app.binary_path), 'lib', 'libOpenImageDenoise.so*')))
    if not so: print('OIDN lib missing'); return a
    L = ctypes.CDLL(so[0]); V = ctypes.c_void_p; Z = ctypes.c_size_t; L.oidnNewDevice.restype = V; L.oidnNewDevice.argtypes = [ctypes.c_int]; L.oidnNewFilter.restype = V; L.oidnNewFilter.argtypes = [V, ctypes.c_char_p]
    for n, t in (('oidnCommitDevice', [V]), ('oidnCommitFilter', [V]), ('oidnExecuteFilter', [V]), ('oidnReleaseFilter', [V]), ('oidnReleaseDevice', [V]), ('oidnSetFilterBool', [V, ctypes.c_char_p, ctypes.c_bool]), ('oidnSetSharedFilterImage', [V, ctypes.c_char_p, V, ctypes.c_int, Z, Z, Z, Z, Z])): getattr(L, n).argtypes = t; getattr(L, n).restype = None
    L.oidnGetDeviceError.argtypes = [V, ctypes.POINTER(ctypes.c_char_p)]; L.oidnGetDeviceError.restype = ctypes.c_int; h, w = a.shape[:2]
    for name in (b'RTLightmap', b'RT'):
        d = L.oidnNewDevice(1); L.oidnCommitDevice(d); f = L.oidnNewFilter(d, name); o = np.empty_like(a)
        if f:
            for k, q in ((b'color', a), (b'output', o)): L.oidnSetSharedFilterImage(f, k, q.ctypes.data_as(V), 3, w, h, 0, 0, 0)
            if name == b'RT': L.oidnSetFilterBool(f, b'hdr', True)
            L.oidnCommitFilter(f); L.oidnExecuteFilter(f)
        m = ctypes.c_char_p(); e = L.oidnGetDeviceError(d, ctypes.byref(m))
        if f and not e: print('OIDN', name.decode()); L.oidnReleaseFilter(f); L.oidnReleaseDevice(d); return o
        print('OIDN', name.decode(), 'x', m.value)
    return a
def save(img, sz, ps, den):
    a = np.empty(sz * sz * 4, np.float32); img.pixels.foreach_get(a); a = np.ascontiguousarray(a.reshape(sz, sz, 4)[..., :3]); a = np.nan_to_num(a, posinf=0, neginf=0)
    if den: a = oidn(a)
    np.save(f'{out}/{ps}.npy', a.astype(np.float16) if ps[-1] == '0' or not den else (a @ np.array([.2126, .7152, .0722], np.float32)).astype(np.float16))
B, Pb = S.objects['BAKE'], S.objects['PROBES']; bk = S.render.bake
def pvquads():
    """道具的取樣點（pv.py points）：每點四片 6 公釐小方塊、各佔一個像素，四種材質就是四個法線方向；不擋光也不反光。"""
    z = np.load(os.path.join(os.path.dirname(bpy.data.filepath), 'pv.npz')); P, N = (np.stack([z[k][:, 0], -z[k][:, 2], z[k][:, 1]], 1).astype(np.float32) for k in 'PN'); n = len(P); W = math.ceil(math.sqrt(n * 4)); e = .003
    U = np.cross(np.where(np.abs(N[:, 2:3]) > .9, [1., 0, 0], [0., 0, 1]), N); U /= np.linalg.norm(U, axis=1, keepdims=True); V = np.cross(N, U); q = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)], np.float32); co = P[:, None] + U[:, None] * q[None, :, :1] * e + V[:, None] * q[None, :, 1:] * e; co = np.repeat(co[:, None], 4, 1).reshape(-1, 3).astype(np.float32)
    i = np.arange(n * 4); uv = np.stack([((i % W)[:, None] + .5 + q[None, :, 0] * .5) / W, ((i // W)[:, None] + .5 + q[None, :, 1] * .5) / W], -1).astype(np.float32); me = bpy.data.meshes.new('PV'); me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(len(co)); me.loops.foreach_set('vertex_index', np.arange(len(co), dtype=np.int32)); me.polygons.add(n * 4); me.polygons.foreach_set('loop_start', np.arange(0, n * 16, 4, np.int32)); me.polygons.foreach_set('material_index', np.tile(np.arange(4, dtype=np.int32), n))
    me.uv_layers.new(name='UV1').data.foreach_set('uv', uv.ravel()); me.update(calc_edges=True)
    for m in PVM: me.materials.append(bpy.data.materials.new(m))
    o = bpy.data.objects.new('PV', me); S.collection.objects.link(o); o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False; print('PV', n, 'img', W, flush=True); return o, W
Pv, pvW = pvquads() if 'pv' in passes else (None, 0)
def pvmats(img):
    for k, n in enumerate(PVM):
        m, t = mk(n); o = t.nodes.new('ShaderNodeOutputMaterial'); b = t.nodes.new('ShaderNodeBsdfDiffuse'); b.inputs['Color'].default_value = (.5, .5, .5, 1); t.links.new(b.outputs[0], o.inputs[0]); k and tilt(t.nodes, t.links, b, k); ti = t.nodes.new('ShaderNodeTexImage'); ti.image = img; t.nodes.active = ti
for ps in passes.split(','):
    t0 = time.time()
    if Pv: Pv.hide_render = not ps.startswith('pv')
    if ps.startswith('pv'):
        img = image(f'i{pvW}', pvW); setup(img, 0); pvmats(img); lights(ps[2:]); c.samples = spp * 6; Pb.hide_render = True; bpy.ops.object.select_all(action='DESELECT'); Pv.select_set(True); bpy.context.view_layer.objects.active = Pv
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'} if ps == 'pvsun' else {'DIRECT', 'INDIRECT'}, margin=0, use_clear=True); save(img, pvW, ps, False); print('BAKED', ps, pvW, c.samples, 'spp', round(time.time() - t0, 1), 's', flush=True); continue
    if ps == 'nrm':
        img = image(f"i{cfg['size']}", cfg['size']); setup(img, 0); c.samples = 1; bpy.ops.object.select_all(action='DESELECT'); B.select_set(True); bpy.context.view_layer.objects.active = B; Pb.hide_render = True
        bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', margin=6, margin_type='EXTEND', use_clear=True); save(img, cfg['size'], ps, False); print('BAKED nrm', round(time.time() - t0, 1), flush=True); continue
    probe = ps.startswith('probe'); kind = ps[5:] if probe else ps[:-1]; k = 0 if probe else int(ps[-1]); sz = cfg['probeW'] if probe else cfg['size']; img = image(f'i{sz}', sz); setup(img, k); lights(kind); c.samples = spp * (6 if probe else 1)
    bpy.ops.object.select_all(action='DESELECT'); ob = Pb if probe else B; Pb.hide_render = not probe; ob.select_set(True); bpy.context.view_layer.objects.active = ob; Pb.visible_shadow = Pb.visible_diffuse = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'} if kind == 'sun' else {'DIRECT', 'INDIRECT'}, margin=0 if probe else 6, margin_type='EXTEND', use_clear=True); save(img, sz, ps, not probe); print('BAKED', ps, sz, c.samples, 'spp', round(time.time() - t0, 1), 's', flush=True)
