# -*- coding: utf-8 -*-
"""火箭筒第一步（113 背景 Blender）：讀 CC BY 模型，筒身與彈頭分兩件，轉成「前方 -Z、上方 +Y、筒軸在原點」的公尺座標。
來源：assets_src/obja/01c0fa7b.glb「RPG-7」／Tactical_Beard，CC BY 4.0。用法：blender -b --factory-startup -P tools/boss/rpg.py"""
import bpy, os, json, numpy as np
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); O = R + '/bake/rpg'; os.makedirs(O, exist_ok=True); K = .66; AX = .049; G0 = .27   # 1 單位 = .66 公尺；筒軸高度；扳機握把位置
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=R + '/assets_src/obja/01c0fa7b.glb'); out = {}
def grab(o):
    me = o.data; me.calc_loop_triangles(); M = np.array(o.matrix_world); n = len(me.loops); vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; no = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3) @ np.linalg.inv(M[:3, :3]); no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-9
    uv = np.empty(n * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', t); P = co[vi]; q = lambda v: np.stack([-v[:, 1], v[:, 2], -v[:, 0]], 1)
    pos = q(P - np.array([G0, 0, AX])) * K; A = np.hstack([pos, q(no), uv]); key = np.round(np.hstack([A[:, :3] * 2e4, A[:, 3:6] * 60, A[:, 6:] * 8192])).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return A[first].astype(np.float32), inv.reshape(-1)[t].reshape(-1, 3)
for o in bpy.context.scene.objects:
    if o.type != 'MESH': continue
    V, F = grab(o); name = 'round' if V[:, 2].min() < -.45 else 'tube'; out[name + '_v'], out[name + '_f'] = V, F; print(name, len(V), len(F), 'x', V[:, 0].min().round(3), V[:, 0].max().round(3), 'y', V[:, 1].min().round(3), V[:, 1].max().round(3), 'z', V[:, 2].min().round(3), V[:, 2].max().round(3))
np.savez(O + '/geo.npz', **out)
V = out['tube_v']   # 側面輪廓：每 2 公分一段，看握把與準星在哪
for z in np.arange(-.16, .86, .04): s = V[(V[:, 2] >= z) & (V[:, 2] < z + .04)]; print('z %.2f' % z, 'y', s[:, 1].min().round(3), s[:, 1].max().round(3), 'x', s[:, 0].min().round(3), s[:, 0].max().round(3)) if len(s) else None
