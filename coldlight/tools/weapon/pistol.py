# -*- coding: utf-8 -*-
"""手槍：Poly Haven「Service Pistol」（CC0）→ 遊戲用的大小與座標（X 右、Y 上、+Z 朝射手，公尺）。
物件：Body（含扳機、擊錘）、Slide（滑套，開槍會往後退）、Mag（彈匣）。執行：blender -b --factory-startup -P tools/weapon/pistol.py，輸出 bake/weapon/pistol.glb"""
import bpy, os, math
from mathutils import Matrix
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=R + '/assets_src/ph/mdl/service_pistol/service_pistol.gltf'); O = {o.name.replace('service_pistol_', ''): o for o in bpy.data.objects if o.type == 'MESH'}
# 匯入後 Blender 是 Z 朝上：原檔 (x 前, y 上, z 右) → (x, -z, y)。輸出不轉軸，所以在這裡直接換成遊戲座標：前 → -Z
M = Matrix(((0, -1, 0, 0), (0, 0, 1, 0), (-1, 0, 0, 0), (0, 0, 0, 1))); O['magazine_loaded'].location = (0, 0, 0)
def part(name, L, keep):
    for o in bpy.data.objects: o.select_set(False)
    for o in L: o.select_set(True)
    a = L[0]; bpy.context.view_layer.objects.active = a
    if len(L) > 1: bpy.ops.object.join()
    a.data.transform(M @ a.matrix_world); a.matrix_world = Matrix(); a.name = a.data.name = name
    if keep < 1: d = a.modifiers.new('d', 'DECIMATE'); d.ratio = keep; bpy.ops.object.modifier_apply(modifier='d')
    a.data.calc_loop_triangles(); v = [p.co for p in a.data.vertices]; print(name, '面', len(a.data.loop_triangles), '範圍', [round(min(p[i] for p in v), 3) for i in range(3)], [round(max(p[i] for p in v), 3) for i in range(3)]); return a
K = [part('Body', [O['pistol_a'], O['hammer_a'], O['trigger_a']], .8), part('Slide', [O['slide_a']], 1), part('Mag', [O['magazine_loaded']], .16)]
for o in list(bpy.data.objects):
    if o not in K: bpy.data.objects.remove(o)
for i in bpy.data.images:
    if i.size[0] > 1024: i.scale(1024, 1024)
os.makedirs(R + '/bake/weapon', exist_ok=True); bpy.ops.export_scene.gltf(filepath=R + '/bake/weapon/pistol.glb', export_format='GLB', export_yup=False, export_apply=True, export_image_format='WEBP', export_image_quality=86); print('ok')
