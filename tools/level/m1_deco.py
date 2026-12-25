# -*- coding: utf-8 -*-
"""多人地圖「手術教室」專用圖集 deco3：解剖掛圖、X 光片、黑板、手術排程表、門牌、屏風布、控制面板。
掛圖用格雷解剖學圖版（Henry Vandyke Carter，公有領域），胸腔與手的 X 光片用 Mikael Häggström 的 CC0 影像；顱骨那兩張是拿圖版改成透視片再加上義眼。其餘自己畫。
輸出 public/assets/tex/props/deco3_c.webp（顏色）、deco3_n.webp（法線 RG、粗糙 B、金屬 A）、bake/m1/deco3.json。系統 python 執行：python tools/level/m1_deco.py"""
import os, json, math, random
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); FONT = R + '/assets_src/fonts/NotoSansTC.ttf'; PD = R + '/assets_src/pd/'
S = 2; N = 1024; r = random.Random(51); rng = np.random.default_rng(51)
im = Image.new('RGB', (N * S, N * S), (40, 40, 38)); rough = Image.new('L', (N * S, N * S), 190); hgt = np.zeros((N * S, N * S), np.float32)
AREA = dict(board=(0, 0, 512, 256), files=(512, 0, 512, 192), hazard=(512, 192, 256, 32), swatch=(768, 192, 256, 32), skull=(0, 256, 256, 320), eye=(256, 256, 256, 320), heart=(512, 256, 256, 320),
            film0=(0, 576, 128, 160), film1=(128, 576, 128, 160), film2=(256, 576, 128, 160), film3=(384, 576, 128, 160), sight=(512, 576, 128, 256), cloth=(640, 576, 128, 256), sched=(768, 640, 256, 192),
            quiet=(0, 736, 208, 260), clock=(208, 736, 160, 160), label=(208, 896, 256, 64), muscle=(368, 736, 144, 160), warn=(512, 832, 256, 128), panel=(768, 832, 256, 192))
SIGN = ['手術教室', 'Ｘ 光 室', '觀 片 室', '恢 復 室', '器 械 室', '準 備 室']
for i, _ in enumerate(SIGN): AREA[f'sign{i}'] = (768, 256 + i * 64, 256, 64)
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
    def arr(s): return np.asarray(s.im).astype(np.float32) / 255
    def put(s, a): s.im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); s.d = ImageDraw.Draw(s.im)
    def print_(s, src, x0, y0, x1, y1, crop=None, k=.92):
        """把圖版印到紙上：白底變透明，墨色壓在紙色上。"""
        g = Image.open(PD + src).convert('RGB'); w, h = g.size; g = g.crop([int(v * q) for v, q in zip(crop, (w, h, w, h))]) if crop else g; W, H = int((x1 - x0) * S), int((y1 - y0) * S); f = min(W / g.width, H / g.height); g = g.resize((int(g.width * f), int(g.height * f)), Image.LANCZOS)
        a = s.arr(); q = np.asarray(g).astype(np.float32) / 255; x, y = int(x0 * S + (W - g.width) / 2), int(y0 * S + (H - g.height) / 2); q = q * .92 + q.mean(-1, keepdims=True) * .08; a[y:y + g.height, x:x + g.width] *= 1 - (1 - q) * k; s.put(a)
    def age(s, dirt=.5, stain=.35, edge=.4, tone=(1.0, .93, .78), scr=0):
        """做舊：大小兩層髒污、水漬圈、四邊變暗、刮痕。"""
        a = s.arr(); h, w = a.shape[:2]; n = fbm(w, h, 6, 3); m = fbm(w, h, 5, 14); a = a * (1 - dirt * .55 * np.clip(n * 1.6 - .55, 0, 1))[..., None] * (1 - dirt * .25 * m)[..., None]
        q = np.clip((fbm(w, h, 4, 2) - .55) * 5, 0, 1)[..., None] * stain; a = a * (1 - q) + a * np.array(tone, np.float32) * .72 * q
        yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy)) / (12. * S); a *= (1 - edge * np.exp(-e * 1.6) * (.4 + n))[..., None]; s.put(a)
        for _ in range(scr): x, y, t, L = r.uniform(0, s.w), r.uniform(0, s.h), r.uniform(0, 6.3), r.uniform(8, 60); s.line([(x, y), (x + math.cos(t) * L, y + math.sin(t) * L)], tuple(int(v) for v in np.array(s.im.getpixel((int(min(x, s.w - 1) * S), int(min(y, s.h - 1) * S)))) * r.uniform(.6, 1.35) // 1 % 256), .5)
    def done(s, bump=.6):
        im.paste(s.im, (s.x * S, s.y * S)); g = np.asarray(s.im.convert('L')).astype(np.float32) / 255; hgt[s.y * S:(s.y + s.h) * S, s.x * S:(s.x + s.w) * S] = g * bump; v = np.clip(s.rg + (fbm(s.w * S, s.h * S, 4, 5) - .5) * 70, 30, 250).astype(np.uint8); rough.paste(Image.fromarray(v), (s.x * S, s.y * S))

# ---- 沿用第二關自己畫的圖：卷宗、色票、警示條、鐘、紙條、靜
D2 = Image.open(R + '/public/assets/tex/props/deco2_c.webp').convert('RGB'); U2 = json.load(open(R + '/bake/l2/deco2.json'))['uv']
for k, rg, bp in (('files', 205, .8), ('hazard', 170, .3), ('swatch', 90, 0), ('clock', 130, .3), ('label', 210, .2), ('quiet', 205, .3)): q = Sheet(k, (0, 0, 0), rg); x0, y0, x1, y1 = [int(v * N) for v in U2[k]]; q.im = D2.crop((x0, y0, x1, y1)).resize(q.im.size, Image.LANCZOS); q.done(bp)

# ---- 黑板：示範課。眼球剖面用圖版的墨線反白成粉筆線
q = Sheet('board', (28, 38, 34), 215); a = q.arr(); a += (fbm(q.w * S, q.h * S, 6, 2)[..., None] - .35) * .16; a *= .86 + .22 * fbm(q.w * S, q.h * S, 3, 3)[..., None]
g = Image.open(PD + 'gray869/img.png').convert('L').resize((250 * S, 200 * S), Image.LANCZOS); g = np.asarray(g).astype(np.float32) / 255; e = np.clip((1 - g) * 1.25 - .52, 0, 1); e = cv2.GaussianBlur(np.clip(np.abs(cv2.Laplacian(cv2.GaussianBlur(g, (0, 0), 1.3), cv2.CV_32F, ksize=5)) * .22, 0, 1), (0, 0), .8) + e * .10; e *= .55 + .7 * fbm(250 * S, 200 * S, 4, 40)
a[34 * S:234 * S, 14 * S:264 * S] += e[..., None] * np.array([.62, .62, .56]); q.put(a); C = (198, 198, 186); C2 = (156, 158, 146); C3 = (196, 150, 120)
q.text(390, 34, '示範教學　義眼安裝', 23, C, 500); q.line([(286, 54), (496, 51)], C2, 1.5)
for i, t in enumerate(('一、摘除　　二、清創', '三、接線　先紅後黑', '四、通電　觀察瞳孔', '五、問他的名字')): q.text(292, 78 + i * 27, t, 17, C if i < 3 else C3, 400, 'lm')
q.text(292, 194, '亮綠光＝成功', 17, (150, 196, 150), 500, 'lm'); q.text(292, 224, '正正正正正正正正一', 19, C2, 400, 'lm'); q.line([(252, 96), (284, 106)], C3, 1.6); q.age(.35, .2, .3, scr=26); [q.rect(*k, c) for k, c in (((0, 0, 512, 7), (74, 58, 42)), ((0, 249, 512, 256), (84, 66, 48)), ((0, 0, 7, 256), (70, 55, 40)), ((505, 0, 512, 256), (66, 52, 38)))]; q.done(.3)

# ---- 掛圖：老紙、上下木軸
for k, src, t, crop in (('skull', 'gray190/img.png', '顱　骨', (0, 0, 1, 1)), ('eye', 'gray869/img.png', '眼　球', None), ('heart', 'gray490/img.png', '胸　腔', None)):
    q = Sheet(k, (206, 196, 166), 215); q.print_(src, 14, 52, 242, 292, crop); q.text(128, 32, t, 22, (52, 44, 36), 900, sp=2); q.line([(60, 47), (196, 47)], (120, 60, 44), 1.4); q.text(128, 299, '第七療養院　教學組', 9, (112, 100, 80), 500); q.age(.6, .6, .5, scr=10); q.rect(0, 0, 256, 9, (58, 42, 28)); q.rect(0, 311, 256, 320, (52, 38, 26)); q.done(.3)
q = Sheet('muscle', (204, 194, 164), 215); q.print_('gray889/img.png', 6, 22, 138, 140); q.text(72, 13, '眼外肌', 11, (52, 44, 36), 800); q.text(72, 150, '接線由此處進入', 8.5, (150, 46, 34), 700); q.line([(40, 144), (34, 96)], (150, 46, 34), 1); q.age(.55, .6, .5, scr=4); q.done(.3)

# ---- X 光片：底片是冷色，四邊透光
def film(name, v, note):
    q = Sheet(name, (0, 0, 0), 60); W, H = q.im.size; v = cv2.resize(v.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA); v = np.clip(v, 0, 1) ** 1.15; a = np.stack([v * .80 + .015, v * .92 + .03, v * 1.0 + .055], -1); q.put(a); q.text(8, 150, note, 8, (178, 196, 210), 600, 'lm'); q.rect(0, 0, 128, 160, None, (20, 26, 32), 2.2); q.age(.25, .15, .1, scr=5); q.done(.1)
def load(p): return np.asarray(Image.open(PD + p).convert('L')).astype(np.float32) / 255
c = load('chest/img.jpg'); film('film0', c[60:, 60:-60] * 1.02, '三號　胸'); c = load('hand/img.jpg'); film('film1', c[120:2000, 40:], '五號　左手')
def xskull(p, box, eyes, wire):
    """圖版改成透視片：輪廓邊緣厚所以亮，眼眶與鼻腔暗，義眼是金屬所以死白。"""
    g = load(p); x0, y0, x1, y1 = box; g = g[y0:y1, x0:x1]; h, w = g.shape; bg = cv2.copyMakeBorder((cv2.GaussianBlur(g, (0, 0), .8) > .93).astype(np.uint8), 6, 6, 6, 6, cv2.BORDER_CONSTANT, value=1); bg = cv2.erode(bg, np.ones((3, 3), np.uint8)); n, lb = cv2.connectedComponents(bg); ins = (cv2.dilate((lb == lb[0, 0]).astype(np.uint8), np.ones((3, 3), np.uint8))[6:-6, 6:-6] == 0).astype(np.uint8)   # 跟邊框連在一起的白才是背景
    n, lb, st, _ = cv2.connectedComponentsWithStats(ins); ins = (lb == 1 + np.argmax(st[1:, 4])).astype(np.uint8); ins = cv2.morphologyEx(ins, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); d = cv2.distanceTransform(ins, cv2.DIST_L2, 5); b = cv2.GaussianBlur(g, (0, 0), 2.6); v = ins * (.10 + .42 * b ** 1.6 + .42 * np.exp(-d / 9) + .10 * (1 - np.exp(-d / 60))); v = cv2.GaussianBlur(v, (0, 0), 1.5) + (rng.random(v.shape) - .5) * .03
    K = 4; big = cv2.resize(v, (w * K, h * K), interpolation=cv2.INTER_CUBIC); P = lambda x, y: (int((x - x0) * K), int((y - y0) * K))
    for pts in wire: cv2.polylines(big, [np.array([P(*q) for q in pts], np.int32)], False, .86, int(1.6 * K), cv2.LINE_AA)
    for x, y, a_, b_, t in eyes:
        cv2.ellipse(big, P(x, y), (int(a_ * K), int(b_ * K)), t, 0, 360, .97, -1, cv2.LINE_AA); cv2.ellipse(big, P(x, y), (int(a_ * .62 * K), int(b_ * .62 * K)), t, 0, 360, .55, int(1.3 * K), cv2.LINE_AA); cv2.ellipse(big, P(x, y), (int(a_ * .22 * K), int(b_ * .22 * K)), t, 0, 360, .25, -1, cv2.LINE_AA)
        for i in range(4): an = i * 1.571 + .6; cv2.line(big, P(x + math.cos(an) * a_ * 1.0, y + math.sin(an) * b_ * 1.0), P(x + math.cos(an) * a_ * 1.35, y + math.sin(an) * b_ * 1.35), .95, int(1.8 * K), cv2.LINE_AA)
    big = cv2.GaussianBlur(big, (0, 0), K * .7); out = np.zeros((int(w * K * 1.25), w * K), np.float32) + .02; oy = (out.shape[0] - h * K) // 2
    if oy < 0: out = np.zeros((h * K, int(h * K / 1.25)), np.float32) + .02; ox = (out.shape[1] - w * K) // 2; out[:, ox:ox + w * K] = big; return out
    out[oy:oy + h * K] = big; return out
film('film2', xskull('gray190/img.png', (8, 0, 416, 600), ((126, 288, 27, 27, 0), (285, 288, 27, 27, 0)), (((285, 262), (318, 214), (380, 190), (398, 140)), ((126, 262), (96, 214), (34, 190), (18, 140)))), '一號　正面'); film('film3', xskull('gray188/img.png', (0, 0, 500, 463), ((112, 206, 17, 25, 0),), (((128, 206), (190, 232), (270, 214), (360, 250), (430, 262)), ((430, 240), (452, 240), (452, 284), (430, 284), (430, 240)))), '一號　側面')

# ---- 視力表
q = Sheet('sight', (204, 200, 184), 200); y = 16
for n, px in ((1, 34), (2, 25), (3, 18), (4, 14), (5, 10.5), (6, 8), (7, 6.5)):
    for i in range(n):
        cx = 64 + (i - (n - 1) / 2) * px * 1.5; k = r.randrange(4); u = px / 5; bars = [(0, 0, 1, 5), (0, 0, 5, 1), (0, 2, 5, 3), (0, 4, 5, 5)]
        for a0, b0, a1, b1 in bars:
            p = [(a0 - 2.5, b0 - 2.5), (a1 - 2.5, b0 - 2.5), (a1 - 2.5, b1 - 2.5), (a0 - 2.5, b1 - 2.5)]
            for _ in range(k): p = [(-v, u_) for u_, v in p]
            q.poly([(cx + a_ * u, y + px / 2 + b_ * u) for a_, b_ in p], (36, 34, 32))
    y += px * 1.62
q.text(64, 244, '五公尺', 9, (96, 90, 80), 500); q.age(.55, .6, .5, scr=6); q.done(.2)
# ---- 屏風布：洗到發黃的白布，直褶加水漬
q = Sheet('cloth', (150, 150, 138), 250); h, w = q.h * S, q.w * S; x = np.arange(w) / w; f = .5 + .5 * np.sin(x * 6.28 * 6 + 1.1 * np.sin(x * 6.28 * 2.2)); a = np.array([.62, .63, .57], np.float32)[None, None] * (.55 + .5 * f)[None, :, None] * (.80 + .32 * fbm(w, h, 5, 5))[..., None]; m = np.clip((fbm(w, h, 5, 2) - .56) * 5, 0, 1) * np.linspace(.3, 1, h)[:, None]; a = a * (1 - m[..., None] * .5) + np.array([.30, .22, .13]) * m[..., None] * .35; q.put(a); q.age(.5, .4, .2); q.done(1.0)
# ---- 手術排程表：白底琺瑯板，手寫
q = Sheet('sched', (194, 196, 186), 110); q.text(128, 18, '手 術 排 程', 17, (28, 42, 56), 900, sp=3); LN = (92, 104, 112); q.rect(8, 32, 248, 184, None, LN, 1.2)
for i in range(8): q.line([(8, 32 + i * 19), (248, 32 + i * 19)], LN, .8)
for x in (56, 132, 190): q.line([(x, 32), (x, 184)], LN, .8)
for j, row in enumerate((('時間', '病患', '項目', '結果'), ('08:00', '冷光一號', '義眼', '良好'), ('09:30', '冷光二號', '義眼', '良好'), ('11:00', '冷光三號', '義眼', '良好'), ('13:30', '冷光四號', '義眼', '良好'), ('15:00', '冷光五號', '義眼', '良好'), ('16:30', '冷光六號', '義眼', '良好'), ('18:00', '', '', ''))):
    for (x, t) in zip((32, 94, 161, 219), row): q.text(x + (r.uniform(-1.5, 1.5) if j else 0), 41.5 + j * 19, t, 11 if j else 10, (30, 40, 90) if j else (28, 42, 56), 400 if j else 800)
q.age(.5, .35, .35, (1, .7, .45), 14); q.done(.3)
# ---- X 光警示牌
q = Sheet('warn', (182, 146, 38), 90); q.rect(5, 5, 251, 123, None, (24, 22, 20), 3); q.ell(54, 64, 9, 9, (24, 22, 20))
for i in range(3): t0 = -math.pi / 2 + i * 2.0944; q.poly([(54 + math.cos(t0 + a_) * R_, 64 + math.sin(t0 + a_) * R_) for a_, R_ in [(-.52 + .104 * j, 40) for j in range(11)] + [(.52 - .104 * j, 14) for j in range(11)]], (24, 22, 20))
q.text(172, 46, 'Ｘ光照射中', 23, (24, 22, 20), 900); q.text(172, 84, '請勿進入', 26, (24, 22, 20), 900, sp=2); q.age(.75, .5, .4, (1, .6, .35), 18); q.done(.3)
# ---- 控制台面板：電壓、電流、時間三個表，兩排開關
q = Sheet('panel', (58, 62, 58), 120)
for i, t in enumerate(('千伏', '毫安', '秒')):
    x = 46 + i * 82; q.ell(x, 58, 35, 35, (22, 22, 21)); q.ell(x, 58, 31, 31, (186, 180, 156))
    for j in range(13): a_ = math.radians(-220 + j * 21.6); q.line([(x + math.cos(a_) * 28, 58 + math.sin(a_) * 28), (x + math.cos(a_) * (22 if j % 3 == 0 else 25), 58 + math.sin(a_) * (22 if j % 3 == 0 else 25))], (36, 32, 28), 1.4 if j % 3 == 0 else .8)
    a_ = math.radians((-206, -150, -214)[i]); q.line([(x, 58), (x + math.cos(a_) * 25, 58 + math.sin(a_) * 25)], (150, 40, 28), 1.6); q.ell(x, 58, 3, 3, (30, 28, 26)); q.text(x, 74, t, 9, (46, 40, 34), 700)
for j in range(2):
    for i in range(6): x, y = 30 + i * 39, 122 + j * 38; q.ell(x, y, 9, 9, (24, 24, 23)); q.ell(x, y, 6.5, 6.5, (120, 118, 108) if (i + j) % 3 else (112, 34, 26)); q.rect(x - 13, y + 12, x + 13, y + 18, (164, 158, 138))
q.age(.6, .4, .3, (1, .7, .5), 16); q.done(.7)
# ---- 門牌
for i, t in enumerate(SIGN): q = Sheet(f'sign{i}', (196, 197, 184), 80); q.rect(4, 4, 252, 60, None, (24, 42, 58), 2.4); q.text(128, 31, t, 34, (22, 38, 54), 900, sp=6); q.age(.5, .3, .3, (1., .7, .45), 6); [q.ell(x, y, 3.2, 3.2, (92, 56, 34)) for x in (12, 244) for y in (12, 52)]; q.done(.3)

c = np.asarray(im.resize((N, N), Image.LANCZOS)); hs = cv2.GaussianBlur(cv2.resize(hgt, (N, N), interpolation=cv2.INTER_AREA), (0, 0), .8); gx, gy = cv2.Sobel(hs, cv2.CV_32F, 1, 0, ksize=3) * .5, cv2.Sobel(hs, cv2.CV_32F, 0, 1, ksize=3) * .5
n = np.stack([np.clip(.5 - gx * 1.1, 0, 1), np.clip(.5 - gy * 1.1, 0, 1), np.asarray(rough.resize((N, N), Image.BOX)).astype(np.float32) / 255, np.full((N, N), 3 / 255, np.float32)], -1); O = R + '/public/assets/tex/props/deco3_'
cv2.imwrite(O + 'c.webp', c[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 90]); cv2.imwrite(O + 'n.webp', (n[..., [2, 1, 0, 3]] * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86]); lin = np.where(c / 255 <= .04045, c / 255 / 12.92, ((c / 255 + .055) / 1.055) ** 2.4)
os.makedirs(R + '/bake/m1', exist_ok=True); json.dump(dict(avg=[round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)], uv={k: [x / N, y / N, (x + w) / N, (y + h) / N] for k, (x, y, w, h) in AREA.items()}), open(R + '/bake/m1/deco3.json', 'w')); print('atlas', os.path.getsize(O + 'c.webp') // 1024, os.path.getsize(O + 'n.webp') // 1024, 'KB')
