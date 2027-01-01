# -*- coding: utf-8 -*-
"""第六關「無聲里」的貼圖：茅草、黑木牆、舊木板、土牆、石垣、石板路、榻榻米、林地、竹牆。
來源全是 Poly Haven（CC0），格式同 make_tex_l4.py。用法：python make_tex_l6.py [名稱…]"""
import os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw
import make_tex_l4 as M4
from make_tex_l5 import font
from make_tex_l6_atlas import ATLAS


def cliff(out, N=2048):
    """人頭山的專用貼圖：整面山壁一張。細刻痕放進法線，凹處積黑，石頭臉比山壁亮一階。"""
    import l6_heads as H
    x, y = np.meshgrid(H.X0 + (np.arange(N) + .5) / N * (H.X1 - H.X0), H.Y0 + (1 - (np.arange(N) + .5) / N) * H.HH); px, py = (H.X1 - H.X0) / N, H.HH / N; d, K = H.relief(x, y, True); d = d.astype(np.float32); K = cv2.GaussianBlur(K.astype(np.float32), (0, 0), 2); B = lambda a, m: cv2.GaussianBlur(a, (0, 0), sigmaX=m / px, sigmaY=m / py)
    f = d - B(d, .38); gx, gy = np.gradient(f, px, axis=1), -np.gradient(f, py, axis=0); D_, N_, A_, _ = [M4.rd('rock_face', k, 512) for k in ('diff', 'nor', 'arm', 'disp')]; t = lambda a: a[((np.arange(N) * py / 9 * 512).astype(int) % 512)[:, None], ((np.arange(N) * px / 9 * 512).astype(int) % 512)[None]]; c = M4.lin(t(D_)); l = (c @ M4.W)[..., None]; c = l + (c - l) * .25; c = c / c.mean(); n = t(N_) * 2 - 1
    full = np.dstack([-np.gradient(d, px, axis=1), np.gradient(d, py, axis=0), np.ones_like(d)]); full /= np.linalg.norm(full, axis=2, keepdims=True); L = np.array([-.50, .68, .54]); sh = np.clip(full @ (L / np.linalg.norm(L)), 0, 1); cav = np.exp(-np.clip(B(d, .8) - d, 0, None) * 2.3) * np.exp(-np.clip(B(d, .25) - d, 0, None) * 7)
    k = K[..., None]; drip = B(np.repeat(np.random.default_rng(3).random((1, N)).astype(np.float32), N, 0), .12); drip = (drip - drip.min()) / (drip.max() - drip.min()); base = (c ** .9 * .085 * np.array([.94, 1., 1.03])) * (1 - k) + ((1 + (c - 1) * .28) * .25 * np.array([1.0, 1.0, .97])) * k; alb = base * (cav * (.50 + .62 * sh) * (.80 + .30 * drip))[..., None]
    s = .30 * (1 - K) + .12 * K; nx, ny = np.clip(-gx * 1.1, -2, 2) + n[..., 0] * s * 2, np.clip(-gy * 1.1, -2, 2) + n[..., 1] * s * 2; z = 1 / np.sqrt(1 + nx * nx + ny * ny); M4.wr(out, np.dstack([M4.srgb(np.clip(alb, 0, 1)), np.full((N, N), .5)]), 90); M4.wr(out + '_n', np.dstack([nx * z * .5 + .5, ny * z * .5 + .5, np.full((N, N), .88), np.clip(cav, 0, 1)]), 91); cv2.imwrite(M4.R + '/shots/l6_cliff.jpg', cv2.resize((M4.srgb(np.clip(alb * 1.6, 0, 1)) * 255).astype(np.uint8)[..., ::-1], (1500, 690)))


def sign():
    C = 128; im = Image.new('RGB', (16 * C, 16 * C)); d = ImageDraw.Draw(im); RED, CREAM, WOOD, GOLD = (150, 22, 14), (240, 225, 196), (40, 24, 15), (232, 176, 84)
    def area(k, bg): x, y, w, h = [v * C for v in ATLAS[k]]; d.rectangle((x, y, x + w - 1, y + h - 1), bg); return x, y, w, h
    def col(k, text, bg, fg, px, w=800):
        x, y, a, b = area(k, bg); st = b / (len(text) + .3); [d.text((x + a / 2, y + st * (i + .65)), c, fg, font(px, w), 'mm') for i, c in enumerate(text)]
    x, y, w, h = area('noren', RED); d.rectangle((x, y + h - 26, x + w, y + h - 16), CREAM); p = w / 5      # 五片布：碗、拉、麵、碗、湯花
    for i, t in ((1, '拉'), (3, '麵')): d.text((x + p * (i + .5), y + h * .47), t, CREAM, font(230, 900), 'mm')
    for i in (0, 2, 4):      # 一碗冒煙的麵
        cx, cy = x + p * (i + .5), y + h * .56; d.pieslice((cx - 78, cy - 78, cx + 78, cy + 78), 0, 180, CREAM); d.rectangle((cx - 30, cy + 72, cx + 30, cy + 86), CREAM); d.rectangle((cx - 90, cy - 10, cx + 90, cy), CREAM); d.line((cx + 10, cy - 14, cx + 92, cy - 84), CREAM, 9); d.line((cx + 30, cy - 14, cx + 106, cy - 70), CREAM, 9)
        for k in (-50, -18, 14): d.line([(cx + k + 10 * np.sin(t / 9), cy - 30 - t) for t in range(0, 76, 3)], CREAM, 8)
    x, y, w, h = area('board', WOOD); d.rectangle((x + 14, y + 14, x + w - 15, y + h - 15), outline=GOLD, width=7); d.text((x + w / 2, y + h / 2 - 6), '歸來軒　拉麵', GOLD, font(168, 800), 'mm')
    x, y, w, h = area('gate', WOOD); d.rectangle((x + 16, y + 16, x + w - 17, y + h - 17), outline=CREAM, width=8); d.text((x + w / 2, y + h / 2 - 10), '無聲里', CREAM, font(214, 900), 'mm')
    col('flag', '拉麵', RED, CREAM, 210, 900); [col(f'm{i}', t, CREAM, (38, 22, 14), 84) for i, t in enumerate(('醬油', '味噌', '鹽味', '叉燒', '大碗'))]
    a = np.asarray(im, np.float32); g = cv2.resize(np.random.default_rng(6).random((256, 256)).astype(np.float32), (16 * C, 16 * C), interpolation=cv2.INTER_CUBIC); a = cv2.GaussianBlur(a, (0, 0), .8) * (.92 + .10 * g[..., None]); cv2.imwrite(M4.O + 'l6_sign.webp', np.clip(a, 0, 255).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 90]); print('l6_sign', os.path.getsize(M4.O + 'l6_sign.webp') // 1024, 'KB')


J = dict(
    l6_sign=lambda n: sign(),
    l6_rock=lambda n: cliff(n),
    l6_thatch=lambda n: M4.make(n, 'reed_roof_03', sat=.28, mean=.120, tint=(1.0, 1, .97), flat=.4, con=1.15),
    l6_wall=lambda n: M4.make(n, 'japanese_wooden_wall', sat=.30, mean=.060, tint=(1.0, 1, 1.0), flat=.35, con=1.1),
    l6_plank=lambda n: M4.make(n, 'dark_wooden_planks', sat=.45, mean=.095, tint=(1.03, 1, .94), flat=.4),
    l6_clay=lambda n: M4.make(n, 'clay_plaster', sat=.35, mean=.230, tint=(1.0, 1, .97), flat=.35),
    l6_stone=lambda n: M4.make(n, 'japanese_stone_wall', sat=.25, mean=.115, tint=(.97, 1, 1.03), flat=.35, con=1.1),
    l6_bamboo=lambda n: M4.make(n, 'bamboo_wall', sat=.40, mean=.130, tint=(.97, 1, .92), flat=.4),
    floor_l6_path=lambda n: M4.make(n, 'stone_pathway', sat=.25, mean=.115, tint=(.97, 1, 1.03)),
    floor_l6_tatami=lambda n: M4.make(n, 'tatami_mat', sat=.45, mean=.190, tint=(1.0, 1, .92), flat=.3),
    floor_l6_earth=lambda n: M4.make(n, 'forest_floor', sat=.30, mean=.075, tint=(1.0, 1, .97)),
    floor_l6_board=lambda n: M4.make(n, 'dark_wooden_planks', sat=.40, mean=.085, tint=(1.03, 1, .95)))
if __name__ == '__main__':
    for k in sys.argv[1:] or J: J[k](k)
