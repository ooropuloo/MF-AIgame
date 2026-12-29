# -*- coding: utf-8 -*-
"""第五關「不夜城」的貼圖。
  floor_l5_asph／floor_l5_pave／l5_tile／l5_shut  掃描材質（Poly Haven，CC0），格式同 make_tex_l4.py
  l5_sign   招牌圖集：直式霓虹、橫式燈箱、四面看板、亮著的窗。看板畫面是 AI 生的（assets_src/l5/ads.png），店名是自己取的
  l5_sky    遠方高樓全景：R＝暖色窗、G＝冷色燈、B＝樓的剪影（越近越濃）
用法：python make_tex_l5.py [名稱…]"""
import os, sys, math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
import make_tex_l4 as M4
R = M4.R; O = M4.O
FONT = R + '/assets_src/fonts/NotoSansTC.ttf'
CELL = 128   # 圖集以 16×16 格計算，l5.py 用同一張表


def font(px, w=700):
    f = ImageFont.truetype(FONT, px)
    try: f.set_variation_by_axes([w])
    except OSError: pass
    return f


# 名稱: (欄, 列, 寬, 高)（格）
ATLAS = dict(
    v_lend=(0, 0, 2, 6), v_inn=(2, 0, 2, 6), v_drug=(4, 0, 2, 6), v_pawn=(6, 0, 2, 6),
    h_lend=(8, 0, 8, 2), h_noodle=(8, 2, 4, 1), h_repair=(12, 2, 4, 1), h_24=(8, 3, 4, 1), h_no=(12, 3, 4, 1), h_exit=(8, 4, 4, 2), h_feed=(12, 4, 4, 2),
    ad_eye=(0, 6, 8, 4), ad_face=(8, 6, 4, 4), ad_mast=(12, 6, 4, 4), ad_chair=(0, 10, 4, 4),
    w0=(4, 10, 2, 2), w1=(6, 10, 2, 2), w2=(8, 10, 2, 2), w3=(10, 10, 2, 2), w4=(4, 12, 2, 2), w5=(6, 12, 2, 2), vend=(12, 10, 2, 4), notice=(14, 10, 2, 2), tag=(14, 12, 2, 1),
    blank=(0, 15, 1, 1))
MAG, CY, AMB, GRN = (255, 40, 150), (60, 225, 245), (255, 176, 84), (120, 255, 170)


def neon(w, h, text, col, vertical, size, frame=True, k=1.0):
    """霓虹管字：管芯偏白、外圈是色光，底板是髒的深色鐵板。"""
    s = 2; im = Image.new('L', (w * s, h * s)); d = ImageDraw.Draw(im); f = font(size * s, 520)
    if vertical:
        step = h * s / (len(text) + .35)
        for i, c in enumerate(text): d.text((w * s / 2, step * (i + .68)), c, 255, f, 'mm')
    else: d.text((w * s / 2, h * s / 2 - 2 * s), text, 255, f, 'mm')
    if frame: m = 9 * s; d.rounded_rectangle((m, m, w * s - m, h * s - m), 12 * s, outline=255, width=4 * s)
    a = np.asarray(im, np.float32) / 255; g = lambda q: cv2.GaussianBlur(a, (0, 0), q * s); core = g(.7); halo = g(5) * .55 + g(16) * .55
    c = np.array(col, np.float32) / 255; rng = np.random.default_rng(len(text) * 7 + w); gr = cv2.GaussianBlur(rng.random((h * s, w * s), np.float32), (0, 0), 9 * s); gr = (gr - gr.min()) / (gr.max() - gr.min())
    out = (.012 + .02 * gr)[..., None] * np.array([.8, .9, 1.]) + halo[..., None] * c * .55 * k + core[..., None] * (c * .55 + .45) * k
    return cv2.resize(np.clip(out, 0, 1), (w, h), interpolation=cv2.INTER_AREA)


def box(w, h, text, col, size, bg=.55):
    """燈箱：整面發光、中間亮四周暗，字是暗的。"""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, v = x / w * 2 - 1, y / h * 2 - 1; L = (1 - .45 * u ** 4) * (1 - .55 * v ** 2) * bg
    im = Image.new('L', (w, h)); ImageDraw.Draw(im).text((w / 2, h / 2 - 2), text, 255, font(size, 800), 'mm'); a = cv2.GaussianBlur(np.asarray(im, np.float32) / 255, (0, 0), .8)
    return (L[..., None] * np.array(col, np.float32) / 255) * (1 - .93 * a[..., None])


def window(k, w, h):
    """亮著的窗：窗簾、人走了的房間。偶爾只有一條光。"""
    r = np.random.default_rng(40 + k); y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, v = x / w, y / h; c = np.array([(1, .62, .28), (1, .70, .38), (.55, .80, .85), (1, .55, .22), (.9, .62, .35), (.45, .75, .62)][k])
    L = .30 + .5 * np.exp(-((u - r.uniform(.3, .7)) ** 2 + (v - .15) ** 2) / .12); fold = .75 + .25 * np.sin(u * 60 + 3 * np.sin(u * 9 + k)); half = r.uniform(.3, .75)
    if k in (0, 3, 4): L = np.where((u < half * .5) | (u > 1 - half * .5), L * fold * .55, L)
    if k in (1, 5): L = np.where(v < half, L * (.5 + .3 * (np.sin(v * 170) > 0)), L)
    if k == 2: L *= .5; L += .5 * np.exp(-((u - .5) / .3) ** 6 - ((v - .7) / .14) ** 6)
    L[int(h * .82):] *= .45
    for a in (0, .5, 1): L = np.where(np.abs(u - a) < .022, .01, L)
    for a in (0, .33, 1): L = np.where(np.abs(v - a) < .02, .01, L)
    return L[..., None] * c


def sign():
    A = np.zeros((2048, 2048, 3), np.float32)
    def put(n, a): x, y, w, h = (q * CELL for q in ATLAS[n]); A[y:y + h, x:x + w] = a if a.shape[:2] == (h, w) else cv2.resize(a.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA)
    for n, t, c in (('v_lend', '借物行', MAG), ('v_inn', '清晨旅社', CY), ('v_drug', '無眠藥局', MAG), ('v_pawn', '記憶典當', CY)): put(n, neon(256, 768, t, c, True, 168 if len(t) == 3 else 138))
    put('h_lend', neon(1024, 256, '借物行', MAG, False, 170)); put('h_noodle', box(512, 128, '深夜麵', AMB, 84)); put('h_repair', box(512, 128, '義眼維修', CY, 84, .4)); put('h_24', neon(512, 128, '不打烊', CY, False, 80, False)); put('h_no', box(512, 128, '禁止停留', (255, 70, 60), 84, .4))
    put('h_exit', box(512, 256, '屋頂　往上', GRN, 78, .4)); put('h_feed', box(512, 256, '饋線　高壓', (255, 150, 40), 78, .4))
    ad = cv2.imread(R + '/assets_src/l5/ads.png')[..., ::-1].astype(np.float32) / 255; H, W = ad.shape[:2]; q = lambda i, j: ad[j * H // 2 + 6:(j + 1) * H // 2 - 6, i * W // 2 + 6:(i + 1) * W // 2 - 6]
    e = q(0, 0); h = e.shape[1] // 2; o = (e.shape[0] - h) // 2; put('ad_eye', e[o:o + h]); put('ad_face', q(1, 0)); put('ad_mast', q(0, 1)); put('ad_chair', q(1, 1))
    for k in range(6): put(f'w{k}', window(k, 256, 256))
    v = np.zeros((512, 256, 3), np.float32); v[:] = (.02, .05, .06); r = random.Random(4)
    for j in range(5):
        v[30 + j * 72:92 + j * 72, 18:190] = (.10, .22, .24)
        for i in range(6): c = np.array(r.choice([(.9, .2, .35), (.2, .7, .8), (.85, .75, .5), (.3, .8, .4)])) * r.uniform(.25, .7); x = 24 + i * 28; v[42 + j * 72:88 + j * 72, x:x + 20] = c; v[38 + j * 72:43 + j * 72, x + 5:x + 15] = c * .7
    v[60:130, 204:240] = (.05, .5, .3); v[420:470, 40:170] = (.01, .01, .01); put('vend', cv2.GaussianBlur(v, (0, 0), 1.1))
    im = Image.new('RGB', (256, 256), (168, 160, 140)); d = ImageDraw.Draw(im); d.text((128, 40), '公　告', (30, 28, 26), font(40, 800), 'mm')
    for i, t in enumerate(('全區義眼由燈塔', '統一指揮。', '請勿直視。', '請勿熄燈。')): d.text((26, 88 + i * 38), t, (45, 42, 38), font(29, 600), 'lm')
    put('notice', np.asarray(im, np.float32) / 255 * .35)
    im = Image.new('RGB', (256, 128), (190, 178, 140)); d = ImageDraw.Draw(im); d.text((128, 42), '可借出', (150, 25, 25), font(56, 900), 'mm'); d.text((128, 96), '清晨前歸還', (50, 45, 40), font(32, 600), 'mm'); put('tag', np.asarray(im, np.float32) / 255 * .4)
    a = np.clip(A * 255 + .5, 0, 255).astype(np.uint8)[..., ::-1]; cv2.imwrite(O + 'l5_sign.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 90]); print('l5_sign', os.path.getsize(O + 'l5_sign.webp') // 1024, 'KB')


def sky():
    """由遠到近三層高樓。只有少數窗亮著，樓頂偶爾一條冷色燈。"""
    W, H = 4096, 512; r = random.Random(11); A = np.zeros((H, W, 3), np.float32); EL0, EL1 = -10, 38; row = lambda el: int((EL1 - el) / (EL1 - EL0) * H)
    for lay, (n, lo, hi, w0, w1, mask, lit, px) in enumerate(((95, 6, 24, 26, 70, .34, .10, 2), (62, 4, 19, 40, 110, .62, .13, 3), (40, 1, 11, 70, 190, 1., .10, 4))):
        for i in range(n):
            w = r.randint(w0, w1); x = int(W * (i + r.random()) / n); h = lo + (hi - lo) * r.random() ** 1.7; y = row(h); xs = np.arange(x, x + w) % W; A[y:, xs] = (0, 0, mask)
            if r.random() < .4: k = max(3, w // 4); A[max(0, y - r.randint(4, 18)):y, np.arange(x + w // 2 - k, x + w // 2 + k) % W] = (0, 0, mask)
            sx, sy = px * 2 + 1, px * 3; dens = lit * r.choice((.3, .6, 1, 1.8)); amp = (.35, .6, .8)[lay]
            for yy in range(y + sy, row(-6), sy):
                band = r.random() < .05
                for xx in range(x + px, x + w - px, sx):
                    if r.random() < (dens * 3 if band else dens): c = amp * r.uniform(.25, 1); A[yy:yy + px, np.arange(xx, xx + px) % W, 0 if r.random() < .8 else 1] = c
            if r.random() < .16 and lay < 2: A[y:y + 2, xs, 1] = amp * .9
            if r.random() < .10 and lay < 2: A[y + 6:y + int((row(-2) - y) * r.uniform(.3, .7)), np.arange(x, x + 2) % W, 1] = amp * .8
    A[..., :2] = cv2.GaussianBlur(A[..., :2], (0, 0), .6) + cv2.GaussianBlur(A[..., :2], (0, 0), 5) * .35
    a = np.clip(A * 255 + .5, 0, 255).astype(np.uint8)[..., ::-1]; cv2.imwrite(O + 'l5_sky.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 101]); print('l5_sky', os.path.getsize(O + 'l5_sky.webp') // 1024, 'KB')


J = dict(floor_l5_asph=lambda n: M4.make(n, 'asphalt_02', sat=.25, mean=.060, tint=(.96, 1, 1.05), con=1.1), floor_l5_pave=lambda n: M4.make(n, 'concrete_pavement', sat=.25, mean=.115, tint=(.98, 1, 1.03)),
         l5_tile=lambda n: M4.make(n, 'rectangular_facade_tiles', sat=.30, mean=.135, tint=(.98, 1, 1.02), flat=.35), l5_shut=lambda n: M4.make(n, 'painted_metal_shutter', sat=.35, mean=.115, tint=(.95, 1, 1.03), flat=.35), l5_sign=lambda n: sign(), l5_sky=lambda n: sky())
if __name__ == '__main__':
    for k in sys.argv[1:] or J: J[k](k)
