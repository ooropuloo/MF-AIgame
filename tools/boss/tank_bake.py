# -*- coding: utf-8 -*-
"""頭目戰車第二步：烘貼圖（在 GPU 主機用 Cycles 跑）。用法：blender -b tank.blend -P tank_bake.py -- <輸出夾> <邊長> <取樣>
顏色＝迷彩漆＋褪色積灰＋雨痕＋磨邊＋鏽＋泥，全部以掃描材質（Poly Haven，CC0）混合；法線＝倒角＋鑄鋼起伏＋泥塊起伏。"""
import bpy, sys, os, time, numpy as np
D = os.path.dirname(os.path.abspath(__file__)); a = sys.argv[sys.argv.index('--') + 1:]; OUT, SZ, SPP = a[0], int(a[1]), int(a[2]); os.makedirs(OUT, exist_ok=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
try: p.compute_device_type = 'CUDA'; p.get_devices(); [setattr(d, 'use', d.type == 'CUDA') for d in p.devices]; S.cycles.device = 'GPU'
except TypeError: pass
S.cycles.samples = SPP; S.cycles.use_denoising = False; S.cycles.use_adaptive_sampling = False; S.render.bake.margin = 24; S.render.bake.margin_type = 'EXTEND'
T = bpy.data.objects['T']; me = T.data; me.materials.clear(); mat = bpy.data.materials.new('tank'); mat.use_nodes = True; me.materials.append(mat); nt = mat.node_tree; nt.nodes.clear()
at = me.attributes.new('pf', 'FLOAT', 'FACE'); v = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', v); at.data.foreach_set('value', v.astype(np.float32))
def N(t, **k):
    n = nt.nodes.new('ShaderNode' + t)
    for q, w in k.items(): setattr(n, q, w)
    return n
def put(s, v):
    if hasattr(v, 'node'): nt.links.new(v, s)
    elif hasattr(v, '__len__') and len(v) == 3 and s.type == 'RGBA': s.default_value = (*v, 1)
    else: s.default_value = v
def m(op, a, b=0., c=0., clamp=False): n = N('Math', operation=op, use_clamp=clamp); put(n.inputs[0], a); put(n.inputs[1], b); put(n.inputs[2], c); return n.outputs[0]
add = lambda a, b: m('ADD', a, b); sub = lambda a, b: m('SUBTRACT', a, b); mul = lambda a, b: m('MULTIPLY', a, b); sat = lambda a: m('ADD', a, 0., clamp=True); inv = lambda a: m('SUBTRACT', 1., a, clamp=True); mx = lambda a, b: m('MAXIMUM', a, b)
def ss(x, lo, hi): n = N('MapRange', interpolation_type='SMOOTHSTEP'); put(n.inputs['Value'], x); put(n.inputs['From Min'], lo); put(n.inputs['From Max'], hi); return n.outputs[0]
def lerp(f, a, b): return add(mul(a, inv(f)), mul(b, f))
def mix(f, a, b, mode='MIX'): n = N('Mix', data_type='RGBA', blend_type=mode, clamp_factor=True); put(n.inputs[0], f); put(n.inputs[6], a); put(n.inputs[7], b); return n.outputs[2]
def gray(v): n = N('CombineColor'); [put(n.inputs[i], v) for i in range(3)]; return n.outputs[0]
co = N('NewGeometry'); pos = N('SeparateXYZ'); nt.links.new(co.outputs['Position'], pos.inputs[0]); nrm = N('SeparateXYZ'); nt.links.new(co.outputs['True Normal'], nrm.inputs[0]); X, Y, Z = pos.outputs; NX, NY, NZ = nrm.outputs
# 履帶節烘的時候搬到旁邊，座標要扣回來
pf = N('Attribute', attribute_name='pf').outputs['Fac']; isp = lambda i: mul(m('GREATER_THAN', pf, i - .5), m('LESS_THAN', pf, i + .5)); link, wheel, run, tur, gun, pod = isp(6), isp(3), mul(m('GREATER_THAN', pf, 2.5), m('LESS_THAN', pf, 6.5)), isp(1), isp(2), isp(7); Z = sub(Z, mul(link, 3.))
def img(f, size, off=(0, 0, 0), sc=(1, 1, 1), color=False):
    mp = N('Mapping'); nt.links.new(co.outputs['Position'], mp.inputs[0]); mp.inputs['Location'].default_value = off; mp.inputs['Scale'].default_value = [s / size for s in sc]
    t = N('TexImage', projection='BOX', projection_blend=.22, interpolation='Cubic'); im = bpy.data.images.load(f'{D}/tex/{f}', check_existing=True); im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'; t.image = im; nt.links.new(mp.outputs[0], t.inputs[0]); return t.outputs[0]
def bw(c): n = N('RGBToBW'); nt.links.new(c, n.inputs[0]); return n.outputs[0]
def noise(sc, det=3., off=0.): n = N('TexNoise', noise_dimensions='4D'); nt.links.new(co.outputs['Position'], n.inputs['Vector']); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['W'].default_value = off; return n.outputs[0]
bev = N('Bevel', samples=8); bev.inputs['Radius'].default_value = .012; bn = bev.outputs[0]
dt = N('VectorMath', operation='DOT_PRODUCT'); nt.links.new(bn, dt.inputs[0]); nt.links.new(co.outputs['True Normal'], dt.inputs[1]); dev = inv(dt.outputs['Value'])
def ao(d, inside=False): n = N('AmbientOcclusion', samples=8, inside=inside, only_local=False); n.inputs['Distance'].default_value = d; return n.outputs['AO']
aoS, aoM, aoL = ao(.05), ao(.22), ao(.9); cre = inv(aoS); edge = mul(ss(dev, .004, .09), ss(aoS, .55, .85))   # 凸邊＝倒角偏差大而且沒有被遮蔽
pg, rt, md, md2, gz = img('green_metal_rust_diff.jpg', 1.0, color=True), img('rust_coarse_01_diff.jpg', 2.2, (.3, .1, .7), color=True), img('brown_mud_03_diff.jpg', 1.3, color=True), img('brown_mud_02_diff.jpg', 1.7, (.4, .2, 0), color=True), img('dirty_concrete_diff.jpg', 2.6, (.1, .6, .2), color=True)
rl, gl, mdl = bw(rt), bw(gz), bw(md); rtn, gzn = ss(rl, .02, .22), ss(gl, .10, .42); streak = ss(bw(img('dirty_concrete_diff.jpg', 1.1, (.7, .3, .1), (1, 1, .13), color=True)), .12, .40); mh = bw(img('brown_mud_03_disp.jpg', 1.3)); mh2 = bw(img('brown_mud_02_disp.jpg', .55, (.2, .5, .1)))
# 1 漆：橄欖灰綠＋泥褐迷彩（噴塗的軟邊），細部明暗取自掃描漆面
camo = ss(noise(.85, 2.2, 3.1), .50, .56); dark = ss(noise(1.15, 1.8, 9.4), .555, .61); paint = mix(camo, (.135, .134, .104), (.082, .050, .035)); paint = mix(mul(dark, inv(mul(camo, .6))), paint, (.027, .029, .024)); paint = mix(run, paint, (.050, .052, .039)); paint = mix(pod, paint, (.030, .032, .031))
paint = mix(1., paint, gray(add(.55, mul(bw(pg), 5.2))), 'MULTIPLY'); paint = mix(1., paint, gray(lerp(gzn, .74, 1.20)), 'MULTIPLY')
vert = sub(1., m('ABSOLUTE', NZ)); up = ss(NZ, .35, .95)
paint = mix(mul(mul(vert, .75), inv(streak)), paint, (.030, .029, .024)); paint = mix(mul(ss(streak, .62, .95), mul(vert, .34)), paint, (.165, .158, .130))
num = N('TexImage', extension='CLIP', interpolation='Cubic'); num.image = bpy.data.images.load(f'{D}/tex/number.png'); num.image.colorspace_settings.name = 'Non-Color'; cb = N('CombineXYZ'); sgn = m('SIGN', NX); put(cb.inputs[0], add(mul(mul(sgn, add(Y, .52)), 1 / .62), .5)); put(cb.inputs[1], add(mul(sub(Z, 2.055), 1 / .31), .5)); nt.links.new(cb.outputs[0], num.inputs[0])
nm = mul(mul(bw(num.outputs[0]), mul(tur, ss(m('ABSOLUTE', NX), .55, .7))), ss(add(mul(gzn, .8), mul(rtn, .5)), .22, .55)); paint = mix(mul(nm, .82), paint, (.42, .41, .37))
# 2 灰塵、磨邊、鏽、煙燻
dust = sat(mul(add(add(.10, mul(up, .62)), mul(cre, .35)), lerp(gzn, .35, 1.25))); c = mix(mul(dust, inv(pod)), paint, (.150, .137, .108))
chip = mul(ss(add(mul(edge, .95), mul(sub(rtn, .5), 1.05)), .46, .72), lerp(pod, 1., .55)); spot = ss(add(mul(rtn, .75), mul(gzn, .35)), .86, .98); halo = ss(add(mul(edge, .9), mul(sub(rtn, .5), 1.3)), .22, .66); rustc = mix(1., rt, (.62, .60, .62), 'MULTIPLY')
c = mix(mul(halo, .62), c, rustc); c = mix(sat(add(chip, mul(spot, .5))), c, mix(rtn, (.030, .027, .025), (.092, .086, .080))); c = mix(mul(ss(cre, .35, .9), .55), c, mix(.5, rustc, (.016, .013, .010)))
soot = mul(gun, ss(Y, -4.15, -4.95)); c = mix(mul(soot, .85), c, (.012, .011, .011))
steel = mul(link, ss(add(edge, mul(rtn, .55)), .35, .8)); c = mix(mul(link, .9), c, mix(rtn, (.030, .024, .019), (.085, .056, .036))); c = mix(mul(steel, .8), c, (.150, .142, .132))
rub = mul(wheel, 0.); c = mix(rub, c, (.02, .02, .02))
# 3 泥：越低越厚、縫裡最厚，邊界由泥塊高度決定
amt = lerp(run, add(ss(add(Z, mul(sub(gl, .25), 1.6)), 1.42, .52), mul(mul(cre, .55), ss(Z, 1.9, 1.2))), add(.50, mul(cre, .65))); amt = lerp(link, amt, add(.36, mul(cre, .9))); amt = mul(amt, inv(add(add(mul(tur, .93), gun), pod))); splash = mul(ss(bw(img('brown_mud_02_diff.jpg', .8, (.9, .1, .4), color=True)), .20, .30), mul(ss(Z, 2.0, .9), .42))
mud = ss(add(mul(sat(mx(amt, splash)), 1.05), mul(sub(mh, .5), 1.15)), .44, .60); wet = ss(add(gzn, mul(sub(1., Z), .35)), .40, .95)
mc = mix(.5, md, md2); mc = mix(1., mc, mix(wet, (1.00, .88, .70), (.44, .37, .29)), 'MULTIPLY'); film = mul(ss(amt, .12, .75), .62); c = mix(film, c, mix(.35, mc, (.082, .071, .054))); c = mix(mud, c, mc)
# 粗糙度、金屬度
ro = lerp(gzn, .50, .72); ro = lerp(dust, ro, .92); ro = lerp(sat(add(halo, mul(cre, .4))), ro, .86); ro = lerp(chip, ro, .44); ro = lerp(steel, ro, .36); ro = lerp(film, ro, .90); ro = lerp(mud, ro, lerp(wet, .95, .46)); ro = lerp(mul(pod, inv(edge)), ro, .55)
met = mul(sat(add(mul(chip, .75), steel)), inv(sat(add(mud, mul(film, .5)))))
# 起伏：鑄鋼（砲塔、砲盾）、漆面、泥塊
cast = mul(add(tur, gun), add(mul(noise(26., 3., 1.), .0032), mul(noise(7., 2., 5.), .0060))); hgt = add(add(cast, mul(bw(img('green_metal_rust_disp.jpg', 1.0)), .0016)), add(mul(mud, add(.004, mul(mh, .020))), mul(film, mul(mh2, .0045)))); hgt = add(hgt, mul(noise(11., 4., 2.), .0016))
bp = N('Bump'); bp.inputs['Strength'].default_value = 1.; bp.inputs['Distance'].default_value = 1.; put(bp.inputs['Height'], hgt); nt.links.new(bn, bp.inputs['Normal'])
em = N('Emission'); df = N('BsdfDiffuse'); nt.links.new(bp.outputs[0], df.inputs['Normal']); o = N('OutputMaterial')
occ = mul(m('POWER', aoL, 1.25), lerp(.45, 1., aoS)); orm = N('CombineColor'); put(orm.inputs[0], occ); put(orm.inputs[1], ro); put(orm.inputs[2], met)
im = bpy.data.images.new('bake', SZ, SZ, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; ti = N('TexImage'); ti.image = im; nt.nodes.active = ti
bpy.ops.object.select_all(action='DESELECT'); T.select_set(True); bpy.context.view_layer.objects.active = T
def run_(kind, name):
    t = time.time(); bpy.ops.object.bake(type=kind, use_clear=True, **({'normal_space': 'TANGENT'} if kind == 'NORMAL' else {})); a = np.empty(SZ * SZ * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(SZ, SZ, 4)[::-1, :, :3]; np.save(f'{OUT}/{name}.npy', a.astype(np.float16)); print('BAKED', name, round(time.time() - t, 1), 's 平均', a.reshape(-1, 3).mean(0).round(3), flush=True)
put(em.inputs[0], c); nt.links.new(em.outputs[0], o.inputs[0]); run_('EMIT', 'color')
put(em.inputs[0], orm.outputs[0]); run_('EMIT', 'orm')
nt.links.new(df.outputs[0], o.inputs[0]); run_('NORMAL', 'normal'); print('ALLDONE', flush=True)
