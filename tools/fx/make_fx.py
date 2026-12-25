# -*- coding: utf-8 -*-
"""粒子圖集 fx.webp（4x4 格，每格 256）與彈孔圖集 decal.webp（4x2 格）。
fx：0-5 煙塵、6-9 槍口火焰（flame.py 模擬）、10-11 液體噴濺、12 圓點、13 碎片（一格再分 2x2，四種形狀）、14 光暈、15 火球。RGB＝顏色（煙塵存明暗），A＝不透明度。
decal：RGB＝乘在底色上的倍率 ÷2（128＝不變），A＝作用範圍。0-3 灰泥／磚彈孔、4 金屬、5 木頭、6 玻璃裂紋、7 焦痕。"""
import numpy as np, cv2, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import flame
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); rng = np.random.default_rng(8); N = 256
y, x = np.mgrid[0:N, 0:N].astype(np.float32); X = (x + .5) / N * 2 - 1; Y = (y + .5) / N * 2 - 1; r = np.hypot(X, Y); th = np.arctan2(Y, X)
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def noise(f, o=5, g=.5, seed=None):
    q = np.random.default_rng(seed) if seed is not None else rng; s = np.zeros((N, N), np.float32); a = 1; t = 0
    for i in range(o):
        k = int(f * 2 ** i) + 3; s += a * cv2.resize(q.random((k, k), np.float32), (N, N), interpolation=cv2.INTER_CUBIC); t += a; a *= g
    return s / t
def warp(a, k): dx, dy = noise(3, 4) - .5, noise(3, 4) - .5; return cv2.remap(a, x + dx * k * N, y + dy * k * N, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
C = []
for i in range(6):
    n = warp(noise(4, 6, .55), .16); e = r + (noise(3, 5, .6) - .5) * .95; a = sm(.92, .12, e) * (.35 + 1.1 * sm(.25, .8, n)); a *= sm(1, .72, r); g = cv2.GaussianBlur(n, (0, 0), 5); lit = np.clip(.62 + (np.roll(g, 6, 0) - g) * 5 + (n - .5) * .5, .2, 1); C.append((np.stack([lit] * 3, -1), np.clip(a, 0, 1)))
for i in range(4):
    k = [5, 6, 4, 7][i]; ph = rng.random() * 6.3; sp = np.zeros((N, N), np.float32)
    for j in range(k):
        t = ph + j * 2 * np.pi / k + rng.normal(0, .16); L = rng.uniform(.55, .98); u = X * np.cos(t) + Y * np.sin(t); v = -X * np.sin(t) + Y * np.cos(t); w = .035 + .13 * np.clip(u, 0, 1) * np.clip(1 - u / L, 0, 1) * 1.6; sp = np.maximum(sp, sm(1.1, 0, np.abs(v) / np.maximum(w, 1e-3)) * sm(L, L * .35, u) * sm(-.05, .02, u))
    n = warp(noise(5, 5, .6), .12); core = sm(.50, .02, r + (n - .5) * .32); f = np.clip(core * 1.3 + sp * (.45 + .9 * n), 0, 1.4); f = f * sm(1, .8, r); col = np.stack([np.clip(f * 1.5, 0, 1), np.clip(f ** 1.35 * 1.05, 0, 1), np.clip(f ** 2.5 * .72, 0, 1)], -1); C.append((col, np.clip(f * 1.2, 0, 1)))
for i in range(2):
    a = np.zeros((N, N), np.float32)
    for _ in range(70):
        t = rng.random() * 6.3; d = abs(rng.normal(0, .38)); s = rng.uniform(.012, .05) * (1.25 - d); cx, cy = np.cos(t) * d, np.sin(t) * d; u = (X - cx) * np.cos(t) + (Y - cy) * np.sin(t); v = -(X - cx) * np.sin(t) + (Y - cy) * np.cos(t); a = np.maximum(a, sm(1.15, .75, np.hypot(u / (1 + 2.4 * d), v) / max(s, .006)))
    a = np.maximum(a, sm(.30, .22, r + (noise(5, 4) - .5) * .45)); C.append((np.stack([np.full((N, N), .5, np.float32)] * 3, -1), a * sm(1, .93, r)))
C.append((np.ones((N, N, 3), np.float32), sm(.9, .55, r)))
def chip(seed, ax, n):
    """一塊碎片：不規則的凸多邊形，中間偏一點拉出稜線，每個切面各有明暗，邊緣咬碎。回傳 128x128 的（明暗, 遮罩）。"""
    q = np.random.default_rng(seed); K = 4; M = N // 2 * K; t = np.sort((np.arange(n) + q.uniform(-.34, .34, n)) / n * 2 * np.pi); d = q.uniform(.74, 1, n) * .80
    P = np.stack([np.cos(t) * d, np.sin(t) * d * ax], -1); c = P.mean(0) + q.uniform(-.24, .24, 2) * [1, ax]; c2 = c + q.uniform(-.26, .26, 2) * [1, ax]; px = lambda v: ((np.asarray(v) * .5 + .5) * M).astype(np.int32); L = np.full((M, M), .6, np.float32); a = np.zeros((M, M), np.float32)
    for k in range(n):
        u, v = P[k], P[(k + 1) % n]; e = v - u; m = np.array([e[1], -e[0]]); m /= np.linalg.norm(m) + 1e-6; cc = c if k < n // 2 else c2; cv2.fillPoly(L, [px([u, v, cc])], float(np.clip(.62 + .34 * (m @ np.array([-.45, -.89])) + q.uniform(-.09, .09), .24, 1)))
    cv2.fillPoly(L, [px([P[0], c, c2])], .70); cv2.fillPoly(L, [px([P[n // 2], c, c2])], .52); cv2.fillPoly(a, [px(P)], 1.)
    g = cv2.resize(noise(9, 5, .62, seed + 50), (M, M), interpolation=cv2.INTER_CUBIC) - .5; h2 = cv2.resize(noise(9, 5, .62, seed + 90), (M, M), interpolation=cv2.INTER_CUBIC) - .5; yy, xx = np.mgrid[0:M, 0:M].astype(np.float32); f = lambda m: cv2.remap(m, xx + g * 62, yy + h2 * 62, cv2.INTER_LINEAR)
    L, a = f(L), f(a); L = np.clip(L * (1 + g * .9), .12, 1); z = (N // 2, N // 2); return cv2.resize(L, z, interpolation=cv2.INTER_AREA), cv2.resize(a, z, interpolation=cv2.INTER_AREA)
cl = np.zeros((N, N), np.float32); ca = np.zeros((N, N), np.float32)
for i, (sd, ax, n) in enumerate(((3, .82, 7), (11, .42, 6), (24, .62, 6), (37, .94, 8))): j, k = divmod(i, 2); H = N // 2; cl[j * H:(j + 1) * H, k * H:(k + 1) * H], ca[j * H:(j + 1) * H, k * H:(k + 1) * H] = chip(sd, ax, n)
C.append((np.stack([cl] * 3, -1), ca))
C.append((np.ones((N, N, 3), np.float32), np.clip(1 - r, 0, 1) ** 2.4))
n = warp(noise(4, 6, .6), .2); f = sm(.95, .1, r + (n - .5) * .7) * (.4 + 1.1 * n); C.append((np.stack([np.clip(f * 1.7, 0, 1), np.clip(f ** 1.7 * 1.15, 0, 1), np.clip(f ** 3.4 * .9, 0, 1)], -1), np.clip(f * 1.5, 0, 1)))
C[6:10] = flame.cells(N)   # 槍口火焰換成流體模擬的形狀；上面的星芒仍照算，後面各格用到的亂數才不會跟著變
A = np.zeros((N * 4, N * 4, 4), np.float32)
for i, (c, a) in enumerate(C): j, k = divmod(i, 4); A[j * N:(j + 1) * N, k * N:(k + 1) * N] = np.dstack([c, a])
O = f'{R}/public/assets/tex/'; w = lambda n, a, q: (cv2.imwrite(O + n, (np.clip(a[..., [2, 1, 0, 3]], 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]), print(n, os.path.getsize(O + n) // 1024, 'KB')); w('fx.webp', A, 90)
D = []
def crack(k, L, w0):
    c = np.zeros((N, N), np.float32)
    for _ in range(k):
        t = rng.random() * 6.3; p = np.array([N / 2, N / 2], float) + .1 * N * np.array([np.cos(t), np.sin(t)]); q = [p.copy()]
        for _ in range(int(L * 14)): t += rng.normal(0, .30); p = p + N * .035 * np.array([np.cos(t), np.sin(t)]); q.append(p.copy())
        for j in range(len(q) - 1): cv2.line(c, tuple(np.int32(q[j] * 16)), tuple(np.int32(q[j + 1] * 16)), float(1 - j / len(q)), max(1, int(round(w0 * (1 - j / len(q))))), cv2.LINE_AA, 4)
    return cv2.GaussianBlur(c, (0, 0), .7)
for i in range(4):
    n1, n2 = noise(6, 5, .6), noise(14, 4, .6); e = r + (n1 - .5) * .34 + .03 * np.sin(th * 5 + i); hole = sm(.135, .085, r + (n2 - .5) * .07); crater = sm(.40, .355, e); lip = sm(.46, .40, e) * (1 - crater); shade = np.clip(1 + (-X * .5 - Y * .9) * 1.1 * sm(.0, .3, r), .35, 1.9)
    m = np.ones((N, N, 3), np.float32); dust = sm(.95, .3, r + (n1 - .5) * .5) * .20; m *= (1 - dust)[..., None]; m = m * (1 - lip[..., None]) + lip[..., None] * .72; pl = np.stack([1.62 * shade, 1.52 * shade, 1.36 * shade], -1) * (.72 + .55 * n2)[..., None]; m = m * (1 - crater[..., None]) + pl * crater[..., None]; ck = crack(4, .8, 2) * (1 - crater); m *= (1 - .65 * ck)[..., None]; m = m * (1 - hole[..., None]) + .07 * hole[..., None]; D.append((m, np.clip(sm(1, .8, r), 0, 1)))
e = r + (noise(8, 3) - .5) * .04; hole = sm(.17, .14, e); rim = sm(.30, .24, e) * (1 - hole); m = np.ones((N, N, 3), np.float32) * (1 - .35 * sm(.62, .25, r + (noise(5) - .5) * .3))[..., None]; hl = np.clip(1 + (-X - Y) * 2.6, .3, 2)[..., None]; m = m * (1 - rim[..., None]) + rim[..., None] * hl * np.array([1.5, 1.5, 1.5]); m = m * (1 - hole[..., None]) + .05 * hole[..., None]; D.append((m, sm(.9, .7, r)))
e = np.hypot(X * 1.9, Y * .75) + (noise(18, 3) - .5) * .30; hole = sm(.17, .11, np.hypot(X, Y) + (noise(12) - .5) * .06); sp = sm(.44, .32, e); g = noise(3, 2)[:, :] * 0 + cv2.resize(rng.random((4, 90), np.float32), (N, N), interpolation=cv2.INTER_CUBIC); m = np.ones((N, N, 3), np.float32); m = m * (1 - sp[..., None]) + sp[..., None] * (np.array([1.55, 1.30, .98]) * (.6 + .9 * g)[..., None]); m = m * (1 - hole[..., None]) + .06 * hole[..., None]; D.append((m, sm(.9, .7, r)))
Q = 4; big = np.zeros((N * Q, N * Q), np.uint8); ln = lambda p, q, v, k: cv2.line(big, tuple(np.int32(np.round(p * Q))), tuple(np.int32(np.round(q * Q))), int(v * 255), k, cv2.LINE_AA)
for t in np.sort(rng.random(15) * 6.3):
    q = [np.array([N / 2, N / 2])]; a = t; L = rng.integers(6, 12)
    for _ in range(L): a += rng.normal(0, .10); q.append(q[-1] + N * .042 * np.array([np.cos(a), np.sin(a)]))
    for j in range(L): ln(q[j], q[j + 1], 1 - .6 * j / L, 4 if j < 4 else 3)
for R0 in (.16, .30, .47):
    pts = [np.array([N / 2 + np.cos(a) * N / 2 * R0 * rng.uniform(.9, 1.1), N / 2 + np.sin(a) * N / 2 * R0 * rng.uniform(.9, 1.1)]) for a in np.linspace(0, 6.283, 15)]
    for j in range(14):
        if rng.random() < .75: ln(pts[j], pts[j + 1], .7, 3)
ck = cv2.resize(big, (N, N), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 * 1.3
hole = sm(.075, .055, r); m = np.ones((N, N, 3), np.float32) + ck[..., None] * .95; m = m * (1 - hole[..., None]) + .35 * hole[..., None]; D.append((m, np.maximum(ck, sm(.12, .06, r)) * sm(1, .8, r)))
n = warp(noise(4, 6, .6), .14); m = np.ones((N, N, 3), np.float32) * (1 - .86 * sm(.95, .15, r + (n - .5) * .6))[..., None]; D.append((m, sm(1, .85, r)))
A = np.zeros((N * 2, N * 4, 4), np.float32)
for i, (c, a) in enumerate(D): j, k = divmod(i, 4); A[j * N:(j + 1) * N, k * N:(k + 1) * N] = np.dstack([np.clip(1 + (c - 1) * a[..., None], 0, 2) / 2, a])
B = 128 / 255 + (A[..., :3] - 128 / 255) * np.clip(A[..., 3:] * 16, 0, 1); cv2.imwrite(O + 'decal.webp', (np.clip(B[..., ::-1], 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 95])   # 只用三色相乘，不存透明通道：iOS 解 WebP 會把透明處的顏色歸零
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shots', ''); os.makedirs(S, exist_ok=True); a = np.zeros((N * 6, N * 4, 3), np.float32); im = cv2.imread(O + 'fx.webp', -1).astype(np.float32) / 255; a[:N * 4] = im[..., :3] * im[..., 3:] + .12 * (1 - im[..., 3:]); im = cv2.imread(O + 'decal.webp', -1).astype(np.float32) / 255; a[N * 4:] = np.clip(im[..., :3] * 2 * np.array([.5, .47, .42]), 0, 1); cv2.imwrite(S + 'fx_sheet.png', cv2.resize((a * 255).astype(np.uint8), (680, 1020), interpolation=cv2.INTER_AREA))
