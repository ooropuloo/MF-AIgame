# -*- coding: utf-8 -*-
"""第二關專用圖集（全部自己畫，不用外部素材）：掛鐘、黑板、卷宗書背、指示牌、樓層圖、海報、肖像、地毯、窗簾。
輸出 public/assets/tex/props/deco2_c.webp（顏色）、deco2_n.webp（法線 RG、粗糙 B、金屬 A）、bake/l2/deco2.json（分區與平均色）、bake/l2/title.ttf（立體字用的粗體子集）。
系統 python 執行：python tools/level/l2_deco.py"""
import os, json, math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); FONT = R + '/assets_src/fonts/NotoSansTC.ttf'
S = 2; N = 1024; r = random.Random(22); rng = np.random.default_rng(22)
im = Image.new('RGB', (N * S, N * S), (40, 40, 38)); rough = Image.new('L', (N * S, N * S), 190); hgt = np.zeros((N * S, N * S), np.float32)
AREA = dict(board=(0, 0, 512, 256), files=(512, 0, 512, 192), hazard=(512, 192, 256, 32), swatch=(768, 192, 256, 32), clock=(0, 256, 256, 256), carpet=(256, 256, 256, 256), notice=(768, 256, 256, 256), curtain=(0, 512, 128, 256), music=(128, 512, 128, 180),
            port0=(256, 512, 128, 160), port1=(384, 512, 128, 160), port2=(256, 672, 128, 160), port3=(384, 672, 128, 160), poster=(512, 640, 256, 384), plan=(768, 512, 256, 192), quiet=(768, 704, 256, 320), label=(0, 768, 256, 64), book=(0, 832, 256, 192), spare=(256, 832, 256, 192))
SIGN = ['掛號處', '藥　局', '檔案室', '音樂室', '貨　梯', '正　門']
for i, _ in enumerate(SIGN): AREA[f'sign{i}'] = (512, 256 + i * 64, 256, 64)
def font(px, w=700): f = ImageFont.truetype(FONT, int(px * S)); f.set_variation_by_axes([w]); return f
def fbm(w, h, o=5, base=4):
    a = np.zeros((h, w), np.float32); k = 1.
    for i in range(o): n = base * 2 ** i; q = rng.random((max(2, n * h // max(w, h)) + 1, max(2, n * w // max(w, h)) + 1)).astype(np.float32); a += cv2.resize(q, (w, h), interpolation=cv2.INTER_CUBIC) * k; k *= .55
    a -= a.min(); return a / a.max()
class Sheet:
    """在分區自己的座標上畫；結束時貼回圖集。"""
    def __init__(s, name, bg, rg=200): s.x, s.y, s.w, s.h = AREA[name]; s.im = Image.new('RGB', (s.w * S, s.h * S), bg); s.d = ImageDraw.Draw(s.im); s.rg = rg; s.name = name
    def rect(s, x0, y0, x1, y1, c, ol=None, w=1): s.d.rectangle((x0 * S, y0 * S, x1 * S - 1, y1 * S - 1), fill=c, outline=ol, width=int(w * S))
    def line(s, p, c, w=1): s.d.line([(x * S, y * S) for x, y in p], fill=c, width=max(1, int(w * S)), joint='curve')
    def ell(s, x, y, a, b, c=None, ol=None, w=1): s.d.ellipse(((x - a) * S, (y - b) * S, (x + a) * S, (y + b) * S), fill=c, outline=ol, width=int(w * S))
    def text(s, x, y, t, px, c, w=700, an='mm', sp=0):
        f = font(px, w)
        if not sp: s.d.text((x * S, y * S), t, font=f, fill=c, anchor=an); return
        L = sum(f.getlength(k) for k in t) + sp * S * (len(t) - 1); u = x * S - (L / 2 if an[0] == 'm' else 0)
        for k in t: s.d.text((u, y * S), k, font=f, fill=c, anchor='l' + an[1]); u += f.getlength(k) + sp * S
    def poly(s, p, c): s.d.polygon([(x * S, y * S) for x, y in p], fill=c)
    def blur(s, k): s.im = s.im.filter(ImageFilter.GaussianBlur(k * S)); s.d = ImageDraw.Draw(s.im)
    def age(s, dirt=.5, stain=.35, edge=.4, tone=(1.0, .93, .78), scr=0):
        """做舊：大小兩層髒污、水漬圈、四邊變暗、刮痕。"""
        a = np.asarray(s.im).astype(np.float32) / 255; h, w = a.shape[:2]; n = fbm(w, h, 6, 3); m = fbm(w, h, 5, 14); a *= (1 - dirt * .55 * np.clip(n * 1.6 - .55, 0, 1))[..., None] * (1 - dirt * .25 * m)[..., None]
        q = np.clip((fbm(w, h, 4, 2) - .55) * 5, 0, 1)[..., None] * stain; a = a * (1 - q) + a * np.array(tone, np.float32) * .72 * q
        yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy)) / (12. * S); a *= (1 - edge * np.exp(-e * 1.6) * (.4 + n))[..., None]
        s.im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); s.d = ImageDraw.Draw(s.im)
        for _ in range(scr): x, y, t, L = r.uniform(0, s.w), r.uniform(0, s.h), r.uniform(0, 6.3), r.uniform(8, 60); s.line([(x, y), (x + math.cos(t) * L, y + math.sin(t) * L)], tuple(int(v) for v in np.array(s.im.getpixel((int(min(x, s.w - 1) * S), int(min(y, s.h - 1) * S)))) * r.uniform(.5, 1.5) // 1 % 256), .5)
    def done(s, bump=.6):
        im.paste(s.im, (s.x * S, s.y * S)); g = np.asarray(s.im.convert('L')).astype(np.float32) / 255; hgt[s.y * S:(s.y + s.h) * S, s.x * S:(s.x + s.w) * S] = g * bump; v = np.clip(s.rg + (fbm(s.w * S, s.h * S, 4, 5) - .5) * 70, 30, 250).astype(np.uint8); rough.paste(Image.fromarray(v), (s.x * S, s.y * S))

# 黑板：曲目、五線譜、六個座位
q = Sheet('board', (26, 34, 30), 215); a = np.asarray(q.im).astype(np.float32); a += (fbm(q.w * S, q.h * S, 6, 2)[..., None] - .35) * 46; q.im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); q.d = ImageDraw.Draw(q.im); C = (196, 196, 184); C2 = (150, 152, 140)
q.text(112, 40, '今天的曲子', 30, C, 500); q.line([(30, 64), (196, 61)], C2, 1.4)
for k in range(2):
    y0 = 92 + k * 66
    for i in range(5): q.line([(26, y0 + i * 7 + r.uniform(-.6, .6)), (330, y0 + i * 7 + r.uniform(-1, 1))], C2, 1)
    for i in range(13):
        x = 50 + i * 21 + r.uniform(-3, 3); y = y0 + 28 - 3.5 * [2, 4, 6, 7, 6, 4, 2, 3, 5, 6, 5, 3, 1][(i + k * 5) % 13]; q.ell(x, y, 4.2, 3.1, C); q.line([(x + 4, y), (x + 4, y - 21)], C, 1.3)
        if i % 4 == 3: q.line([(x + 13, y0), (x + 13, y0 + 28)], C2, 1)
for i, t in enumerate('一二三四五六'):
    x, y = 384 + (i % 3) * 42, 72 + (i // 3) * 52; q.ell(x, y, 16, 16, None, C2, 1.4); q.text(x, y, t, 17, C, 400)
    if i == 0: q.line([(x - 18, y + 14), (x + 19, y - 15)], C, 2.2)
q.text(426, 168, '一號今天沒有來', 17, C, 400); q.text(100, 226, '正正正正正正正丁', 21, C2, 400); q.age(.35, .2, .3, scr=20); q.rect(0, 0, 512, 7, (74, 58, 42)); q.rect(0, 249, 512, 256, (84, 66, 48)); q.rect(0, 0, 7, 256, (70, 55, 40)); q.rect(505, 0, 512, 256, (66, 52, 38)); q.done(.3)

# 卷宗書背：一整排資料夾，寬窄高低不一
q = Sheet('files', (10, 9, 8), 205); x = 0; PAL = [(148, 122, 84), (170, 150, 112), (120, 100, 74), (86, 92, 78), (78, 88, 98), (112, 62, 50), (182, 170, 142), (98, 84, 66)]
while x < 512:
    w = r.choice((8, 10, 12, 14, 18, 24)) + r.uniform(-1, 1); top = r.uniform(4, 34) if r.random() < .85 else r.uniform(50, 80); c = np.array(r.choice(PAL)) * r.uniform(.95, 1.45); c = tuple(int(v) for v in c); lean = r.uniform(-1.5, 1.5)
    if r.random() < .05: x += r.uniform(6, 22); continue
    q.poly([(x, 192), (x + w, 192), (x + w + lean, top), (x + lean, top)], c); q.line([(x + w, 192), (x + w + lean, top)], tuple(v // 3 for v in c), 1.2); q.line([(x + .8, 192), (x + .8 + lean, top)], tuple(min(255, int(v * 1.25)) for v in c), .7)
    if w > 10 and r.random() < .75:
        ly = r.uniform(top + 16, 100); q.rect(x + 2.5, ly, x + w - 2, ly + r.uniform(22, 42), (190, 182, 158))
        for j in range(4): q.line([(x + 4, ly + 5 + j * 5), (x + w - 4, ly + 5 + j * 5)], (92, 84, 72), .8)
    if r.random() < .3: q.ell(x + w / 2, 168, min(3, w / 4), 3, (22, 20, 18))
    x += w
q.age(.35, .3, .1); q.done(.8)

q = Sheet('hazard', (150, 118, 34), 170)
for i in range(-2, 18): q.poly([(i * 32, 32), (i * 32 + 16, 32), (i * 32 + 32, 0), (i * 32 + 16, 0)], (26, 25, 23))
q.age(.8, .4, .2, scr=16); q.done(.3)
SW = [(70, 34, 12), (176, 172, 158), (40, 62, 44), (122, 94, 62), (16, 16, 16), (190, 178, 146), (86, 30, 24), (126, 100, 52)]; q = Sheet('swatch', (0, 0, 0), 90)
for i, c in enumerate(SW): q.rect(i * 32, 0, i * 32 + 32, 32, c)
q.done(0)

# 停在四點零七分的大鐘
q = Sheet('clock', (30, 28, 25), 130); q.ell(128, 128, 127, 127, (44, 40, 34)); q.ell(128, 128, 116, 116, (192, 186, 164)); q.ell(128, 128, 113, 113, None, (58, 52, 44), 1.6); q.ell(128, 128, 92, 92, None, (92, 84, 70), .8)
for i in range(60): a = i / 60 * 6.28318; k = 100 if i % 5 else 95; q.line([(128 + math.sin(a) * 108, 128 - math.cos(a) * 108), (128 + math.sin(a) * k, 128 - math.cos(a) * k)], (44, 38, 32), 1 if i % 5 else 2.6)
for i, t in enumerate(('十二', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一')): a = i / 12 * 6.28318; q.text(128 + math.sin(a) * 78, 128 - math.cos(a) * 78, t, 19 if len(t) == 1 else 16, (40, 34, 28), 600)
q.text(128, 172, '第七療養院', 9, (96, 86, 70), 500); q.age(.6, .5, .1, scr=8)
for a, L, w in ((math.radians(123.5), 52, 5), (math.radians(42), 84, 3.4)): q.line([(128 - math.sin(a) * 14, 128 + math.cos(a) * 14), (128 + math.sin(a) * L, 128 - math.cos(a) * L)], (22, 19, 16), w)
q.ell(128, 128, 5, 5, (30, 26, 22)); q.done(.3)

# 樓梯地毯：左右有邊飾，上下可以接
q = Sheet('carpet', (86, 26, 24), 245)
for s in (0, 1): X = lambda v: v if s == 0 else 256 - v; [q.rect(min(X(a), X(b)), 0, max(X(a), X(b)), 256, c) for a, b, c in ((0, 6, (36, 26, 22)), (14, 20, (132, 104, 58)), (22, 44, (58, 20, 20)), (46, 50, (132, 104, 58)))]
for j in range(8):
    y = j * 32 + 16
    for s in (0, 1): x = 33 if s == 0 else 223; q.poly([(x - 7, y), (x, y - 11), (x + 7, y), (x, y + 11)], (136, 108, 62)); q.ell(x, y, 2.4, 2.4, (70, 24, 22))
for j in range(4):
    for i in range(3): x, y = 82 + i * 46, j * 64 + (32 if i % 2 else 0) + 16; [q.poly([(x + math.cos(a) * 15, (y + math.sin(a) * 15) % 256), (x + math.cos(a + .5) * 6, y + math.sin(a + .5) * 6), (x, y), (x + math.cos(a - .5) * 6, y + math.sin(a - .5) * 6)], (112, 46, 38)) for a in (0, 1.57, 3.14, 4.71)]; q.ell(x, y, 4, 4, (140, 110, 64))
q.age(.75, .3, 0); q.done(.35)

# 公佈欄：作息表、探視時間、照片
q = Sheet('notice', (112, 82, 52), 235); a = np.asarray(q.im).astype(np.float32); a *= (.72 + .5 * fbm(q.w * S, q.h * S, 3, 90))[..., None]; q.im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); q.d = ImageDraw.Draw(q.im)
def note(x, y, w, h, c=(196, 188, 164)): q.rect(x + 2, y + 3, x + w + 2, y + h + 3, (54, 40, 26)); q.rect(x, y, x + w, y + h, c); q.ell(x + w / 2, y + 5, 2.4, 2.4, (120, 34, 28))
note(20, 22, 96, 128); q.text(68, 38, '作　息　表', 11, (50, 44, 38), 700)
for i, t in enumerate(('06:00　起床', '07:00　早餐', '09:00　日光浴', '11:30　午餐', '14:00　音樂', '17:00　晚餐', '20:00　熄燈')): q.text(32, 56 + i * 13, t, 8.6, (70, 62, 52), 400, 'lm')
q.line([(30, 134), (106, 133)], (150, 40, 30), 1.4); note(130, 18, 104, 66); q.text(182, 36, '探視時間', 12, (120, 34, 28), 700); q.text(182, 54, '每週日　十四時至十六時', 7.6, (70, 62, 52), 400); q.text(182, 69, '暫停開放', 11, (140, 34, 26), 700)
note(134, 100, 62, 78, (170, 164, 146)); q.rect(139, 112, 191, 160, (62, 60, 54)); [q.ell(148 + i * 9, 134 + (i % 2) * 3, 3.4, 4.4, (150, 142, 124)) for i in range(5)]; [q.rect(144 + i * 9, 139 + (i % 2) * 3, 152 + i * 9, 160, (96, 92, 82)) for i in range(5)]
note(30, 166, 84, 66, (186, 180, 160)); [q.line([(38, 182 + i * 8), (38 + r.uniform(40, 66), 182 + i * 8)], (96, 88, 76), 1) for i in range(6)]; note(204, 112, 36, 48, (150, 156, 150)); note(150, 192, 82, 44); q.text(191, 214, '日光大廳　上午開放', 7.4, (70, 62, 52), 500)
q.age(.45, .35, .3); [q.rect(*k, (66, 50, 36)) for k in ((0, 0, 256, 9), (0, 247, 256, 256), (0, 0, 9, 256), (247, 0, 256, 256))]; q.done(.8)

# 窗簾：直向褶子
q = Sheet('curtain', (72, 78, 62), 250); h, w = q.h * S, q.w * S; x = np.arange(w) / w; f = .55 + .45 * np.sin(x * 6.28 * 5 + .9 * np.sin(x * 6.28 * 2)); a = np.array([84, 90, 72], np.float32)[None, None] * (.35 + .85 * f)[None, :, None] * (.7 + .5 * fbm(w, h, 5, 6))[..., None]; q.im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); q.d = ImageDraw.Draw(q.im); q.age(.7, .5, .1); q.done(1.2)
# 樂譜
q = Sheet('music', (204, 196, 172), 215); q.text(64, 14, '月　光', 12, (50, 44, 38), 700)
for k in range(6):
    y0 = 30 + k * 24; [q.line([(8, y0 + i * 3), (120, y0 + i * 3)], (110, 102, 88), .5) for i in range(5)]
    for i in range(12): x, y = 14 + i * 8.8, y0 + 12 - 1.5 * r.randrange(9); q.ell(x, y, 1.9, 1.4, (40, 36, 30)); q.line([(x + 1.7, y), (x + 1.7, y - 9)], (40, 36, 30), .7)
q.age(.4, .5, .4); q.done(.2)

# 歷任院長：第一張正常，後面的臉被刮掉
for k in range(4):
    q = Sheet(f'port{k}', (38, 34, 28), 120); q.ell(64, 74, 46, 56, (66, 58, 46)); q.blur(12); q.poly([(14, 160), (20, 122), (46, 106), (82, 106), (108, 122), (114, 160)], ((44, 42, 40), (150, 146, 134), (40, 44, 48), (128, 124, 114))[k]); q.poly([(50, 108), (64, 136), (78, 108)], (176, 170, 154)); q.poly([(60, 112), (68, 112), (66, 140), (62, 140)], (46, 26, 24)); q.rect(55, 88, 73, 112, (150, 118, 92)); q.ell(64, 72, 19, 25, (172, 138, 108)); q.poly([(44, 66), (46, 46), (64, 40), (82, 46), (84, 66), (78, 56), (50, 56)], ((52, 46, 40), (120, 114, 104), (30, 26, 22), (90, 84, 76))[k]); q.blur(1.6)
    for s in (-1, 1): q.ell(64 + s * 8, 70, 2.6, 1.6, (40, 32, 26))
    q.line([(57, 84), (71, 84)], (110, 70, 58), 1.6); q.blur(.8)
    if not k: q.ell(64, 74, 27, 32, (74, 48, 28)); q.ell(65, 74, 23, 28, (26, 19, 15)); q.ell(63, 76, 17, 21, (12, 10, 9)); q.blur(.9)
    if k: [q.line([(64 + r.uniform(-24, 24), 70 + r.uniform(-22, 22)), (64 + r.uniform(-24, 24), 70 + r.uniform(-22, 22))], (186, 178, 158), r.uniform(.6, 1.9)) for _ in range(34 + k * 12)]
    q.age(.6, .4, .5); [q.rect(*e, c) for e, c in (((0, 0, 128, 10), (92, 72, 42)), ((0, 150, 128, 160), (70, 54, 32)), ((0, 0, 10, 160), (84, 66, 38)), ((118, 0, 128, 160), (74, 58, 34)))]; q.rect(10, 10, 118, 150, None, (36, 28, 18), 1.4); q.done(.6)

# 復古海報：日光所及，皆可痊癒
q = Sheet('poster', (196, 178, 136), 210); cx, cy = 128, 170
for i in range(28): a, b = i / 28 * 6.28318, (i + .5) / 28 * 6.28318; q.poly([(cx, cy), (cx + math.cos(a) * 420, cy + math.sin(a) * 420), (cx + math.cos(b) * 420, cy + math.sin(b) * 420)], (182, 142, 78))
q.ell(cx, cy, 58, 58, (176, 74, 40)); q.ell(cx, cy, 49, 49, (206, 168, 96)); q.poly([(0, 262), (256, 238), (256, 384), (0, 384)], (52, 74, 78)); q.rect(48, 196, 208, 262, (62, 86, 88)); q.poly([(108, 196), (128, 176), (148, 196)], (62, 86, 88)); [q.rect(58 + i * 20, 210, 67 + i * 20, 226, (206, 168, 96)) for i in range(8)]; [q.rect(58 + i * 20, 236, 67 + i * 20, 252, (206, 168, 96)) for i in range(8)]
q.rect(0, 0, 256, 54, (52, 74, 78)); q.text(128, 27, '日光療法', 33, (214, 200, 160), 900, sp=6); q.text(128, 300, '日光所及', 38, (214, 200, 160), 900, sp=4); q.text(128, 342, '皆可痊癒', 38, (206, 150, 80), 900, sp=4); q.text(128, 372, '第七療養院', 11, (170, 176, 160), 500, sp=5); q.age(.55, .5, .5, scr=14); q.rect(5, 5, 251, 379, None, (150, 132, 96), 1); q.done(.3)

# 樓層圖：照本關真的格局畫，紅點是目前位置
q = Sheet('plan', (200, 198, 182), 180); K = 4.6; X = lambda x: 98 + x * K; Y = lambda z: 92 + (z + 1) * K; LN = (48, 58, 66)
for n, x0, x1, z0, z1 in (('日光大廳', -12, 12, -4, 12), ('迴廊', -12, 12, -9, -4), ('檔案室', -18.4, -12, -4, 11.6), ('', -18.4, -12, -9, -4), ('藥局', 12, 18.4, -3, 11.6), ('音樂室', -12, -5, -16.4, -9), ('貨梯', 5, 12, -15.4, -9), ('門廳', -4, 4, 12, 17.2)): q.rect(X(x0), Y(z0), X(x1), Y(z1), (212, 210, 196), LN, 1.6); q.text(X((x0 + x1) / 2), Y((z0 + z1) / 2) - (8 if n == '日光大廳' else 0), n, 11 if n == '日光大廳' else 7.6, LN, 700) if n else None
[q.line([(X(-2.4), Y(-4 + i * .75)), (X(2.4), Y(-4 + i * .75))], (110, 118, 122), .8) for i in range(7)]; q.ell(X(0), Y(14.8) + 8, 3.6, 3.6, (178, 40, 30)); q.text(X(0) + 34, Y(16.2), '目前位置', 7.6, (178, 40, 30), 700); q.text(222, 24, '一樓', 17, LN, 900); q.text(222, 42, '平面圖', 11, LN, 700); q.rect(202, 54, 242, 56, (178, 40, 30)); q.age(.4, .35, .35); q.done(.2)

# 靜
q = Sheet('quiet', (198, 192, 172), 205); q.ell(128, 132, 92, 92, None, (150, 40, 30), 9); q.text(128, 130, '靜', 108, (44, 46, 48), 900); q.text(128, 256, '大廳內請輕聲', 21, (44, 46, 48), 700, sp=3); q.text(128, 288, '第七療養院　院務處', 11, (96, 92, 84), 500, sp=1); q.age(.6, .55, .5, scr=12); q.done(.3)
# 指示牌：白底琺瑯，暗處才讀得到
for i, t in enumerate(SIGN): q = Sheet(f'sign{i}', (196, 197, 184), 80); q.rect(4, 4, 252, 60, None, (24, 42, 58), 2.4); q.text(128, 31, t, 35, (22, 38, 54), 900, sp=8); q.age(.5, .3, .3, (1., .7, .45), 6); [q.ell(x, y, 3.2, 3.2, (92, 56, 34)) for x in (12, 244) for y in (12, 52)]; q.done(.3)
q = Sheet('label', (188, 180, 154), 210); [q.line([(12, 12 + i * 9), (r.uniform(80, 240), 12 + i * 9)], (84, 76, 64), 1.4) for i in range(6)]; q.age(.5, .4, .3); q.done(.2)
# 攤開的掛號簿
q = Sheet('book', (194, 186, 160), 215); q.rect(126, 0, 130, 192, (110, 100, 82)); [q.line([(10 + s * 128, 26 + i * 10.4), (116 + s * 128, 26 + i * 10.4)], (128, 134, 140), .6) for s in (0, 1) for i in range(16)]; [q.line([(x + s * 128, 16), (x + s * 128, 186)], (160, 92, 80), .6) for s in (0, 1) for x in (34, 78)]
for s in (0, 1):
    for i in range(15 if s == 0 else 6): [q.line([(x0 + s * 128 + j * 4.4, 23 + i * 10.4 + r.uniform(-1.6, 1.6)), (x0 + s * 128 + j * 4.4 + 3.4, 22 + i * 10.4 + r.uniform(-1.6, 1.6))], (44, 48, 70), 1) for x0, n in ((13, 4), (38, 8), (82, r.randrange(3, 8))) for j in range(n)]
q.age(.35, .5, .4); q.done(.2)
q = Sheet('spare', (46, 40, 34), 220); q.age(.6, .3, .2); q.done(.4)

c = np.asarray(im.resize((N, N), Image.LANCZOS)); hs = cv2.GaussianBlur(cv2.resize(hgt, (N, N), interpolation=cv2.INTER_AREA), (0, 0), .8); gx, gy = cv2.Sobel(hs, cv2.CV_32F, 1, 0, ksize=3) * .5, cv2.Sobel(hs, cv2.CV_32F, 0, 1, ksize=3) * .5
n = np.stack([np.clip(.5 - gx * 1.1, 0, 1), np.clip(.5 - gy * 1.1, 0, 1), np.asarray(rough.resize((N, N), Image.BOX)).astype(np.float32) / 255, np.full((N, N), 3 / 255, np.float32)], -1); O = R + '/public/assets/tex/props/deco2_'
cv2.imwrite(O + 'c.webp', c[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 90]); cv2.imwrite(O + 'n.webp', (n[..., [2, 1, 0, 3]] * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86]); lin = np.where(c / 255 <= .04045, c / 255 / 12.92, ((c / 255 + .055) / 1.055) ** 2.4)
os.makedirs(R + '/bake/l2', exist_ok=True); json.dump(dict(avg=[round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)], uv={k: [x / N, y / N, (x + w) / N, (y + h) / N] for k, (x, y, w, h) in AREA.items()}), open(R + '/bake/l2/deco2.json', 'w')); print('atlas', os.path.getsize(O + 'c.webp') // 1024, os.path.getsize(O + 'n.webp') // 1024, 'KB')
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options
f = TTFont(FONT); f = instantiateVariableFont(f, {'wght': 900}); o = Options(); o.drop_tables += ['GSUB', 'GPOS']; s = Subsetter(o); s.populate(text='日光所及皆可痊癒'); s.subset(f); f.save(R + '/bake/l2/title.ttf'); print('title.ttf', os.path.getsize(R + '/bake/l2/title.ttf'), 'bytes')
