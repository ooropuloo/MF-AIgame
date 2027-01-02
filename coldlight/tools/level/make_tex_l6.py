# -*- coding: utf-8 -*-
"""第六關「無聲里」的貼圖：茅草、黑木牆、舊木板、土牆、石垣、石板路、榻榻米、林地、竹牆。
來源全是 Poly Haven（CC0），格式同 make_tex_l4.py。用法：python make_tex_l6.py [名稱…]"""
import os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw
import make_tex_l4 as M4
from make_tex_l5 import font
from make_tex_l6_atlas import ATLAS


def cliff(out):
    """人頭山的專用貼圖（六顆頭那一帶）。"""
    import l6_heads as H; im = H.bake(out, M4); cv2.imwrite(M4.R + '/shots/l6_cliff.jpg', cv2.resize((im * 255).astype(np.uint8)[..., ::-1], (2000, 500)))
def crag(out, N=1024):
    """一般的砂岩壁，可以重複貼；顏色跟人頭山同一個算法。"""
    import l6_heads as H; D_, N_, A_, h = [M4.rd('rock_face', k, N) for k in ('diff', 'nor', 'arm', 'disp')]; M4.wr(out, np.dstack([M4.srgb(np.clip(H.stone(M4, D_), 0, 1)), h @ M4.W]), 90); M4.wr(out + '_n', np.dstack([N_[..., 0], N_[..., 1], A_[..., 1], A_[..., 0]]), 91)
def sand(out, N=1024):
    """踩實的黃土路：細砂、碎石、淺淺的車轍和腳印，自己算的。"""
    r = np.random.default_rng(21); S = lambda q, k: cv2.GaussianBlur(np.tile(q.astype(np.float32), (3, 3)), (0, 0), k)[N:2 * N, N:2 * N]; U = lambda q: (q - q.mean()) / q.std(); f = [U(S(r.random((N, N)), k)) for k in (.8, 3, 11, 42, 120)]; h = .05 * f[0] + .10 * f[1] + .26 * f[2] + .50 * f[3] + .6 * f[4]; peb = np.zeros((N, N), np.float32); tone = np.zeros((N, N), np.float32)
    for _ in range(1500):
        x, y = r.integers(0, N, 2); a = r.uniform(1.2, 3.2) if r.random() < .9 else r.uniform(3.5, 7); k = r.uniform(-.35, .35)
        for dx in (-N, 0, N):
            for dy in (-N, 0, N):
                if -9 < x + dx < N + 9 and -9 < y + dy < N + 9: e = ((int(x + dx), int(y + dy)), (int(a), max(1, int(a * r.uniform(.6, 1)))), r.uniform(0, 180), 0, 360); cv2.ellipse(peb, *e, 1, -1, cv2.LINE_AA); cv2.ellipse(tone, *e, k, -1, cv2.LINE_AA)
    peb = S(peb, .8); h = h + peb * .8; big = S(h, 9); ao = np.clip(1 - np.clip(big - h, 0, None) * .55, .4, 1); l = .145 * (1 + .07 * f[0] + .07 * f[1] + .06 * f[2] + .09 * f[3] + .06 * f[4] + S(tone, .7)) * (.6 + .4 * ao); alb = l[..., None] * np.array([1.52, .90, .55]); K = 5.; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * K; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * K; gx, gy = np.clip(gx, -1, 1) * .6, np.clip(gy, -1, 1) * .6; z = 1 / np.sqrt(1 + gx * gx + gy * gy)
    M4.wr(out, np.dstack([M4.srgb(np.clip(alb, 0, 1)), np.clip(.5 + h * .15, 0, 1)]), 90); M4.wr(out + '_n', np.dstack([-gx * z * .5 + .5, gy * z * .5 + .5, np.clip(.93 - .1 * peb, 0, 1), ao]), 91)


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


def tile(out, N=1024):
    """筒瓦：自己算的屋瓦，一張圖 6 列 × 4 排，顏色留中性灰，每個屋頂再用頂點色上色。"""
    r = np.random.default_rng(12); C, R_ = 6, 4; v, u = np.mgrid[0:N, 0:N] / N; col, row = (u * C).astype(int), (v * R_).astype(int); a, b = u * C % 1 - .5, v * R_ % 1; tone = r.random((R_, C))[row, col]; lean = (r.random((R_, C))[row, col] - .5) * .10
    ridge = np.sqrt(np.clip(1 - (a / .30) ** 2, 0, None)); pan = .30 * (2 * np.abs(a)) ** 2; h = np.maximum(ridge * .95, pan) + b * .42 + lean * a; lip = np.exp(-((1 - b) / .035) ** 2) * .10; h = (h + lip).astype(np.float32); h3 = np.tile(h, (3, 3)); S = lambda q, k: cv2.GaussianBlur(np.tile(q.astype(np.float32), (3, 3)), (0, 0), k)[N:2 * N, N:2 * N]
    h = S(h, 1.6); big = S(h, 26); ao = np.clip(1 - np.clip(big - h, 0, None) * 1.5, .25, 1); g = S(r.random((N, N)), 1.2); g = (g - g.mean()) / g.std(); m = S(r.random((N, N)), 30); m = (m - m.mean()) / m.std(); alb = .30 * (.80 + .36 * tone + .05 * g + .09 * m) * (.35 + .65 * ao); alb = np.dstack([alb * 1.02, alb, alb * .97])
    K = N / 46; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * K; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * K; z = 1 / np.sqrt(1 + gx * gx + gy * gy); rough = np.clip(.40 + .05 * g + .09 * m + .22 * (1 - ao), .2, .95); n01 = (h - h.min()) / (h.max() - h.min())
    M4.wr(out, np.dstack([M4.srgb(np.clip(alb, 0, 1)), n01]), 90); M4.wr(out + '_n', np.dstack([-gx * z * .5 + .5, gy * z * .5 + .5, rough, ao]), 91)


J = dict(
    l6_sign=lambda n: sign(),
    l6_rock=lambda n: cliff(n),
    l6_cliff=lambda n: crag(n),
    l6_tile=lambda n: tile(n),
    l6_cream=lambda n: M4.make(n, 'clay_plaster', sat=.5, mean=.42, tint=(1.10, 1, .78), flat=.3, con=1.1),
    l6_red=lambda n: M4.make(n, 'clay_plaster', sat=.5, mean=.115, tint=(2.9, .50, .28), flat=.3, con=1.2),
    l6_plank=lambda n: M4.make(n, 'dark_wooden_planks', sat=.60, mean=.120, tint=(1.14, 1, .84), flat=.4),
    l6_door=lambda n: M4.make(n, 'dark_wooden_planks', sat=.10, mean=.230, tint=(1, 1, 1), flat=.35, con=1.0),
    l6_clay=lambda n: M4.make(n, 'clay_plaster', sat=.35, mean=.230, tint=(1.0, 1, .97), flat=.35),
    l6_stone=lambda n: M4.make(n, 'japanese_stone_wall', sat=.35, mean=.190, tint=(1.10, 1, .86), flat=.35, con=1.1),
    floor_l6_tatami=lambda n: M4.make(n, 'tatami_mat', sat=.45, mean=.190, tint=(1.0, 1, .92), flat=.3),
    floor_l6_sand=lambda n: sand(n),
    floor_l6_board=lambda n: M4.make(n, 'dark_wooden_planks', sat=.50, mean=.110, tint=(1.10, 1, .88)))
if __name__ == '__main__':
    for k in sys.argv[1:] or J: J[k](k)
