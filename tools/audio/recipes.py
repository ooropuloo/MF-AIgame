# -*- coding: utf-8 -*-
"""短音配方。每個函式回傳單聲道陣列；起音對齊、響度、限幅、量化由 build.py 統一處理。

snd(名稱, 變化數, 類別, L)：L 是播放時的目標響度（K 加權、最大聲 100 ms、在參考距離），
檔案本身存到接近滿刻度，差額寫進 manifest 的增益。
"""
import numpy as np

from dsp import (SR, align, band_noise, bp, comp, conv, curve, db, decay, denoise, dewhistle, eq, fade, gate, hp,
                 limiter, loopify, lp, mix, modal, n_of, noise, onsets, pad, peak_norm, pink, pitch, ring_add, sat,
                 shift, small_ir, src, sweep, tone)

REG = {}

# bus、ref 參考距離（公尺，0＝不走方位）、roll 衰減、max 聽得到的最遠距離、prio 搶佔優先權、pv 隨機變調幅度、wet 殘響送出
CATS = {
    "gun_self": dict(bus="sfx", ref=0, roll=0, max=0, prio=10, pv=0.018, wet=0.9),
    "gun_near": dict(bus="sfx", ref=6, roll=0.7, max=160, prio=8, pv=0.03, wet=1.0),
    "gun_far": dict(bus="sfx", ref=40, roll=0.8, max=420, prio=7, pv=0.04, wet=0.55),
    "mech": dict(bus="sfx", ref=0, roll=0, max=0, prio=5, pv=0.03, wet=0.25),
    "reload": dict(bus="sfx", ref=2, roll=1.2, max=30, prio=7, pv=0.02, wet=0.3),
    "impact": dict(bus="sfx", ref=3, roll=1.1, max=70, prio=4, pv=0.07, wet=0.6),
    "whiz": dict(bus="sfx", ref=2, roll=0.8, max=25, prio=6, pv=0.1, wet=0.35),
    "casing": dict(bus="sfx", ref=1.5, roll=1.3, max=15, prio=1, pv=0.08, wet=0.35),
    "step": dict(bus="sfx", ref=2, roll=1.1, max=32, prio=3, pv=0.05, wet=0.35),
    "foley": dict(bus="sfx", ref=1.5, roll=1.2, max=20, prio=2, pv=0.06, wet=0.25),
    "prop": dict(bus="sfx", ref=3, roll=1.0, max=60, prio=6, pv=0.04, wet=0.7),
    "boom": dict(bus="sfx", ref=7, roll=0.75, max=400, prio=10, pv=0.05, wet=0.8),
    "voice": dict(bus="voice", ref=3, roll=1.0, max=45, prio=6, pv=0.04, wet=0.55),
    "self_v": dict(bus="voice", ref=0, roll=0, max=0, prio=9, pv=0.03, wet=0.2),
    "ui": dict(bus="ui", ref=0, roll=0, max=0, prio=9, pv=0.0, wet=0.0),
    "hit": dict(bus="ui", ref=0, roll=0, max=0, prio=9, pv=0.03, wet=0.0),
    "tank": dict(bus="sfx", ref=8, roll=0.8, max=260, prio=9, pv=0.03, wet=0.6),
    "big": dict(bus="sfx", ref=18, roll=0.7, max=500, prio=11, pv=0.03, wet=0.7),
    "world": dict(bus="amb", ref=3, roll=1.0, max=50, prio=2, pv=0.08, wet=1.1),
}


def snd(name, n, cat, L, onset=0.1, pre=0.0007, trim=-50, rel=0.03, dur=None, nmr=13.0, loop=False, seed=0):
    def deco(fn):
        REG[name] = dict(fn=fn, n=n, cat=cat, L=L, onset=onset, pre=pre, trim=trim, rel=rel,
                         dur=dur, nmr=nmr, loop=loop, seed=seed)
        return fn
    return deco


F = lambda i: f"fsd:{i}"
G = lambda k: f"ffsl:{k}"


def cut(key, t, dur, ch="mix", pre=0.006):
    return src(key, t - pre, dur + pre, ch)


def hit(key, t, dur, ch="mix", rel=0.1):
    """取一個事件並對齊起音、峰值正規化。"""
    return peak_norm(fade(align(cut(key, t, dur, ch, 0.015), rel), 0, dur * 0.25))


def hitd(key, t, dur, tau, rel=0.35):
    """同 hit，但對齊到主要能量並強制衰減：素材裡的第二下不會變成「打了兩次」。"""
    x = hit(key, t, dur, rel=rel)
    return x * decay(len(x), tau, hold=0.004)


# ---------- 共用積木 ----------
def strike(rng, bright=1.0, lowf=95):
    """子彈打進材料那一下：1–2 ms 的脆響加 15 ms 的悶撞。"""
    n = n_of(0.06)
    hi = hp(noise(n, rng), 1800) * decay(n, 0.0016 * bright + 0.0006)
    mid = bp(noise(n, rng), 300, 1800) * decay(n, 0.006)
    lo = sweep(n, lowf * 2.6, lowf, 0.009) * decay(n, 0.018, attack=0.0006)
    return mix((peak_norm(hi), -2), (peak_norm(mid), -5), (lo, -2))


def grains(key, t0=0.0, t1=None, dur=0.05, hpf=300, maxn=40):
    x = hp(src(key, t0, None if t1 is None else t1 - t0), hpf)
    out = []
    for t in onsets(x, 10, 0.045, 30)[:maxn]:
        a = max(0, n_of(t) - n_of(0.002))
        g = x[a:a + n_of(dur)]
        if len(g) > n_of(0.012):
            out.append(fade(peak_norm(g), 0.0008, dur * 0.55))
    return out


def scatter(rng, gr, dur, rate, tau, lo=0.8, hi=1.35, start=0.015):
    """碎屑：真實小碰撞依指數衰減的密度灑落。"""
    y = np.zeros(n_of(dur) + n_of(0.2))
    t = start
    while t < dur:
        g = pitch(gr[rng.integers(len(gr))], rng.uniform(lo, hi))
        a = n_of(t)
        g = g[: len(y) - a]
        y[a:a + len(g)] += g * rng.uniform(0.2, 1) ** 1.6 * np.exp(-t / tau)
        t += rng.exponential(1 / (rate * np.exp(-t / (tau * 1.4)) + 0.5))
    return fade(y, 0, 0.12)


def whine(rng, dur, f0, f1, tumble=60, q=0.02):
    """跳彈：滾動彈頭的下滑哨音，帶不規則顫動。"""
    n = n_of(dur)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / (dur * 0.35))
    f *= 1 + 0.012 * np.sin(2 * np.pi * tumble * t * (1 - 0.3 * t / dur))
    ph = 2 * np.pi * np.cumsum(f) / SR
    am = 0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(tumble * (1.2 - 0.6 * t / dur)) / SR + rng.uniform(0, 6))
    tone = (np.sin(ph) + 0.35 * np.sin(2.01 * ph) + 0.12 * np.sin(3.02 * ph)) * am
    air = band_noise(n, rng, f * 1.05, 0.10, 0.9)
    e = np.clip(t / 0.012, 0, 1) * np.exp(-t / (dur * 0.3))
    return (0.35 * tone + 0.8 * air) * e


GRAVEL = lambda: grains(F(394859), 0, 12, 0.045, 500)
CRUMB = lambda: grains(F(132929), 3.0, 7.4, 0.06, 350)
SHARD = lambda: grains(F(203372), 0.1, None, 0.09, 1500) + grains(F(203374), 0.2, None, 0.09, 1500)
SPLINT = lambda: grains(F(403645), 0, None, 0.05, 700) + grains(F(354103), 0.6, None, 0.04, 900)
SPARK = lambda: grains(F(396240), 0, None, 0.05, 900)


# ---------- 槍 ----------
# front：槍口側近錄；back：射手背後錄音；far：中距離錄音，帶原野反射
# sub＝(起頻, 終頻, 衰減秒)；body＝降速比（越小越厚）；gas＝火藥氣體衰減秒；room＝(殘響秒, dB)
# tone＝31 Hz 到 16 kHz 各倍頻帶的目標能量。實錄的能量集中在 250 Hz–1 kHz；這裡只把 63–125 Hz 墊到跟中頻一樣高，
# 再多就會變成大鼓，聽不出是槍。
GUNS = {
    "carbine": dict(front=[("D_32P", 0.702), ("D_32P", 5.646)], back=[("D_29", 0.63), ("D_29", 5.58), ("D_27", 4.78), ("D_27", 10.16)],
                    far=[("D_24P", 0.546, 0), ("D_24P", 3.909, 1), ("D_24P", 3.909, 0)],
                    sub=(150, 62, 0.034), body=0.74, gas=0.042, room=(0.11, -9), L=-14.5,
                    tone=(-16, -4, 0, -1, -2, -2, -4, -7, -12, -20)),
    "ak": dict(front=[("C_28P", 0.609), ("C_28P", 3.255), ("C_28P", 6.018), ("C_28P", 9.156)], back=[("C_42", 0.72), ("C_42", 3.9), ("C_42", 6.78), ("C_42", 9.55)],
               far=[("C_31P", 0.336, 0), ("C_31P", 4.401, 1), ("C_31P", 4.401, 0)],
               sub=(130, 54, 0.044), body=0.66, gas=0.052, room=(0.12, -8), L=-14,
               tone=(-12, -2, 0, 0, -1, -3, -6, -9, -14, -22)),
    "shotgun": dict(front=[("H_21P", 0.462), ("H_21P", 3.075), ("O_21P", 0.429), ("O_21P", 3.465)], back=[("H_18", 0.7), ("H_18", 5.9), ("H_20", 0.54), ("H_20", 5.7)],
                    far=[("H_16P", 0.606, 0), ("H_16P", 4.116, 1), ("O_17P", 3.708, 0)],
                    sub=(110, 42, 0.07), body=0.52, gas=0.085, room=(0.16, -6), L=-12,
                    tone=(-8, 0, 0, -1, -2, -4, -7, -10, -15, -22)),
    "pistol": dict(front=[("A_42P", 0.939), ("A_42P", 5.001), ("X_39P", 6.444)], back=[("A_36", 1.24), ("A_36", 5.3)],
                   far=[("X_31P", 1.083, 0), ("X_31P", 5.241, 1), ("A_34P", 6.654, 0)],
                   sub=(180, 80, 0.024), body=0.80, gas=0.03, room=(0.09, -10), L=-16,
                   tone=(-20, -9, -2, 0, 0, -1, -3, -6, -11, -18)),
    "sniper": dict(front=[("M_21P", 1.032), ("M_21P", 5.019), ("M_21P", 9.153), ("W_29P", 0.576)], back=[("W_26", 0.85), ("W_26", 8.94), ("M_20", 1.84), ("M_20", 10.61)],
                   far=[("M_26P", 1.137, 0), ("M_26P", 6.102, 1), ("W_24P", 0.753, 0)],
                   sub=(100, 38, 0.09), body=0.50, gas=0.10, room=(0.20, -6), L=-11.5,
                   tone=(-6, 0, 0, -1, -2, -3, -5, -8, -12, -20)),
    "lmg": dict(front=[("U_14P", 3.576), ("U_14P", 6.753), ("U_14P", 10.209), ("U_14P", 13.29)], back=[("U_15", 1.72), ("U_15", 4.89), ("U_15", 8.35), ("U_15", 11.43)],
                far=[("U_19P", 2.613, 0), ("U_19P", 8.016, 1), ("U_19P", 12.786, 0)],
                sub=(125, 50, 0.04), body=0.62, gas=0.048, room=(0.11, -8), L=-13.5,
                tone=(-11, -1, 0, -1, -2, -3, -6, -9, -13, -21)),
}
# 別人開的槍要靠 1.5 kHz 以上的頻率才聽得出方向，低頻留少一點
NEAR_TONE = (-20, -11, -4, -1, 0, -1, -3, -6, -11, -19)


def shot(k, t, ch, dur=0.13):
    """單發原音，截在原野回聲（約 150 ms）之前，留給遊戲內的室內殘響。"""
    x = align(src(G(k), t - 0.02, dur + 0.03, ch), 0.12)
    return peak_norm(pad(x, n_of(dur)) * curve(n_of(dur), [(0, 1), (dur * 0.6, 1), (dur, 0)]))


def gun_layers(g, i, rng):
    f = g["front"][i % len(g["front"])]
    a = shot(*f, (i // len(g["front"]) + i) % 2)
    b = shot(*g["back"][i % len(g["back"])], i % 2)
    crack = comp(hp(a, 380), -20, 3.5, 0.0004, 0.03)
    body = pitch(a * 0.6 + b * 0.9, g["body"])
    body = sat(lp(hp(body, 65), 1500), 4.5) * decay(len(body), 0.07, hold=0.03)
    return a, b, peak_norm(crack), peak_norm(body)


def make_gun(gid):
    g = GUNS[gid]

    def gas_layer(a, rng):
        # 火藥氣體：真實槍聲的頻譜形狀乘上噪音，補足近距錄音缺少的「撕裂」密度
        n = n_of(0.45)
        return peak_norm(conv(hp(a, 160)[: n_of(0.02)], noise(n, rng) * decay(n, g["gas"], attack=0.0015)))

    @snd(f"gun_{gid}_self", 4, "gun_self", g["L"], onset=0.12, pre=0.0006, trim=-46, rel=0.08, seed=1)
    def self_shot(i, rng):
        a, b, crack, body = gun_layers(g, i, rng)
        n = n_of(0.6)
        f0, f1, tau = g["sub"]
        sub = sat(sweep(n, f0 * rng.uniform(0.96, 1.04), f1, 0.022) * decay(n, tau, hold=0.006, attack=0.002), 1.8)
        dry = mix((crack, 0), (body, -2), (sub, -7), (gas_layer(a, rng), -5))
        rt, rdb = g["room"]
        room = conv(pad(dry, n_of(0.2)), small_ir(rng, rt=rt))
        return sat(peak_norm(tone(mix((dry, 0), (peak_norm(room), rdb)), g["tone"])), 1.9)

    @snd(f"gun_{gid}_near", 3, "gun_near", g["L"] - 3.5, onset=0.12, pre=0.0006, trim=-44, rel=0.08, seed=2)
    def near_shot(i, rng):
        a, b, crack, body = gun_layers(g, i + 1, rng)
        dry = mix((crack, 0), (b, -5), (body, -5), (gas_layer(a, rng), -8))
        room = conv(pad(dry, n_of(0.16)), small_ir(rng, (3.2, 3.0, 9.0), g["room"][0] * 1.2, 5200))
        return sat(peak_norm(tone(mix((dry, 0), (peak_norm(room), g["room"][1] + 1)), NEAR_TONE)), 1.6)

    @snd(f"gun_{gid}_far", 3, "gun_far", g["L"] - 9, onset=0.05, pre=0.001, trim=-40, rel=0.35, dur=1.5, seed=3)
    def far_shot(i, rng):
        k, t, ch = g["far"][i]
        x = align(src(G(k), t - 0.02, 1.7, ch), 0.05, 0.002)
        # 遠處的槍聲是「裂聲＋悶響＋滾動回音」：壓低最前面的超音速裂聲，讓回音撐起來
        x = comp(peak_norm(x), -22, 2.6, 0.001, 0.12)
        x = lp(eq(hp(x, 55), "ls", 160, 4), 5200 if gid != "sniper" else 6200, 1)
        return limiter(peak_norm(x) * db(7), -0.5, 0.003) * decay(len(x), 0.75, hold=0.25)


for _g in GUNS:
    make_gun(_g)


def two_clicks(a, b, gap, rng, gb=-2):
    r = rng.uniform(0.96, 1.05)
    return hp(mix((pitch(a, r), 0), (pitch(b, r * rng.uniform(0.98, 1.02)), gb, gap)), 420)


@snd("gun_carbine_mech", 3, "mech", -29, trim=-38, seed=4)
def carbine_mech(i, rng):
    a = [("D_8", 0.564), ("D_15", 0.318), ("D_14", 0.549)][i]
    b = [("D_13", 0.342), ("D_7", 0.375), ("D_13", 1.194)][i]
    return two_clicks(hit(G(a[0]), a[1], 0.045), hit(G(b[0]), b[1], 0.10), 0.046, rng)


@snd("gun_ak_mech", 3, "mech", -27.5, trim=-38, seed=4)
def ak_mech(i, rng):
    a = [("C_2", 0.279), ("C_14", 0.261), ("C_2", 1.158)][i]
    b = [("C_1", 0.294), ("C_13", 0.159), ("C_1", 0.897)][i]
    return two_clicks(hit(G(a[0]), a[1], 0.05), hit(G(b[0]), b[1], 0.12), 0.052, rng)


@snd("gun_pistol_mech", 3, "mech", -29, trim=-38, seed=4)
def pistol_mech(i, rng):
    a = [("A_24", 0.204), ("A_26", 0.201), ("X_8", 0.876)][i]
    b = [("A_17", 0.9), ("X_17", 1.152), ("X_11", 0.765)][i]
    return two_clicks(hit(G(a[0]), a[1], 0.035), hit(G(b[0]), b[1], 0.08), 0.034, rng)


@snd("gun_shotgun_mech", 2, "mech", -33, trim=-38, seed=4)
def shotgun_mech(i, rng):
    return two_clicks(hit(G("H_8"), 1.011, 0.06), hit(G("H_7"), 0.966, 0.05), 0.04, rng, -6)


@snd("gun_sniper_mech", 2, "mech", -33, trim=-38, seed=4)
def sniper_mech(i, rng):
    return two_clicks(hit(G("W_13"), 0.417, 0.08), hit(G("W_6"), 1.041, 0.05), 0.05, rng, -8)


@snd("gun_lmg_mech", 3, "mech", -27.5, trim=-38, seed=4)
def lmg_mech(i, rng):
    a = [("U_3", 0.48), ("U_3", 0.573), ("C_2", 1.272)][i]
    clk = two_clicks(hit(G(a[0]), a[1], 0.05), hit(G("U_4"), 1.74, 0.12), 0.05, rng)
    belt = hp(cut(F(386173), [0.042, 0.15, 0.251][i], 0.12), 1500)
    return mix((pitch(clk, 0.9), 0), (peak_norm(fade(belt, 0.002, 0.05)), -12, 0.02))


@snd("gun_sup_self", 3, "gun_self", -23, onset=0.12, trim=-44, rel=0.06, seed=5)
def sup_self(i, rng):
    a = peak_norm(align(src(G("J_2"), [0.82, 3.29, 5.71][i] - 0.02, 0.16, i % 2), 0.12))
    a = a * curve(len(a), [(0, 1), (0.1, 1), (0.15, 0)])
    n = n_of(0.3)
    body = sat(lp(hp(pitch(a, 0.45), 90), 1900), 3)
    puff = band_noise(n, rng, curve(n, [(0, 1500), (0.09, 600), (0.3, 350)]), 0.9, 1.0) * decay(n, 0.03, attack=0.001)
    sub = sweep(n, 170, 70, 0.02) * decay(n, 0.045, attack=0.002)
    dry = mix((hp(a, 700), -5), (peak_norm(body), 0), (peak_norm(puff), -5), (sub, -5))
    return sat(peak_norm(mix((dry, 0), (peak_norm(conv(pad(dry, n_of(0.12)), small_ir(rng, rt=0.06))), -12))), 1.5)


@snd("gun_sup_near", 3, "gun_near", -27, onset=0.12, trim=-42, rel=0.06, seed=6)
def sup_near(i, rng):
    a = peak_norm(align(src(G("J_1"), [2.97, 5.4, 9.68][i] - 0.02, 0.22, i % 2), 0.12))
    a = a * curve(len(a), [(0, 1), (0.12, 1), (0.2, 0)])
    return mix((hp(pitch(a, 0.8), 200), 0), (sat(lp(pitch(a, 0.45), 900), 2.5), -2))


DRY = dict(carbine=("D_16", 0.372), ak=("C_7", 0.336), pistol=("X_18", 0.588), shotgun=("H_8", 1.011), sniper=("W_13", 0.417), lmg=("U_6", 0.894))
for _g, (_k, _t) in DRY.items():
    def _mk(k=_k, t=_t):
        return lambda i, rng: mix((hit(G(k), t, 0.14), 0), (lp(hit(G(k), t, 0.14), 900), 4))
    snd(f"{_g}_dry", 1, "reload", -29, trim=-40, seed=7)(_mk())


# ---------- 換彈與操作 ----------
def seg(k, t0, t1, hpf=120, thr=-42):
    """原槍的操作段落：去低頻手震、閘掉底噪、輕壓縮。"""
    x = gate(peak_norm(hp(src(G(k), t0, t1 - t0), hpf)), thr, 2.2)
    return comp(fade(x, 0.004, 0.05), -20, 2.2, 0.002, 0.08)


SEGS = {
    # 名稱: (檔, 起, 迄, 變速)
    "carbine_mag_out": ("D_5", 1.20, 1.85, 1.0), "carbine_mag_in": ("D_4", 0.93, 1.50, 1.0),
    "carbine_rack": ("D_14", 0.52, 0.98, 1.0), "carbine_bolt": ("D_13", 0.32, 0.62, 1.0),
    "ak_mag_out": ("C_11", 0.27, 0.72, 1.0), "ak_mag_in": ("C_10", 0.19, 0.58, 1.0), "ak_rack": ("C_14", 1.16, 1.75, 1.0),
    "pistol_mag_out": ("A_5", 0.18, 0.72, 1.0), "pistol_mag_in": ("X_2", 0.64, 0.98, 1.0),
    "pistol_rack": ("A_26", 0.18, 0.62, 1.0), "pistol_slide": ("A_17", 0.88, 1.10, 1.0),
    "sniper_mag_out": ("W_5", 1.06, 1.60, 1.0), "sniper_mag_in": ("W_4", 0.96, 1.50, 1.0),
    "sniper_bolt": ("W_16", 0.35, 1.62, 1.0), "sniper_bolt_open": ("W_9", 0.30, 0.82, 1.0), "sniper_bolt_close": ("W_12", 2.44, 3.20, 1.0),
    "lmg_cover_open": ("M_8", 0.58, 1.45, 0.9), "lmg_mag_out": ("D_5", 1.20, 1.85, 0.74), "lmg_mag_in": ("D_4", 0.93, 1.50, 0.70),
    "lmg_cover_close": ("M_9", 0.88, 1.60, 0.88), "lmg_rack": ("U_3", 0.45, 0.85, 0.86),
}
for _n, (_k, _a, _b, _r) in SEGS.items():
    def _mk(k=_k, a=_a, b=_b, r=_r):
        def fn(i, rng):
            x = pitch(seg(k, a, b), r)
            low = lp(sat(x, 3), 500)
            return mix((x, 0), (low, 2))
        return fn
    snd(_n, 1, "reload", -27, onset=0.05, pre=0.003, trim=-44, rel=0.05, seed=8)(_mk())


@snd("shotgun_shell", 3, "reload", -28, onset=0.06, pre=0.003, trim=-42, rel=0.05, dur=0.6, seed=9)
def shotgun_shell(i, rng):
    x = seg("H_3", [0.88, 3.36, 7.22][i], [1.45, 3.95, 7.75][i])
    return mix((x, 0), (lp(sat(x, 3), 480), 3))


@snd("shotgun_pump", 3, "reload", -25, onset=0.06, pre=0.003, trim=-42, rel=0.05, seed=10)
def shotgun_pump(i, rng):
    k, a, b = [("H_6", 1.22, 1.75), ("H_2", 0.93, 1.45), ("O_6", 1.01, 1.60)][i]
    x = seg(k, a, b)
    return mix((x, 0), (lp(sat(x, 3), 600), 4))


CLOTH = [(208689, 3.05, 0.34), (208689, 4.20, 0.30), (381656, 4.19, 0.36), (381656, 6.62, 0.34), (381656, 9.02, 0.38), (208689, 5.40, 0.32)]


def rustle(i, dur=None):
    k, t, d = CLOTH[i % len(CLOTH)]
    x = src(F(k), t - 0.03, (dur or d) + 0.06)
    x = denoise(x, src(F(k), 0.2, 0.7), 1.4, 0.08)
    return peak_norm(fade(hp(x, 140), 0.02, 0.12))


@snd("cloth", 6, "foley", -41, onset=0.05, pre=0.01, trim=-34, rel=0.1, seed=11)
def cloth(i, rng):
    return rustle(i)


def clink(rng, i=0, dur=0.12):
    """裝備扣環輕碰。"""
    g = grains(F(182713), 0, 10, dur, 1200, 24)
    return lp(g[(i * 5 + rng.integers(3)) % len(g)], 7500, 1)


@snd("gear", 4, "foley", -41, onset=0.05, pre=0.006, trim=-34, rel=0.08, seed=12)
def gear(i, rng):
    return mix((rustle(i + 1, 0.24), 0), (clink(rng, i), -9, 0.03), (clink(rng, i + 2), -13, 0.10))


@snd("ads_in", 2, "mech", -36, onset=0.05, pre=0.006, trim=-34, rel=0.06, seed=13)
def ads_in(i, rng):
    x = peak_norm(fade(hp(src(F(396429), [0.34, 0.80][i], 0.24), 160), 0.01, 0.1))
    return mix((x, 0), (hit(G("D_20"), 0.366, 0.05), -9, 0.13), (hit(G("X_2"), 0.726, 0.06), -14, 0.02))


@snd("ads_out", 2, "mech", -38, onset=0.05, pre=0.006, trim=-34, rel=0.06, seed=14)
def ads_out(i, rng):
    x = peak_norm(fade(hp(src(F(396429), [0.62, 1.38][i], 0.22), 160), 0.01, 0.1))
    return mix((x, 0), (hit(G("D_22"), 0.258, 0.05), -14, 0.09))


@snd("weapon_draw", 2, "mech", -31, onset=0.05, pre=0.006, trim=-38, rel=0.08, seed=15)
def weapon_draw(i, rng):
    return mix((rustle(i + 2, 0.4), -4), (seg(*[("D_6", 0.38, 0.72), ("D_10", 0.30, 0.60)][i]), 0, 0.14), (clink(rng, i), -14, 0.06))


@snd("fire_select", 1, "mech", -34, trim=-40, seed=16)
def fire_select(i, rng):
    return mix((hit(G("C_5"), 0.768, 0.10), 0), (lp(hit(G("C_5"), 0.768, 0.1), 800), 4))


@snd("flashlight", 2, "mech", -34, trim=-40, seed=17)
def flashlight(i, rng):
    return mix((hit(F(249931), [0.712, 1.069][i], 0.09), 0), (lp(hit(F(249931), [0.712, 1.069][i], 0.09), 700), 3))


@snd("melee", 3, "mech", -28, onset=0.05, pre=0.02, trim=-34, rel=0.08, seed=18)
def melee(i, rng):
    w = peak_norm(src(F([60007, 60013, 59994][i]), 0, 0.36))
    return mix((lp(w, 5000), 0), (rustle(i, 0.3), -9))


@snd("melee_hit", 2, "impact", -20, trim=-40, rel=0.06, seed=19)
def melee_hit(i, rng):
    return mix((hit(F(348243), 0.006, 0.22), 0), (hit(F(386007), [0.653, 3.882][i], 0.2), -3), (clink(rng, i), -12, 0.01))


# ---------- 子彈擊中 ----------
@snd("impact_plaster", 5, "impact", -24, trim=-42, rel=0.12, dur=0.75, seed=20)
def impact_plaster(i, rng):
    th = lp(hit(F([332661, 332668, 332661, 332668, 332661][i]), [0.027, 0.045, 0.153, 0.198, 0.027][i], 0.16), 900)
    sn = hit(F(321143), 0.012, 0.09)
    dust = band_noise(n_of(0.4), rng, 2600, 1.1, 1.0) * decay(n_of(0.4), 0.06, attack=0.004)
    return mix((strike(rng, 1.0, 110), -1), (pitch(th, rng.uniform(0.9, 1.15)), -3), (pitch(sn, rng.uniform(0.9, 1.2)), -4),
               (peak_norm(dust), -15), (scatter(rng, CRUMB(), 0.6, 60, 0.2), -12))


@snd("impact_concrete", 5, "impact", -22.5, trim=-42, rel=0.12, dur=0.7, seed=21)
def impact_concrete(i, rng):
    st = pitch(hit(F(214191), [0.036, 0.488, 0.036, 0.488, 0.036][i], 0.12), rng.uniform(0.42, 0.62))
    cr = eq(hitd(F(321143), 0.012, 0.16, 0.032), "peak", 1000, -9, 4)
    y = mix((strike(rng, 1.5, 130), 0), (hp(st, 500), -7), (cr, -4), (scatter(rng, GRAVEL(), 0.5, 70, 0.13, 0.9, 1.6), -9))
    if i in (1, 3):
        y = mix((y, 0), (peak_norm(whine(rng, 0.42, rng.uniform(4200, 5200), rng.uniform(1700, 2300))), -15, 0.008))
    return y


@snd("impact_tile", 5, "impact", -22, trim=-42, rel=0.12, dur=0.75, nmr=16, seed=22)
def impact_tile(i, rng):
    t = [0.006, 0.338, 0.811, 0.006, 1.093][i]
    a = hit(F(147867), t, 0.26) if i != 3 else hit(F(233606), 0.192, 0.3)
    bits = grains(F(147867), 0.8, None, 0.10, 1200) + grains(F(214191), 0.4, None, 0.10, 900)
    return mix((strike(rng, 1.6, 140), -1), (pitch(a, rng.uniform(0.92, 1.12)), -2), (scatter(rng, bits, 0.6, 38, 0.2, 0.8, 1.3), -8))


@snd("impact_wood", 5, "impact", -23, trim=-42, rel=0.1, dur=0.6, seed=23)
def impact_wood(i, rng):
    k = [406274, 406276, 406270, 406274, 406276][i]
    x = pitch(peak_norm(src(F(k), 0, 0.3)), rng.uniform(0.55, 0.75))
    knock = x * decay(len(x), 0.05)
    crack = hitd(F([183453, 183450, 354102, 183453, 386224][i]), [0.066, 0.114, 0.245, 1.009, 0.054][i], 0.16, 0.035)
    return mix((strike(rng, 0.9, 150), -2), (peak_norm(knock), -2), (crack, -3), (scatter(rng, SPLINT(), 0.42, 55, 0.12), -8))


@snd("impact_metal", 5, "impact", -22, trim=-46, rel=0.2, dur=0.9, nmr=16, seed=24)
def impact_metal(i, rng):
    k, t = [(386113, 0.0), (386114, 0.0), (340523, 0.928), (340523, 2.876), (164561, 0.242)][i]
    ring = pitch(peak_norm(cut(F(k), t, 0.6)), rng.uniform(0.85, 1.12))
    ring = ring * decay(len(ring), 0.16, hold=0.01)
    y = mix((strike(rng, 1.8, 180), 0), (hp(ring, 260), -2), (hit(F(267893), 0.269, 0.2), -9))
    if i in (0, 2, 4):
        y = mix((y, 0), (peak_norm(whine(rng, 0.55, rng.uniform(4600, 6000), rng.uniform(1500, 2400), 75)), -13, 0.006))
    return y


@snd("impact_glass", 4, "impact", -23, trim=-44, rel=0.15, dur=0.8, nmr=16, seed=25)
def impact_glass(i, rng):
    k, t = [(203368, 0.009), (203373, 0.003), (273647, 0.602), (389793, 1.401)][i]
    return mix((strike(rng, 2.0, 200), -4), (hit(F(k), t, 0.42), 0), (scatter(rng, SHARD(), 0.7, 32, 0.25, 0.9, 1.4, 0.05), -8))


@snd("impact_cloth", 4, "impact", -28, trim=-38, rel=0.06, seed=26)
def impact_cloth(i, rng):
    a = lp(hitd(F(209393), 0.227, 0.14, 0.02), 2600)
    b = hitd(F(389805), [0.239, 0.497, 0.754, 1.984][i], 0.09, 0.03)
    return mix((a, 0), (b, -8), (lp(strike(rng, 0.5, 85), 1600), -1))


@snd("impact_dirt", 4, "impact", -25, trim=-40, rel=0.12, dur=0.6, seed=27)
def impact_dirt(i, rng):
    th = lp(hit(F(386007), [0.653, 3.882, 0.653, 3.882][i], 0.2), 1100)
    spray = grains(F(353799), 0, None, 0.05, 500) + GRAVEL()[:12]
    puff = band_noise(n_of(0.3), rng, 1300, 1.0, 1.0) * decay(n_of(0.3), 0.045, attack=0.003)
    return mix((lp(strike(rng, 0.7, 80), 3800), 0), (pitch(th, rng.uniform(0.85, 1.1)), -1), (peak_norm(puff), -8),
               (scatter(rng, spray, 0.5, 80, 0.14, 0.8, 1.5), -9))


@snd("impact_flesh", 5, "impact", -24, trim=-38, rel=0.06, dur=0.3, seed=28)
def impact_flesh(i, rng):
    thud = lp(hit(F([396316, 348243, 209393, 348243, 396316][i]), [0.0, 0.006, 0.227, 0.006, 0.0][i] + 0.002, 0.16), 1500)
    thud = thud * decay(len(thud), 0.035, hold=0.008)
    wet = hitd(F(148972), [0.177, 0.365, 0.177, 0.365, 0.2][i], 0.12, 0.025)
    return mix((lp(strike(rng, 0.7, 90), 4200), -1), (thud, 0), (pitch(wet, rng.uniform(0.8, 1.1)), -7, 0.004))


@snd("impact_helmet", 3, "impact", -21, trim=-44, rel=0.12, nmr=16, seed=29)
def impact_helmet(i, rng):
    a = hit(F([164220, 164562, 340523][i]), [0.236, 0.26, 1.137][i], 0.3)
    return mix((strike(rng, 1.6, 170), -1), (pitch(a, [1.5, 1.8, 1.0][i]), 0), (hitd(F(209393), 0.227, 0.12, 0.015), -8))


@snd("ricochet", 4, "impact", -26, trim=-42, rel=0.15, nmr=16, seed=30)
def ricochet(i, rng):
    w = peak_norm(whine(rng, [0.6, 0.75, 0.5, 0.85][i], [5200, 4300, 6100, 3700][i], [1500, 1200, 2100, 1000][i], [70, 52, 88, 60][i]))
    real = src(F([96635, 96630, 96635, 96630][i]), 0.02, 0.9)
    return mix((strike(rng, 1.8, 180), -4), (w, 0, 0.004), (peak_norm(hp(real, 900)), -7))


@snd("whiz", 6, "whiz", -22, onset=0.2, pre=0.002, trim=-38, rel=0.08, seed=31)
def whiz(i, rng):
    # 中距離錄音的第一個脈衝就是彈頭的超音速裂聲（槍口爆音 20–35 ms 後才到）
    k, t = [("D_24P", 0.546), ("C_31P", 0.336), ("W_24P", 0.753), ("D_24P", 3.909), ("M_26P", 6.102), ("U_19P", 8.016)][i]
    snap = peak_norm(align(src(G(k), t - 0.01, 0.024, i % 2), 0.12))
    snap = fade(hp(snap, 700), 0, 0.006)
    n = n_of(0.3)
    d = rng.uniform(0.8, 1.2)
    air = band_noise(n, rng, curve(n, [(0, 4800 * d), (0.05, 2600 * d), (0.16, 1100 * d), (0.3, 700 * d)]), 0.45, 1.0)
    air *= decay(n, 0.05, attack=0.012)
    return mix((snap, 0), (peak_norm(air), -7))


# ---------- 彈殼 ----------
SHELL = [(337233, 1.37, 0.72), (337233, 3.24, 0.80), (337233, 7.50, 0.70), (337233, 11.82, 0.80), (337236, 4.18, 0.75), (337236, 6.77, 0.62)]


def shell(i, rng, r=1.0):
    k, t, d = SHELL[i % len(SHELL)]
    x = peak_norm(align(cut(F(k), t, d, "mix", 0.01), 0.08))
    return fade(pitch(hp(x, 250), r * rng.uniform(0.95, 1.05)), 0.0004, 0.12)


@snd("casing_concrete", 5, "casing", -36, trim=-40, rel=0.1, nmr=15, seed=32)
def casing_concrete(i, rng):
    return shell(i, rng)


@snd("casing_tile", 4, "casing", -35, trim=-40, rel=0.1, nmr=15, seed=33)
def casing_tile(i, rng):
    return eq(shell(i + 2, rng, 1.08), "hs", 4500, 3)


@snd("casing_wood", 3, "casing", -37, trim=-38, rel=0.1, seed=34)
def casing_wood(i, rng):
    x = shell(i + 1, rng, 0.92)
    tap = conv(x, modal(n_of(0.05), [310, 540, 890], [0.012, 0.009, 0.006], [1, 0.7, 0.4], rng, 0.1))
    return mix((lp(x, 7000), -5), (peak_norm(tap), 0))


@snd("casing_metal", 3, "casing", -34, trim=-42, rel=0.12, nmr=16, seed=35)
def casing_metal(i, rng):
    x = shell(i + 3, rng, 1.0)
    ring = conv(x, modal(n_of(0.3), [820, 1370, 2210, 3480], [0.09, 0.07, 0.05, 0.03], [1, 0.8, 0.5, 0.3], rng, 0.08))
    return mix((x, 0), (peak_norm(ring), -5))


@snd("casing_dirt", 3, "casing", -40, trim=-34, rel=0.05, seed=36)
def casing_dirt(i, rng):
    x = shell(i, rng, 0.9)
    x = x * decay(len(x), 0.09)
    return mix((lp(x, 3200), 0), (hit(F(353799), [0.51, 1.46, 3.34][i], 0.1), -5))


@snd("casing_shotgun", 3, "casing", -34, trim=-38, rel=0.08, seed=37)
def casing_shotgun(i, rng):
    x = lp(shell(i + 2, rng, 0.6), 4200)
    hull = pitch(peak_norm(src(F(406272), 0, 0.2)), rng.uniform(0.9, 1.1))
    return mix((x, -3), (hull * decay(len(hull), 0.025), 0), (hull * decay(len(hull), 0.02), -7, rng.uniform(0.13, 0.19)))


# ---------- 腳步 ----------
def foot(key, t, dur=0.27, hpf=45):
    x = align(cut(F(key), t, dur, "mix", 0.012), 0.06, 0.004)
    x = gate(peak_norm(hp(x, hpf)), -34, 2.0, rel=0.06)
    return fade(comp(x, -18, 2.0, 0.002, 0.06), 0.002, 0.08)


@snd("step_concrete", 6, "step", -30, onset=0.05, pre=0.003, trim=-36, rel=0.07, dur=0.32, seed=40)
def step_concrete(i, rng):
    k, t = [(273116, 1.04), (273117, 2.74), (273116, 2.19), (273117, 4.44), (273116, 5.42), (273117, 8.23)][i]
    grit = scatter(rng, GRAVEL(), 0.16, 45, 0.07, 1.1, 1.8, 0.01)
    return mix((foot(k, t), 0), (hp(grit, 1500), -17))


@snd("step_tile", 6, "step", -30, onset=0.05, pre=0.003, trim=-36, rel=0.07, dur=0.32, seed=41)
def step_tile(i, rng):
    k, t = [(272556, 1.01), (272557, 1.62), (272556, 2.33), (272556, 4.12), (272557, 2.02), (272556, 6.34)][i]
    y = eq(foot(k, t), "hs", 3000, 3)
    bits = grains(F(208696), 0, None, 0.04, 1800)
    return mix((y, 0), (scatter(rng, bits, 0.15, 30, 0.08, 1.0, 1.5, 0.01), -19 if i % 2 else -15))


@snd("step_wood", 6, "step", -29.5, onset=0.05, pre=0.003, trim=-36, rel=0.08, dur=0.36, seed=42)
def step_wood(i, rng):
    k, t = [(273399, 1.16), (273409, 1.30), (273399, 2.59), (273409, 2.43), (273399, 5.14), (273409, 3.23)][i]
    y = foot(k, t, 0.3)
    if i in (1, 4):
        cr = peak_norm(hp(cut(F(248258), [0.35, 1.826][i // 4], 0.2), 250))
        y = mix((y, 0), (fade(cr, 0.02, 0.08), -13, 0.05))
    return y


@snd("step_gravel", 6, "step", -29.5, onset=0.05, pre=0.004, trim=-34, rel=0.08, dur=0.34, seed=43)
def step_gravel(i, rng):
    t = [1.99, 2.86, 3.92, 5.96, 7.47, 9.42][i]
    x = foot(394859, t, 0.3, 90)
    return mix((x, 0), (scatter(rng, GRAVEL(), 0.24, 60, 0.1, 0.8, 1.4), -8), (lp(foot(278931, 2.36, 0.2), 400), -4))


@snd("step_dirt", 6, "step", -32, onset=0.05, pre=0.004, trim=-34, rel=0.08, dur=0.34, seed=44)
def step_dirt(i, rng):
    k, t = [(278930, 1.21), (278931, 1.53), (278930, 2.39), (278931, 2.77), (278930, 3.49), (278931, 3.58)][i]
    leaf = hit(F(353799), [0.34, 1.32, 2.29, 3.21, 4.19, 5.15][i], 0.24, "mix", 0.05)
    return mix((foot(k, t, 0.28), 0), (leaf, -9, 0.005))


@snd("step_metal", 5, "step", -28.5, onset=0.05, pre=0.003, trim=-38, rel=0.1, dur=0.45, seed=45)
def step_metal(i, rng):
    y = foot([273116, 273117][i % 2], [3.0, 5.27, 3.42, 6.54, 4.24][i], 0.2)
    plate = modal(n_of(0.35), [96, 171, 243, 388, 612, 930, 1480], [0.04, 0.045, 0.045, 0.035, 0.03, 0.025, 0.02], [.6, .8, .9, .7, .6, .5, .3], rng, 0.05)
    clank = hitd(F(340496), [0.018, 1.081, 1.643, 2.903, 3.942][i], 0.2, 0.03)
    return mix((y, 0), (peak_norm(conv(y, plate)), -5), (clank, -13))


@snd("step_glass", 4, "step", -28, onset=0.05, pre=0.003, trim=-36, rel=0.08, dur=0.4, seed=46)
def step_glass(i, rng):
    t = [2.15, 2.55, 3.62, 4.23][i]
    return mix((hit(F(208696), t, 0.3, "mix", 0.05), 0), (foot(272556, [1.34, 2.69, 3.38, 4.85][i], 0.22), -3))


@snd("step_soft", 4, "step", -34, onset=0.05, pre=0.004, trim=-34, rel=0.08, dur=0.3, seed=47)
def step_soft(i, rng):
    return mix((lp(foot(278931, [1.53, 1.95, 2.36, 3.18][i], 0.22), 900), 0), (rustle(i, 0.2), -12))


@snd("jump", 2, "foley", -34, onset=0.05, pre=0.01, trim=-34, rel=0.08, seed=48)
def jump(i, rng):
    return mix((rustle(i + 3, 0.3), 0), (foot(273116, [6.24, 7.02][i], 0.16), -5), (clink(rng, i), -14, 0.05))


@snd("land", 3, "foley", -26, onset=0.06, pre=0.004, trim=-38, rel=0.1, dur=0.5, seed=49)
def land(i, rng):
    a = foot(273117, [6.97, 7.79, 9.05][i], 0.24)
    b = lp(hit(F([346695, 346692, 346694][i]), [0.626, 0.485, 0.479][i], 0.3), 700)
    return mix((a, 0), (foot(273116, [7.42, 7.84, 8.21][i], 0.22), -3, 0.028), (b, 0), (rustle(i, 0.3), -14, 0.03), (clink(rng, i), -15, 0.05))


@snd("body_fall", 4, "prop", -25, onset=0.06, pre=0.004, trim=-40, rel=0.12, dur=1.0, seed=50)
def body_fall(i, rng):
    k, t = [(346692, 0.485), (346693, 0.742), (346694, 0.479), (346695, 0.626)][i]
    x = eq(hit(F(k), t, 0.6), "hs", 1200, 5)
    arm = hit(F(349271), [0.377, 0.614, 0.793, 0.913][i], 0.3)
    return mix((x, 0), (lp(arm, 2600), -12, 0.12), (clink(rng, i), -14, 0.03), (clink(rng, i + 1), -16, 0.21), (rustle(i, 0.35), -11, 0.05))


# ---------- 門、碎裂 ----------
@snd("door_open", 3, "prop", -29, onset=0.05, pre=0.01, trim=-38, rel=0.2, dur=1.7, seed=51)
def door_open(i, rng):
    latch = hit(F(216881), 0.464, 0.25)
    if i == 0:
        c = src(F(390124), 0.05, 1.7)
    elif i == 1:
        c = src(F(216878), 0.34, 1.6)
    else:
        c = src(F(367052), 0.06, 1.7)
    c = peak_norm(fade(hp(c, 120), 0.03, 0.4))
    return mix((latch, -3), (pitch(c, [0.9, 0.95, 0.85][i]), -4, 0.10))


@snd("door_close", 2, "prop", -24, onset=0.06, pre=0.004, trim=-44, rel=0.15, dur=0.9, seed=52)
def door_close(i, rng):
    return hit(F([402465, 164663][i]), [3.044, 0.084][i], 0.8)


@snd("door_kick", 3, "prop", -16, trim=-46, rel=0.3, dur=1.4, seed=53)
def door_kick(i, rng):
    boot = lp(hit(F(256857), [0.458, 0.691, 0.895][i], 0.2), 1400)
    slam = hit(F([218888, 218889, 406628][i]), [0.88, 1.209, 1.515][i], 0.9)
    split = hit(F([183453, 183450, 183453][i]), [0.066, 0.114, 1.009][i], 0.45)
    sub = sweep(n_of(0.3), 110, 45, 0.03) * decay(n_of(0.3), 0.07, attack=0.002)
    y = mix((boot, 0), (slam, -1, 0.018), (split, -3, 0.01), (sub, -10), (scatter(rng, SPLINT(), 0.7, 34, 0.25), -11, 0.06))
    return sat(peak_norm(y), 1.6)


@snd("door_metal_open", 2, "prop", -26, onset=0.05, pre=0.01, trim=-40, rel=0.25, dur=1.7, nmr=15, seed=54)
def door_metal_open(i, rng):
    c = src(F(429130), [0.48, 2.95][i], 1.7)
    return mix((hit(F(369924), [0.65, 2.622][i], 0.3), -4), (peak_norm(fade(hp(c, 90), 0.01, 0.4)), 0, 0.07))


@snd("door_metal_close", 2, "prop", -20, trim=-46, rel=0.3, dur=1.4, seed=55)
def door_metal_close(i, rng):
    return mix((hit(F([406197, 369924][i]), [0.156, 2.272][i], 1.2), 0), (hit(F(400866), [0.192, 3.499][i], 0.7), -5))


@snd("door_locked", 2, "prop", -28, onset=0.06, pre=0.004, trim=-38, rel=0.08, seed=56)
def door_locked(i, rng):
    a = hit(F(216878), 0.09, 0.2)
    b = hit(F(164566), [0.233, 0.386][i], 0.18)
    return mix((a, 0), (b, -2, 0.02), (a, -3, 0.17), (b, -5, 0.19), (clink(rng, i), -10, 0.05))


@snd("glass_break", 4, "prop", -19, trim=-46, rel=0.3, dur=1.3, nmr=15, seed=57)
def glass_break(i, rng):
    k, t = [(389804, 0.311), (245410, 0.01), (389793, 1.401), (321143, 0.012)][i]
    fall = scatter(rng, SHARD(), 1.2, 46, 0.45, 0.8, 1.35, 0.08)
    return mix((strike(rng, 1.6, 150), -5), (hit(F(k), t, 0.9), 0), (hit(F(203368), 0.009, 0.6), -5, 0.012), (fall, -7))


@snd("wood_break", 4, "prop", -19, trim=-44, rel=0.2, dur=1.1, seed=58)
def wood_break(i, rng):
    k, t = [(183453, 0.066), (183450, 0.114), (183453, 1.009), (386224, 0.054)][i]
    bone = hit(F([403642, 403643, 403644, 403645][i]), [0.138, 0.18, 0.138, 0.126][i], 0.36)
    clat = hit(F([349269, 349273, 349265, 349271][i]), [0.248, 0.449, 0.365, 0.377][i], 0.7)
    thud = lp(hit(F(332668), 0.045, 0.2), 500)
    return mix((hit(F(k), t, 0.5), 0), (pitch(bone, 0.8), -3, 0.006), (clat, -4, 0.09), (thud, -3), (scatter(rng, SPLINT(), 0.8, 36, 0.28), -11, 0.05))


@snd("rubble", 3, "prop", -25, onset=0.05, pre=0.004, trim=-40, rel=0.3, dur=1.4, seed=59)
def rubble(i, rng):
    x = src(F(132929), [3.05, 4.05, 5.05][i], 1.4)
    x = denoise(x, src(F(132929), 7.0, 0.5), 1.0, 0.15)
    gr = [pitch(g, 0.6) for g in CRUMB()]
    return mix((peak_norm(fade(hp(x, 90), 0.01, 0.5)), 0), (scatter(rng, gr, 1.1, 42, 0.4, 0.7, 1.2), -3), (scatter(rng, GRAVEL(), 1.2, 60, 0.45), -8))


@snd("ceramic_break", 2, "prop", -20, trim=-44, rel=0.25, dur=1.1, nmr=15, seed=60)
def ceramic_break(i, rng):
    bits = grains(F(147867), 0.3, None, 0.10, 900) + grains(F(214191), 0.0, None, 0.10, 700)
    return mix((hit(F([233606, 147867][i]), [0.192, 0.006][i], 0.8), 0), (scatter(rng, bits, 1.0, 30, 0.35, 0.7, 1.25), -5), (strike(rng, 1.2, 120), -7))


# ---------- 手榴彈與爆炸 ----------
@snd("grenade_pin", 2, "reload", -30, onset=0.06, pre=0.004, trim=-42, rel=0.1, nmr=16, seed=61)
def grenade_pin(i, rng):
    scr = hp(hit(G("D_10"), 0.345, 0.12), 900)
    ring = pitch(hit(F(392070), [1.05, 2.17][i], 0.3), 1.25)
    return mix((scr, -4), (hit(G("X_18"), 0.588, 0.08), 0, 0.05), (ring * decay(len(ring), 0.07), -7, 0.055))


@snd("grenade_lever", 1, "reload", -29, trim=-44, rel=0.12, nmr=16, seed=62)
def grenade_lever(i, rng):
    r = hit(F(392070), 5.75, 0.4)
    return mix((hit(G("U_6"), 0.894, 0.1), 0), (r * decay(len(r), 0.1), -4, 0.004))


@snd("throw", 2, "foley", -29, onset=0.05, pre=0.02, trim=-34, rel=0.1, seed=63)
def throw(i, rng):
    w = peak_norm(lp(src(F([60007, 59994][i]), 0, 0.4), 4200))
    return mix((w, 0), (rustle(i + 2, 0.35), -5))


@snd("grenade_bounce", 4, "impact", -25, trim=-42, rel=0.1, nmr=15, seed=64)
def grenade_bounce(i, rng):
    a = hit(F([164220, 164562, 164561, 164220][i]), [0.236, 0.26, 0.242, 0.236][i], 0.24)
    s = pitch(hit(F(214191), 0.488, 0.08), 0.5)
    return mix((pitch(a, [1.55, 1.7, 1.45, 1.3][i]), 0), (hp(s, 500), -8), (lp(strike(rng, 0.8, 160), 3500), -5))


@snd("grenade_bounce_soft", 2, "impact", -30, trim=-36, rel=0.08, seed=65)
def grenade_bounce_soft(i, rng):
    return mix((lp(hit(F(386007), [0.653, 3.882][i], 0.18), 1200), 0), (hit(F(353799), [0.51, 3.34][i], 0.12), -7))


BOOM_TONE = (-7, 0, 0, -2, -4, -6, -8, -11, -16, -25)


def boom(rng, parts, sub, dur, deb=-9, drive=2.0):
    n = n_of(dur)
    f0, f1, tau = sub
    low = sat(sweep(n, f0, f1, 0.09) * decay(n, tau, hold=0.05, attack=0.004), 2.0)
    roll = lp(pink(n, rng, -4.5), 260) * decay(n, tau * 2.2, attack=0.03)
    y = mix(*parts, (low, -5), (peak_norm(roll), -9))
    y = tone(comp(peak_norm(y), -16, 2.2, 0.006, 0.18), BOOM_TONE, 0.8, win=0.25)
    y = sat(peak_norm(y), drive)
    y = peak_norm(y * (0.3 + 0.7 * decay(len(y), 0.12, hold=0.035)))      # 先重擊再滾動：少了這個落差聽起來只是一陣噪音
    if deb is not None:
        gr = CRUMB()
        fall = mix((scatter(rng, [pitch(g, 0.55) for g in gr], dur - 0.4, 30, dur * 0.36, 0.7, 1.2, 0.3), 0),
                   (scatter(rng, GRAVEL(), dur - 0.4, 55, dur * 0.36, 0.7, 1.3, 0.22), -3))
        y = mix((y, 0), (peak_norm(fall), deb))
    return y


@snd("explosion_near", 3, "boom", -8.5, trim=-46, rel=0.6, dur=2.6, seed=66)
def explosion_near(i, rng):
    crack = hit(F(401609), 0.033, 0.35)
    m67 = peak_norm(src(F([67470, 67474, 67473][i]), 0, None))
    big = peak_norm(src(F([182431, 186951, 182429][i]), 0.002, 1.7))
    return boom(rng, [(crack, -2), (hp(m67, 120), -4), (big, 0)], [(78, 30, 0.34), (70, 27, 0.4), (86, 32, 0.3)][i], 2.6, -11)


@snd("explosion_far", 3, "boom", -20, onset=0.06, pre=0.004, trim=-40, rel=0.9, dur=2.8, seed=67)
def explosion_far(i, rng):
    x = src(F([187767, 187767, 162260][i]), [0.14, 0.14, 2.965][i], 2.8)
    x = lp(eq(peak_norm(pitch(x, [0.8, 1.0, 1.0][i])), "ls", 120, 4), [1100, 1500, 1500][i], 1)[: n_of(2.8)]
    return comp(x, -20, 2.2, 0.004, 0.25) * decay(len(x), 1.3, hold=0.4)


# ---------- 電子眼與夜視鏡 ----------
@snd("eye_on", 3, "voice", -30, onset=0.05, pre=0.004, trim=-38, rel=0.25, dur=1.1, nmr=17, seed=70)
def eye_on(i, rng):
    # 閃光燈電容充電的真實哨音（往上爬），比合成的嗶聲自然
    w = src(F(410559), 0.11, 1.0)
    w = peak_norm(lp(pitch(hp(w, 900), [0.8, 0.95, 0.68][i]), 8500))
    w = w * curve(len(w), [(0, 0.1), (0.10, 0.7), (0.32, 1.0), (0.9, 0.12), (1.6, 0)])
    n = n_of(0.9)
    t = np.arange(n) / SR
    hum = (np.sin(2 * np.pi * 98 * t) + 0.5 * np.sin(2 * np.pi * 196 * t + 1) + 0.3 * np.sin(2 * np.pi * 294 * t)) * curve(n, [(0, 0), (0.06, 1), (0.25, 0.5), (0.9, 0)])
    return mix((hit(F(249931), 0.712, 0.07), 0), (w, -5, 0.02), (sat(hum, 1.4), -21, 0.01))


@snd("eye_off", 4, "voice", -27, trim=-40, rel=0.25, dur=1.1, nmr=15, seed=71)
def eye_off(i, rng):
    n = n_of(1.0)
    w = src(F(410559), 0.11, 1.1)[::-1]
    w = peak_norm(lp(pitch(hp(w, 700), [0.62, 0.72, 0.55, 0.8][i]), 6500))
    w = w * curve(len(w), [(0, 0.9), (0.25, 0.8), (0.9, 0.1), (2.0, 0)])
    t = np.arange(n) / SR
    f = 70 + 520 * np.exp(-t / 0.22)
    whir = lp(np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.5 + 0.3 * noise(n, rng), 1500) * decay(n, 0.24, attack=0.01)
    zap = scatter(rng, SPARK(), 0.7, 32, 0.22, 0.8, 1.3, 0.0)
    return mix((hit(F(396240), [0.126, 0.946, 1.996, 2.278][i], 0.12), 0), (zap, -4), (w, -13, 0.02), (peak_norm(whir), -11, 0.01))


@snd("eye_hum", 1, "voice", -44, loop=True, dur=1.6, nmr=17, seed=72)
def eye_hum(i, rng):
    n = n_of(1.6)
    t = np.arange(n) / SR
    real = loopify(hp(src(F(394731), 6.0, 2.0), 260), 1.6)
    tone = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in ((100, .8, 0), (200, .5, 1), (300, .35, 2), (700, .1, .5), (2350, .05, 1)))
    return mix((peak_norm(real), -4), (tone / 1.6, -8))


@snd("nvg_on", 1, "ui", -30, onset=0.05, trim=-42, rel=0.3, dur=1.2, nmr=17, seed=73)
def nvg_on(i, rng):
    w = lp(hp(src(F(410559), 0.11, 1.4), 1200), 9000)
    w = peak_norm(w) * curve(len(w), [(0, 0.15), (0.2, 0.8), (0.5, 0.5), (1.3, 0)])
    return mix((hit(G("A_30"), 0.67, 0.12), 0), (hit(F(249931), 1.069, 0.08), -4, 0.07), (w, -14, 0.09))


@snd("nvg_off", 1, "ui", -31, onset=0.05, trim=-42, rel=0.15, dur=0.6, nmr=17, seed=74)
def nvg_off(i, rng):
    w = peak_norm(lp(pitch(hp(src(F(410559), 0.11, 0.7), 1200), 0.9), 7000))[::-1]
    return mix((hit(G("A_31"), 1.17, 0.12), 0), (w * decay(len(w), 0.14), -15, 0.02))


# ---------- 敵兵無線電與喊聲 ----------
VO = [67669, 67656, 67662, 67634, 67663, 67629, 67635, 67639, 67641, 67644, 67647, 67650, 67651, 67655, 67660, 67665, 67666]


def syllables():
    """把真人無線電切成 80–170 ms 的音節片段。"""
    out = []
    for k in VO:
        x = peak_norm(bp(src(F(k)), 180, 4200))
        t = 0.0
        while t < len(x) / SR - 0.09:
            s = x[n_of(t): n_of(t + 0.15)]
            if np.sqrt((s ** 2).mean()) > 0.09:
                out.append(s)
            t += 0.10
    return out


def garble(rng, count, rate, rev=0.55, stress=None):
    """音節倒放、打散順序、各自變調：保留人聲的語氣，聽不出任何語言。"""
    S = syllables()
    y, pos, last = np.zeros(n_of(4)), 0.0, -1
    for j in range(count):
        k = int(rng.integers(len(S)))
        while abs(k - last) < 3:
            k = int(rng.integers(len(S)))
        last = k
        g = S[k][::-1] if rng.random() < rev else S[k]
        bend = (stress[j % len(stress)] if stress else 1.0) * rate * rng.uniform(0.92, 1.08)
        g = fade(pitch(g, bend), 0.012, 0.03) * rng.uniform(0.7, 1.0)
        a = n_of(pos)
        y[a:a + len(g)] += g
        pos += len(g) / SR - 0.028 + (rng.uniform(0.03, 0.09) if rng.random() < 0.22 else 0)
    return y[: n_of(pos + 0.05)]


def radio_fx(v, rng, noise_db=-24, drive=2.6, tail=0.13):
    """窄頻、失真、環形調變、靜噪開關聲與尾端雜訊。"""
    n = len(v) + n_of(tail + 0.09)
    v = pad(shift(v, 0.05), n)
    t = np.arange(n) / SR
    v = v * (0.82 + 0.18 * np.sin(2 * np.pi * 47 * t))
    v = bp(sat(peak_norm(comp(peak_norm(v), -24, 4, 0.003, 0.06)), drive), 420, 2900, 3)
    hiss = bp(noise(n, rng), 500, 3300) * (1 + 0.5 * np.abs(lp(noise(n, rng), 9)) * 8)
    hiss = peak_norm(hiss) * curve(n, [(0, 0), (0.004, 1.0), (0.05, 0.5), (n / SR - tail - 0.03, 0.5), (n / SR - tail, 1.0), (n / SR - 0.012, 0.9), (n / SR, 0)])
    click = bp(strike(rng, 0.8, 300), 500, 3500)
    return mix((peak_norm(v), 0), (hiss, noise_db), (peak_norm(click), -12), (peak_norm(click), -10, n / SR - 0.02))


RADIO = {
    # 名稱: (變化數, 音節數範圍, 速度, 語氣走向, 響度)
    "radio_alert": (4, (4, 6), 1.06, [1.0, 1.06, 1.14, 1.1], -26),
    "radio_combat": (4, (5, 8), 1.10, [1.08, 1.0, 1.12, 0.98], -26),
    "radio_down": (3, (3, 5), 0.98, [1.12, 1.0, 0.9], -27),
    "radio_idle": (4, (6, 10), 0.92, [1.0, 0.97, 1.03, 0.94], -31),
}
for _n, (_c, _r, _s, _st, _l) in RADIO.items():
    def _mk(r=_r, s=_s, st=_st):
        return lambda i, rng: radio_fx(garble(rng, int(rng.integers(*r)) + (i % 2), s, stress=st), rng)
    snd(_n, _c, "voice", _l, onset=0.05, pre=0.003, trim=-60, rel=0.004, nmr=14, seed=80 + len(_n))(_mk())


@snd("radio_squelch", 2, "voice", -32, onset=0.05, trim=-50, rel=0.004, nmr=13, seed=84)
def radio_squelch(i, rng):
    return radio_fx(np.zeros(n_of(0.09)) + 1e-4, rng, -4, 1.2, 0.10 + 0.06 * i)[: n_of(0.35)] * db(-3)


def mask(x, rng):
    """防毒面具：管狀共鳴、悶、帶一點濾罐失真。"""
    x = bp(x, 170, 3000)
    tube = np.zeros(n_of(0.012))
    for d, a in ((0.0, 1), (0.0017, 0.55), (0.0034, 0.3), (0.0058, 0.18), (0.0091, 0.1)):
        tube[n_of(d)] += a
    return sat(peak_norm(eq(conv(x, tube), "peak", 640, 5, 1.2)), 2.2)


GRUNT = [(427972, 0.599), (427972, 3.257), (427972, 5.672), (427972, 8.153), (427972, 10.38), (399626, 0.575)]


@snd("enemy_pain", 5, "voice", -25, onset=0.05, pre=0.004, trim=-36, rel=0.08, dur=0.6, seed=85)
def enemy_pain(i, rng):
    k, t = GRUNT[i]
    return mask(pitch(hit(F(k), t, 0.5, "mix", 0.05), [0.86, 0.92, 0.82, 0.9, 0.88][i]), rng)


@snd("enemy_death", 4, "voice", -25, onset=0.05, pre=0.004, trim=-36, rel=0.2, dur=1.2, seed=86)
def enemy_death(i, rng):
    k, t, d, r = [(171758, 0.79, 1.1, 0.95), (427972, 6.839, 0.6, 0.72), (171758, 1.90, 0.9, 0.88), (399626, 0.575, 0.6, 0.7)][i]
    x = mask(pitch(hit(F(k), t, d, "mix", 0.05), r), rng)
    return x * decay(len(x), 0.45, hold=0.3)


# ---------- 玩家 ----------
@snd("hurt", 4, "self_v", -21, onset=0.08, trim=-38, rel=0.12, dur=0.7, seed=90)
def hurt(i, rng):
    v = hit(F(427972), [9.222, 4.451, 11.8, 13.0][i], 0.45, "mix", 0.05)
    th = lp(hit(F([396316, 348243, 396316, 209393][i]), [0.002, 0.008, 0.002, 0.23][i], 0.2), 800)
    return mix((th, 0), (lp(v, 3800), -5, 0.03), (rustle(i, 0.25), -15))


@snd("heartbeat", 1, "self_v", -30, loop=True, dur=0.92, nmr=16, seed=91)
def heartbeat(i, rng):
    n = n_of(0.92 + 0.2)
    y = np.zeros(n)
    for t0, f0, f1, tau, a in ((0.02, 92, 44, 0.055, 1.0), (0.30, 110, 55, 0.04, 0.62)):
        m = n_of(0.3)
        b = sat(sweep(m, f0, f1, 0.025) * decay(m, tau, attack=0.007), 1.6)
        b = b + 0.25 * lp(noise(m, rng), 160) * decay(m, tau * 0.8, attack=0.006)
        s = n_of(t0)
        y[s:s + m] += a * b[: n - s]
    return lp(y, 420)[: n_of(0.92)]


@snd("breath_heavy", 1, "self_v", -36, onset=0.05, pre=0.01, trim=-50, rel=0.2, dur=2.6, seed=92)
def breath_heavy(i, rng):
    x = src(F(434548), 0.36, 2.6)
    return fade(lp(hp(gate(peak_norm(x), -40, 1.8), 180), 5200), 0.03, 0.3)


@snd("heal", 1, "self_v", -27, onset=0.05, pre=0.006, trim=-42, rel=0.2, dur=1.5, seed=93)
def heal(i, rng):
    inj = band_noise(n_of(0.3), rng, curve(n_of(0.3), [(0, 5200), (0.3, 3800)]), 0.35, 1.0) * curve(n_of(0.3), [(0, 0), (0.02, 1), (0.22, 0.6), (0.3, 0)])
    out = hp(lp(src(F(422342), 0.90, 0.9), 4500), 250)
    return mix((hit(F(240478), 0.012, 0.3), -4), (hit(G("X_18"), 0.588, 0.08), -3, 0.40), (peak_norm(inj), -13, 0.43), (rustle(1, 0.3), -9, 0.28), (peak_norm(fade(out, 0.05, 0.3)), -10, 0.72))


@snd("pickup_ammo", 2, "self_v", -27, onset=0.05, pre=0.004, trim=-40, rel=0.1, dur=0.65, seed=94)
def pickup_ammo(i, rng):
    k, a, b = [("C_15", 0.86, 1.35), ("C_15", 2.12, 2.62)][i]
    x = seg(k, a, b, 200)
    return mix((x, 0), (shell(i + 1, rng, 1.0)[: n_of(0.35)], -13, 0.06), (rustle(i, 0.3), -10), (lp(hit(G("C_10"), 0.309, 0.15), 700), -2, 0.05))


@snd("pickup_weapon", 1, "self_v", -26, onset=0.05, pre=0.004, trim=-40, rel=0.1, seed=95)
def pickup_weapon(i, rng):
    return mix((seg("D_6", 0.38, 1.0), 0), (rustle(3, 0.35), -8), (seg("D_7", 0.35, 0.6), -4, 0.34))


@snd("pickup_item", 1, "self_v", -29, onset=0.05, pre=0.004, trim=-38, rel=0.1, seed=96)
def pickup_item(i, rng):
    return mix((rustle(2, 0.34), 0), (hit(F(391503), 2.706, 0.12), -10, 0.05), (clink(rng, 1), -12, 0.12))


@snd("pickup_health", 1, "self_v", -28, onset=0.05, pre=0.004, trim=-38, rel=0.1, seed=97)
def pickup_health(i, rng):
    return mix((rustle(4, 0.36), 0), (hit(F(240475), 0.314, 0.2), -7, 0.08), (lp(hit(F(406272), 0.002, 0.15), 1500), -8, 0.02))


# ---------- 介面 ----------
def tick(key, t, r, dur=0.07, body=300, bdb=-6):
    x = pitch(hit(key, t, dur), r)
    n = n_of(0.12)
    thump = np.sin(2 * np.pi * body * np.arange(n) / SR) * decay(n, 0.014, attack=0.001)
    return mix((x, 0), (thump, bdb))


@snd("ui_hover", 1, "ui", -40, trim=-40, rel=0.03, seed=100)
def ui_hover(i, rng):
    return lp(tick(F(337226), 0.012, 1.25, 0.05, 420, -9), 6500)


@snd("ui_click", 1, "ui", -33, trim=-42, rel=0.04, seed=101)
def ui_click(i, rng):
    return tick(G("A_30"), 0.67, 1.0, 0.09, 210, -3)


@snd("ui_back", 1, "ui", -34, trim=-42, rel=0.04, seed=102)
def ui_back(i, rng):
    return lp(tick(G("A_31"), 1.17, 0.82, 0.09, 150, -2), 7000)


@snd("ui_confirm", 1, "ui", -29, trim=-46, rel=0.15, seed=103)
def ui_confirm(i, rng):
    b = hit(G("C_13"), 0.159, 0.2)
    n = n_of(0.5)
    low = sat(sweep(n, 120, 52, 0.03) * decay(n, 0.10, attack=0.003), 1.5)
    return mix((b, -2), (low, 0), (peak_norm(conv(b, small_ir(rng, (6, 4, 12), 0.35, 4000))), -13))


@snd("ui_deny", 1, "ui", -32, trim=-42, rel=0.05, seed=104)
def ui_deny(i, rng):
    a = lp(tick(G("D_20"), 0.366, 0.7, 0.08, 130, 0), 3500)
    return mix((a, 0), (a, -2, 0.09))


@snd("hit_marker", 3, "hit", -28, trim=-40, rel=0.02, seed=105)
def hit_marker(i, rng):
    # 短而乾的「嗒」：真實扳機聲的高頻加一點指節敲擊的中頻
    a = hp(hit(G("A_19"), 0.699, 0.03), 2200)
    return mix((pitch(a, [1.0, 1.06, 0.95][i]), 0), (modal(n_of(0.05), [760, 1240, 2050], [0.008, 0.006, 0.004], [1, 0.7, 0.4], rng, 0.05), -5))


@snd("hit_head", 2, "hit", -25, trim=-44, rel=0.06, nmr=17, seed=106)
def hit_head(i, rng):
    a = hp(hit(G("A_19"), 0.699, 0.04), 1800)
    r = pitch(hit(F(164562), 0.26, 0.2), [2.5, 2.7][i])
    return mix((a, 0), (r * decay(len(r), 0.045), -2), (lp(hit(F(209393), 0.227, 0.1), 700), -6))


@snd("hit_kill", 2, "hit", -25, trim=-44, rel=0.08, seed=107)
def hit_kill(i, rng):
    n = n_of(0.3)
    th = sat(sweep(n, 160, 62, 0.02) * decay(n, 0.05, attack=0.002), 1.6)
    return mix((hp(hit(G("A_19"), 0.699, 0.04), 1500), -2), (th, 0), (hit(G("X_17"), 1.152, 0.1), -6, 0.045))


# ---------- 坦克 ----------
def loop_src(key, t, dur, rate):
    return pitch(src(F(key), t, (dur + 0.6) * rate), rate)


@snd("tank_idle", 1, "tank", -24, loop=True, dur=3.6, seed=110)
def tank_idle(i, rng):
    a = loop_src(386792, 0.6, 3.6, 0.62)
    b = loop_src(425268, 0.5, 3.6, 0.85)
    y = mix((peak_norm(lp(a, 3200)), 0), (peak_norm(lp(b, 1400)), -2))
    return sat(peak_norm(eq(hp(y, 26), "ls", 90, 4)), 1.6)


@snd("tank_move", 1, "tank", -20, loop=True, dur=4.2, seed=111)
def tank_move(i, rng):
    a = loop_src(187676, 0.2, 4.2, 0.80)
    b = loop_src(340728, 0.3, 4.2, 0.70)
    c = loop_src(340687, 6.0, 4.2, 0.75)
    a = dewhistle(a, 500, 3500)      # 變速箱的單音哨聲，連續聽會很煩
    y = mix((peak_norm(a), 0), (peak_norm(lp(b, 2600)), -4), (peak_norm(lp(c, 700)), -3))
    return sat(peak_norm(eq(hp(y, 26), "ls", 95, 4)), 2.0)


@snd("tank_tracks", 1, "tank", -24, loop=True, dur=3.2, seed=112)
def tank_tracks(i, rng):
    # 每塊履帶板壓過路輪的敲擊；2.5 的整數倍讓循環首尾接得起來
    n = n_of(3.2)
    y = np.zeros(n)
    bank = [pitch(lp(hit(F(340496), t, 0.3), 3800), r) for t, r in ((0.527, 0.7), (1.643, 0.62), (2.903, 0.75), (3.942, 0.66))]
    squeal = [hit(F(395041), t, 0.35, "mix", 0.05) for t in (0.709, 1.892, 1.353)]
    step = 3.2 / 28
    for j in range(28):
        a = n_of(j * step + rng.uniform(-0.008, 0.008) + 0.01)
        ring_add(y, bank[int(rng.integers(4))] * rng.uniform(0.55, 1.0), a)
        if j % 7 == 3:
            ring_add(y, pitch(squeal[int(rng.integers(3))], rng.uniform(0.8, 1.1)) * 0.35, a)
    bed = loopify(hp(loop_src(340733, 1.2, 3.2, 0.8), 120), 3.2)
    return sat(mix((peak_norm(y), 0), (peak_norm(bed), -7)), 1.5)


@snd("tank_turret", 1, "tank", -29, loop=True, dur=2.0, seed=113)
def tank_turret(i, rng):
    a = loop_src(340594, 0.5, 2.0, 0.55)
    b = loop_src(340686, 7.0, 2.0, 0.7)
    return mix((lp(peak_norm(hp(a, 90)), 2600), 0), (lp(peak_norm(b), 1500), -6))


@snd("tank_fire", 2, "big", -7.5, trim=-46, rel=0.7, dur=2.4, seed=114)
def tank_fire(i, rng):
    crack = hit(F(401609), 0.033, 0.3)
    abrams = peak_norm(src(F([67519, 67522][i]), 0, None))
    abrams = fade(abrams * decay(len(abrams), 0.3, hold=0.08), 0, 0.35)      # 素材在 1 秒處突然結束，先收掉
    b = peak_norm(src(F([186951, 182431][i]), 0.002, 1.7))
    y = boom(rng, [(crack, 0), (abrams, -3), (b, -1)], (92, 29, 0.32), 2.4, None, 2.4)
    return mix((y, 0), (scatter(rng, GRAVEL(), 1.4, 40, 0.5, 0.6, 1.2, 0.25), -20))


@snd("tank_fire_far", 1, "gun_far", -18, onset=0.06, trim=-40, rel=0.8, dur=2.6, seed=115)
def tank_fire_far(i, rng):
    x = lp(eq(peak_norm(src(F(184275), 3.48, 2.6)), "ls", 110, 5), 1300, 1)
    return comp(x, -20, 2.4, 0.004, 0.25) * decay(len(x), 1.1, hold=0.35)


@snd("tank_reload", 1, "tank", -25, onset=0.06, trim=-44, rel=0.25, dur=1.3, seed=116)
def tank_reload(i, rng):
    a = pitch(hit(F(340632), 0.012, 0.5), 0.75)
    b = pitch(hit(F(400866), 0.192, 0.7), 1.1)
    return mix((pitch(seg("M_9", 0.88, 1.3), 0.45), -3), (a, 0, 0.42), (b, -4, 0.44))


@snd("tank_hit", 4, "tank", -18, trim=-48, rel=0.35, dur=1.3, nmr=15, seed=117)
def tank_hit(i, rng):
    ring = pitch(peak_norm(src(F([386117, 386114, 319529, 386117][i]), 0, 0.75)), [0.42, 0.36, 0.38, 0.5][i])
    th = hit(F(400866), [0.192, 1.721, 3.499, 0.192][i], 0.8)
    y = mix((strike(rng, 2.0, 150), 0), (ring * decay(len(ring), 0.35), -2), (th, -3))
    if i % 2 == 0:
        y = mix((y, 0), (peak_norm(whine(rng, 0.5, 4200, 1900, 48)), -21, 0.01))
    return sat(peak_norm(y), 1.5)


@snd("tank_hit_weak", 2, "tank", -15, trim=-46, rel=0.4, dur=1.6, seed=118)
def tank_hit_weak(i, rng):
    ring = pitch(peak_norm(src(F([386117, 319529][i]), 0, 0.75)), 0.33)
    y = boom(rng, [(hit(F(401609), 0.033, 0.3), -1), (ring, -3), (hit(F(340632), 0.012, 0.6), -4)], (105, 40, 0.16), 1.6, None, 2.0)
    return mix((y, 0), (scatter(rng, SPARK(), 1.2, 30, 0.4, 0.7, 1.2, 0.06), -10))


@snd("tank_explode", 1, "big", -6.5, trim=-46, rel=1.4, dur=5.2, seed=119)
def tank_explode(i, rng):
    crack = hit(F(401609), 0.033, 0.35)
    wind = peak_norm(src(F(182797), 0.52, 5.0)) * decay(n_of(5.0), 2.0, hold=1.2)
    second = peak_norm(src(F(182429), 0.002, 1.6))
    groan = pitch(peak_norm(fade(src(F(172407), 1.0, 1.5), 0.2, 0.5)), 0.42)
    y = boom(rng, [(crack, 0), (peak_norm(src(F(182431), 0.002, 1.8)), 0), (wind, -5), (second, -3, 0.55)], (74, 24, 0.6), 5.2, -12, 2.2)
    plates = [pitch(lp(hit(F(340496), t, 0.35), 4200), 0.55) for t in (0.527, 1.643, 2.903)]
    return mix((y, 0), (groan, -15, 1.2), (scatter(rng, plates, 3.8, 5, 1.6, 0.7, 1.2, 0.8), -11))


@snd("fire_loop", 1, "world", -30, loop=True, dur=4.0, seed=120)
def fire_loop(i, rng):
    a = src(F(395883), 2.0, 4.6)
    a = loopify(eq(a, "ls", 150, -3), 4.0)
    crack = np.zeros(n_of(4.0))
    bits = [lp(g, 6000) for g in SPLINT()]
    for _ in range(34):
        ring_add(crack, pitch(bits[int(rng.integers(len(bits)))], rng.uniform(0.6, 1.1)) * rng.uniform(0.15, 1) ** 1.6, int(rng.integers(len(crack))))
    return mix((peak_norm(a), 0), (peak_norm(crack), -9))


# ---------- 環境點音 ----------
@snd("drip", 6, "world", -37, trim=-38, rel=0.1, dur=0.45, nmr=15, seed=130)
def drip(i, rng):
    k, t = [(418009, 1.395), (418009, 2.353), (388506, 0.036), (418009, 3.4), (388507, 1.125), (418016, 1.506)][i]
    x = src(F(k), t - 0.02, 0.32)
    x = denoise(x, src(F(k), max(0, t - 0.25), 0.2), 2.0, 0.02)
    x = peak_norm(hp(x, 350))
    a = int(np.argmax(np.abs(x)))
    x = x[max(0, a - n_of(0.004)):]
    x = x * decay(len(x), 0.05, hold=0.02)
    n = n_of(0.12)
    # 水滴入水的氣泡聲：頻率往上滑的短正弦
    f = rng.uniform(900, 1700) * (1 + 1.4 * np.arange(n) / n)
    plip = np.sin(2 * np.pi * np.cumsum(f) / SR) * decay(n, 0.016, attack=0.002)
    return mix((x, 0), (plip, -6, 0.010))


@snd("creak_wood", 4, "world", -35, onset=0.05, pre=0.01, trim=-36, rel=0.2, dur=1.1, seed=131)
def creak_wood(i, rng):
    k, t, d = [(164494, 0.87, 0.4), (164494, 1.35, 0.45), (248258, 0.33, 0.75), (248258, 1.80, 0.6)][i]
    x = peak_norm(hp(src(F(k), t, d), 160))
    return pitch(fade(gate(x, -32, 2), 0.01, 0.15), [0.72, 0.78, 0.7, 0.82][i])


@snd("groan_metal", 3, "world", -36, onset=0.05, pre=0.02, trim=-34, rel=0.7, dur=2.4, nmr=15, seed=132)
def groan_metal(i, rng):
    k, t, d, r = [(172407, 0.8, 1.3, 0.42), (395041, 1.80, 1.1, 0.40), (172407, 3.0, 1.2, 0.33)][i]
    x = peak_norm(lp(hp(pitch(src(F(k), t, d), r), 60), 2200))
    return fade(x, 0.35, 0.9)


@snd("pipe_knock", 3, "world", -35, trim=-42, rel=0.25, dur=1.0, seed=133)
def pipe_knock(i, rng):
    a = lp(hit(F(340567), [0.32, 0.841, 1.266][i], 0.4), 2200)
    y = pitch(a, [0.75, 0.9, 0.7][i])
    return mix((y, 0), (y, -8, [0.21, 0.33, 0.26][i]))


@snd("wind_gust", 2, "world", -36, onset=0.05, pre=0.05, trim=-34, rel=0.9, dur=3.0, seed=134)
def wind_gust(i, rng):
    x = src(F([407029, 182904][i]), [4.4, 3.2][i], 3.0)
    x = dewhistle(x)
    return fade(peak_norm(hp(lp(x, 2400), 70)), 0.8, 1.2)


@snd("branch", 3, "world", -34, trim=-42, rel=0.12, dur=0.6, seed=135)
def branch(i, rng):
    k, t = [(144890, 1.003), (144945, 0.341), (354102, 0.245)][i]
    return hit(F(k), t, 0.45)


@snd("crow", 2, "world", -37, onset=0.05, pre=0.01, trim=-34, rel=0.3, dur=1.6, seed=136)
def crow(i, rng):
    return fade(peak_norm(hp(src(F(389609), [0.30, 2.52][i], [1.5, 1.4][i]), 500)), 0.02, 0.2)


@snd("owl", 1, "world", -40, onset=0.05, pre=0.02, trim=-34, rel=0.4, dur=2.2, nmr=15, seed=137)
def owl(i, rng):
    x = src(F(398734), 1.05, 2.2)
    x = denoise(x, src(F(398734), 0.0, 0.8), 1.5, 0.05)
    return fade(peak_norm(bp(x, 180, 1800)), 0.03, 0.4)


@snd("rumble_far", 2, "world", -33, onset=0.05, pre=0.02, trim=-34, rel=1.0, dur=3.0, seed=138)
def rumble_far(i, rng):
    x = src(F([184275, 187767][i]), [1.32, 6.38][i], 3.0)
    return comp(peak_norm(lp(x, 260, 2)), -18, 2.5, 0.01, 0.3) * decay(len(x), 1.4, hold=0.4)


@snd("steam_burst", 2, "world", -28, onset=0.05, pre=0.01, trim=-40, rel=0.3, dur=1.6, seed=139)
def steam_burst(i, rng):
    if i == 0:
        return fade(peak_norm(src(F(90143), 0, 1.3)), 0.005, 0.4)
    return fade(peak_norm(src(F(234782), 0.0, 1.45)), 0.05, 0.4)


@snd("spark", 4, "world", -28, trim=-42, rel=0.08, dur=0.6, seed=140)
def spark(i, rng):
    y = scatter(rng, SPARK(), 0.4, 60, 0.12, 0.8, 1.3, 0.0)
    return mix((hit(F(396240), [0.308, 1.06, 1.562, 2.278][i], 0.2), 0), (y, -3))


@snd("lamp_buzz", 1, "world", -42, loop=True, dur=2.0, nmr=16, seed=141)
def lamp_buzz(i, rng):
    n = n_of(2.6)
    t = np.arange(n) / SR
    b = np.maximum(0, np.sin(2 * np.pi * 120 * t)) ** 8 * 2 - 0.4
    y = hp(b, 500)[n_of(0.5): n_of(2.5)] + 0.12 * loopify(hp(b * noise(n, rng), 2500), 2.0)
    real = loopify(hp(src(F(434344), 3.0, 2.6), 200), 2.0)
    return mix((peak_norm(y), 0), (peak_norm(real), -8))


@snd("steam_loop", 1, "world", -34, loop=True, dur=2.6, seed=142)
def steam_loop(i, rng):
    x = dewhistle(src(F(333449), 2.0, 3.0), 1800, 9000)
    return peak_norm(eq(hp(x, 500), "hs", 7000, -5))
