# -*- coding: utf-8 -*-
"""把 public/assets/tex 的 WebP 轉成顯卡直接吃的壓縮格式（含 mip、gzip）：BC7 給桌機、ASTC 6x6（1K）給手機。
需要 etcpak、astc-encoder-py、numpy、pillow。用法：python tools/tex/pack.py [bc7|astc|all] [--force]
只重轉內容改過的檔：原圖的雜湊記在 src.json。不能比檔案時間，上傳到 GPU 主機時時間會重設，改過的貼圖會被當成沒改。"""
import sys, os, gzip, struct, time, glob, json, hashlib, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'tex')).replace('\\', '/')
SRGB = {'brick', 'floor_tile', 'floor_conc', 'debris', 'rust', 'rubble'}; SKIP = {'l4_far', 'l5_sky'}; FINE = {'fx', 'decal'};   # 粒子與彈孔漸層多，手機版用最細的 4x4 格
COLOR = lambda n: n in SRGB or (n[:3] in ('l3_', 'l4_', 'l5_') and not n.endswith('_n'))
L = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
G = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
half = lambda a: a[:a.shape[0] // 2 * 2, :a.shape[1] // 2 * 2].reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, 4).mean((1, 3)) if min(a.shape[:2]) > 1 else a[:max(1, a.shape[0] // 2), :max(1, a.shape[1] // 2)]
def enc(u, kind, b):
    h, w = u.shape[:2]
    if kind == 'bc7':
        import etcpak; H, W = -(-h // 4) * 4, -(-w // 4) * 4; u = np.pad(u, ((0, H - h), (0, W - w), (0, 0)), 'edge') if (H, W) != (h, w) else u; return etcpak.compress_bc7(np.ascontiguousarray(u).tobytes(), W, H)
    import astc_encoder as A
    x = A.ASTCContext(A.ASTCConfig(A.ASTCProfile.LDR, b, b, 1, 60.0)); return x.compress(A.ASTCImage(A.ASTCType.U8, w, h, 1, np.ascontiguousarray(u).tobytes()), A.ASTCSwizzle.from_str('RGBA'))
def one(j):
    kind, n = j; t = time.time(); prop = '/' in n; src = f'{R}/{n}.webp'; out = f'{R}/{kind}/{n}.{kind}'; sr = COLOR(n) or (prop and n.endswith('_c')); flip = not prop; b = (4 if n in FINE else 6) if kind == 'astc' else 0; cap = (512 if prop else 1024) if kind == 'astc' else 4096
    im = Image.open(src).convert('RGBA')
    if im.width > cap: im = im.resize((cap, cap * im.height // im.width), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255; a = a[::-1] if flip else a; cur = a.copy()
    if sr: cur[..., :3] = L(cur[..., :3])
    m = []
    while True:
        q = cur.copy()
        if sr: q[..., :3] = G(q[..., :3])
        u = (np.clip(q, 0, 1) * 255 + .5).astype(np.uint8); m.append(bytes(enc(u, kind, b)))
        if max(cur.shape[:2]) == 1: break
        cur = half(cur)
    d = struct.pack('<4sHHHH', b'CTEX', a.shape[1], a.shape[0], len(m), b) + b''.join(struct.pack('<I', len(x)) for x in m) + b''.join(m); os.makedirs(os.path.dirname(out), exist_ok=True); z = gzip.compress(d, 6); open(out, 'wb').write(z); return f'{kind} {n} {a.shape[1]} {len(z) // 1024} KB {time.time() - t:.1f}s'
if __name__ == '__main__':
    k = next((a for a in sys.argv[1:] if not a.startswith('-')), 'all'); kinds = ['bc7', 'astc'] if k == 'all' else [k]; force = '--force' in sys.argv
    names = sorted(os.path.relpath(f, R).replace('\\', '/')[:-5] for f in glob.glob(R + '/*.webp') + glob.glob(R + '/props/*.webp')); names = [n for n in names if n not in SKIP]
    M = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src.json'); old = json.load(open(M)) if os.path.exists(M) else {}; now = {n: hashlib.sha256(open(f'{R}/{n}.webp', 'rb').read()).hexdigest()[:16] for n in names}
    jobs = [(q, n) for q in kinds for n in names if force or not os.path.exists(f'{R}/{q}/{n}.{q}') or old.get(f'{q}/{n}') != now[n]]; print(len(jobs), '個要轉', flush=True)
    with ProcessPoolExecutor(3) as ex:
        for s in ex.map(one, jobs): print(s, flush=True)
    for q in kinds: have = [n for n in names if os.path.exists(f'{R}/{q}/{n}.{q}')]; json.dump(have, open(f'{R}/{q}/list.json', 'w')); print(q, len(have), '個', sum(os.path.getsize(f'{R}/{q}/{n}.{q}') for n in have) // 1048576, 'MB')
    json.dump({**{k: v for k, v in old.items() if k.split('/', 1)[1] in now}, **{f'{q}/{n}': now[n] for q in kinds for n in names}}, open(M, 'w'), indent=0)
