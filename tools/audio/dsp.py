# -*- coding: utf-8 -*-
"""音效建置共用的 DSP。全部是單聲道 float64、44.1 kHz；峰值 1.0 = 0 dBFS。"""
import functools
from pathlib import Path

import numba
import numpy as np
import soundfile as sf
import soxr
from scipy import ndimage, signal

SR = 44100
RAW = Path(__file__).resolve().parent / "raw"
USED = set()


def db(v):
    return 10.0 ** (v / 20.0)


def to_db(v):
    return 20.0 * np.log10(np.maximum(v, 1e-9))


def n_of(sec):
    return int(round(sec * SR))


# ---------- 素材 ----------
@functools.lru_cache(maxsize=96)
def _load(key):
    lib, name = key.split(":")
    x, sr = sf.read(RAW / lib / f"{name}.wav", dtype="float64", always_2d=True)
    return x if sr == SR else soxr.resample(x, sr, SR, "HQ")


def src(key, t0=0.0, dur=None, ch="mix"):
    """key 例：'ffsl:D_32P'、'fsd:337233'。ch：mix / 0 / 1 / st（保留立體聲）。"""
    USED.add(key)
    x = _load(key)
    a = max(0, n_of(t0))
    b = len(x) if dur is None else min(len(x), a + n_of(dur))
    x = x[a:b]
    if ch == "st":
        return (np.repeat(x, 2, 1) if x.shape[1] == 1 else x[:, :2]).copy()
    if ch == "mix":
        return x.mean(1)
    return x[:, min(ch, x.shape[1] - 1)].copy()


# ---------- 濾波 ----------
def _bq(kind, f, q, g=0.0):
    a_ = 10 ** (g / 40)
    w = 2 * np.pi * min(f, SR * 0.49) / SR
    c, s = np.cos(w), np.sin(w)
    al = s / (2 * q)
    if kind == "peak":
        b, a = [1 + al * a_, -2 * c, 1 - al * a_], [1 + al / a_, -2 * c, 1 - al / a_]
    elif kind == "ls":
        r = 2 * np.sqrt(a_) * al
        b = [a_ * ((a_ + 1) - (a_ - 1) * c + r), 2 * a_ * ((a_ - 1) - (a_ + 1) * c), a_ * ((a_ + 1) - (a_ - 1) * c - r)]
        a = [(a_ + 1) + (a_ - 1) * c + r, -2 * ((a_ - 1) + (a_ + 1) * c), (a_ + 1) + (a_ - 1) * c - r]
    elif kind == "hs":
        r = 2 * np.sqrt(a_) * al
        b = [a_ * ((a_ + 1) + (a_ - 1) * c + r), -2 * a_ * ((a_ - 1) + (a_ + 1) * c), a_ * ((a_ + 1) + (a_ - 1) * c - r)]
        a = [(a_ + 1) - (a_ - 1) * c + r, 2 * ((a_ - 1) - (a_ + 1) * c), (a_ + 1) - (a_ - 1) * c - r]
    elif kind == "bp":
        b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    b, a = np.array(b), np.array(a)
    return b / a[0], a / a[0]


def eq(x, kind, f, g=0.0, q=0.707):
    return signal.lfilter(*_bq(kind, f, q, g), x, axis=0)


def _butter(x, f, kind, order):
    f = np.clip(np.atleast_1d(f), 5, SR * 0.49)
    sos = signal.butter(order, f if len(f) > 1 else f[0], kind, fs=SR, output="sos")
    return signal.sosfilt(sos, x, axis=0)


def hp(x, f, order=2):
    return _butter(x, f, "highpass", order)


def lp(x, f, order=2):
    return _butter(x, f, "lowpass", order)


def bp(x, f0, f1, order=2):
    return lp(hp(x, f0, order), f1, order)


OCT = np.array([31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000])


def oct_levels(x, win=0.12):
    """起音後 win 秒內各倍頻帶的能量（dB）。"""
    s = pad(x[onset(x, 0.1):], n_of(win))
    n = max(32768, len(s))
    P, f = np.abs(np.fft.rfft(s, n)) ** 2, np.fft.rfftfreq(n, 1 / SR)
    return np.array([10 * np.log10(P[(f >= c / 2 ** 0.5) & (f < c * 2 ** 0.5)].sum() + 1e-12) for c in OCT])


def oct_ir(d):
    """各倍頻帶增益 d（dB）→ 最小相位濾波器，起音前不會有預振。"""
    n = 8192
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 20)
    c = np.fft.irfft(np.interp(np.log2(f), np.log2(OCT), d) * np.log(10) / 20, n)
    c[1: n // 2] *= 2          # 實倒頻譜折到正時間＝最小相位
    c[n // 2 + 1:] = 0
    return fade(np.fft.irfft(np.exp(np.fft.rfft(c)), n)[:3072], 0, 0.02)


def tone(x, target, amt=0.9, lim=11.0, win=0.12):
    """把起音後 win 秒的倍頻帶能量拉向 target（dB，31 Hz 到 16 kHz 共 10 個）。"""
    target = np.asarray(target, float)
    for _ in range(2):
        d = target - oct_levels(x, win)
        d = np.clip((d - np.median(d[1:9])) * amt, -lim, lim)
        x = signal.fftconvolve(x, oct_ir(d))[: len(x)]
    return x


# ---------- 時間與包絡 ----------
def pitch(x, r):
    """變速變調：r>1 較高較短。"""
    if abs(r - 1) < 1e-4:
        return x.copy()
    return soxr.resample(x, SR, SR / r, "HQ")


def pad(x, n):
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros((n - len(x),) + x.shape[1:])])


def shift(x, sec):
    return np.concatenate([np.zeros(n_of(sec)), x])


def mix(*layers):
    """layers：(array, dB[, 延遲秒])。長度取最長。"""
    out = []
    for lay in layers:
        x, g = lay[0], lay[1]
        out.append((shift(x, lay[2]) if len(lay) > 2 and lay[2] else x) * db(g))
    n = max(len(o) for o in out)
    return sum(pad(o, n) for o in out)


def fade(x, a=0.0005, r=0.01):
    x = x.copy()
    na, nr = min(len(x) // 2, n_of(a)), min(len(x) // 2, n_of(r))
    w = (lambda n: (0.5 - 0.5 * np.cos(np.pi * (np.arange(n) + 0.5) / n)))
    if na:
        x[:na] = (x[:na].T * w(na)).T
    if nr:
        x[-nr:] = (x[-nr:].T * w(nr)[::-1]).T
    return x


def decay(n, tau, hold=0.0, attack=0.0):
    """attack 線性、hold 平、之後指數 exp(-t/tau)。"""
    t = np.arange(n) / SR
    e = np.exp(-np.maximum(0, t - attack - hold) / tau)
    if attack > 0:
        e *= np.clip(t / attack, 0, 1)
    return e


def curve(n, pts):
    """pts：[(秒, 值)…] 線性內插。"""
    t, v = zip(*pts)
    return np.interp(np.arange(n) / SR, t, v)


def env_follow(x, att, rel):
    """控制率 1/16 的峰值跟隨器，夠給壓縮與閘門用。"""
    h = 16
    m = np.abs(x if x.ndim == 1 else x.max(1))
    k = len(m) // h + 1
    p = np.maximum.reduceat(pad(m, k * h), np.arange(0, k * h, h))
    ca, cr = np.exp(-h / (SR * att)), np.exp(-h / (SR * rel))
    e, out = 0.0, np.empty(k)
    for i, v in enumerate(p.tolist()):
        e = v + (e - v) * (ca if v > e else cr)
        out[i] = e
    return np.interp(np.arange(len(m)), np.arange(k) * h, out)


def comp(x, thr, ratio, att=0.002, rel=0.08, makeup=0.0):
    e = to_db(env_follow(x, att, rel))
    g = -np.maximum(0, e - thr) * (1 - 1 / ratio) + makeup
    return (x.T * db(g)).T


def gate(x, thr, ratio=3.0, att=0.001, rel=0.05, floor=-60):
    """向下擴展：低於門檻的部分再壓低，去掉錄音底噪。"""
    e = to_db(env_follow(x, att, rel))
    g = np.maximum(floor, -np.maximum(0, thr - e) * (ratio - 1))
    return (x.T * db(g)).T


def limiter(x, ceil=-1.0, look=0.0015):
    c = db(ceil)
    k = max(3, n_of(look) * 2 + 1)
    a = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    g = np.minimum(1.0, c / np.maximum(a, 1e-9))
    g = ndimage.minimum_filter1d(g, k)
    w = np.hanning(k + 2)[1:-1]
    g = ndimage.convolve1d(g, w / w.sum(), mode="nearest")
    return (x.T * np.minimum(g, 1.0)).T


def sat(x, drive=2.0, bias=0.0):
    """4 倍過取樣 tanh 飽和，避免折疊失真；輸出峰值大致保留。"""
    y = soxr.resample(x, SR, SR * 4, "HQ") * drive + bias
    y = np.tanh(y) - np.tanh(bias)
    y = soxr.resample(y, SR * 4, SR, "HQ")
    return pad(y, len(x)) / np.tanh(max(drive, 1e-3))


def peak_norm(x, d=0.0):
    return x * (db(d) / (np.abs(x).max() + 1e-12))


def loopify(x, sec, xf=0.35, seek=0.0):
    """取約 sec 秒做成首尾相接的一圈：多出來的尾段淡入檔頭。

    seek > 0 時在 ±seek 秒內挑首尾波形最像的長度，引擎這種週期聲才不會在接點亂拍；
    長度維持 1/300 秒的整數倍，44.1k 與 48k 的循環點都落在整數取樣。
    """
    n = n_of(sec)
    k = min(n_of(xf), len(x) - n)
    if k < 8:
        return x[:n].copy()
    r = 0.0
    if seek:
        step, head = SR // 300, x[:k]
        sim = lambda m: float(np.dot(head, x[m:m + k]) / (np.linalg.norm(head) * np.linalg.norm(x[m:m + k]) + 1e-12))
        lo, hi = n - n_of(seek), min(n + n_of(seek), len(x) - k)
        n = max(range(lo - lo % step, hi + 1, step), key=sim)
        r = max(0.0, sim(n))
    y = x[:n].copy()
    w = np.sin(np.linspace(0, np.pi / 2, k))
    g = 1 / np.sqrt(1 + 2 * r * w * w[::-1])      # 兩段越像，直接相加就越大聲，依相似度扣回來
    y[:k] = (y[:k].T * w * g).T + (x[n:n + k].T * w[::-1] * g).T
    return y


def ring_add(y, g, a):
    """把 g 加進環狀緩衝 y，超出尾端就繞回開頭。"""
    n = len(y)
    idx = (np.arange(len(g)) + a) % n
    np.add.at(y, idx, g)


# ---------- 合成 ----------
def noise(n, rng):
    return rng.standard_normal(n)


def pink(n, rng, slope=-3.0):
    """每倍頻 slope dB 的噪音。"""
    X = np.fft.rfft(rng.standard_normal(n))
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 10)
    y = np.fft.irfft(X * (f / 1000) ** (slope / 6.02), n)
    return y / (y.std() + 1e-12)


def modal(n, freqs, taus, amps, rng=None, detune=0.0):
    """一組衰減正弦：金屬、玻璃、木板的共振。"""
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, tau, a in zip(freqs, taus, amps):
        if rng is not None:
            f = f * (1 + detune * rng.uniform(-1, 1))
        ph = rng.uniform(0, 6.283) if rng is not None else 0
        if f < SR * 0.48:
            y += a * np.exp(-t / tau) * np.sin(2 * np.pi * f * t + ph)
    return y


def sweep(n, f0, f1, tau):
    """頻率由 f0 指數滑到 f1 的正弦，用在低頻推力。"""
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / tau)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def band_noise(n, rng, center, width, amp):
    """中心頻率、頻寬（倍頻程）、音量都可隨時間變的噪音帶（呼嘯、蒸氣、掠過）。"""
    nf, hop = 1024, 256
    f, t, Z = signal.stft(rng.standard_normal(n + nf), SR, nperseg=nf, noverlap=nf - hop)
    g = lambda c: np.interp(t, np.arange(n) / SR, c) if np.ndim(c) else np.full(len(t), c)
    c, w = g(center), g(width)
    lf = np.log2(np.maximum(f, 20))[:, None]
    Z *= np.exp(-0.5 * ((lf - np.log2(c)[None]) / w[None]) ** 2)
    _, y = signal.istft(Z, SR, nperseg=nf, noverlap=nf - hop)
    y = pad(y, n)
    return y / (np.sqrt(np.mean(y ** 2)) + 1e-12) * amp


def conv(x, ir):
    return signal.fftconvolve(x, ir)[: len(x) + len(ir) - 1]


def small_ir(rng, size=(2.6, 3.0, 6.0), rt=0.09, lpf=6500, dens=1.0):
    """鏡像源早期反射＋很短的擴散尾，讓單發槍聲有「在室內」的密度。"""
    n = n_of(rt * 2.2)
    h = np.zeros(n)
    src_p = np.array([0.5, 0.52, 0.35]) * size
    ear = np.array([0.46, 0.55, 0.30]) * size
    for ix in range(-3, 4):
        for iy in range(-3, 4):
            for iz in range(-2, 3):
                k = np.array([ix, iy, iz])
                order = np.abs(k).sum()
                if order == 0 or order > 5:
                    continue
                img = np.where(k % 2 == 0, src_p, np.array(size) - src_p) + k * np.array(size)
                d = np.linalg.norm(img - ear)
                i = int(d / 343 * SR)
                if i < n:
                    h[i] += 0.72 ** order / max(d, 0.6) * rng.choice([-1, 1])
    t = np.arange(n) / SR
    diff = rng.standard_normal(n) * np.exp(-6.9 * t / rt) * np.clip(t / 0.006, 0, 1) * 0.045 * dens
    return lp(hp(h + diff, 120, 1), lpf, 1)


# ---------- 清理 ----------
def dewhistle(x, lo=450, hi=1300, over=1.5, N=8192):
    """壓掉錄音裡持續的單音（風灌進縫隙、變速箱）：比鄰近頻率突出的窄峰削到跟鄰居一樣高，會跟著音高飄。"""
    if x.ndim == 2:
        return np.stack([dewhistle(c, lo, hi, over, N) for c in x.T], 1)
    n = len(x)
    f, _, S = signal.stft(x, SR, nperseg=N, noverlap=N * 3 // 4)
    w = int(170 / (SR / N))
    a, b = max(0, np.searchsorted(f, lo) - w), np.searchsorted(f, hi) + w
    m = ndimage.uniform_filter1d(np.abs(S[a:b]), 15, axis=1) + 1e-12       # 只抓撐得久的峰，不動一般起伏
    g = np.minimum(1.0, ndimage.median_filter(m, size=(2 * w + 1, 1)) * db(over) / m)
    g = ndimage.uniform_filter1d(ndimage.minimum_filter1d(g, 5, axis=0), 3, axis=0)
    band = ((f[a:b] >= lo) & (f[a:b] <= hi)).astype(float)
    band = ndimage.uniform_filter1d(band, 9)[:, None]
    S[a:b] *= 1 - band * (1 - g)
    return pad(signal.istft(S, SR, nperseg=N, noverlap=N * 3 // 4)[1], n)


def denoise(x, prof, over=1.6, floor=0.05):
    """頻譜減法：prof 是同一錄音裡只有底噪的片段。"""
    nf, hop = 1024, 256
    _, _, N = signal.stft(prof, SR, nperseg=nf, noverlap=nf - hop)
    nm = np.sqrt(np.mean(np.abs(N) ** 2, 1, keepdims=True))
    _, _, Z = signal.stft(x, SR, nperseg=nf, noverlap=nf - hop)
    g = np.clip(1 - over * nm / (np.abs(Z) + 1e-12), floor, 1)
    g = ndimage.uniform_filter(g, (3, 3))
    _, y = signal.istft(Z * g, SR, nperseg=nf, noverlap=nf - hop)
    return pad(y, len(x))


def onset(x, rel=0.1):
    a = np.abs(x)
    return int(np.argmax(a >= rel * a.max()))


def onsets(x, thr=12.0, gap=0.08, top=30.0, win=0.003):
    """瞬態位置（秒）：比前 36 ms 的最低能量高 thr dB，且離最大值不到 top dB。"""
    h = n_of(win)
    k = len(x) // h
    e = to_db(np.sqrt((x[: k * h].reshape(k, h) ** 2).mean(1)))
    out, last = [], -9.0
    for i in range(1, k):
        t = i * h / SR
        if e[i] - e[max(0, i - 12): i].min() > thr and e[i] > e.max() - top and t - last > gap:
            out.append(t)
            last = t
    return out


def align(x, rel=0.1, pre=0.0007):
    """把起音移到檔頭：起音前只留 pre 秒。"""
    i = max(0, onset(x, rel) - n_of(pre))
    return fade(x[i:], min(pre * 0.8, 0.004), 0)


def tail_trim(x, floor_db=-52, keep=0.02):
    """聲音掉到峰值以下 floor_db 後就截斷，尾巴淡出。"""
    e = env_follow(x, 0.001, 0.015)
    idx = np.nonzero(e > e.max() * db(floor_db))[0]
    end = min(len(x), (idx[-1] if len(idx) else len(x)) + n_of(keep))
    return x[:end]


# ---------- 響度 ----------
_K1 = _bq("hs", 1681.97, 0.7072, 4.0)
_K2 = signal.butter(2, 38.135, "highpass", fs=SR)


def kweight(x):
    return signal.lfilter(*_K2, signal.lfilter(*_K1, x, axis=0), axis=0)


def loud(x, win=0.1):
    """K 加權、取最大聲的 win 秒（短音用 100 ms；LUFS 標準的積分法對短音沒有意義）。"""
    y = kweight(np.concatenate([x, np.zeros((n_of(win),) + x.shape[1:])])) ** 2
    if y.ndim > 1:
        y = y.sum(1)
    k = n_of(win)
    c = np.cumsum(np.concatenate([[0.0], y]))
    return float(-0.691 + 10 * np.log10((c[k:] - c[:-k]).max() / k + 1e-12))


def lufs(x):
    """不加閘門的整段響度，用在循環。"""
    y = kweight(x) ** 2
    m = y.mean(0)
    return float(-0.691 + 10 * np.log10(np.sum(m) + 1e-12))


# ---------- 位元縮減 ----------
@numba.njit(cache=True)
def _shape(x, H, K, B):
    """雜訊塑形量化：輸出誤差＝白的量化誤差通過 H（每區塊一組最小相位 FIR）。沒有遞迴，所以不會自激。"""
    n, M = len(x), H.shape[1]
    out = np.zeros(n, np.int32)
    q = np.zeros(n + M)
    for i in range(n):
        b = i // B
        s = 0.0
        for k in range(1, M):
            s += H[b, k] * q[i + M - k]
        step = float(1 << K[b])
        lim = 32767.0 - step
        v = x[i] + s
        y = np.floor(min(max(v, -lim), lim) / step + 0.5) * step
        q[i + M] = min(max(y - v, -step), step)
        out[i] = int(y)
    return out


@functools.lru_cache(maxsize=4)
def _mask_tables(nf):
    f = np.fft.rfftfreq(nf, 1 / SR)
    fk = np.maximum(f, 30) / 1000
    z = 13 * np.arctan(0.76 * fk) + 3.5 * np.arctan((fk / 7.5) ** 2)
    zc = np.arange(0.25, z[-1], 0.5)
    member = np.exp(-0.5 * ((z[:, None] - zc[None]) / 0.35) ** 2)
    member /= member.sum(0)
    dz = zc[:, None] - zc[None]
    spread = 10 ** (np.where(dz >= 0, -10 * dz, 25 * dz) / 10)
    # 安靜聽閾，以滿刻度＝100 dB SPL 換算；16 kHz 以上門檻升得很高，雜訊可以往那裡放
    ath = 3.64 * fk ** -0.8 - 6.5 * np.exp(-0.6 * (fk - 3.3) ** 2) + 1e-3 * fk ** 4
    return zc, z, member, spread, 10 ** ((np.minimum(ath, 40) - 100) / 10)


PEAK = 24.0     # 雜訊頻譜最高點不超過幾何平均多少 dB：低頻只佔 1% 頻寬，壓下來幾乎不花位元，雜訊卻少很多
HEAD = 900.0    # 雜訊總量上限（均方根，16 位元刻度，約 -31 dBFS）：峰值 -1 dBFS 的檔案不會被雜訊推到削頂


def _spectra(p, B):
    """每個區塊（中心對齊、兩倍長的窗）的功率譜。"""
    nb = (len(p) + B - 1) // B
    nf = 2 * B
    q = np.concatenate([np.zeros(B), p, np.zeros(2 * B)])
    w = np.hanning(nf + 1)[:-1]
    seg = np.stack([q[B + b * B - B // 2: B + b * B - B // 2 + nf] for b in range(nb)])
    return np.abs(np.fft.rfft(seg * w)) ** 2 / (w ** 2).sum(), q


def mask_threshold(p, nmr, B):
    """逐區塊的雜訊容許量（功率密度；全平時的平均值＝雜訊功率）。"""
    P, q = _spectra(p, B)
    zc, z, member, spread, ath = _mask_tables(2 * B)
    thr = (P @ member) @ spread.T * 10 ** (-nmr / 10)
    T = np.stack([np.exp(np.interp(z, zc, np.log(t + 1e-9))) for t in thr])
    for b in range(len(T)):
        # 區塊內有爆音時，門檻跟著爆音前的安靜段走，避免前回音
        e = (q[B + b * B: B + b * B + B].reshape(-1, 64) ** 2).mean(1) + 1e-3
        j = int(np.argmax(e))
        if j > 0:
            T[b] *= min(1.0, e[:j].min() * 100 / e.mean())
    T = np.maximum(T, ath * 32767.0 ** 2 / 2) + 1 / 12     # 再低也低不過 16 位元本身的量化雜訊
    T = np.minimum(T, np.exp(np.log(T).mean(1, keepdims=True)) * 10 ** (PEAK / 10))
    return T * np.minimum(1, HEAD ** 2 / T.mean(1, keepdims=True))


def shape_quant(x, nmr=13.0, B=1024, taps=112):
    """輸入 -1..1，輸出 int16。逐區塊算聽覺遮蔽門檻，把最低幾個位元清成 0（FLAC 會省掉），
    量化雜訊塑形到門檻以下，因此聽不出來，檔案約為原本一半。"""
    p = np.clip(x, -1, 1) * 32767.0
    # 倒頻譜法：谷和峰一樣準。全極點（LPC）只貼得住峰，低頻切掉的聲音會在谷裡漏出雜訊
    c = np.fft.irfft(0.5 * np.log(mask_threshold(p, nmr, B)), axis=1)
    c[:, 1:B] *= 2
    c[:, B + 1:] = 0
    h = np.fft.irfft(np.exp(np.fft.rfft(c, axis=1)), axis=1)[:, :taps]
    h *= np.cos(np.linspace(0, np.pi / 2, taps)) ** 0.5
    K = np.clip(np.floor(np.log2(np.sqrt(12) * h[:, 0]) + 0.35), 0, 11).astype(np.int64)
    return np.clip(_shape(p, h / h[:, :1], K, B), -32768, 32767).astype(np.int16)


def quant_check(x, y16, nmr=13.0, B=1024):
    """量化後的實際雜訊比容許量高多少 dB（每區塊每個臨界頻帶，取第 99.5 百分位）。純隨機起伏約 +5。"""
    p = np.clip(x, -1, 1) * 32767.0
    T = mask_threshold(p, nmr, B)
    e = pad(y16.astype(np.float64) - p, len(T) * B).reshape(len(T), B)
    w = np.hanning(B + 1)[:-1]
    E = np.abs(np.fft.rfft(e * w, 2 * B)) ** 2 / (w ** 2).sum()
    zc, _, member, _, _ = _mask_tables(2 * B)
    use = zc > 2.5       # 低頻臨界頻帶在這個窗長只有一兩根譜線，隨機起伏太大
    return float(10 * np.log10(np.percentile(((E @ member) / (T @ member))[:, use], 99.5)))


def compress(x, nmr=13.0, limit=9.0):
    """量化到檢查合格為止：塑形跟不上的（極窄的哨音、金屬環）就提高品質重做。"""
    for extra in (0, 4, 8, 12, 16, 22, 30):
        q = shape_quant(x, nmr + extra)
        over = quant_check(x, q, nmr)
        if over <= limit:
            break
    return q, over
