# -*- coding: utf-8 -*-
"""環境循環、配樂、過場重音（立體聲 MP3）。

全部在環狀緩衝上合成：音尾、殘響、壓縮都繞回開頭，所以接點本來就是連續的。
檔案內容＝[循環最後 0.5 秒][循環][循環開頭 0.5 秒]，各家解碼器的起始延遲不同也不會露出接點。
"""
import functools
import json
import re
import subprocess
import zlib
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy import signal

import dsp
from dsp import (OCT, SR, band_noise, bp, comp, curve, db, decay, denoise, dewhistle, eq, fade, hp, limiter, lp,
                 lufs, modal, n_of, noise, pad, peak_norm, pitch, ring_add, sat, src, sweep, to_db)

F = lambda i: f"fsd:{i}"
PRE = 0.5
REG = {}


def reg(name, sec, bus, L, kbps=96, loop=True):
    """L：播放時的目標響度（LUFS）。"""
    def deco(fn):
        REG[name] = dict(fn=fn, sec=sec, bus=bus, L=L, kbps=kbps, loop=loop)
        return fn
    return deco


# ---------- 環狀立體聲緩衝 ----------
class Ring:
    def __init__(self, sec):
        self.n = n_of(sec)
        self.x = np.zeros((self.n, 2))

    def add(self, y, t=0.0, g=0.0, pan=0.0):
        """pan：-1 左、+1 右，等功率。"""
        a = int(round(t * SR)) % self.n
        if y.ndim == 1:
            th = (pan + 1) * np.pi / 4
            y = np.stack([y * np.cos(th), y * np.sin(th)], 1) * 1.2
        y = y * db(g)
        for c in (0, 1):
            ring_add(self.x[:, c], y[:, c], a)
        return self

    def wet(self, ir, g):
        """環狀卷積：殘響尾巴繞回開頭。"""
        H = np.fft.rfft(pad(ir, self.n), axis=0)
        return np.fft.irfft(np.fft.rfft(self.x, axis=0) * H, self.n, axis=0) * db(g)


def circ(fn, x):
    """把有記憶的處理（濾波、壓縮）套在循環上：前面先跑一段暖機。"""
    k = min(len(x), n_of(6.0))
    return fn(np.concatenate([x[-k:], x]))[k:]


@functools.lru_cache(maxsize=8)
def hall(seed, rt=3.2, hf=0.35, pre=0.02, lpf=7000):
    """立體聲廳堂殘響：低頻拖得久、高頻收得快，左右不相關。"""
    rng = np.random.default_rng(seed)
    n = n_of(rt * 1.25)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    edges = [40, 160, 500, 1500, 4000, lpf]
    for c in (0, 1):
        for k in range(5):
            r = rt * (1.15 - (1.15 - hf) * k / 4)
            out[:, c] += bp(rng.standard_normal(n), edges[k], edges[k + 1]) * np.exp(-6.9 * t / r) * [1.1, 1.0, 0.8, 0.6, 0.45][k]
        for _ in range(14):
            out[int(rng.uniform(0.004, 0.09) * SR), c] += rng.choice([-1, 1]) * rng.uniform(2, 7)
    out *= np.clip(t / 0.012, 0, 1)[:, None]
    out = np.concatenate([np.zeros((n_of(pre), 2)), out])
    return out / np.sqrt((out ** 2).sum(0).mean())


def match(y, target, amt=0.75, ring=True):
    """整段的倍頻帶平衡拉向 target（dB）。"""
    m = y.mean(1)
    P, f = np.abs(np.fft.rfft(m)) ** 2, np.fft.rfftfreq(len(m), 1 / SR)
    have = np.array([10 * np.log10(P[(f >= c / 2 ** 0.5) & (f < c * 2 ** 0.5)].sum() + 1e-12) for c in OCT])
    d = np.asarray(target, float) - have
    ir = dsp.oct_ir(np.clip((d - np.median(d[1:8])) * amt, -10, 10))
    fn = lambda z: signal.fftconvolve(z, ir[:, None], axes=0)[: len(z)]
    return circ(fn, y) if ring else fn(y)


# ---------- 管弦樂取樣（VSCO-2 單音，CC0）----------
# (Freesound 編號, 實測 MIDI 音高)。標題的音名有錯，這裡用自相關量出來的值。
INST = {
    "ctrem": [(372860, 40), (372842, 47), (372858, 50), (372862, 53), (372853, 57), (372844, 60)],
    "csus": [(372817, 36), (372821, 40), (372815, 47), (372819, 50), (372833, 50), (372824, 53), (372820, 74)],
    "cspic": [(372791, 36.05), (372769, 40.06), (372782, 40), (372808, 40.1), (372773, 43.1), (372799, 43), (372776, 47.08), (372802, 47.06),
              (372767, 50), (372793, 50), (372806, 50), (372771, 53.06), (372762, 57), (372775, 57.04), (372788, 57), (372766, 60), (372805, 60.1)],
    "cpizz": [(372713, 36), (372739, 36), (372730, 40.05), (372756, 40.06), (372734, 43), (372760, 42.93)],
    "vatrem": [(374484, 52), (374485, 76), (374476, 79)],
    "vasus": [(374444, 50), (374457, 50), (374462, 65)],
    "vaspic": [(374410, 52), (374392, 59), (374404, 59)],
    "vntrem": [(374600, 68.9), (374614, 72), (374606, 76), (374609, 79)],
    "vsolo": [(373778, 57), (373784, 64), (373792, 69)],
    "horn": [(373244, 36), (373269, 50), (373261, 57)],
    "hornm": [(373179, 46), (373176, 53)],
    "hornst": [(373190, 36), (373227, 36), (373219, 39), (373197, 43.1), (373193, 50)],
    "tuba": [(374265, 34.1), (374252, 39), (374261, 39), (374256, 40.9), (374269, 50)],
    "tubast": [(374193, 33.9), (374209, 33.8), (374196, 39), (374212, 39), (374223, 40.9)],
    "bone": [(375031, 41), (375035, 41), (375057, 43), (374968, 45), (374969, 45), (374953, 46), (374985, 48), (374986, 48)],
    "bonest": [(374891, 41), (374892, 41)],
    "timp": [(373914, 41.8), (373928, 41.8), (373915, 46.4), (373929, 46.2), (373919, 46.15), (373933, 46.1)],
}


def note(ins, m, dur=None, rng=None, att=0.004, rel=0.12, skip=0.0):
    """取最接近的取樣變調到 MIDI 音高 m。"""
    c = sorted(INST[ins], key=lambda s: abs(s[1] - m))
    near = [s for s in c if abs(s[1] - c[0][1]) < 0.6]
    k, base = near[int(rng.integers(len(near)))] if rng is not None else near[0]
    x = src(F(k))
    x = x[max(0, dsp.onset(x, 0.08) - n_of(0.004)) + n_of(skip):]
    r = 2 ** ((m - base) / 12)
    if dur:
        x = x[: n_of((dur + rel) * r + 0.05)]     # 先裁再變調，省掉大半重取樣時間
    y = pitch(x, r)
    if dur:
        y = y[: n_of(dur + rel)]
    return fade(peak_norm(y), att, rel)


def stretch(x, sec, rng, win=0.35):
    """隨機相位拉長（paulstretch）：把幾秒的長音拉成幾十秒的墊底，左右聲道相位不同。"""
    nw = n_of(win) // 2 * 2
    h = nw // 2
    w = np.hanning(nw + 1)[:-1] ** 0.5
    n = n_of(sec)
    J = n // h + 1
    out = np.zeros((n + nw, 2))
    pos = np.linspace(0, max(1, len(x) - nw - 1), J).astype(int)
    for j in range(J):
        M = np.abs(np.fft.rfft(pad(x[pos[j]:], nw) * w))
        for c in (0, 1):
            g = np.fft.irfft(M * np.exp(1j * rng.uniform(0, 2 * np.pi, len(M))), nw) * w
            out[j * h: j * h + nw, c] += g
    return out[:n] / (np.abs(out).max() + 1e-9)


def swell(n, a, r, floor=0.0):
    """兩端平滑的音量包絡（秒）。"""
    s = n / SR
    t = np.arange(n) / SR
    e = np.clip(t / a, 0, 1) * np.clip((s - t) / r, 0, 1)
    return floor + (1 - floor) * (0.5 - 0.5 * np.cos(np.pi * e))


def longpad(R, ins, m, t, dur, g, rng, att=2.0, rel=3.0, lpf=None, skip=0.4, take=3.5):
    y = stretch(note(ins, m, skip=skip)[: n_of(take)], dur, rng)
    if lpf:
        y = lp(y, lpf)
    R.add((y.T * swell(len(y), att, rel)).T, t, g)


# ---------- 打擊與合成 ----------
def taiko(rng, vel=1.0, r=1.0):
    n = n_of(1.1)
    a = note("timp", 38 + rng.uniform(-0.2, 0.2), 0.9, rng, 0.0005, 0.4)
    skin = bp(noise(n_of(0.09), rng), 250, 2600) * decay(n_of(0.09), 0.012)
    low = sat(sweep(n, 118 * r, 50 * r, 0.035) * decay(n, 0.16, attack=0.0015), 1.7)
    slap = peak_norm(lp(src(F(400866), 0.186, 0.25), 1800 + 2500 * vel))
    y = dsp.mix((pitch(a, r), -5), (peak_norm(skin), -12 + 5 * (vel - 1) * 4), (low, -2), (fade(slap, 0.0005, 0.12), -9))
    return peak_norm(y) * vel


def anvil(rng, r=0.5):
    x = peak_norm(src(F([386117, 340523, 319529][int(rng.integers(3))]), 0.0, 0.8))
    y = pitch(x, r)
    ring = modal(n_of(1.6), [214, 377, 561, 812, 1190, 1733], [0.5, 0.42, 0.33, 0.25, 0.17, 0.1], [1, 0.8, 0.7, 0.5, 0.35, 0.2], rng, 0.02)
    return dsp.mix((fade(y, 0.0005, 0.2), 0), (peak_norm(ring) * np.clip(np.arange(len(ring)) / 40, 0, 1), -11))


def growl(f, dur, rng, cut=(900, 180), drive=3.0):
    """低音鋸齒＋濾波包絡＋飽和。同一個音備三份輪流用。"""
    return _growl(round(f, 3), round(dur, 4), cut, drive, int(rng.integers(3)))


@functools.lru_cache(maxsize=256)
def _growl(f, dur, cut, drive, take, detune=0.006):
    rng = np.random.default_rng(take)
    n = n_of(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for d in (-detune, 0, detune):
        ph = rng.uniform(0, 6.28)
        for h in range(1, int(min(40, 2400 / f))):
            y += np.sin(2 * np.pi * f * (1 + d) * h * t + ph * h) / h
    y = peak_norm(y)
    a, b = lp(y, cut[0]), lp(y, cut[1])
    e = np.exp(-t / (dur * 0.28))
    y = a * e + b * (1 - e)
    return fade(sat(peak_norm(y), drive), 0.004, min(0.06, dur * 0.3))


def tick(rng, r=1.0):
    x = src(F(193058), [0.078, 0.158, 0.238][int(rng.integers(3))], 0.05)
    return fade(peak_norm(hp(pitch(x, r), 1200)), 0.0004, 0.02)


def cym(k, t0, dur, rev=False):
    x = hp(src(F(k), t0, dur), 300)
    x = fade(peak_norm(x), 0.02, 0.3)
    return x[::-1].copy() if rev else x


def riser(sec, rng, f0=300, f1=5200):
    n = n_of(sec)
    c = np.geomspace(f0, f1, n)
    out = [band_noise(n, rng, c, 0.55, 1.0) for _ in (0, 1)]
    e = np.linspace(0, 1, n) ** 2.6
    return fade(np.stack(out, 1) * e[:, None] / 5, 0.01, 0.05)


def brass(m, dur, rng, bright=2600, drive=2.6, short=False):
    """低音銅管齊奏：長號＋低音號＋法國號，疊起來再推一點飽和。"""
    lay = []
    for ins, dm, g in ((("bonest", 0, 0), ("tubast", -12, -2), ("hornst", 0, -3), ("bonest", -12, -5)) if short
                       else (("bone", 0, 0), ("tuba", -12, -2), ("horn", 0, -3), ("bone", -12, -4), ("bone", 7, -9))):
        lay.append((note(ins, m + dm + rng.uniform(-0.06, 0.06), dur, rng, 0.01 if short else 0.05, 0.25), g, rng.uniform(0, 0.012)))
    y = dsp.mix(*lay)
    return peak_norm(lp(sat(peak_norm(y), drive), bright))


def ob(R, ins, seq, step, t0, g, rng, dur=0.2, accent=(), pan=0.0, hum=0.004):
    """固定音型：seq 每格一個 MIDI 音高或 None。"""
    for i, m in enumerate(seq):
        if m is None:
            continue
        v = 0 if (i % 16) in accent else -6.5
        R.add(note(ins, m, dur, rng, 0.001, 0.09), t0 + i * step + rng.uniform(0, hum), g + v + rng.uniform(-1, 0.5), pan)


# ---------- 環境 ----------
def bed(R, key, g, rng, glen=7.0, t0=0.0, t1=None, f=None, mono=False, flat=0.0):
    """長錄音切成片段隨機重排，等功率重疊相加成一圈；左右取不同片段，聲場就有寬度。"""
    x = src(F(key), t0, None if t1 is None else t1 - t0)
    if f:
        x = f(x)
    if flat:
        x = x / (dsp.env_follow(x, 0.35, 0.8) / np.abs(x).max() + 0.03) ** flat
    x = x / (np.sqrt(np.mean(x ** 2)) + 1e-9) * 0.1
    glen = min(glen, len(x) / SR * 0.8)
    J = max(2, int(round(R.n / SR / (glen / 2))))
    hop = R.n / J
    m = int(hop * 2)
    w = np.sin(np.pi * (np.arange(m) + 0.5) / m)
    out = np.zeros((R.n, 2))
    for c in range(1 if mono else 2):
        last = -1e9
        for j in range(J):
            for _ in range(12):
                a = int(rng.integers(0, max(1, len(x) - m)))
                if abs(a - last) > hop * 0.4:
                    break
            last = a
            ring_add(out[:, c], pad(x[a: a + m], m) * w, int(j * hop))
    if mono:
        out[:, 1] = out[:, 0]
    R.x += out * db(g)


def lfo(R, rng, depth=0.35, k=(1, 2, 3)):
    """整圈週期的緩慢起伏（風勢）。"""
    t = np.arange(R.n) / R.n
    for c in (0, 1):
        m = sum(np.sin(2 * np.pi * (h * t + rng.random())) / h for h in k)
        R.x[:, c] *= db(6 * depth * m / 1.4)


def hollow(freqs, q=9):
    """空腔共鳴：走廊、管道裡的風。"""
    return lambda x: sum(eq(x, "bp", f, 0, q) * a for f, a in freqs)


@reg("amb_ward", 34, "amb", -38)
def amb_ward(rng, sec):
    R = Ring(sec)
    bed(R, 407029, 0, rng, 8, f=lambda x: dewhistle(lp(hp(x, 60), 620)), flat=0.4)
    bed(R, 182904, -8, rng, 8, f=lambda x: dewhistle(lp(hp(x, 90), 1100, 1)), flat=0.7)
    lfo(R, rng, 0.5)
    bed(R, 394731, -11, rng, 9, f=lambda x: lp(hp(x, 45), 260))
    bed(R, 361414, -14, rng, 9, f=lambda x: hp(lp(x, 4500), 900), flat=0.6)
    D = Ring(sec)       # 隔壁房間的動靜：先丟進濕聲道，只留殘響
    for t, k, a, d, r, g, p in ((4.2, 418009, 1.39, 0.3, 1.0, -9, -0.5), (11.6, 164494, 0.87, 0.5, 0.62, -7, 0.6), (13.9, 418009, 2.35, 0.3, 0.9, -11, -0.4),
                                (21.3, 340567, 0.32, 0.4, 0.55, -13, 0.3), (24.8, 418009, 3.39, 0.3, 1.1, -10, -0.6), (29.4, 248258, 0.33, 0.7, 0.6, -10, 0.7)):
        D.add(fade(pitch(peak_norm(lp(src(F(k), a, d), 2600)), r), 0.003, 0.1), t, g - 16, p)
    return R.x + D.wet(hall(11, 1.9, 0.3, 0.03, 2600), -3)


@reg("amb_corridor", 36, "amb", -37)
def amb_corridor(rng, sec):
    R = Ring(sec)
    pipe = hollow([(98, 1.0), (147, 0.8), (233, 0.55), (349, 0.3)])
    bed(R, 407025, 0, rng, 9, f=lambda x: pipe(dewhistle(x)), flat=0.3)
    bed(R, 182923, -6, rng, 8, f=lambda x: dewhistle(lp(hp(x, 120), 800, 1)), flat=0.5)
    lfo(R, rng, 0.6)
    bed(R, 434344, -19, rng, 6, f=lambda x: hp(lp(x, 3000), 180), mono=True)
    bed(R, 394731, -12, rng, 9, f=lambda x: lp(hp(x, 45), 200))
    D = Ring(sec)
    groan = lambda r: fade(lp(pitch(peak_norm(src(F(172407), 0.8, 1.4)), r), 1500), 0.3, 0.8)
    D.add(groan(0.30), 7.0, -26, -0.4).add(groan(0.36), 23.5, -29, 0.5)
    D.add(fade(peak_norm(lp(src(F(406197), 0.15, 0.6), 700)), 0.002, 0.3), 16.2, -29, 0.2)
    D.add(fade(pitch(peak_norm(lp(src(F(340567), 0.84, 0.4), 1500)), 0.7), 0.002, 0.2), 30.8, -32, -0.6)
    return R.x + D.wet(hall(12, 3.0, 0.35, 0.04, 2400), 0)


@reg("amb_basement", 32, "amb", -34)
def amb_basement(rng, sec):
    R = Ring(sec)
    bed(R, 362431, 0, rng, 7, f=lambda x: lp(hp(x, 32), 900))
    bed(R, 253628, -5, rng, 8, f=lambda x: lp(hp(x, 40), 1600, 1))
    bed(R, 395883, -10, rng, 6, 0, 14.0, f=lambda x: hp(lp(x, 2600), 90))
    t = np.arange(R.n) / SR       # 50 Hz 的整數倍在 32 秒內剛好整圈，馬達哼聲不會有接點
    hum = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in ((50, 1, 0), (100, 0.7, 1.1), (150, 0.22, 2), (200, 0.3, 0.4), (300, 0.1, 1), (24.5, 0.5, 0.2)))
    beat = 1 + 0.25 * np.sin(2 * np.pi * 7 * t / sec) + 0.12 * np.sin(2 * np.pi * 19 * t / sec)
    R.x += (hum * beat * 0.045)[:, None]
    st = fade(peak_norm(lp(hp(dewhistle(src(F(333449), 1.0, 3.2), 1800, 9000), 800), 7000)), 0.12, 2.4)
    D = Ring(sec)
    D.add(st, 5.0, -25, 0.6).add(pitch(st, 0.85), 18.6, -27, -0.5)
    for a, g in ((2.1, -26), (9.8, -29), (13.0, -25), (22.7, -28), (27.9, -26)):
        D.add(fade(pitch(peak_norm(lp(src(F(340567), 1.26, 0.4), 1800)), rng.uniform(0.6, 0.95)), 0.001, 0.2), a, g, rng.uniform(-0.8, 0.8))
    return R.x + D.x * db(-4) + D.wet(hall(13, 2.4, 0.4, 0.02, 3200), -2)


@reg("amb_forest", 36, "amb", -35)
def amb_forest(rng, sec):
    R = Ring(sec)
    bed(R, 405139, 0, rng, 9, f=lambda x: eq(dewhistle(hp(x, 70)), "hs", 5000, -5))
    bed(R, 405140, -3, rng, 8, f=lambda x: eq(dewhistle(hp(x, 90)), "hs", 5000, -5))
    bed(R, 407012, -5, rng, 8, f=lambda x: dewhistle(lp(hp(x, 45), 300)), flat=0.3)
    lfo(R, rng, 0.8)
    D = Ring(sec)
    ow = denoise(src(F(398734), 1.05, 2.2), src(F(398734), 0, 0.8), 1.5, 0.05)
    D.add(fade(peak_norm(bp(ow, 200, 1500)), 0.03, 0.4), 12.0, -29, 0.55)
    for a, k, s, g, p in ((5.4, 144890, 1.0, -35, -0.7), (20.6, 144945, 0.335, -36, 0.4), (30.1, 354102, 0.24, -37, -0.3)):
        D.add(fade(lp(peak_norm(src(F(k), s, 0.3)), 4200), 0.001, 0.1), a, g, p)
    return R.x + D.x * db(-6) + D.wet(hall(14, 1.8, 0.25, 0.06, 2600), -6)


# ---------- 配樂 ----------
# 動作配樂的目標倍頻帶：63 Hz 以下讓給槍聲與爆炸
ACTION = (-13, -3, 0, -1, -3, -5, -9, -14, -19, -30)


def finish(R, ir, wet, tgt, thr=-20, ratio=1.8, drive=1.15):
    """整體：殘響、黏合壓縮、輕飽和。"""
    y = R.x + R.wet(ir, wet)
    y = circ(lambda z: hp(z, 28), y)
    y = match(y, tgt)
    y = y / (np.sqrt((y ** 2).mean()) + 1e-9) * db(-19)
    y = circ(lambda z: comp(z, thr, ratio, 0.012, 0.22), y)
    return np.stack([circ(lambda z: sat(z, drive), y[:, c]) for c in (0, 1)], 1)


@reg("music_menu", 48, "music", -28, 112)
def music_menu(rng, sec):
    R = Ring(sec)
    # Dm9 – B♭maj7/D – Gm/D – A7sus♭9：持續 D 低音，每 12 秒換和弦
    chords = [(38, 45, 53, 64), (38, 46, 53, 57), (38, 43, 50, 58), (38, 45, 52, 58)]
    for b, ch in enumerate(chords):
        t = b * 12.0 - 1.5
        for m, ins, g in zip(ch, ("csus", "csus", "vasus", "vasus"), (-10, -13, -15, -18)):
            longpad(R, ins, m, t, 15.0, g, rng, 3.0, 3.5, 2600)
        longpad(R, "vntrem", ch[3] + 12, t + 3, 10.0, -22, rng, 4.0, 4.0, 6500)
    for k in range(24):        # 低頻脈動：兩秒一下，偶數下較輕
        g = -9 if k % 2 == 0 else -14
        R.add(growl(73.42, 1.1, rng, (420, 110), 1.6), k * 2.0, g - 7)
        R.add(peak_norm(sweep(n_of(0.7), 62, 36.7, 0.05) * decay(n_of(0.7), 0.2, attack=0.006)), k * 2.0, g - 4)
    # 獨奏大提琴動機：A – B♭ – A – F – E，尾句停在 C♯
    for t, m, d, g in ((6, 57, 3.6, -15), (9.8, 58, 2.0, -16), (12, 57, 4.5, -15), (18, 53, 3.0, -16), (21.2, 52, 3.2, -17), (26, 50, 5.0, -16), (33, 53, 2.6, -16), (36, 52, 4.0, -15), (40.5, 49, 5.5, -16)):
        R.add(fade(note("csus", m, d, rng, 0.35, 1.2), 0.3, 0.9), t, g, -0.18)
    gong = stretch(src(F(375543), 0.2, 6.0), 20.0, rng)
    R.add((lp(gong, 1800).T * swell(len(gong), 7, 9)).T, 2, -23).add((lp(gong, 1200).T * swell(len(gong), 8, 8)).T, 26, -25)
    R.add(cym(375528, 0.0, 5.0), 43.0, -31)
    return finish(R, hall(21, 4.2, 0.4), -9, (-14, -4, -1, 0, -2, -6, -11, -18, -27, -40))


@reg("music_calm", 64, "music", -33, 96)
def music_calm(rng, sec):
    R = Ring(sec)
    for t, m, ins, g, d in ((-6, 38, "csus", -9, 44), (26, 38, "ctrem", -11, 44), (-4, 38, "tuba", -20, 34), (30, 39, "csus", -17, 20), (14, 45, "vasus", -18, 24), (46, 44, "vasus", -19, 22), (58, 45, "vasus", -20, 18)):
        longpad(R, ins, m, t, d, g, rng, 8.0, 10.0, 1500)
    # 小二度音群，慢慢浮上來又退掉
    for t, a, b, g in ((9, 74, 75, -27), (28, 69, 70, -28), (45, 76, 77, -28)):
        longpad(R, "vntrem", a, t, 13, g, rng, 6, 6, 4200)
        longpad(R, "vntrem", b, t + 1.5, 11, g - 2, rng, 6, 5, 4200)
    for t, m, g in ((17, 46, -21), (20.5, 45, -22), (49, 43, -22), (52.5, 45, -23)):
        R.add(fade(lp(note("hornm", m, 3.2, rng, 0.2, 1.4), 1100), 0.2, 1.2), t, g, 0.3)
    for t, m in ((12.0, 50), (12.75, 53), (14.25, 52), (36.0, 50), (36.75, 57), (38.25, 56), (57.0, 45), (58.5, 44)):
        for j in range(4):
            R.add(note("cpizz", m - 12, 1.4, rng, 0.001, 0.5), t + j * 0.75, -20 - 7 * j, 0.5 * (-1) ** j)
    metal = stretch(src(F(411370), 0.3, 7.0), 26, rng, 0.6)
    R.add((hp(lp(metal, 3200), 200).T * swell(len(metal), 10, 10)).T, 4, -24).add((hp(lp(metal, 2400), 160).T * swell(len(metal), 11, 11)).T, 38, -25)
    scr = stretch(peak_norm(src(F(395041), 0.6, 2.6)), 9, rng, 0.2)
    R.add((lp(scr, 2600).T * swell(len(scr), 4, 4)).T, 24, -31, 0).add((lp(scr, 2000).T * swell(len(scr), 4, 4)).T, 55, -33)
    for k in range(8):
        R.add(lp(taiko(rng, 0.8, 0.8), 260), k * 8.0, -15).add(lp(taiko(rng, 0.7, 0.8), 260), k * 8.0 + 0.62, -20)
    return finish(R, hall(22, 5.0, 0.35), -6, (-14, -5, -1, 0, -2, -7, -13, -21, -31, -44))


def drums(R, bar, t0, bars, rng, level=0.0, half=False):
    s = bar / 16
    for b in range(bars):
        t = t0 + b * bar
        hits = ((0, 1.0), (10, 0.8)) if half else ((0, 1.0), (3, 0.62), (6, 0.9), (8, 0.5), (11, 0.62), (14, 0.78))
        for k, v in hits:
            R.add(taiko(rng, v), t + k * s, -7 + level + to_db(v), rng.uniform(-0.15, 0.15))
        if not half:
            for k in (4, 12):
                x = src(F([375365, 375367][k // 12]), 0, 0.4)
                R.add(fade(peak_norm(hp(x, 180)), 0.0005, 0.15), t + k * s, -17 + level, 0.12)
            for k in (2, 5, 7, 9, 13, 15):
                R.add(taiko(rng, 0.35, 1.7), t + k * s, -20 + level, 0.35 * (-1) ** k)


@reg("music_combat", 64, "music", -23, 112)
def music_combat(rng, sec):
    bar = 2.0
    s = bar / 16
    R = Ring(sec)
    acc = (0, 3, 6, 8, 11, 14)
    roots = {0: 38, 1: 38, 2: 38, 3: 38, 4: 38, 5: 38, 6: 39, 7: 37}
    prog = [38, 38, 34, 34, 43, 43, 45, 45]        # Dm Dm B♭ B♭ Gm Gm A A
    for sec_i, (b0, kind) in enumerate(((0, "a"), (8, "b"), (16, "break"), (24, "c"))):
        for b in range(8):
            t = (b0 + b) * bar
            r = roots[b] if kind in ("a", "break") else prog[b]
            top = r + 12 if r + 12 < 58 else r
            if kind == "break":
                for k in (0, 4, 8, 12):
                    R.add(growl(55 * 2 ** ((r - 33) / 12), 0.42, rng, (520, 120), 2.2), t + k * s, -15)
                for k in range(16):
                    R.add(tick(rng, 1.0 if k % 4 else 0.8), t + k * s, -29 - (3 if k % 2 else 0), 0.5 * (-1) ** (k // 2))
                continue
            pat = [top, r, r, top + 3, r, r, top + 2, r, top, r, r, top + 3, r, r, top + 5 if b % 4 == 3 else top + 1, r]
            ob(R, "cspic", pat, s, t, -10, rng, 0.17, acc, -0.25)
            if kind == "c":
                ob(R, "vaspic", [m + 12 for m in pat], s, t, -15, rng, 0.15, acc, 0.35)
            for k in range(0, 16, 2):
                g = -12 if k in (0, 6, 8, 14) else -17
                R.add(growl(55 * 2 ** ((r - 33) / 12), 0.21, rng, (780, 170), 2.6), t + k * s, g)
            for k in range(16):
                R.add(tick(rng, 1.0 if k % 4 else 0.85), t + k * s, -28 - (4 if k % 2 else 0), 0.4)
        if kind != "break":
            drums(R, bar, b0 * bar, 8, rng, 0 if kind != "a" else -1)
        else:
            drums(R, bar, b0 * bar, 8, rng, -3, half=True)
    for b in (8, 10, 12, 14, 24, 26, 28, 30):       # 銅管短句
        m = prog[b % 8] if prog[b % 8] >= 38 else prog[b % 8] + 12
        R.add(brass(m, 0.35, rng, 3000, short=True), b * bar, -11).add(brass(m, 0.25, rng, 2600, short=True), b * bar + 3 * s, -15)
        R.add(brass(m + (1 if b % 4 == 2 else 0), 1.1, rng, 2000), (b + 1) * bar + 8 * s, -16)
    for b in range(16, 24, 2):
        longpad(R, "vntrem", (74, 75, 77, 81)[(b - 16) // 2], b * bar, 5.0, -23, rng, 2.5, 1.6, 6000, 0.3, 2.5)
        longpad(R, "ctrem", (50, 51, 50, 49)[(b - 16) // 2], b * bar, 5.0, -18, rng, 1.8, 1.6, 2600, 0.3, 2.5)
    for b in range(8, 16, 4):
        longpad(R, "vatrem", 76 if b == 8 else 79, b * bar, 8.6, -25, rng, 3.0, 1.5, 6000, 0.3, 3)
    for b in range(24, 32, 4):
        longpad(R, "vntrem", 74 if b == 24 else 81, b * bar, 8.6, -20, rng, 2.0, 1.2, 7000, 0.3, 3)
    for b, p in ((0, 0.4), (4, -0.4), (8, 0.3), (15.5, 0.5), (16, -0.5), (20, 0.5), (24, -0.3), (28, 0.4)):
        R.add(anvil(rng, rng.uniform(0.42, 0.6)), b * bar, -17, p)
    R.add(riser(4.0, rng), 22 * bar, -13).add(riser(2.0, rng), 7 * bar, -18).add(riser(2.0, rng), 31 * bar, -16)
    R.add(cym(375518, 0.5, 3.0), 22.5 * bar, -21).add(cym(375528, 0, 4.0), 24 * bar, -24, 0.3).add(cym(375528, 0, 4.0), 0, -25, -0.3)
    for b in (7, 15, 31):        # 段落尾的小鼓與大鼓過門
        for k in range(8):
            R.add(taiko(rng, 0.45 + 0.07 * k, 1.15 - 0.03 * k), b * bar + (8 + k) * s, -9, 0.4 * (-1) ** k)
    return finish(R, hall(23, 2.2, 0.35, 0.015), -15, ACTION, -18, 2.2, 1.35)


@reg("music_boss", 55.65, "music", -21.5, 112)
def music_boss(rng, sec):
    bar = sec / 32
    s = bar / 16
    R = Ring(sec)
    prog = [38, 38, 39, 38, 38, 41, 39, 37]
    for b in range(32):
        t, r, blk = b * bar, prog[b % 8], b // 8
        full = blk != 2
        f = 55 * 2 ** ((r - 33) / 12)
        for k in (range(16) if full else range(0, 16, 2)):
            g = -11 if k in (0, 3, 6, 10, 12) else -18
            R.add(growl(f / 2 if k % 8 == 0 else f, s * 1.4, rng, (1100, 220), 4.5), t + k * s, g - (0 if full else 3))
        if full:
            pat = [r + 12, r, r + 13, r, r + 12, r, r + 15, r, r + 12, r, r + 13, r, r + 12, r + 10, r + 7, r]
            ob(R, "cspic", pat, s, t, -12, rng, 0.14, (0, 2, 4, 6, 8, 10, 12, 14), -0.3)
            if blk in (1, 3):
                ob(R, "vaspic", [m + 12 for m in pat], s, t, -16, rng, 0.13, (0, 6, 12), 0.35)
        for k, v in (((0, 1.0), (6, 0.9), (8, 0.55), (10, 0.95), (14, 0.6)) if full else ((0, 1.0), (8, 0.7))):
            R.add(taiko(rng, v, 0.88), t + k * s, -5 + to_db(v), rng.uniform(-0.2, 0.2))
        for k in ((4, 12) if full else (12,)):      # 鐵板敲擊當小鼓
            R.add(anvil(rng, 0.62), t + k * s, -15, 0.25 * (-1) ** (k // 4))
            R.add(fade(peak_norm(hp(src(F(375396), 0, 0.4), 150)), 0.0005, 0.2), t + k * s, -16)
        for k in range(16):       # 履帶般的齒輪聲
            R.add(tick(rng, 0.62), t + k * s, -24 - (5 if k % 2 else 0) - (k % 3), 0.55 * (-1) ** k)
    for b, m, d in ((0, 38, 3.2), (4, 39, 3.0), (8, 38, 3.2), (12, 41, 3.0), (16, 38, 4.5), (20, 37, 4.5), (24, 38, 3.2), (28, 39, 3.0)):
        y = brass(m, d, rng, 1900, 4.5)
        e = curve(len(y), [(0, 0.5), (0.12, 1.0), (0.5, 0.75), (d * 0.7, 0.9), (d + 0.25, 0.0)])
        R.add(y * e, b * bar, -8).add(peak_norm(sweep(n_of(2.2), 74, 30, 0.2) * decay(n_of(2.2), 0.7, attack=0.01)), b * bar, -9)
    for b in range(16, 24, 2):
        longpad(R, "vntrem", (74, 75, 78, 81)[(b - 16) // 2], b * bar, 4.6, -20, rng, 2.0, 1.0, 7000, 0.3, 2.5)
        longpad(R, "vntrem", (75, 76, 79, 82)[(b - 16) // 2], b * bar, 4.6, -23, rng, 2.4, 1.0, 7000, 0.3, 2.5)
    for b in (8, 24):
        longpad(R, "vatrem", 76, b * bar, 7.2, -22, rng, 2.0, 1.2, 7000, 0.3, 3)
        longpad(R, "vatrem", 79, (b + 4) * bar, 7.2, -22, rng, 2.0, 1.2, 7000, 0.3, 3)
    R.add(riser(3.4, rng), 22 * bar, -11).add(riser(1.7, rng), 31 * bar, -14)
    R.add(cym(375519, 0.3, 3.0), 22.2 * bar, -19).add(cym(375528, 0, 4), 24 * bar, -22).add(cym(375528, 0, 4), 8 * bar, -24).add(cym(375528, 0, 4), 0, -23)
    for b in (7, 15, 23, 31):
        for k in range(8):
            R.add(taiko(rng, 0.5 + 0.06 * k, 1.0), b * bar + (8 + k) * s, -8, 0.4 * (-1) ** k)
    return finish(R, hall(24, 1.9, 0.35, 0.012), -15, ACTION, -17, 2.4, 1.6)


# ---------- 過場重音、任務提示（單發）----------
def oneshot(R, ir, wet, drive=1.3, tgt=None):
    y = hp(R.x + R.wet(ir, wet), 28)
    if tgt:
        y = match(y, tgt, 0.7, False)
    y = y / (np.abs(y).max() + 1e-9)
    y = np.stack([sat(y[:, c], drive) for c in (0, 1)], 1)
    return fade(y, 0, min(1.5, len(y) / SR * 0.35))


@reg("st_combat", 3.6, "music", -18, 128, False)
def st_combat(rng, sec):
    R = Ring(sec + 4)
    R.add(taiko(rng, 1.0, 0.8), 0, 0).add(anvil(rng, 0.45), 0, -7, 0.3).add(brass(38, 0.9, rng, 2400, 3.5, True), 0, -5)
    R.add(brass(39, 0.8, rng, 2000, 3.0, True), 0.01, -10).add(taiko(rng, 0.9, 0.9), 0.36, -4).add(taiko(rng, 1.0, 0.75), 0.6, -1)
    longpad(R, "vntrem", 74, 0.02, 2.4, -17, rng, 0.05, 1.8, 7000, 0.2, 1.2)
    longpad(R, "vntrem", 75, 0.02, 2.4, -19, rng, 0.05, 1.8, 7000, 0.2, 1.2)
    return oneshot(R, hall(31, 2.4, 0.35, 0.01), -12, 1.6, (-9, -1, 0, -2, -3, -5, -8, -13, -19, -30))[: n_of(sec)]


@reg("st_boss", 6.0, "music", -15, 128, False)
def st_boss(rng, sec):
    R = Ring(sec + 4)
    y = brass(38, 3.6, rng, 2300, 6.0)
    R.add(y * curve(len(y), [(0, 0.8), (0.1, 1), (0.6, 0.7), (2.6, 0.8), (3.85, 0)]), 0, 0).add(brass(39, 3.4, rng, 1500, 4.0), 0.03, -8)
    R.add(taiko(rng, 1.0, 0.7), 0, 0).add(anvil(rng, 0.33), 0, -6, -0.3)
    R.add(peak_norm(sweep(n_of(4), 80, 27, 0.4) * decay(n_of(4), 1.2, attack=0.01)), 0, -3)
    R.add(fade(peak_norm(src(F(375531), 0.0, 5.0)), 0.001, 2.0), 0, -11)
    return oneshot(R, hall(32, 3.2, 0.35, 0.01), -12, 1.8, (-7, 0, 0, -2, -3, -6, -10, -16, -24, -36))[: n_of(sec)]


@reg("st_win", 7.0, "music", -21, 128, False)
def st_win(rng, sec):
    R = Ring(sec + 4)
    for m, ins, t, g in ((38, "csus", 0, -8), (45, "csus", 0.1, -10), (50, "horn", 0.35, -9), (57, "horn", 1.4, -11), (62 - 12, "vasus", 0.5, -14), (54, "horn", 2.6, -11)):
        R.add(fade(note(ins, m, 4.6 - t * 0.5, rng, 0.35, 1.8), 0.3, 1.6), t, g, rng.uniform(-0.3, 0.3))
    longpad(R, "vntrem", 74, 1.0, 5.5, -23, rng, 2.2, 2.4, 5200)
    longpad(R, "vntrem", 81, 2.0, 4.8, -26, rng, 2.2, 2.2, 5200)
    R.add(lp(taiko(rng, 0.8, 0.75), 300), 0, -8)
    R.add(cym(375528, 0, 5.0), 2.4, -29)
    return oneshot(R, hall(33, 4.0, 0.4), -9, 1.1)[: n_of(sec)]


@reg("st_dead", 5.5, "music", -19, 128, False)
def st_dead(rng, sec):
    R = Ring(sec + 4)
    n = n_of(4.6)
    t = np.arange(n) / SR
    g = src(F(375537), 0.0, 5.0)
    R.add(lp(fade(peak_norm(pitch(g, 0.62)), 0.002, 2.0), 1400), 0, -3)
    ph = 2 * np.pi * np.cumsum(73.4 * 2 ** (-np.minimum(t, 3.4) * 2.2 / 12)) / SR       # 音高慢慢沉下去
    dr = sum(np.sin(h * ph + h) / h for h in range(1, 9))
    R.add(lp(peak_norm(dr), 500) * swell(n, 0.05, 3.0), 0, -7)
    for m, gg in ((50, -12), (51, -14), (45, -13)):
        longpad(R, "ctrem", m, 0, 4.6, gg, rng, 0.2, 3.2, 1300, 0.3, 2.5)
    R.add(lp(taiko(rng, 1.0, 0.6), 400), 0, -2)
    return oneshot(R, hall(34, 4.2, 0.3), -8, 1.2)[: n_of(sec)]


@reg("st_scare", 2.6, "music", -18, 128, False)
def st_scare(rng, sec):
    R = Ring(sec + 3)
    for m, p in ((81, -0.5), (82, 0.5), (76, -0.2), (77, 0.3)):
        x = note("vntrem", m, 1.5, rng, 0.003, 0.9, 0.3)
        k = np.arange(len(x))
        bend = np.interp(k, [0, len(x)], [0, 0.10 * SR * 0.5])     # 往上滑一點，弓壓越來越緊
        R.add(np.interp(np.clip(k + bend, 0, len(x) - 1), k, x) * decay(len(x), 0.7, hold=0.25), 0, -9, p)
    R.add(anvil(rng, 0.8), 0, -7).add(taiko(rng, 1.0, 0.8), 0, -3)
    R.add(fade(hp(pitch(peak_norm(src(F(395041), 0.70, 0.9)), 1.2), 500), 0.002, 0.5), 0, -12)
    return oneshot(R, hall(35, 2.4, 0.45, 0.008), -11, 1.5)[: n_of(sec)]


@reg("st_objective", 2.8, "ui", -27, 128, False)
def st_objective(rng, sec):
    R = Ring(sec + 3)
    R.add(lp(taiko(rng, 0.9, 0.8), 420), 0, -2)
    for j, (m, t) in enumerate(((50, 0.0), (57, 0.16))):
        R.add(note("cpizz", m - 12, 0.9, rng, 0.001, 0.5), t, -5 - 2 * j, 0.2)
        R.add(lp(fade(note("hornm", m, 1.0, rng, 0.05, 0.8), 0.05, 0.7), 1500), t, -11, -0.2)
    return oneshot(R, hall(36, 2.2, 0.4), -9, 1.1)[: n_of(sec)]


@reg("st_done", 3.0, "ui", -27, 128, False)
def st_done(rng, sec):
    R = Ring(sec + 3)
    for j, (m, t) in enumerate(((50, 0.0), (54, 0.14), (57, 0.28))):
        R.add(note("cpizz", m - 12, 1.0, rng, 0.001, 0.6), t, -4, 0.3 * (j - 1))
        R.add(lp(fade(note("horn", m, 1.3 - t, rng, 0.05, 0.9), 0.04, 0.8), 2000), t, -10, 0.2 * (1 - j))
    R.add(lp(taiko(rng, 0.7, 0.9), 350), 0, -6)
    return oneshot(R, hall(37, 2.4, 0.4), -9, 1.1)[: n_of(sec)]


@reg("st_checkpoint", 2.2, "ui", -30, 128, False)
def st_checkpoint(rng, sec):
    R = Ring(sec + 3)
    R.add(note("cpizz", 38, 1.2, rng, 0.001, 0.7), 0, -3).add(note("cpizz", 45, 1.0, rng, 0.001, 0.6), 0.11, -7, 0.2)
    R.add(lp(taiko(rng, 0.7, 0.85), 260), 0, -5)
    return oneshot(R, hall(38, 2.0, 0.4), -10, 1.05)[: n_of(sec)]


# ---------- 輸出 ----------
def make(job):
    name, out = job
    sp = REG[name]
    dsp.USED.clear()
    y = sp["fn"](np.random.default_rng(zlib.crc32(name.encode())), sp["sec"])
    y = y - (y.mean(0) if sp["loop"] else 0)
    y = peak_norm(y, -1)
    target = -17.0 if sp["bus"] == "music" else -23.0
    g = target - lufs(y)
    if g > 0:
        y = circ(lambda z: limiter(z * db(min(g, 8)), -1.2), y)
    if sp["loop"]:
        n = len(y)
        k = n_of(PRE)
        z = np.concatenate([y[-k:], y, y[:k]])
    else:
        z = y
    f = out / "loops" / f"{name}.mp3"
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{sp['kbps']}k",
                        "-joint_stereo", "1", str(f)], input=z.astype("<f4").tobytes(), capture_output=True)
    if r.returncode:
        raise RuntimeError(r.stderr.decode("utf-8", "replace")[:300])
    d = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True).stdout
    d = np.frombuffer(d, "<f4").reshape(-1, 2).astype(float)
    m = d.mean(1)
    P = np.abs(np.fft.rfft(m[: 1 << 21] * np.hanning(len(m[: 1 << 21])))) ** 2
    fr = np.fft.rfftfreq(len(m[: 1 << 21]), 1 / SR)
    body = d[n_of(PRE): n_of(PRE) + n_of(sp["sec"])] if sp["loop"] else d
    L = lufs(body) if sp["loop"] else dsp.loud(body, 0.4)
    row = dict(name=name, file=f.name, bus=sp["bus"], ms=round(len(d) / SR * 1000), kb=round(f.stat().st_size / 1024, 1),
               peak=round(float(to_db(np.abs(d).max())), 2), loud=round(L, 1), gain=round(sp["L"] - L, 2),
               on10=round(float(np.argmax(np.abs(m) >= 0.1 * np.abs(m).max()) / SR * 1000), 1), on1=0.0, dc=round(float(to_db(abs(m.mean()))), 0),
               cent=int((fr * P).sum() / P.sum()), low=round(float(10 * np.log10(P[fr < 150].sum() / P.sum())), 0),
               width=round(float(10 * np.log10(((d[:, 0] - d[:, 1]) ** 2).mean() / ((d[:, 0] + d[:, 1]) ** 2).mean() + 1e-9)), 1))
    if sp["loop"]:
        row["loop"] = [PRE, round(PRE + n / SR, 6)]
        w = n_of(0.1)
        a, b = d[k - w: k + w], d[k + n - w: k + n + w]
        row["seam"] = round(float(10 * np.log10(((a - b) ** 2).mean() / (a ** 2).mean())), 1)     # 頭尾重疊段的差異，只剩編碼雜訊才對
    row["src"] = sorted(dsp.USED)
    return row


def build(pat, out, workers):
    (out / "loops").mkdir(parents=True, exist_ok=True)
    jf = out / "loops.json"
    rows = json.loads(jf.read_text(encoding="utf-8")) if jf.exists() else {}
    rows = {k: v for k, v in rows.items() if k in REG}
    bad = 0
    names = sorted((n for n in REG if re.search(pat, n)), key=lambda n: -REG[n]["sec"])
    with ProcessPoolExecutor(min(workers, max(1, len(names)))) as ex:
        for n, fu in [(n, ex.submit(make, (n, out))) for n in names]:
            try:
                rows[n] = fu.result()
                r = rows[n]
                print(f"{n:15s} {r['ms'] / 1000:5.1f}s {r['kb']:6.0f}K 峰值 {r['peak']} 響度 {r['loud']} 增益 {r['gain']} 重心 {r['cent']} 低頻 {r['low']} 寬度 {r['width']} 接點差 {r.get('seam', '-')}", flush=True)
            except Exception as e:
                bad += 1
                print(f"失敗 {n}：{type(e).__name__} {e}", flush=True)
    jf.write_text(json.dumps({n: rows[n] for n in REG if n in rows}, ensure_ascii=False), encoding="utf-8")
    return bad
