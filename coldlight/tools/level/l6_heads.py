# -*- coding: utf-8 -*-
"""第六章的人頭山：一整面砂岩山壁刻著六顆石頭人頭（最早借出去的六個影子）。人物都是原創，不是任何作品或真人的肖像。
來源 assets_src/l6_heads2：h1～h6/head.png 是用生圖工具畫的正面石雕，h1～h6.npy 是用 Depth Anything 3 算出來的深度。
relief(x, y) 回傳山壁往外凸多少公尺；bake(out) 產生貼圖。預覽：python tools/level/l6_heads.py <out.png>"""
import os
import numpy as np
try: import cv2
except ImportError: cv2 = None      # Blender 裡只讀 grid() 存好的檔
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets_src', 'l6_heads2', '')
X0, X1, Y0, YT = -96., 116., 2.0, 68.           # 整面山壁的範圍；實際高度見 top()
CX, CY, S = [-45., -23., -1., 21., 43., 65.], [46.2, 47.0, 45.6, 46.8, 46.4, 46.0], 26.5      # 臉的中心；S＝一張圖幾公尺寬
ZOOM = [1, 1, 1, 1, 1.38, .98]; OFF = [(0, 0), (.0, .0), (0, 0), (0, -.05), (0, .01), (.0, 0)]       # 每張圖再放大多少、往哪裡移（占圖寬的比例）
BX0, BX1, BY0, BY1 = -58., 78., 31., 61.5     # 有專用貼圖的那一帶：切成左右兩段，上下疊在同一張圖裡
AMP = 9.6


def noise(x, y, f, seed):
    """平滑的值雜訊，-1..1。"""
    r = np.random.default_rng(seed).random((64, 64)) * 2 - 1; u, v = x * f + 100, y * f + 100; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b); g = lambda p, q: r[p % 64, q % 64]
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b


def top(x): return 64.0 + 1.5 * np.sin(x * .11 + 1) + 1.0 * np.sin(x * .29) + .5 * np.sin(x * .83) - .0009 * (x - 10) ** 2
def sm(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
_H = {}
def head(i):
    """第 i 張臉的深度：扣掉背景的傾斜，背景約 0、最凸的地方 1。"""
    if i not in _H:
        d = -np.load(f'{SRC}h{i + 1}.npy').astype(np.float64); n = len(d); v, u = np.mgrid[0:n, 0:n] / n - .5; rim = (np.maximum(np.abs(u), np.abs(v)) > .455) & ~((v > .40) & (np.abs(u) < .33)); A = lambda a, b: np.stack([np.ones_like(a), a, b, b * b], -1); k = np.linalg.lstsq(A(u[rim], v[rim]), d[rim], rcond=None)[0]; h = d - A(u, v) @ k
        h = h / np.percentile(h, 99.6); _H[i] = np.clip(h, -.05, 1.1).astype(np.float32)
    return _H[i]
def uv(i, x, y): z = S * ZOOM[i]; return ((x - CX[i]) / z + .5 - OFF[i][0]).astype(np.float32), (.5 - (y - CY[i]) / z - OFF[i][1]).astype(np.float32)
def grab(img, i, x, y): u, v = uv(i, x, y); n = len(img); return cv2.remap(img, u * n - .5, v * n - .5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
def edge(i, x, y, w=.16):
    """每張圖的有效範圍：靠近圖邊淡出，接回一般的岩壁。"""
    u, v = uv(i, x, y); return sm(np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) / w)


def relief(x, y):
    """大塊的岩層、垂直裂縫，加上六顆頭。"""
    far = 1.5 + np.clip(np.abs(x - 10) - 70, 0, 30) * .08; rock = far * 1.5 * noise(x, y * .6, .07, 1) + 1.0 * noise(x, y * .5, .19, 2) + .40 * noise(x, y * 1.6, .55, 3) - .8 * np.exp(-(noise(x, y * .25, .16, 4) / .07) ** 2) + .45 * noise(x * .22, y, .42, 5) + .22 * noise(x * .3, y * 1.5, 1.1, 6); rock -= np.clip(y - 56, 0, None) * .12
    band = sm((y - 29.5) / 5) * sm((63 - y) / 3) * sm((75 - np.abs(x - 10)) / 7); d = rock * (1 - .55 * band)      # 刻臉的那一帶先鑿平
    for i in range(6):
        e = edge(i, x, y); g = grab(head(i), i, x, y); d = d * (1 - .6 * e * sm(g / .15)) + np.maximum(g - .03, 0) * e * AMP
    return d


def bake(out, M4, N=2048):
    """專用貼圖：上半張是左邊三顆頭、下半張是右邊三顆頭。圖外的部分跟一般岩壁（l6_cliff）同一個取樣，接縫才看不出來。"""
    alb, nrm = [], []; D_, N_, A_, _ = [M4.rd('rock_face', k, 1024) for k in ('diff', 'nor', 'arm', 'disp')]; base = stone(M4, D_)
    for s in (0, 1):
        w = (BX1 - BX0) / 2; x, y = np.meshgrid(BX0 + w * s + (np.arange(N) + .5) / N * w, BY1 - (np.arange(N // 2) + .5) / (N // 2) * (BY1 - BY0)); px, py = w / N, (BY1 - BY0) / (N // 2); d = relief(x, y).astype(np.float32); B = lambda a, m: cv2.GaussianBlur(a, (0, 0), sigmaX=m / px, sigmaY=m / py)
        t = lambda a: a[((-y / 9 * 1024).astype(int) % 1024), ((x / 9 * 1024).astype(int) % 1024)]; c = t(base); n = t(N_) * 2 - 1; K = np.zeros_like(d)
        for i in range(6):
            e = edge(i, x, y)
            if e.max() <= 0: continue
            im = M4.lin(cv2.imread(f'{SRC}h{i + 1}/head.png')[..., ::-1].astype(np.float32) / 255).astype(np.float32); im *= base.reshape(-1, 3).mean(0) / im.reshape(-1, 3).mean(0) * 1.06; im = np.dstack([grab(im[..., k], i, x, y) for k in range(3)]);  c = c * (1 - e[..., None]) + im * e[..., None]; K = np.maximum(K, e)
        f = d - B(d, .45); gx, gy = np.gradient(f, px, axis=1), -np.gradient(f, py, axis=0); cav = np.exp(-np.clip(B(d, 1.1) - d, 0, None) * 2.); q = (1 - K) * .9 + .25 * K; nx, ny = np.clip(-gx * 1.5, -2.4, 2.4) + n[..., 0] * q, np.clip(-gy * 1.5, -2.4, 2.4) + n[..., 1] * q; z = 1 / np.sqrt(1 + nx * nx + ny * ny)
        alb.append(np.dstack([M4.srgb(np.clip(c * (.22 + .78 * cav)[..., None], 0, 1)), np.full(d.shape, .5)])); nrm.append(np.dstack([nx * z * .5 + .5, ny * z * .5 + .5, np.full(d.shape, .90), np.clip(cav, 0, 1)]))
    M4.wr(out, np.vstack(alb), 90); M4.wr(out + '_n', np.vstack(nrm), 91); return np.hstack(alb)[..., :3]
def stone(M4, D_): c = M4.lin(D_); l = (c @ M4.W)[..., None]; l = l / l.mean(); return (l ** .9 * .150 * np.array([1.78, .84, .40])).astype(np.float32)      # 岩壁染成砂岩的暖黃

GRID = os.path.join(SRC, 'grid.npz')
def grid():
    """算好整面山壁的格點存檔，l6.py（在 Blender 裡）直接讀。"""
    HX = np.unique(np.round(np.concatenate([np.arange(X0, BX0, 2.0), np.linspace(BX0, BX1, 225), np.arange(BX1 + 2, X1 + .1, 2.0)]), 4)); HY = np.unique(np.round(np.concatenate([np.linspace(Y0, BY0, 20), np.linspace(BY0, BY1, 55), np.arange(BY1 + .8, YT, .8)]), 4)); gx, gy = np.meshgrid(HX, HY)
    side = np.clip(np.abs(gx - 10) - 78, 0, None); tp = top(gx) - side * .25; gy2 = np.minimum(gy, tp); dz = relief(gx, gy2) + side ** 2 * .012 - np.clip(gy2 - 62, 0, None) * .5 + np.clip(14 - gy2, 0, None) * .22; gv, gu = np.gradient(dz, HY, HX); nn = np.dstack([-gu, -gv, np.ones_like(dz)]); nn /= np.linalg.norm(nn, axis=2, keepdims=True); np.savez(GRID, HX=HX, HY=HY, gx=gx, gy=gy, gy2=gy2, over=gy > tp + .8, dz=dz, nn=nn); print('grid', gx.shape)


if __name__ == '__main__':
    import sys; grid(); q = .1; x, y = np.meshgrid(np.arange(-50, 70, q), np.arange(Y0, 52, q)); d = relief(x, y); gy, gx = np.gradient(d, q); n = np.dstack([-gx, -gy, np.ones_like(d)]); n /= np.linalg.norm(n, axis=2, keepdims=True); L = np.array([-.55, .50, .66]); L /= np.linalg.norm(L); s = np.clip(n @ L, 0, 1) * .85 + .12; s[y > top(x)] = 0; cv2.imwrite(sys.argv[1], (s[::-1] ** .8 * 255).astype(np.uint8)); print(d.min(), d.max())
