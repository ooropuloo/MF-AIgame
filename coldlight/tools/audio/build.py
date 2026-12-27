# -*- coding: utf-8 -*-
"""音效建置：配方 → 對齊、去直流、響度 → 位元縮減 FLAC → 打包 sfx.bin 與 manifest.json。

    python -X utf8 build.py                 全部重建（短音＋循環＋打包＋出處）
    python -X utf8 build.py sfx [正則]      只重建符合名稱的短音，再打包
    python -X utf8 build.py loops [正則]    只重建環境與音樂循環，再打包
    python -X utf8 build.py pack            只重新打包與產生報表
"""
import csv
import json
import os
import re
import subprocess
import sys
import time
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import numpy as np

import dsp
from dsp import SR, align, compress, db, fade, hp, limiter, loud, n_of, peak_norm, tail_trim, to_db
from recipes import CATS, REG

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
DEST = HERE.parents[1] / "public" / "assets" / "audio"
WORKERS = 6
CEIL = -1.0
ROLL = 0.06   # 循環檔首尾各多存一小段，解碼器重取樣的邊界誤差就不會落在接點上


def ffmpeg(args, data):
    r = subprocess.run(["ffmpeg", "-v", "error", "-y"] + args, input=data, capture_output=True)
    if r.returncode:
        raise RuntimeError(r.stderr.decode("utf-8", "replace")[:400])


# 峰值最多比 0.1 秒響度高幾 dB。常常重複的聲音太尖，戴耳機會像一直被針刺
CREST = {"step": 15, "casing": 19, "reload": 18.5, "foley": 18}


def make(job):
    name, i = job
    sp = REG[name]
    dsp.USED.clear()
    rng = np.random.default_rng(zlib.crc32(name.encode()) + 1009 * i + sp["seed"])
    x = np.asarray(sp["fn"](i, rng), dtype=np.float64)
    if sp["loop"]:
        if len(x) > n_of(sp["dur"]):
            x = dsp.loopify(x, sp["dur"], 0.3, seek=0.2)
        x = hp(np.concatenate([x[-n_of(0.5):], x]), 22)[n_of(0.5):]
        body = len(x)
        k = n_of(ROLL)
        x = np.concatenate([x[-k:], x, x[:k]])
    else:
        x = align(hp(x, 22), sp["onset"], sp["pre"])
        if sp["dur"]:
            x = x[: n_of(sp["dur"])]
        x = fade(tail_trim(x, sp["trim"]), 0, sp["rel"])
    x = peak_norm(x, CEIL)
    win = 0.4 if sp["loop"] else 0.1
    over = CEIL - loud(x, win) - CREST.get(sp["cat"], 99)
    if over > 0:
        x = limiter(x * db(over), CEIL)
    gain = sp["L"] - loud(x, win)
    if gain > 0:      # 峰值太尖、推不到目標響度時才限幅
        x = limiter(x * db(min(gain, 9)), CEIL)
        gain = sp["L"] - loud(x, win)
    if sp["loop"]:    # 塑形量化要在完整一圈上做，首尾片段再從結果複製，接點才完全一致
        q, qn = compress(np.concatenate([x[k:k + body], x[k:k + body]]), sp["nmr"])
        core = q[body:]
        q = np.concatenate([core[-k:], core, core[:k]])
    else:
        q, qn = compress(x, sp["nmr"])
    f = OUT / "sfx" / (f"{name}_{i + 1}.flac" if sp["n"] > 1 else f"{name}.flac")
    ffmpeg(["-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "flac", "-compression_level", "12", "-frame_size", "1024", str(f)],
           q.astype("<i2").tobytes())
    row = measure(name, i, f, sp, gain)
    if sp["loop"]:
        row["loop"] = [round(k / SR, 6), round((k + body) / SR, 6)]
    row["qn"] = round(qn, 1)
    row["src"] = sorted(dsp.USED)
    return row


def measure(name, i, f, sp, gain):
    import soundfile as sf
    y, sr = sf.read(f, dtype="float64")
    assert sr == SR and y.ndim == 1, f
    a = np.abs(y)
    pk = a.max()
    first = lambda r: float(np.argmax(a >= r * pk) / SR * 1000)
    spec = np.abs(np.fft.rfft(y * np.hanning(len(y)))) ** 2
    fr = np.fft.rfftfreq(len(y), 1 / SR)
    return dict(name=name, i=i, file=f.name, cat=sp["cat"], ms=round(len(y) / SR * 1000), kb=round(f.stat().st_size / 1024, 1),
                peak=round(float(to_db(pk)), 2), loud=round(loud(y, 0.4 if sp["loop"] else 0.1), 1), gain=round(float(gain), 2),
                on10=round(first(0.1), 2), on1=round(first(0.01), 2), dc=round(float(to_db(abs(y.mean()))), 0),
                cent=int((fr * spec).sum() / spec.sum()), low=round(float(10 * np.log10(spec[fr < 150].sum() / spec.sum() + 1e-9)), 0))


def build_sfx(pat):
    (OUT / "sfx").mkdir(parents=True, exist_ok=True)
    jobs = [(n, i) for n, s in REG.items() if re.search(pat, n) for i in range(s["n"])]
    # 重的先做，尾端才不會卡在單一長檔
    jobs.sort(key=lambda j: -(REG[j[0]]["dur"] or 0.5))
    rows = json.loads((OUT / "sfx.json").read_text(encoding="utf-8")) if (OUT / "sfx.json").exists() else {}
    rows = {k: v for k, v in rows.items() if v["name"] in REG and v["i"] < REG[v["name"]]["n"]}
    dsp.compress(np.zeros(2048), 13)    # 先在主程序編譯好快取；八個程序同時寫同一份快取會崩潰
    t, bad = time.time(), 0
    with ProcessPoolExecutor(WORKERS) as ex:
        futs = [(j, ex.submit(make, j)) for j in jobs]
        for j, fu in futs:
            try:
                r = fu.result()
                rows[r["file"]] = r
            except Exception as e:
                bad += 1
                print(f"失敗 {j[0]} #{j[1]}：{type(e).__name__} {e}", flush=True)
    (OUT / "sfx.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    print(f"短音 {len(jobs) - bad}/{len(jobs)}，{time.time() - t:.0f} s", flush=True)
    return bad


def build_loops(pat):
    import loops
    return loops.build(pat, OUT, WORKERS)


def pack():
    rows = json.loads((OUT / "sfx.json").read_text(encoding="utf-8"))
    loops = json.loads((OUT / "loops.json").read_text(encoding="utf-8")) if (OUT / "loops.json").exists() else {}
    DEST.mkdir(parents=True, exist_ok=True)
    blob, sfx = bytearray(), {}
    for name, sp in REG.items():
        files = []
        for i in range(sp["n"]):
            f = f"{name}_{i + 1}.flac" if sp["n"] > 1 else f"{name}.flac"
            if f not in rows:
                continue
            data = (OUT / "sfx" / f).read_bytes()
            files.append([len(blob), len(data), rows[f]["gain"]])
            blob += data
            loop = rows[f].get("loop")
        if files:
            sfx[name] = dict(c=sp["cat"], f=files)
            if sp["loop"]:
                sfx[name]["loop"] = loop
    (DEST / "sfx.bin").write_bytes(blob)
    keep = {"sfx.bin", "manifest.json"}
    lm = {}
    for n, r in loops.items():
        data = (OUT / "loops" / r["file"]).read_bytes()
        (DEST / r["file"]).write_bytes(data)
        keep.add(r["file"])
        lm[n] = {k: r[k] for k in ("file", "gain", "bus", "loop") if k in r}
    man = dict(v=1, pack="sfx.bin", bytes=len(blob), cats=CATS, sfx=sfx, loops=lm)
    (DEST / "manifest.json").write_bytes(json.dumps(man, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    for f in DEST.iterdir():     # 只清這支腳本自己會產的類型
        if f.is_file() and f.name not in keep and f.suffix in (".mp3", ".bin"):
            f.unlink()
    with open(HERE / "report.csv", "w", newline="", encoding="utf-8-sig") as fh:
        cols = ["file", "cat", "ms", "kb", "peak", "loud", "gain", "on10", "on1", "dc", "cent", "low", "qn"]
        w = csv.DictWriter(fh, cols, extrasaction="ignore")
        w.writeheader()
        order = {n: k for k, n in enumerate(REG)}
        w.writerows(sorted(rows.values(), key=lambda r: (order[r["name"]], r["i"])))
        w.writerows([{**r, "cat": r["bus"]} for r in loops.values()])
    tot = sum(f.stat().st_size for f in DEST.iterdir() if f.is_file())
    sec = sum(r["ms"] for r in rows.values()) / 1000
    print(f"打包：短音 {len(rows)} 檔 {sec:.0f} s {len(blob) / 1e6:.2f} MB（{len(blob) / 1024 / max(sec, 1):.1f} KB/s）；"
          f"循環與配樂 {len(lm)} 檔 {sum((DEST / r['file']).stat().st_size for r in loops.values()) / 1e6:.2f} MB；總計 {tot / 1e6:.2f} MB")


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    pat = sys.argv[2] if len(sys.argv) > 2 else "."
    bad = 0
    if what in ("all", "sfx"):
        bad += build_sfx(pat)
    if what in ("all", "loops"):
        bad += build_loops(pat)
    pack()
    if what == "all":
        import credits
        credits.main()
    sys.exit(bool(bad))
