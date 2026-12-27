# -*- coding: utf-8 -*-
"""多頭蛇的頭：圖轉 3D 出來的 GLB → 減面、切掉多餘的脖子、標出下顎／眼睛／嘴裡／牙 → 遊戲用的二進位檔。
blender -b --factory-startup -P tools/assets/hydra_head.py -- <head.glb> <輸出.bin> [面數]
檔頭 uint32：頂點數、索引數；接著 int16 位置×4（第 4 個是下顎權重）、int8 法線×4（第 4 個是明暗）、uint8 種類×4、uint16 索引"""
import bpy, sys, math, numpy as np
src, out, *r = sys.argv[sys.argv.index('--') + 1:]; faces = int(r[0]) if r else 11000
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); o = [x for x in bpy.data.objects if x.type == 'MESH'][0]; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); me = o.data
# 貼圖顏色先存到頂點上，之後減面會跟著走
im = [n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE'][0]; W, H = im.size; px = np.array(im.pixels[:], np.float32).reshape(H, W, 4); uv = me.uv_layers.active.data; col = np.zeros((len(me.vertices), 4), np.float32); cnt = np.zeros(len(me.vertices))
for l in me.loops: u, v = uv[l.index].uv; col[l.vertex_index] += px[int(v % 1 * (H - 1)), int(u % 1 * (W - 1))]; cnt[l.vertex_index] += 1
col /= np.maximum(cnt, 1)[:, None]; at = me.color_attributes.new('C', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = at
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0006)
J = (0., .24, -.10); N = (0., .76, -.65)   # 接脖子的地方，切面朝後下方
bpy.ops.mesh.bisect(plane_co=J, plane_no=N, clear_outer=True, use_fill=False); bpy.ops.object.mode_set(mode='OBJECT')
m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, faces / len(me.polygons)); bpy.ops.object.modifier_apply(modifier='d'); me = o.data; me.calc_loop_triangles()
n = len(me.vertices); g = lambda k, w, s: (lambda a: (s.foreach_get(k, a), a.reshape(-1, w))[1])(np.empty(n * w, np.float32)); v = g('co', 3, me.vertices); nr = g('normal', 3, me.vertices); c = g('color', 4, me.color_attributes['C'].data); tri = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tri)
lum = c[:, :3].mean(1); red = c[:, 0] - c[:, 2]; print('頂點', n, '面', len(tri) // 3, '亮度', np.percentile(lum, [5, 50, 90, 98]).round(3), '紅', np.percentile(red, [50, 90, 98]).round(3))
# 下顎：以嘴角為軸，轉角在嘴縫以下的跟著動，往喉嚨漸漸不動
hy, hz = -.085, .0; a = np.degrees(np.arctan2(v[:, 2] - hz, -(v[:, 1] - hy))); ss = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1)); jaw = ss(-20.5, -25, a) * (1 - ss(62, 125, -a)); jaw[a > 0] = 0
kind = np.zeros(n, np.uint8); ax = np.abs(v[:, 0]); eye = np.sqrt((v[:, 1] + .283) ** 2 + (v[:, 2] - .143) ** 2) < .040; eye &= ax > .08; kind[eye] = 1
low = (v[:, 1] < -.30); kind[(lum > .27) & low & (a < -1) & (v[:, 2] < .03)] = 3; kind[(kind == 0) & (red > max(.03, np.percentile(red, 93))) & (v[:, 1] < .05)] = 2; print('眼', (kind == 1).sum(), ax[eye].min() if eye.any() else None, ax[eye].max() if eye.any() else None, '嘴裡', (kind == 2).sum(), '牙', (kind == 3).sum(), '下顎', (jaw > .5).sum())
P = np.stack([v[:, 0], v[:, 2] - J[2], -(v[:, 1] - J[1])], 1); Q = np.stack([nr[:, 0], nr[:, 2], -nr[:, 1]], 1); sh = np.clip(lum / np.percentile(lum, 75), 0, 1)
with open(out, 'wb') as f:
    np.array([n, len(tri)], np.uint32).tofile(f); np.concatenate([np.round(P * 32000), np.round(jaw[:, None] * 32000)], 1).astype(np.int16).tofile(f); np.concatenate([np.round(Q * 127), np.round(sh[:, None] * 127)], 1).astype(np.int8).tofile(f); np.repeat(kind[:, None], 4, 1).tofile(f); tri.astype(np.uint16).tofile(f)
print('範圍', P.min(0).round(3), P.max(0).round(3), '嘴角', hz - J[2], -(hy - J[1]))
