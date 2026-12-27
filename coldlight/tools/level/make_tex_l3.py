# -*- coding: utf-8 -*-
"""第三關的搪瓷標示牌：一張 1024 圖集（顏色）＋一張法線／粗糙度。用法：python tools/level/make_tex_l3.py
文字用專案裡的思源黑體畫；掉漆、鏽、水痕都是雜訊算出來的，沒有外部素材。每塊牌子的位置寫在 l3_sign.json，l3.py 會讀。"""
import os, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); S = 1024; K = 2; rng = np.random.default_rng(7)
CREAM, INK, RED, YEL, BLUE = (206, 200, 180), (26, 28, 32), (124, 22, 16), (196, 146, 26), (30, 52, 78)
im = Image.new('RGB', (S * K, S * K), (120, 116, 104)); d = ImageDraw.Draw(im); BOX = {}
def font(px, w=900): f = ImageFont.truetype(R + '/assets_src/fonts/NotoSansTC.ttf', int(px * K)); f.set_variation_by_axes([w]); return f
def text(cx, cy, s, px, col, w=900, sp=0):
    f = font(px, w); ws = [d.textlength(c, font=f) for c in s]; x = cx * K - (sum(ws) + sp * K * (len(s) - 1)) / 2
    for c, a in zip(s, ws): d.text((x, cy * K), c, font=f, fill=col, anchor='lm'); x += a + sp * K
def plate(key, x, y, w, h, bg, line=None, inset=7, rad=10, hold=None):
    BOX[key] = [x, y, w, h]; d.rectangle([x * K, y * K, (x + w) * K, (y + h) * K], fill=tuple(int(c * .8) for c in bg)); d.rounded_rectangle([(x + 2) * K, (y + 2) * K, (x + w - 2) * K, (y + h - 2) * K], rad * K, fill=bg)
    if line: d.rounded_rectangle([(x + inset) * K, (y + inset) * K, (x + w - inset) * K, (y + h - inset) * K], (rad - 3) * K, outline=line, width=4 * K)
def arrow(x, y, a, L, col, w=11):
    c, s = np.cos(a), np.sin(a); P = lambda u, v: ((x + u * c - v * s) * K, (y + u * s + v * c) * K); d.polygon([P(-L, -w / 2), (P(L * .2, -w / 2)), P(L * .2, w / 2), P(-L, w / 2)], fill=col); d.polygon([P(L * .1, -w * 1.7), P(L, 0), P(L * .1, w * 1.7)], fill=col)

for k, s, x, y in (('boiler', '鍋爐房', 0, 0), ('morgue', '太平間', 512, 0), ('store', '儲藏室', 0, 171)): plate(k, x, y, 512, 171, CREAM, BLUE); text(x + 256, y + 84, s, 104, INK, sp=26)
plate('blast', 512, 171, 512, 171, RED, CREAM); text(768, 226, '防爆門', 74, CREAM, sp=18); text(768, 294, '通電後才能開啟', 34, CREAM, 700, 6)
plate('keepout', 0, 342, 256, 256, RED, CREAM); text(128, 432, '閒人', 84, CREAM, sp=10); text(128, 522, '勿進', 84, CREAM, sp=10)
plate('volt', 256, 342, 256, 256, YEL); d.polygon([(384 * K, 362 * K), (486 * K, 538 * K), (282 * K, 538 * K)], fill=INK); d.polygon([(384 * K, 386 * K), (464 * K, 526 * K), (304 * K, 526 * K)], fill=YEL); d.polygon([(p[0] * K, p[1] * K) for p in ((394, 410), (364, 466), (384, 466), (372, 514), (408, 452), (388, 452), (402, 410))], fill=INK); text(384, 562, '高壓危險', 36, INK, sp=6)
plate('nofire', 512, 342, 256, 256, CREAM); d.ellipse([570 * K, 356 * K, 710 * K, 496 * K], outline=RED, width=15 * K); d.polygon([(p[0] * K, p[1] * K) for p in ((640, 384), (664, 424), (662, 458), (640, 474), (618, 458), (612, 430), (628, 420))], fill=INK); d.line([(592 * K, 378 * K), (688 * K, 474 * K)], fill=RED, width=14 * K); text(640, 548, '嚴禁煙火', 48, RED, sp=5)
plate('gen', 768, 342, 256, 256, CREAM, INK, 6); text(896, 376, '發電機操作', 34, RED, sp=3)
for i, s in enumerate(('一　開油閥', '二　壓把手三秒', '三　合閘供電', '供電前先清空', '充電架')): text(896 if i < 3 else 896, 420 + i * 33 + (8 if i > 2 else 0), s, 25, INK if i < 3 else RED, 700, 1)
plate('slogan', 0, 598, 1024, 140, RED); text(512, 664, '爐火不熄　交班不離', 88, CREAM, sp=14)
plate('down', 0, 738, 640, 128, CREAM, BLUE); arrow(66, 802, np.pi / 2, 34, RED, 15); text(250, 800, '鍋爐層', 68, INK, sp=8); text(492, 802, '非值班人員勿入', 27, RED, 700, 1)
plate('way', 640, 738, 384, 128, CREAM, BLUE); text(772, 780, '儲藏室', 40, INK, 700, 5); text(772, 828, '太平間', 40, INK, 700, 5); arrow(944, 802, 0, 40, RED, 16)
for i, s in enumerate('一二三四五六'): plate(f'n{i + 1}', i * 160, 866, 160, 96, CREAM, INK, 5, 7); text(i * 160 + 80, 912, s + '號', 54, INK if i else RED, sp=4)
plate('tag', 960, 866, 64, 96, (186, 160, 96), None, 4, 3); text(992, 890, '借', 25, INK, 700); text(992, 915, '出', 25, INK, 700); text(992, 940, '中', 25, INK, 700)
plate('exit', 0, 962, 256, 62, (24, 74, 52)); text(96, 992, '出口', 40, CREAM, sp=8); arrow(204, 993, 0, 28, CREAM, 11)
plate('cold', 512, 962, 384, 62, CREAM, BLUE, 4, 6); text(704, 992, '冷藏室　隨手關門', 34, INK, 700, 2)
plate('maker', 896, 962, 128, 62, (152, 122, 66), INK, 4, 5); text(960, 983, '第七機械廠', 19, INK, sp=1); text(960, 1005, '蒸發量四噸', 15, INK, 700, 1)
plate('noenter', 256, 962, 256, 62, YEL); text(384, 992, '充電中勿觸碰', 32, INK, sp=2)

def noise(n, lo=0., hi=1.):
    a = Image.fromarray((rng.random((n, n)) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC); a = np.asarray(a, np.float32) / 255; a = (a - a.min()) / (a.max() - a.min()); return lo + (hi - lo) * a
C = np.asarray(im.resize((S, S), Image.LANCZOS), np.float32) / 255; f1 = .5 * noise(14) + .3 * noise(40) + .2 * noise(130); f2 = .45 * noise(60) + .35 * noise(190) + .2 * noise(420); f3 = .6 * noise(9) + .4 * noise(30)
edge = np.full((S, S), 1., np.float32); yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); hole = np.zeros((S, S), np.float32); streak = np.zeros((S, S), np.float32); st = Image.fromarray((rng.random((1, 256)) * 255).astype(np.uint8)).resize((S, 1), Image.BICUBIC); st = np.asarray(st, np.float32)[0] / 255
for k, (x, y, w, h) in BOX.items():
    q = np.s_[y:y + h, x:x + w]; X, Y = xx[q] - x, yy[q] - y; e = np.minimum(np.minimum(X, w - 1 - X), np.minimum(Y, h - 1 - Y)) / (min(w, h) * .5); edge[q] = np.clip(e, 0, 1)
    m = min(14, h * .16); r0 = max(2.4, min(w, h) * .022); hh = np.zeros_like(X); sk = np.zeros_like(X)
    for a, b in ((m, m), (w - m, m), (m, h - m), (w - m, h - m)):
        dd = np.hypot(X - a, Y - b); hh = np.maximum(hh, np.clip(1.6 - dd / r0, 0, 1)); sk = np.maximum(sk, np.exp(-((X - a) / (r0 * 1.5)) ** 2) * np.clip(1 - (Y - b) / (h * .75), 0, 1) * (Y > b)); hh = np.maximum(hh, .55 * np.clip(1.4 - dd / (r0 * 2.6), 0, 1) * (f2[q] > .42))
    hole[q] = hh; streak[q] = sk
chip = np.clip(((1 - edge) ** 3.2 * .50 + f1 * .62 + f2 * .30 - .86) * 9, 0, 1); chip = np.maximum(chip, np.clip(hole * 1.3, 0, 1)); halo = np.asarray(Image.fromarray((chip * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), np.float32) / 255
rust = np.stack([.20 + .16 * f2, .085 + .075 * f2, .045 + .03 * f2], -1) * (.75 + .5 * f3[..., None]); drip = np.clip(st[None] * 1.5 - .75, 0, 1) * np.clip(.35 + .65 * f3, 0, 1)
grime = np.clip(.10 + .42 * (1 - edge) ** 2 + .34 * (f3 - .35) + .35 * drip + .55 * streak, 0, .85)[..., None]; C = C * (1 - .55 * grime) + np.array([.16, .115, .07]) * .55 * grime * .8; C = C * (1 - np.clip(halo * .9, 0, .75)[..., None]) + np.array([.30, .15, .075]) * np.clip(halo * .9, 0, .75)[..., None]; C = C * (1 - chip[..., None]) + rust * chip[..., None]; C *= (.90 + .16 * f2)[..., None]
H = (1 - chip) * 1.0 + f2 * .10 + chip * f2 * .35; gx = np.roll(H, -1, 1) - np.roll(H, 1, 1); gy = np.roll(H, -1, 0) - np.roll(H, 1, 0); N = np.stack([np.clip(.5 - gx * .55, 0, 1), np.clip(.5 + gy * .55, 0, 1), np.clip(.34 + .22 * f3 + .5 * chip + .25 * grime[..., 0], 0, 1)], -1)
Image.fromarray((np.clip(C, 0, 1) * 255).astype(np.uint8)).save(R + '/public/assets/tex/l3_sign.webp', quality=90, method=6); Image.fromarray((N * 255).astype(np.uint8)).save(R + '/public/assets/tex/l3_sign_n.webp', quality=88, method=6); json.dump(BOX, open(R + '/tools/level/l3_sign.json', 'w'), separators=(',', ':'))
print('ok', len(BOX), [os.path.getsize(R + f'/public/assets/tex/l3_sign{x}.webp') // 1024 for x in ('', '_n')], 'KB')
