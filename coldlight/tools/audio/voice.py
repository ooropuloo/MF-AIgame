# -*- coding: utf-8 -*-
"""任務語音：從關卡腳本抓出每一句台詞，用自己架的台灣腔語音服務（Style-Bert-VITS2，在 GPU 主機的 8778）合成，做成無線電音色，打包成 public/assets/audio/voice.{bin,json}。
   python tools/audio/voice.py            只合成新增或改過的句子（快取在 assets_src/voice/）
   python tools/audio/voice.py --list     只列出台詞，不合成
   合成前先設環境變數 COLD_GPU_HOST（帳號@主機，要能用 ssh 免密碼登入）"""
import re, sys, os, glob, json, hashlib, subprocess, tarfile, io
import numpy as np
from scipy.io import wavfile
from scipy import signal
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = R + '/assets_src/voice'; OUT = R + '/public/assets/audio'
def setting(k):   # 環境變數優先，沒有就看 .runtime/local.env
    f = R + '/.runtime/local.env'; m = re.search(rf'^{k}=(.+?)\s*$', open(f, encoding='utf-8').read(), re.M) if os.path.exists(f) else None; return os.environ.get(k) or (m[1] if m else None)
HOST = setting('COLD_GPU_HOST'); VOICE = {'燈塔': ('female', 1.16), '錄音': ('male', 1.0)}   # 說話的人: (聲音, 語速)
# 唸法跟字面不同的句子：字幕原文 → 送去合成的文字
READ = {'這裡是太平間。先補彈，喘口氣。': '這裡是太平間。先補蛋，喘口氣。', '沒彈了？標記的木箱裡還有。': '沒蛋了？標記的木箱裡還有。'}   # 服務把這兩句的「彈」唸成ㄊㄢˊ

def args(s, i):
    """從左括號位置 i 取到對應的右括號。"""
    d = 0; q = None; j = i
    while j < len(s):
        c = s[j]
        if q: j += c == '\\'; q = None if c == q else q
        elif c in '\'"`': q = c
        elif c == '(': d += 1
        elif c == ')':
            d -= 1
            if d == 0: return s[i + 1:j]
        j += 1
def lines():
    out = {}
    for f in sorted(glob.glob(R + '/src/game/levels/[le][1-9].js')):
        s = open(f, encoding='utf-8').read()
        for m in re.finditer(r'\b(say|cut)\(', s):
            a = args(s, m.end() - 1); L = re.findall(r"'((?:[^'\\]|\\.)*)'", a or ''); zh = [x for x in L if re.search('[\u4e00-\u9fff]', x)]
            if not zh: continue
            who = '燈塔'
            if m[1] == 'say' and not a.lstrip().startswith('HQ'): who = zh.pop(0)
            for t in zh: out.setdefault(t, (who, os.path.basename(f)[:-3]))
    s = open(R + '/src/net/lines.js', encoding='utf-8').read(); s = s[s.index('LINES'):]   # 多人合作的台詞是一張表，不是 say() 呼叫
    for t in re.findall(r"^\s*\w+: '((?:[^'\\]|\\.)*)'", s, re.M): out.setdefault(t, ('燈塔', '多人'))
    return out
def key(t, who): v, sp = VOICE[who]; return hashlib.sha1(f'{READ.get(t, t)}|{v}|{sp}'.encode()).hexdigest()[:12]
def spoken(t): return re.sub('^，|「|」', '', READ.get(t, t).replace('……', '，').replace('…', '，'))
REMOTE = '''
import sys, json, urllib.request, urllib.error, tarfile, io, time
J = json.load(sys.stdin); out = tarfile.open(fileobj=sys.stdout.buffer, mode="w|")
for n, t, v, s in J:
    b = b""
    for k in range(40):
        try:
            q = urllib.request.Request("http://127.0.0.1:8778/api/tts", data=json.dumps({"text": t, "voice": v, "speed": s}).encode(), headers={"Content-Type": "application/json"}); b = urllib.request.urlopen(q, timeout=60).read(); break
        except urllib.error.HTTPError as e:
            if e.code != 503: print(n, e.code, e.read()[:200], file=sys.stderr); break
            time.sleep(3)
    if b: i = tarfile.TarInfo(n); i.size = len(b); out.addfile(i, io.BytesIO(b))
out.close()
'''
def synth(jobs):
    if not HOST: sys.exit('還沒指定語音服務的主機。請先設定環境變數 COLD_GPU_HOST=帳號@主機')
    code = REMOTE.replace("'", '"'); p = subprocess.run(['ssh', '-o', 'ConnectTimeout=8', HOST, "python3 -c '" + code + "'"], input=json.dumps(jobs).encode(), capture_output=True); sys.stderr.write(p.stderr.decode('utf-8', 'replace')[-800:])
    with tarfile.open(fileobj=io.BytesIO(p.stdout)) as t:
        for i in t.getmembers(): assert re.fullmatch(r'[0-9a-f]{12}\.wav', i.name); open(f'{SRC}/{i.name}', 'wb').write(t.extractfile(i).read())
def radio(x, sr, who, seed):
    """無線電音色：窄頻、輕微壓縮與過載、底噪；錄音帶的那幾句再窄一點、加抖動。"""
    x = x / 32768 if x.dtype.kind == 'i' else x; x = x.astype(np.float64); x = x if x.ndim == 1 else x.mean(1); e = np.abs(x) > .012 * np.abs(x).max() + .004; i = np.flatnonzero(e); x = x[max(0, i[0] - int(.03 * sr)):i[-1] + int(.09 * sr)]
    tape = who != '燈塔'; r = np.random.default_rng(seed)
    if tape: n = len(x); t = np.arange(n) / sr; x = np.interp(np.arange(n) + (np.sin(t * 2 * np.pi * 1.1) * 9 + np.sin(t * 2 * np.pi * 7.3) * 2) * sr / 48000, np.arange(n), x)
    x = signal.resample_poly(x, 24000, sr); sr = 24000; lo, hi = (420, 2600) if tape else (330, 3400); b = signal.butter(4, [lo, hi], 'band', fs=sr, output='sos'); y = signal.sosfilt(b, x)
    y += .5 * signal.sosfilt(signal.butter(2, [1500, 2600], 'band', fs=sr, output='sos'), x)   # 清晰度
    env = np.sqrt(signal.sosfiltfilt(signal.butter(1, 9, fs=sr, output='sos'), y * y).clip(1e-9)); y = y * (env / env.max() + .06) ** -.42; y /= np.abs(y).max(); y = np.tanh(y * (2.6 if tape else 2.0)) / np.tanh(2.0)
    n = signal.sosfilt(b, r.normal(0, 1, len(y))); y = y + n / np.abs(n).max() * (.055 if tape else .022); f = int(.018 * sr); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y / np.sqrt((y * y).mean()) * 10 ** (-17 / 20), sr
def main():
    L = lines()
    if '--list' in sys.argv:
        for t, (w, l) in L.items(): print(l, w, spoken(t))
        print(len(L), '句'); return
    os.makedirs(SRC, exist_ok=True); J = [[key(t, w) + '.wav', spoken(t), *VOICE[w]] for t, (w, l) in L.items() if not os.path.exists(f'{SRC}/{key(t, w)}.wav')]; print('要合成', len(J), '句'); J and synth(J)
    bin_, idx = b'', {}
    for t, (w, l) in L.items():
        k = key(t, w); sr, x = wavfile.read(f'{SRC}/{k}.wav'); y, sr = radio(x, sr, w, int(k[:8], 16)); y = np.clip(y, -.98, .98); p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '40k', '-f', 'mp3', '-'], input=(y * 32767).astype(np.int16).tobytes(), capture_output=True); assert p.stdout, p.stderr
        idx[t] = [len(bin_), len(p.stdout), round(len(y) / sr, 2)]; bin_ += p.stdout
    open(OUT + '/voice.bin', 'wb').write(bin_); json.dump(idx, open(OUT + '/voice.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':')); d = [v[2] for v in idx.values()]
    print(len(idx), '句', len(bin_) // 1024, 'KB', '最長', max(d), '秒，平均', round(sum(d) / len(d), 2), '秒'); keep = {key(t, w) for t, (w, l) in L.items()}; [os.remove(f) for f in glob.glob(SRC + '/*.wav') if os.path.basename(f)[:-4] not in keep]
if __name__ == '__main__': main()
