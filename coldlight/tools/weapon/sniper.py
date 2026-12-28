# -*- coding: utf-8 -*-
"""拉栓狙擊槍（自製，不仿特定型號）。座標跟卡賓槍同一套：X 右、Y 上、+Z 朝射手，單位毫米；握把、彈匣、護木的位置對齊卡賓槍，雙手的動作才能共用。
物件：Rifle（鋼件）、Chassis（槍托與護木）、Bolt（槍機，會前後走、會轉）、Mag（彈匣）、Bell（接在瞄準鏡前面的長鏡筒）。頂點色跟 scope.py 同一套。
執行：blender -b --factory-startup -P tools/weapon/sniper.py，輸出 bake/weapon/sniper.glb，再複製到 public/assets/weapon/"""
import os
_s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scope.py'), encoding='utf-8').read(); exec(_s[:_s.index('# 主鏡身')])   # 共用車床、倒角盒、立柱這些工具
RX = lambda a: Matrix.Rotation(math.radians(a), 4, 'X'); RZ = lambda a: Matrix.Rotation(math.radians(a), 4, 'Z'); parts = {}
def take(name):
    """把目前累積的幾何收成一個零件"""
    parts[name] = (V[:], F[:], C[:], SM[:]); V.clear(); F.clear(); C.clear(); SM.clear()
def cyl(a, b, r, seg=20, g=0, w=.1):
    """任意方向的圓桿，兩端封口"""
    a, b = Vector(a), Vector(b); d = b - a; M = T(a * mm) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); L = d.length; lathe([(0, .01, w), (0, r - .5, w), (0, r - .5, .8), (.5, r, .8), (.5, r, w), (L - .5, r, w), (L - .5, r, .8), (L, r - .5, .8), (L, r - .5, w), (L, .01, w)], seg, g, M)
def bar(p, w, h, g=1, b=2.2):
    """沿 (z, y) 折線擠出的長條，做槍托的骨架"""
    for (z0, y0), (z1, y1) in zip(p, p[1:]): L = math.hypot(z1 - z0, y1 - y0); box((w, h, L + h * .55), X(0, (y0 + y1) / 2, (z0 + z1) / 2) @ RX(-math.degrees(math.atan2(y1 - y0, z1 - z0))), b, g)
AX = 55.   # 槍管軸高
# ── 鋼件：重槍管（帶導槽）、制退器、機匣、導軌、扳機
flute = lambda k, i: .90 if (k % 8) in (0, 1) and i in (5, 6) else 1.
lathe([(-640, 10.6, .7), (-640, 11.6, .9), (-600, 11.6, .1), (-560, 11.8, .1), (-556, 11.8, .1), (-552, 12.0, .3), (-250, 13.2, .3), (-246, 13.4, .1), (-190, 15.2, .1), (-150, 17.5, .1), (-128, 18.6, .1), (-126, 18.6, .7)], 48, 0, X(0, AX, 0), rmod=flute)
lathe(bev([(-716, 8.2), (-716, 15.4), (-650, 15.4), (-644, 12.0), (-632, 12.0)], .9), 40, 0, X(0, AX, 0)); lathe([(-690, 5.2, .1), (-716, 5.6, .1), (-716, 8.2, .8)], 32, 0, X(0, AX, 0))
for z in (-704, -688, -672):
    for sx in (-1, 1): box((5.4, 15, 7.2), X(sx * 14.6, AX, z), .8, 0, 0, (1., .05)); box((2.4, 11, 4.6), X(sx * 16.4, AX, z), .3, 1)
lathe(bev([(-128, 14), (-128, 19.2), (96, 19.2), (100, 17.6), (104, 17.6)], .8), 56, 0, X(0, AX, 0)); box((34, 15, 226), X(0, AX - 12, -14), 1.8)
box((25, 7, 214), X(0, 78, -16), .8)
for k in range(21): box((23, 4.0, 5.2), X(0, 83.2, -118 + k * 10.2), .5, 0, 0, (.9, .1))
box((3.0, 14, 62), X(18.6, AX + 3, 20), .8, 0, 0, (1., .05)); box((2.0, 10.5, 58), X(20.0, AX + 3, 20), .5, 1)   # 拋殼口
box((4, 15, 5), X(0, 6, 98) @ RX(14), 1.2); bar([(70, 14), (72, -14), (84, -19), (112, -19), (124, -10), (124, 12)], 9, 3.4, 0, .8)
for sx in (-1, 1): lathe([(0, 3.6, .4), (.9, 3.6, .9), (1.2, 3.1, .9), (1.2, 1.4, .3), (.4, 1.3, .3), (.4, .01, .1)], 20, 0, X(sx * 23.2, 24, -62) @ Matrix.Rotation(sx * math.pi / 2, 4, 'Y'))
take('Rifle')
# ── 槍托與護木（塗裝底座）
box((46, 31, 236), X(0, 25, -232), 7, 1); box((40, 9, 236), X(0, 44, -232), 2.5, 1); box((44, 38, 230), X(0, 22, -10), 6, 1)
for k in range(5):
    for sx in (-1, 1): box((2.2, 12, 27), X(sx * 22.8, 26, -330 + k * 45), .8, 0, 0, (.6, .02))
for k in range(6): box((25, 3.4, 5.2), X(0, 7.8, -338 + k * 10.2), .5, 0, 0, (.9, .1))
grip = X(0, -36, 158) @ RX(-20); box((31, 92, 45), grip, 9, 1); box((33.5, 60, 37), grip @ X(0, -4, 0), 8, 1)
for k in range(7): box((34.4, 1.7, 30), grip @ X(0, 20 - k * 8.4, 1), .6, 1, 0, (.7, .1))
bar([(100, 26), (182, 24), (232, 40)], 38, 30, 1, 6); box((34, 26, 196), X(0, 47, 318), 7, 1); box((31, 22, 128), X(0, 0, 352) @ RX(9), 6, 1); box((33, 70, 30), X(0, 20, 408), 6, 1)
box((36, 19, 120), X(0, 77, 306), 8, 1); box((37, 104, 17), X(0, 17, 431), 6, 1); [box((37.6, 2.2, 13), X(0, -22 + k * 11, 435), .7, 1, 0, (.7, .1)) for k in range(8)]
for sx in (-1, 1): lathe(bev([(0, 0.01), (0, 9.5), (4.2, 9.5), (4.2, .01)], .7), 28, 0, X(sx * 15.6, 67, 290) @ Matrix.Rotation(sx * math.pi / 2, 4, 'Y'))
take('Chassis')
# 兩腳架：收在護木下方
cyl((-15, 0, -352), (-15, -4, -176), 5.6, 18, 0); cyl((15, 0, -352), (15, -4, -176), 5.6, 18, 0); box((44, 13, 22), X(0, 4, -346), 2, 0); [cyl((sx * 15, -4, -178), (sx * 15, -4.6, -160), 7.6, 18, 1) for sx in (-1, 1)]
for sx in (-1, 1): lathe(bev([(-6, 7.2), (6, 7.2)], .5), 24, 0, X(sx * 15, -2, -258))
take('Bipod')
# ── 槍機：原點在槍機軸上，往後拉是 +Z，抬起是繞 Z 轉
lathe(bev([(40, .01), (40, 12.6), (118, 12.6), (118, 16.4), (150, 15.2), (156, 9.0), (156, .01)], .7), 40, 0); box((8, 10, 15), X(14.5, -1, 100), 1.6); cyl((14, -2, 100), (47, -19, 108), 4.3, 16); lathe([(-10, .01, .2), (-10, 4.5, .4), (-7, 8.2, .5), (0, 9.8, .6), (7, 8.2, .5), (10, 4.5, .4), (10, .01, .2)], 28, 1, X(52, -21.5, 109) @ (Vector((33, -17, 8)).to_track_quat('Z', 'Y').to_matrix().to_4x4()))
take('Bolt')
# ── 彈匣：原點對齊卡賓槍彈匣
box((21, 88, 74), X(0, -62, 10), 3, 0); [box((22, 2.6, 62), X(0, -96 + k * 11, 10), .8, 0, 0, (.8, .05)) for k in range(5)]; box((25, 8, 80), X(0, -108, 10), 2.4, 1); take('Mag')
# ── 長鏡筒：接在現成瞄準鏡（Z=-138）前面
lathe(bev([(-136, 18.5), (-142, 21.5), (-176, 27.4), (-182, 28.4), (-262, 28.4), (-266, 27.0)], .8), 96, 0); lathe([(-266, 27.0, .8), (-266, 25.2, .8), (-240, 24.4, .1), (-196, 15, .05), (-190, .01, .05)], 72, 0); [lathe([(z, 28.3, .2), (z + .3, 29.2, .7), (z + 5, 29.2, .7), (z + 5.3, 28.3, .2)], 96, 1) for z in (-256, -192)]
box((27, 22, 15), X(0, -26, -150), 1.6); lathe(bev([(-158, 23.6), (-158, 26.4), (-143, 26.4), (-143, 22.4)], .8), 72, 0); take('Bell')
# ── 遮蔽：每個零件往半球射線，40 mm 內擋到就算；護木上緣貼著槍管的地方才會暗
N = 48; D = []
for k in range(N): u = (k + .5) / N; a = k * 2.399963; r = math.sqrt(u); D.append(Vector((math.cos(a) * r, math.sin(a) * r, math.sqrt(1 - u))))
OFF = dict(Bolt=(0, AX, 0), Mag=(0, 50, 9)); allv = []; allf = []
for n, (v, f, c, sm) in parts.items():
    if n in ('Bell',): continue
    i = len(allv); o = Vector(OFF.get(n, (0, 0, 0))) * mm; allv += [p + o for p in v]; allf += [tuple(i + k for k in q) for q in f]
body = BVHTree.FromPolygons([tuple(p) for p in allv], allf); MAX = 40 * mm; tot = 0
for n, (v, f, c, sm) in parts.items():
    me = bpy.data.meshes.new(n); me.from_pydata([p[:] for p in v], [], f); me.polygons.foreach_set('use_smooth', sm); me.update(); bv = BVHTree.FromPolygons([tuple(p) for p in v], f) if n == 'Bell' else body; o = Vector(OFF.get(n, (0, 0, 0))) * mm; nr = [Vector((0, 0, 0)) for _ in v]; tot += sum(len(p.vertices) - 2 for p in me.polygons)
    for p in me.polygons:
        for i in p.vertices: nr[i] += p.normal * p.area
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, p in enumerate(v):
        m = nr[i].normalized() if nr[i].length > 0 else Vector((0, 0, 1)); q = m.to_track_quat('Z', 'Y').to_matrix(); s = 0
        for d in D: h = bv.ray_cast(p + o + m * .15 * mm, q @ d, MAX); s += 0 if h[3] is None else 1 - (h[3] / MAX) ** .7
        w, g, b = c[i]; ca.data[i].color = (w, g / 3, b, max(.06, 1 - s / N))
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        ax = max(range(3), key=lambda k: abs(p.normal[k])); e = [k for k in range(3) if k != ax]
        for l in p.loop_indices: k = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (k[e[0]] * 12, k[e[1]] * 12)
    me.materials.append(bpy.data.materials.new(n)); bpy.context.scene.collection.objects.link(bpy.data.objects.new(n, me))
print('SNIPER tris', tot)
bpy.ops.export_scene.gltf(filepath=R + '/bake/weapon/sniper.glb', export_format='GLB', export_yup=False, export_attributes=True, export_vertex_color='ACTIVE', export_apply=True); print('ok')
