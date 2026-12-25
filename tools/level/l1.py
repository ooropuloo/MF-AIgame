# -*- coding: utf-8 -*-
"""第一關「西翼」。執行：blender -b --factory-startup -P tools/level/l1.py"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, time
from mathutils import Matrix, Vector
from lib import Builder; from arch import Arch, WHITE; from dress import Dress
t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True)
B = Builder(11); A = Arch(B); D = Dress(A); r = B.rng
BLUE, GREEN, TEAL = (.136, .162, .166), (.142, .164, .150), (.126, .166, .160)
Zs, Zn = (1.6, 6.6), (-6.6, -1.6)
A.room('C', -18, 18, -1.4, 1.4, GREEN, 'corridor', 'floor_tile')
for n, x0, x1, c in (('S1', -17.9, -12.1, BLUE), ('S2', -11.9, -6.1, BLUE), ('S3', -5.9, -.1, (.158, .160, .138)), ('S4', .1, 5.9, BLUE)): A.room(n, x0, x1, *Zs, c)
A.room('S5', 6.1, 17.9, 1.6, 10.6, (.138, .162, .160), 'hall', 'floor_tile', H=4.4)
for n, x0, x1, c, fl, wl in (('N1', -17.9, -12.1, TEAL, 'floor_tile', 'walltile'), ('N2', -11.9, -6.1, BLUE, 'floor_conc', 'wall'), ('N3', -5.9, -.1, GREEN, 'floor_conc', 'wall'), ('N4', .1, 5.9, TEAL, 'floor_tile', 'walltile'), ('N5', 6.1, 11.9, (.148, .156, .132), 'floor_conc', 'wall'), ('N6', 12.1, 17.9, GREEN, 'floor_conc', 'wall')): A.room(n, x0, x1, *Zn, c, floor=fl, wall=wl)

bl = A.blob
for x, y, z, rr, a in ((-16.5, .35, 1.6, .85, 1.7), (-15.75, .30, 1.6, .62, 1.6), (-17.0, .2, 1.6, .7, 1.2), (-12.5, .25, 1.6, .55, .95), (-12.1, .5, 4.6, .9, 1.3), (-17.9, 3.1, 3.2, .9, .6), (-9.9, .45, 1.6, .95, 1.6), (-6.1, .9, 4.3, 1.6, 1.5), (-5.9, .9, 4.3, 1.5, 1.4), (-11.9, .3, 5.2, .7, .9), (-4.9, .4, 1.6, .7, .8), (1.2, .5, 1.6, 1.1, 1.6), (.1, .3, 2.6, .7, .9), (5.9, .5, 2.4, .8, 1), (8, .35, 1.6, .7, .9), (12.4, .6, 1.6, 1.3, 1.6), (17.9, .4, 5.4, 1.2, 1), (6.1, .5, 5.6, .9, .9), (-9.5, .3, -1.6, .8, .95), (-3, .5, -6.4, 1.6, 1), (10.8, .35, -1.6, .7, .9), (-17, .3, -1.4, .6, .9), (-11.3, .45, -1.4, .95, 1.5), (-6.2, .35, 1.4, .8, 1), (4.9, .3, -1.4, .7, .9), (13.6, .4, 1.4, 1.0, 1.5), (7.0, 2.9, -1.4, .8, .7), (-1.2, .8, -1.4, 1.5, 1), (-1.2, .8, 1.4, 1.5, 1), (-1.2, 3.4, 0, 1.6, 1)): bl(x, y, z, rr, a)
for q in A.rooms.values():
    for _ in range(int((q['x1'] - q['x0'] + q['z1'] - q['z0']) / 3.2)):
        e = r.random(); x, z = (r.uniform(q['x0'], q['x1']), r.choice((q['z0'], q['z1']))) if r.random() < .6 else (r.choice((q['x0'], q['x1'])), r.uniform(q['z0'], q['z1'])); bl(x, r.uniform(0, .5) if e < .6 else r.uniform(2.6, 3.4), z, r.uniform(.35, .8), r.uniform(.55, .9))

win = lambda u, w=1.5, h=1.95, sill=.85, rows=3: dict(kind='window', u=u, w=w, h=h, sill=sill, rows=rows)
door = lambda u, w=1.1, leaf=None, h=2.15: dict(kind='door', u=u, w=w, h=h, leaf=leaf or [])
lf = lambda hinge, side, ang, **k: dict(hinge=hinge, side=side, ang=ang, **k)
hw = .5 * (1.5 - .06) - .002
S1D = door(-14.6, leaf=[lf(-1, -1, 78)])
A.wall('x', 1.5, -18.2, 6, 'C', None, ()) if False else None
def corr(at, segs, side):
    for x0, x1, cell, ops, H in segs: A.wall('x', at, x0, x1, *((cell, 'C') if side < 0 else ('C', cell)), ops, H=H)
corr(1.5, [(-18, -12, 'S1', [S1D], 3.4), (-12, -6, 'S2', [door(-9.0, leaf=[lf(1, 1, 96, broken=1)])], 3.4), (-6, 0, 'S3', [door(-3.4, leaf=[lf(-1, 1, 100)])], 3.4), (0, 6, 'S4', [door(3.4)], 3.4), (6, 18, 'S5', [door(9, 1.6, [lf(-1, 1, 88, w=.765), lf(1, 1, 60, w=.765)], 2.3), door(15.5, 1.1, [lf(1, 1, 105)])], 4.4)], 1)
corr(-1.5, [(-18, -12, 'N1', [door(-14.25, leaf=[lf(-1, -1, 80)])], 3.4), (-12, -6, 'N2', [door(-8.4, leaf=[lf(1, -1, 70)])], 3.4), (-6, 0, 'N3', [door(-4.0, 1.5)], 3.4), (0, 6, 'N4', [door(3, 1.5, [lf(-1, -1, 84, w=.71, col=(.2, .3, .29)), lf(1, -1, 38, w=.71, col=(.2, .3, .29))])], 3.4), (6, 12, 'N5', [door(9.2, leaf=[lf(-1, -1, 110)])], 3.4), (12, 18, 'N6', [door(15, 1.5)], 3.4)], -1)
for x0, x1, c, ws in ((-18, -12, 'S1', (-16.35, -13.75)), (-12, -6, 'S2', (-10.35, -7.7)), (-6, 0, 'S3', (-4.35, -1.7)), (0, 6, 'S4', (1.7, 4.35))): A.wall('x', 6.8, x0, x1, c, None, [win(u) for u in ws], .4)
A.wall('x', 10.8, 6, 18, 'S5', None, [win(u, 1.55, 3.0, .6, 5) for u in (7.6, 9.85, 12.1, 14.35, 16.6)], .4, 4.4)
for x0, x1, c, ws in ((-18, -12, 'N1', (-13.35,)), (-12, -6, 'N2', (-9.6, -7.2)), (-6, 0, 'N3', (-3,)), (0, 6, 'N4', ()), (6, 12, 'N5', (7.6, 10.4)), (12, 18, 'N6', (13.4,))): A.wall('x', -6.8, x0, x1, None, c, [win(u) for u in ws], .4)
A.wall('z', -18.1, 1.5, 7, None, 'S1', (), .4); A.wall('z', -18.2, -1.5, 1.5, None, 'C', [win(0, 1.2, 2.0, .75)], .4); A.wall('z', -18.1, -7, -1.5, None, 'N1', (), .4)
A.wall('z', 18.1, 1.5, 11, 'S5', None, (), .4, 4.4); A.wall('z', 18.2, -1.5, 1.5, 'C', None, [win(0, 1.2, 2.0, .75)], .4); A.wall('z', 18.1, -7, -1.5, 'N6', None, (), .4)
B.grid('S4', 'concrete', lambda u, v: (5.9, v, u), [7.0, 7.85, 9.35, 10.8], [0, .8, 3.4, 4.4], (-1, 0, 0), lambda q: (.4, .39, .36, .5), lambda u, v: 7.85 < u < 9.35 and .8 < v < 3.4, .4)
hole = dict(kind='hole', u=4.3, w=1.55, h=2.1)
A.wall('z', -12, *Zs, 'S1', 'S2'); A.wall('z', -6, *Zs, 'S2', 'S3', [hole]); D.jag('S2', 'z', -6, hole, .2); A.wall('z', 0, *Zs, 'S3', 'S4', [door(4.9, leaf=[lf(1, 1, 166)])]); A.wall('z', 6, 1.6, 10.6, 'S4', 'S5', [door(4.2, 1.2), win(8.6, 1.5, 2.6, .8, 4)], .2, 4.4)
A.wall('z', -12, *Zn, 'N1', 'N2'); A.wall('z', -6, *Zn, 'N2', 'N3'); A.wall('z', 0, *Zn, 'N3', 'N4'); A.wall('z', 6, *Zn, 'N4', 'N5', [door(-4.6)]); A.wall('z', 12, *Zn, 'N5', 'N6')

for n, d, p, w, k in (('C', .55, 26, 5, ()), ('S1', 1, 16, 1, ((-14.8, 4, .8),)), ('S2', 1, 14, 1, ()), ('S3', .9, 34, 0, ()), ('S4', 1.1, 10, 2, ()), ('S5', .55, 22, 4, ()), ('N1', .7, 3, 2, ()), ('N2', 1, 10, 1, ()), ('N3', 1.6, 4, 1, ()), ('N4', .6, 8, 1, ()), ('N5', .8, 44, 0, ()), ('N6', .8, 6, 1, ())): D.scatter(n, d, p, w, k)

RED = (.62, .52, .48, 1); p = D.prop; bed = lambda c, x, z, a, **k: p(c, 'bed', x, z, a, sc=(1, .7, .7), **k)
for c, us in (('S1', (-16.35, -13.75)), ('S2', (-10.35, -7.7)), ('S3', (-4.35, -1.7)), ('S4', (1.7, 4.35))):
    for u in us: p(c, 'radiator', u, 6.49, r.choice((0, 180)), y=.1, hit=False)
for u in (7.6, 9.85, 12.1, 14.35, 16.6): p('S5', 'radiator', u, 10.49, 0, y=.0, sc=(1.1, .75, 1), hit=False)
bed('S1', -16.8, 4.9, 4); bed('S1', -13.2, 3.2, 92); p('S1', 'cabinet', -17.55, 3.3, 90); p('S1', 'chair', -15.9, 6.0, 200); p('S1', 'trolley', -12.45, 5.9, 90)
bed('S2', -10.9, 5.0, -3); bed('S2', -8.7, 5.3, 176); p('S2', 'gurney', -10.55, 3.55, 62); p('S2', 'wardrobe', -6.45, 2.2, -90); p('S2', 'wheelchair', -7.3, 3.1, 130); p('S2', 'cabinet', -11.55, 2.5, 90)
p('S3', 'desk', -3.0, 4.6, 8); p('S3', 'schoolchair', -2.6, 5.5, 190); p('S3', 'filing', -.42, 2.0, -90); p('S3', 'filing', -.42, 2.45, -90); p('S3', 'filing', -.42, 2.9, -90); p('S3', 'shelf', -1.9, 1.92, 0); p('S3', 'cabinet', -5.0, 1.98, 0); p('S3', 'medbox', -3.4, 4.6, 20, y=.79, hit=False); p('S3', 'carton', -4.9, 5.9, 30)
bed('S4', 1.75, 3.62, 84); p('S4', 'stretcher', 4.95, 2.6, 78, tilt=('X', 90)); D.pile('S4', .95, 2.45, .9, .42, 60); p('S4', 'wardrobe', 5.5, 6.0, -90); p('S4', 'barrel', 3.0, 5.9, 0, col=RED)
for x, z in ((10, 4.7), (14, 4.7), (10, 8.0), (14, 8.0)):
    B.box('S5', 'wall', (.46, 4.4, .46), Matrix.Translation((x, 2.2, z)), .02, (.138, .162, .160, r.uniform(.2, .6)), 1); B.box('S5', 'woodpaint', (.52, .14, .52), Matrix.Translation((x, .07, z)), .006, (.16, .17, .16, .5), .6); B.collide((x, 2.2, z), (.23, 2.2, .23), 'plaster', 'pillar')
p('S5', 'desk', 8.3, 5.9, 84, tilt=('X', 90)); p('S5', 'desk', 12.1, 6.3, 5, tilt=('X', 90)); p('S5', 'cabinet', 15.8, 6.2, 80); p('S5', 'gurney', 11.6, 3.1, 100); p('S5', 'crate', 16.9, 8.6, 20); p('S5', 'crate', 17.0, 8.6, 100, y=.39); p('S5', 'crate', 16.9, 7.6, 84); p('S5', 'shelf', 17.6, 3.2, 90)
for x, z, a in ((9.0, 7.4, 30), (13.2, 9.4, 200), (15.2, 9.3, 80), (7.2, 9.4, 130), (12.7, 7.2, 300)): p('S5', 'chair', x, z, a, tilt=('X', 90) if r.random() < .4 else None, shrink=.8)
D.pile('S5', 17.0, 5.3, 1.05, .5, 70); p('S5', 'barrel', 6.6, 10.1, 0, col=RED); p('S5', 'barrel', 7.2, 10.2, 40, col=RED)
for z in (-5.9, -5.0, -4.1, -3.2): p('N1', 'sink', -17.72, z, 90, y=.62)
for i, z in enumerate((-6.0, -4.9, -3.8)):
    B.box('N1', 'metalpaint', (1.35, 1.75, .03), Matrix.Translation((-12.78, 1.08, z + .55)), .004, (.2, .26, .25, .5), .6); B.collide((-12.78, 1.08, z + .55), (.68, .88, .02), 'metal', 'prop'); p('N1', 'toilet', -12.52, z, 0)
bed('N2', -10.9, -5.4, 4); bed('N2', -6.75, -4.6, 90); p('N2', 'locker', -11.1, -2.05, 0, sc=(.9, 1, .8)); p('N2', 'chair', -8.8, -4.6, 60); p('N2', 'trolley', -9.7, -5.9, 0)
D.pile('N3', -3.0, -4.7, 1.9, 1.15, 190); D.pile('N3', -1.3, -3.7, 1.3, .8, 100); p('N3', 'crate', -5.2, -5.9, 5); p('N3', 'crate', -5.2, -5.9, 12, y=.39); p('N3', 'barrel', -.7, -5.9, 0, col=RED)
p('N4', 'optable', 3.0, -4.3, 0); p('N4', 'trolley', 1.3, -3.2, 30); p('N4', 'cabinet', .5, -5.0, 90); p('N4', 'sink', 4.4, -6.42, 0, y=.66)
for z in (-2.6, -3.9, -5.4): p('N5', 'shelf', 7.3, z, 0); p('N5', 'shelf', 8.45, z, 0) if z != -2.6 else None
p('N5', 'filing', 11.5, -2.3, -90); p('N5', 'filing', 11.5, -2.8, -90); p('N5', 'desk', 10.6, -5.6, 0); p('N5', 'schoolchair', 10.4, -4.8, 20); p('N5', 'carton', 9.6, -6.1, 10); p('N5', 'carton', 9.7, -6.1, 40, y=.34)
p('N6', 'crate', 13, -2.3, 0); p('N6', 'barrel', 12.7, -5.8, 0, col=RED); p('N6', 'barrel', 13.3, -6.0, 70, col=RED); p('N6', 'powerbox', 17.8, -3.4, -90, y=1.2, hit=False)
p('C', 'gurney', -11.0, -.72, 7); p('C', 'filing', -16.6, 1.0, 180); p('C', 'locker', -5.0, 1.02, 180, sc=(.8, 1, .7)); p('C', 'wheelchair', -13.0, .85, 200); p('C', 'stretcher', 6.3, .75, 172); p('C', 'cabinet', 11.8, -1.05, 0); p('C', 'crate', 13.0, .9, 80); p('C', 'powerbox', -7.2, -1.34, 0, y=1.35, hit=False)
D.pile('C', -1.1, .1, 1.75, 1.35, 210, hit=False)
B.collide((-1.05, 1.2, 0), (.9, 1.2, 1.4), 'concrete', 'prop'); p('C', 'wardrobe', -1.9, .75, 60, tilt=('Z', 66), hit=False); p('C', 'desk', -.2, .5, 82, tilt=('X', 62), hit=False)
for i in range(16): B.box('C', 'woodpaint', (r.uniform(.9, 2.2), .1, .045), Matrix.Translation((-1.0 + r.gauss(0, .5), r.uniform(.5, 1.9), r.gauss(0, .55))) @ Matrix.Rotation(r.random() * 3, 4, 'Y') @ Matrix.Rotation(r.gauss(.5, .35), 4, 'Z'), .004, (.13, .1, .07, .95), .5)

for z, y, rr in ((-1.28, 3.12, .045), (-1.2, 2.98, .028)):
    B.cyl('C', 'metalpaint', (-18, y, z), (18, y, z), rr, 10, (.36, .37, .34, .55), .5)
    for x in range(-17, 18, 3): B.box('C', 'metalpaint', (.03, 3.4 - y + .05, .05), Matrix.Translation((x + .4, (3.4 + y) / 2, z)), .003, (.2, .2, .2, .8), .3)
B.cyl('S5', 'metalpaint', (6.2, 4.1, 1.75), (17.9, 4.1, 1.75), .05, 10, (.36, .37, .34, .6), .5)
for c, x, z in (('S1', -17.75, 6.45), ('S2', -6.25, 6.45), ('S3', -5.75, 6.45), ('S4', .25, 6.45), ('N2', -11.75, -6.45), ('N5', 11.75, -6.45)): B.cyl(c, 'metalpaint', (x, 0, z), (x, 3.4, z), .03, 8, (.4, .4, .37, .6), .4)
lamps = []
def tube(c, x, y, z, yaw=0, tilt=0, on=False, power=26, col=(.82, .95, 1.0)):
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Y') @ Matrix.Rotation(math.radians(tilt), 4, 'Z'); B.box(c, 'metalpaint', (1.24, .055, .15), M, .006, (.5, .5, .47, .5), .5)
    for d in (-.04, .04): a, b = M @ Vector((-.58, -.05, d)), M @ Vector((.58, -.05, d)); B.cyl(c, 'tube_on' if on else 'tube', a, b, .013, 8, (1, 1, 1, 1), .2)
    if on: lamps.append(dict(type='area', p=[x, y - .09, z], yaw=yaw, size=[1.16, .1], power=power, color=col))
for x, t, on in ((-15.5, 0, False), (-9.5, 14, False), (-5.2, 0, True), (4.6, 0, True), (10.5, -11, False), (15.6, 0, False)): tube('C', x, 3.32 - abs(t) * .012, .1, 0, t, on)
for c, x, z in (('S1', -15, 3.6), ('S2', -9, 3.6), ('S3', -3, 3.8), ('S4', 3, 4.2), ('N1', -15, -4), ('N2', -9, -4), ('N5', 9, -3.2)): tube(c, x, 3.33, z, 0, r.choice((0, 0, 8)))
for x in (8, 12, 16): tube('S5', x, 4.32, 6.2, 90)
lamps.append(dict(type='spot', p=[3.0, 2.0, -4.3], power=120, color=[.85, .96, 1], angle=100)); lamps.append(dict(type='area', p=[15, 2.72, -6.45], yaw=0, size=[.5, .16], power=14, color=[1, .06, .03]))
B.box('N6', 'metalpaint', (1.7, 2.35, .08), Matrix.Translation((15, 1.17, -6.56)), .01, (.17, .2, .19, .6), 1); B.box('N6', 'metal', (.02, 2.2, .1), Matrix.Translation((15, 1.12, -6.53)), .004, (.05, .05, .05, .4), .4); B.box('N6', 'exit', (.52, .2, .06), Matrix.Translation((15, 2.62, -6.55)), .008, (1, 1, 1, 1), .4); B.collide((15, 1.2, -6.56), (.85, 1.2, .06), 'metal', 'exit')

sun = dict(dir=[.55, -.262, -.80], color=[1.0, .80, .55], strength=22.0, angle=.6); sky = dict(color=[.71, .84, 1.0], strength=1.10)
D.export('l1', dict(name='西翼', sun=sun, sky=sky, lamps=lamps)); print('done', round(time.time() - t0, 1), 's', len(D.placed), 'props')
