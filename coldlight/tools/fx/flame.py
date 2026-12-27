# -*- coding: utf-8 -*-
"""槍口火焰圖格：中心一團白熱，往外四到七道長短不一的火舌，再用二維流體推幾步，讓邊緣自然捲開。
make_fx.py 會 import cells()；單獨執行時輸出十二個種子的對照圖到 shots/mf/flame_seeds.jpg，挑好的四個寫進 PICK。
火焰是自己發光的東西：亮度隨溫度的三次方左右掉下去，外圍又暗又橘又透明，中心才白。
圖格存的是發光量（線性），畫的時候純加亮、不遮蔽後面；做成有遮蔽的平色塊，怎麼調都像棉花。"""
import os
import cv2
import numpy as np

PICK = (0, 5, 9, 11)
HUE = [(0, (1, .15, .015)), (.25, (1, .24, .04)), (.45, (1, .40, .10)), (.62, (1, .58, .22)), (.80, (1, .80, .46)), (1, (1, .95, .78))]
GAIN = 13   # 遊戲裡乘的亮度，預覽圖照同一個數字畫


def noise(q, M, n):
    """n×n 的平滑亂數，-1～1"""
    return cv2.resize(q.random((n, n), np.float32), (M, M), interpolation=cv2.INTER_CUBIC) * 2 - 1


def sim(seed, M=384, steps=11, dt=.022):
    q = np.random.default_rng(seed)
    y, x = np.mgrid[0:M, 0:M].astype(np.float32)
    X, Y = (x + .5) / M * 2 - 1, (y + .5) / M * 2 - 1
    k = np.fft.fftfreq(M, 2 / M) * 2 * np.pi
    KX, KY = np.meshgrid(k, k)
    K2 = KX ** 2 + KY ** 2
    K2[0, 0] = 1
    # 火舌：底寬尖細，長短差很多；座標先用低頻亂數扭過，才不會是筆直的星芒
    PX, PY = X + noise(q, M, 5) * .07 + noise(q, M, 11) * .028, Y + noise(q, M, 5) * .07 + noise(q, M, 11) * .028
    T = np.exp(-((PX / q.uniform(.15, .20)) ** 2 + (PY / q.uniform(.15, .20)) ** 2)).astype(np.float32)
    u, v = np.zeros((M, M), np.float32), np.zeros((M, M), np.float32)
    n = q.integers(4, 8)
    base = q.uniform(0, 6.283)
    for i in range(n):
        a = base + i * 6.283 / n + q.normal(0, .32)
        L = q.uniform(.34, .60) if i else .74
        w = q.uniform(.095, .165)
        s = PX * np.cos(a) + PY * np.sin(a)
        c = -PX * np.sin(a) + PY * np.cos(a)
        t = np.clip(s / L, 0, 1)
        W = w * (1 - t) ** .95 + .010
        g = np.exp(-(c / W) ** 2) * (1 - t) ** .95 * (s > 0) * q.uniform(.60, 1)
        T = 1 - (1 - T) * (1 - g)
        u += (g * np.cos(a) * L * 6.5).astype(np.float32)
        v += (g * np.sin(a) * L * 6.5).astype(np.float32)
    T = T.astype(np.float32)
    samp = lambda f, a, b: cv2.remap(f, a, b, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

    def advect(f):
        s = dt * M / 2
        a, b = x - u * s, y - v * s
        g = samp(f, a, b)
        back = samp(g, x + u * s, y + v * s)
        h = g + .5 * (f - back)
        lo, hi = cv2.erode(f, np.ones((3, 3))), cv2.dilate(f, np.ones((3, 3)))
        return np.clip(h, samp(lo, a, b), samp(hi, a, b)).astype(np.float32)

    for _ in range(steps):
        z = noise(q, M, 8) + .6 * noise(q, M, 17) + .3 * noise(q, M, 34)
        gy, gx = np.gradient(z * np.sqrt(np.clip(T, 0, 1)) * 6.5)
        u += gy.astype(np.float32)
        v -= gx.astype(np.float32)
        U, W = np.fft.fft2(u), np.fft.fft2(v)
        D = (1j * KX * U + 1j * KY * W) / -K2
        D[0, 0] = 0
        U[0, 0] = W[0, 0] = 0   # 整體不漂移，噴口留在原地
        u = np.real(np.fft.ifft2(U - 1j * KX * D)).astype(np.float32)
        v = np.real(np.fft.ifft2(W - 1j * KY * D)).astype(np.float32)
        T = advect(T)
        u, v = advect(u) * .97, advect(v) * .97
    return T


def cell(seed, N=256):
    T = sim(seed)
    M = T.shape[0]
    m = T > .10
    # 噴口固定在格子正中央，縮放到最遠的火舌剛好碰到邊
    y, x = np.mgrid[0:M, 0:M]
    d = np.hypot(x - M / 2, y - M / 2)[m]
    R = np.percentile(d, 99.7) * 1.10
    s = R / (N / 2)
    A = np.float32([[s, 0, M / 2 - R], [0, s, M / 2 - R]])
    T = np.clip(cv2.warpAffine(T, A, (N, N), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP), 0, 1)
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    r = np.hypot((x + .5) / N * 2 - 1, (y + .5) / N * 2 - 1)
    # 越冷的地方越糊：外圍是薄薄一層正在散開的熱氣，沒有清楚的邊
    b1, b2 = cv2.GaussianBlur(T, (0, 0), 1.8), cv2.GaussianBlur(T, (0, 0), 7.5)
    w = np.clip((b2 - .10) / .45, 0, 1)
    T = b2 * (1 - w) + b1 * w
    T = np.clip(T ** .95 * .84 + .34 * np.exp(-(r / .22) ** 2), 0, 1) * np.clip((1 - r) / .22, 0, 1) ** .5
    pos = [p for p, _ in HUE]
    c = np.stack([np.interp(T, pos, [q[i] for _, q in HUE]) for i in range(3)], -1).astype(np.float32) * (T[..., None] ** 1.2 * .93 + .07)
    return c, (T ** 1.9).astype(np.float32)


def cells(N=256):
    return [cell(s, N) for s in PICK]


if __name__ == '__main__':
    out = []
    for s in range(12):
        c, a = cell(s)
        bg = np.array([.030, .040, .046], np.float32)   # 預覽：照遊戲的用法純加亮，再壓成螢幕亮度
        im = (1 - np.exp(-1.6 * (bg + c * a[..., None] * GAIN))) ** (1 / 2.2)
        im = (np.clip(im[..., ::-1], 0, 1) * 255).astype(np.uint8).copy()
        cv2.putText(im, str(s), (8, 24), 0, .7, (0, 255, 0), 2)
        out.append(im)
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shots', 'mf', 'flame_seeds.jpg')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    cv2.imwrite(p, np.vstack([np.hstack(out[k:k + 6]) for k in (0, 6)]), [cv2.IMWRITE_JPEG_QUALITY, 92])
    print('寫好', os.path.normpath(p))
