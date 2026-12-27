# -*- coding: utf-8 -*-
"""引擎功能測試關：樓梯、平台、欄杆、天窗、捲門、復電燈組、油桶、出口燈。也當作新關卡的最小範例。執行：blender -b --factory-startup -P tools/level/t1.py"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time
from mathutils import Matrix, Vector
from lib import Builder; from arch import Arch, WHITE; from dress import Dress
t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(5); A = Arch(B); D = Dress(A); r = B.rng; RED = (.62, .52, .48, 1)
BLUE, GREEN = (.136, .162, .166), (.142, .164, .150)
# H 大廳（地板 0，挑高 6，屋頂開天窗）；P 平台（地板 1.8）；B 暗房（要復電才亮）
A.room('H', -6, 6, 0, 10, GREEN, 'hall', 'floor_tile', H=6, ceil=False); A.room('P', -6, 6, -4, 0, BLUE, 'hall', 'floor_conc', H=4.2, y=1.8); A.room('B', 6.2, 12, 2, 8, BLUE, 'basement', 'floor_conc', H=3.2)
A.blob(-6, .4, 4, 1.2, 1.4); A.blob(6, .5, 7.5, 1, 1.4)
win = lambda u, sill=1.0: dict(kind='window', u=u, w=1.6, h=2.4, sill=sill, rows=3)
A.wall('z', -6.1, 0, 10, None, 'H', [win(3), win(7)], H=6); A.wall('z', 6.1, 0, 10, 'H', 'B', [dict(kind='door', u=5, w=2.4, h=2.6, leaf=[])], H=6)
A.wall('x', 10.1, -6, 6, 'H', None, [], H=6); A.wall('x', 0, -6, 6, None, 'H', [], H=1.8, th=.12); A.portal('P', 'H', 'x', 0, 0, 12, 4.2, 1.8)
A.wall('x', -4.1, -6, 6, None, 'P', [], H=4.2, y0=1.8); A.wall('z', -6.1, -4, 0, None, 'P', [win(-2)], H=4.2, y0=1.8); A.wall('z', 6.1, -4, 0, 'P', None, [], H=4.2, y0=1.8)
A.wall('x', 1.9, 6.2, 12, None, 'B', [], H=3.2); A.wall('x', 8.1, 6.2, 12, 'B', None, [], H=3.2); A.wall('z', 12.1, 2, 8, 'B', None, [], H=3.2)
A.stairs('H', 'z', -5.6, -3.6, 0, 3.6, 1.8, 0); A.rail('H', [(-3.55, 1.8, .05), (-3.55, 0, 3.6)]); A.rail('P', [(-3.5, 1.8, -.06), (5.9, 1.8, -.06)], broken=.06)
A.gate('g1', 'H', 'z', 6.0, 5, 2.4, 2.6); A.exit_sign('H', 'z', 6.0, 5, 2.85, -1); A.exit_sign('P', 'x', -4.0, 2, 4.0, 1)
# 屋頂：四周留 1.6 公尺樓板，中間是天窗骨架
W = lambda u, v: (u, 6, v)
B.grid('H', 'ceil', W, [-6, -4.4, 4.4, 6], [0, 1.6, 8.4, 10], (0, -1, 0), lambda p: (.42, .43, .42, .5), hole=lambda u, v: abs(u) < 4.4 and 1.6 < v < 8.4)
for x in (-5.2, 5.2): B.collide((x, 6.1, 5), (.8, .1, 5), 'plaster', 'ceil')
for z in (.8, 9.2): B.collide((0, 6.1, z), (4.4, .1, .8), 'plaster', 'ceil')
for i in range(5): B.box('H', 'metalpaint', (.07, .14, 6.8), Matrix.Translation((-4.4 + i * 2.2, 6.05, 5)), .01, (.2, .2, .19, .8), .4)
for i in range(4): B.box('H', 'metalpaint', (8.8, .10, .05), Matrix.Translation((0, 6.05, 2.4 + i * 1.75)), .008, (.2, .2, .19, .8), .4)
D.prop('H|fuel1', 'barrel', 3.4, 3.0, 0, col=RED); D.prop('H|fuel2', 'barrel', 4.1, 3.3, 50, col=RED); D.prop('H', 'crate', 0, 6, 12); D.prop('P', 'crate', 2, -2.5, 30); D.prop('B', 'locker', 11.5, 4, -90); D.prop('B', 'barrel', 8, 7.4, 0, col=RED)
lamps = [dict(type='point', p=[9, 2.9, 5], power=220, color=[1, .86, .62], group='on'), dict(type='area', p=[0, 4.6, -3.9], yaw=0, size=[1.2, .1], power=60, color=[.82, .95, 1], group='on')]
B.cyl('B', 'emi_bulb', (9, 2.86, 5), (9, 2.98, 5), .05, 12, (1, 1, 1, 1), .3, True)
D.scatter('H', 1, 6, 2, [(-4.6, 2, 1.8)]); D.scatter('P', .6, 2, 0, []); D.scatter('B', .8, 2, 2, [])
sun = dict(dir=[.42, -.74, -.52], color=[1.0, .82, .60], strength=20.0, angle=.6); sky = dict(color=[.71, .84, 1.0], strength=1.10)
D.export('t1', dict(name='測試關', sun=sun, sky=sky, lamps=lamps, on=True, emi=dict(emi_bulb=dict(base=[0, 0, 0], on=[40, 30, 18]))), size=1024, dens=40); print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props')
