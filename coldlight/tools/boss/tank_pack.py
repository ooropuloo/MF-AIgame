# -*- coding: utf-8 -*-
"""頭目戰車第三步：4096 烘焙圖縮成 2048 webp，幾何封成 tank.bin（格式同 trooper.bin：長度＋JSON＋陣列）。"""
import numpy as np, cv2, json, os, struct
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); T = R + '/bake/tank'; O = R + '/public/assets/boss'; os.makedirs(O, exist_ok=True)
def pack(path, meta, arr):
    off, A, B = 0, {}, []
    for k, a in arr.items():
        ty = {'f4': 'Float32Array', 'u2': 'Uint16Array', 'u4': 'Uint32Array', 'u1': 'Uint8Array', 'i1': 'Int8Array'}[a.dtype.str[1:]]; b = a.tobytes(); A[k] = [ty, off, a.size]; pad = -len(b) % 4; B.append(b + b'\0' * pad); off += len(b) + pad
    j = json.dumps({**meta, 'arrays': A}, separators=(',', ':')).encode(); j += b' ' * (-(4 + len(j)) % 4); open(path, 'wb').write(struct.pack('<I', len(j)) + j + b''.join(B)); print(os.path.basename(path), os.path.getsize(path) // 1024, 'KB')
def geo(V, F): return {'pos': np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1).astype(np.float32), 'nor': np.hstack([np.round(np.stack([V[:, 3], V[:, 5], -V[:, 4]], 1) * 127), np.zeros((len(V), 1))]).astype(np.int8), 'uv': np.round(np.stack([V[:, 6], 1 - V[:, 7]], 1).clip(0, 1) * 65535).astype(np.uint16), 'idx': F.reshape(-1).astype(np.uint16 if len(V) < 65536 else np.uint32)}
if __name__ == '__main__':
    z = np.load(T + '/geo.npz'); meta = json.loads(str(z['meta'])); arr = {}
    for p in meta['parts']: arr.update({f'{p}_{k}': v for k, v in geo(z[p + '_v'], z[p + '_f']).items()})
    pack(O + '/tank.bin', meta, arr); L = lambda n: np.load(f'{T}/out/{n}.npy').astype(np.float32); half = lambda a: cv2.resize(a, (2048, 2048), interpolation=cv2.INTER_AREA)
    c = half(L('color')).clip(0, 1); s = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); n = half(L('normal')) * 2 - 1; n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9; n[..., 1] *= -1   # 遊戲裡 V 向下，綠色通道跟著翻
    for k, a, q in (('color', s, 88), ('normal', n * .5 + .5, 88), ('orm', half(L('orm')), 84)): f = f'{O}/tank_{k}.webp'; cv2.imwrite(f, (a[..., ::-1].clip(0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]); print(os.path.basename(f), os.path.getsize(f) // 1024, 'KB')
