# -*- coding: utf-8 -*-
"""火箭筒第二步：抽出 glb 內的三張貼圖轉 webp（法線統一成「影像往下為 +y」），幾何封成 rpg.bin。用法：python -I tools/boss/rpg_pack.py"""
import sys, os, json, struct, io; H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import numpy as np, cv2; from tank_pack import pack
R = os.path.abspath(os.path.join(H, '..', '..')); O = R + '/public/assets/weapon'
def corr(a):   # 同 tools/level/prop_tex.py
    a = a.astype(np.float32); x, y = a[..., 2] / 127.5 - 1, a[..., 1] / 127.5 - 1; u = -(x[2:, 1:-1] - x[:-2, 1:-1]); v = y[1:-1, 2:] - y[1:-1, :-2]; m = np.abs(u) + np.abs(v) > .02; return float((u[m] * v[m]).sum() / max(1e-9, np.sqrt((u[m] ** 2).sum() * (v[m] ** 2).sum())))
b = open(R + '/assets_src/obja/01c0fa7b.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o0 = 20 + n + 8; M = j['materials'][0]; P = M['pbrMetallicRoughness']; img = lambda t: (lambda v: cv2.imdecode(np.frombuffer(b[o0 + v.get('byteOffset', 0):o0 + v.get('byteOffset', 0) + v['byteLength']], np.uint8), cv2.IMREAD_COLOR))(j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']])
c, r, nm = img(P['baseColorTexture']), img(P['metallicRoughnessTexture']), img(M['normalTexture']); s = [corr(cv2.resize(nm, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA)) for k in (1, 2, 4)]; print('法線相關', np.round(s, 3), '遮蔽', 'occlusionTexture' in M, '尺寸', c.shape, '粗糙中位', np.median(r[..., 1]), '金屬中位', np.median(r[..., 0]), '遮蔽中位', np.median(r[..., 2]), '顏色中位', np.median(c.reshape(-1, 3), 0)[::-1])
if sum(np.sign(s)) > 0: nm[..., 1] = 255 - nm[..., 1]
if 'occlusionTexture' not in M: r[..., 2] = 255
for k, a, q in (('color', c, 88), ('normal', nm, 88), ('orm', r, 84)): f = f'{O}/rpg_{k}.webp'; cv2.imwrite(f, a, [cv2.IMWRITE_WEBP_QUALITY, q]); print(os.path.basename(f), os.path.getsize(f) // 1024, 'KB')
z = np.load(R + '/bake/rpg/geo.npz'); arr = {}
for p in ('tube', 'round'): V, F = z[p + '_v'], z[p + '_f']; arr.update({f'{p}_pos': V[:, :3].astype(np.float32), f'{p}_nor': np.hstack([np.round(V[:, 3:6] * 127), np.zeros((len(V), 1))]).astype(np.int8), f'{p}_uv': np.round(np.stack([V[:, 6] % 1.000001, (1 - V[:, 7]) % 1.000001], 1).clip(0, 1) * 65535).astype(np.uint16), f'{p}_idx': F.reshape(-1).astype(np.uint16)}); print(p, 'uv', V[:, 6:].min(0).round(3), V[:, 6:].max(0).round(3))
pack(O + '/rpg.bin', dict(parts=['tube', 'round'], muzzle=-.15, tip=-.482, tail=.838, sight=[-.01335, .0766, -.14], rear=[-.01335, .0747, .159]), arr)
