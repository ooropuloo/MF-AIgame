# -*- coding: utf-8 -*-
"""第六章的人頭山：一整面山壁刻著六顆石頭人頭（最早借出去的六個影子）。臉都是自己設計的，不是任何作品或真人的肖像。
relief(x, y) 回傳山壁往外凸多少公尺。預覽：python tools/level/l6_heads.py <out.png>"""
import numpy as np
X0, X1, Y0 = -50., 40., 2.4                    # 山壁的範圍；高度見 top()
CX, CY, S = [-41.5, -27.5, -13.5, .5, 14.5, 28.5], [26.0, 28.6, 27.2, 28.6, 27.0, 26.0], 6.9   # 臉的中心；S＝一個單位幾公尺（臉寬約 1.5、臉長約 2.2）


def noise(x, y, f, seed):
    """平滑的值雜訊，-1..1。"""
    r = np.random.default_rng(seed).random((64, 64)) * 2 - 1; u, v = x * f + 100, y * f + 100; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b); g = lambda p, q: r[p % 64, q % 64]
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b


def top(x): return 41.5 + 1.6 * np.sin(x * .11 + 1) + 1.1 * np.sin(x * .29) + .5 * np.sin(x * .83) - .0022 * (x + 5) ** 2
G = lambda u, v, a, b, x=0., y=0.: np.exp(-((u - x) / a) ** 2 - ((v - y) / b) ** 2)
def ell(u, v, a, b, d, x=0., y=0.): return d * np.sqrt(np.clip(1 - ((u - x) / a) ** 2 - ((v - y) / b) ** 2, 0, None))
def step(t, w=.04): return 1 / (1 + np.exp(-np.clip(t / w, -40, 40)))
def smax(a, b, k=.05): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)


def face(u, v, eye=1., nose=1., mouth=1., jaw=1., brow=1.):
    """一張正面的臉：往外凸的深度（單位同 u、v）。"""
    w = .74 - .26 * np.clip(-v - .1, 0, 1.2) ** 1.4 / jaw; h = .82 * np.sqrt(np.clip(1 - (np.abs(u) / w) ** 2.3 - np.clip((-v - .45) / .72, 0, None) ** 2.6, 0, None)) * np.sqrt(np.clip(1 - np.clip(v / 1.15, 0, None) ** 3, 0, None))
    m = h > .02; a = np.abs(u); d = h.copy()
    d += brow * .13 * np.exp(-((v - .30 - .05 * np.cos(a * 4)) / .085) ** 2) * step(.56 - a, .05) - .20 * G(a, v, .19, .12, .30, .12) + eye * .15 * G(a, v, .16, .085, .30, .10) - .09 * eye * np.exp(-((v - .09 + .5 * (a - .30) ** 2) / .022) ** 2) * step(.16 - np.abs(a - .30), .02)   # 眉骨、眼窩、眼皮、眼縫
    L = np.clip((.30 - v) / .58, 0, 1); d += nose * step(v + .30, .025) * step(.32 - v, .05) * (.07 + .25 * L) * np.exp(-(u / (.075 + .075 * L)) ** 2) + nose * .08 * G(a, v, .07, .07, .13, -.24)       # 鼻梁、鼻翼
    d += .07 * G(a, v, .17, .17, .43, -.14) - .07 * np.exp(-((a - .25 - .25 * np.clip(-v - .25, 0, 1)) / .035) ** 2) * step(-v - .24, .04) * step(v + .62, .05)     # 顴骨、法令紋
    d += mouth * (.09 * G(u, v, .24, .055, 0, -.50) + .10 * G(u, v, .20, .06, 0, -.64) - .13 * np.exp(-((v + .565 - .05 * u * u) / .020) ** 2) * step(.27 - a, .03)) + .11 * G(u, v, .24, .13, 0, -.90) - .05 * G(u, v, .24, .05, 0, -.76)   # 嘴、下巴
    return np.where(m, d, 0)
def ears(u, v): a = np.abs(u); return ell(a, v, .13, .26, .34, .78, .02) - .10 * G(a, v, .05, .14, .80, .03)


def h_goggles(u, v):   # 一號：短髮，額頭推著一副雙筒夜視鏡
    a = np.abs(u); f = smax(face(u, v), ears(u, v)); t = np.arctan2(u, v); hair = ell(u, v, .90, .98 + .07 * np.abs(np.sin(t * 9)), .74, 0, .34) * step(v - .40 - .10 * np.abs(np.sin(u * 11)), .03); f = smax(f, hair + .08 * (hair > .05))
    f = np.maximum(f, (.90 - .25 * a ** 2) * step(.10 - np.abs(v - .56), .012) * step(.84 - a, .02)); c = np.hypot(a - .25, v - .56); return np.maximum(f, 1.16 * step(.20 - c, .012) - .16 * step(.145 - c, .012))
def h_hood(u, v):      # 二號：忍者頭巾，只露眼睛
    f = smax(face(u, v, 1.25, .55, 0., 1.5, 1.2), ell(u, v, .86, 1.22, .86)); slot = step(.20 - np.abs(v - .17), .02) * step(.60 - np.abs(u), .03); cloth = ell(u, v, .90, 1.25, .98) + .035 * np.sin((v + .35 * np.abs(u)) * 21) * step(-v - .05, .05) + .03 * np.sin((v - .3 * np.abs(u)) * 17) * step(v - .4, .05); cloth = np.where(ell(u, v, .90, 1.25, .98) > .02, cloth, 0)
    knot = ell(u, v, .30, .13, .55, .98, .55) + ell(u, v, .13, .36, .42, 1.06, .22); return np.maximum(cloth * (1 - slot) + (f * .88 - .10) * slot, knot)
def h_long(u, v):      # 三號：長髮中分，兩側辮子綁繩
    a = np.abs(u); f = smax(face(u, v, 1.1, .8, .9, .85, .7), 0 * u); hair = ell(u, v, .96, 1.16, .84, 0, .16) * step(np.maximum(v - .66 + .95 * a ** 1.5, a - .66), .025); part = .10 * np.exp(-(u / .03) ** 2) * step(v - .5, .04); strand = .03 * np.sin(a * 46 + v * 4)
    br = ell(a, v * 0, .17, 1, .66, .84, 0) * step(-v + .1, .05) * step(v + 1.5, .03) * (1 + .13 * np.sin(v * 24)); return np.maximum(np.maximum(f, hair + (strand - part) * (hair > .05)), np.maximum(br, .78 * step(.07 - np.abs(v + 1.16), .01) * step(.19 - np.abs(a - .84), .01)))
def h_hat(u, v):       # 四號：斗笠壓低，遮住一隻眼睛
    f = smax(face(u, v, 1, 1.15, 1, 1.2, 1.1), ears(u, v)); s = v - .13 * u; rim = .36 - .10 * u * u; c = np.clip((1.34 - s) / (1.34 - .36), 0, 1.0); half = .10 + 1.18 * c; hat = (.55 + .85 * c) * np.sqrt(np.clip(1 - (u / half) ** 2, 0, None)) * step(s - rim, .015) * step(1.34 - s, .01); hat += .025 * np.sin(np.arctan2(u, 1.55 - s) * 34) * (hat > .05)
    cord = .07 * np.exp(-((np.abs(u) - .62 + .28 * np.clip(-v, 0, 1)) / .03) ** 2) * step(-v + .2, .05) * step(v + 1.0, .04); return np.maximum(f + cord * (f > .05), hat)
def h_elder(u, v):     # 五號：老人，髮髻、長眉、落腮鬍
    a = np.abs(u); f = smax(face(u, v, .8, 1.25, .8, 1.3, 1.5), ears(u, v)); f = f + (.03 * np.sin(v * 52) * step(v - .48, .03) * step(.86 - v, .03) * step(.42 - a, .05)) * (f > .1); bun = np.maximum(ell(u, v, .27, .27, .62, 0, 1.24), .5 * step(.05 - np.abs(v - 1.04), .01) * step(.20 - a, .02)); hair = ell(u, v, .84, .58, .74, 0, .64) * step(v - .74 - .1 * a, .02) * (1 + .03 * np.sin(u * 40))
    w = .70 * np.clip((v + 1.75) / 1.1, 0, 1) ** .6; beard = .80 * np.sqrt(np.clip(1 - (u / np.maximum(w, .01)) ** 2, 0, None)) * step(-v - .45 - .35 * np.exp(-(a - .55) ** 2 / .03) * -1 + .0, .03) * step(v + 1.7, .03); beard = (beard + .045 * np.sin(u * 34 + 3 * np.sin(v * 5)) * (beard > .1)) * (1 - .9 * step(.07 - np.abs(v + .57), .015) * step(.22 - a, .03))
    tash = .16 * np.exp(-((v + .42 + .35 * a ** 1.4) / .07) ** 2) * step(.46 - a, .04); return np.maximum(np.maximum(f + tash * (f > .1), beard * (v < -.3)), np.maximum(bun, hair))
def h_blank(u, v):     # 六號：還沒刻完，只有輪廓，半張臉留著鑿痕
    f = smax(face(u, v, .9, .9, .9, 1.1, 1.), ears(u, v)); rough = ell(u, v, .84, 1.20, .92) ; rough = (np.round(rough * 7) / 7 + .03 * np.sin((u + v) * 42)) * (rough > .02); k = step(u - .03 - .07 * np.sin(v * 9), .02); return f * (1 - k) + np.maximum(f * .55, rough) * k
HEADS = [h_goggles, h_hood, h_long, h_hat, h_elder, h_blank]


HH = 41.5                                      # 貼圖涵蓋的高度（從 Y0 起）
def relief(x, y, mask=False):
    """山壁的起伏：大塊的岩層、垂直裂縫，加上六顆頭。"""
    rock = 2.2 * noise(x, y * .6, .07, 1) + 1.1 * noise(x, y * .5, .19, 2) + .45 * noise(x, y, .55, 3) - .9 * np.exp(-(noise(x, y * .25, .16, 4) / .07) ** 2); rock -= np.clip(y - 30, 0, None) * .10; d = rock.copy(); K = np.zeros_like(x)
    for cx, cy, h in zip(CX, CY, HEADS):
        u, v = (x - cx) / S, (y - cy) / S; near = (np.abs(u) < 1.5) & (np.abs(v) < 2.1); z = np.zeros_like(x); z[near] = h(u[near], v[near]); g = np.exp(-(np.abs(u) / 1.02) ** 6 - (np.abs(v + .08) / 1.35) ** 6); flat = rock * (1 - g) + (-.6 + .18 * rock) * g        # 頭的四周往內鑿平
        d = np.where(near, np.where(z > .02, np.maximum(flat, z * S * .80 - .7 + .06 * rock), np.where(K > 0, d, np.minimum(d, flat))), d); K = np.where(near & (z > .02) & (z * S * .80 - .7 + .06 * rock > flat), 1., K)
    return (d, K) if mask else d


if __name__ == '__main__':
    import sys, cv2; q = .12; x, y = np.meshgrid(np.arange(X0, X1, q), np.arange(Y0, 46, q)); d = relief(x, y); gy, gx = np.gradient(d, q); n = np.dstack([-gx, -gy, np.ones_like(d)]); n /= np.linalg.norm(n, axis=2, keepdims=True); L = np.array([-.55, .62, .55]); L /= np.linalg.norm(L); s = np.clip(n @ L, 0, 1) * .85 + .12; s[y > top(x)] = 0; cv2.imwrite(sys.argv[1], (s[::-1] ** .8 * 255).astype(np.uint8)); print(d.min(), d.max())
