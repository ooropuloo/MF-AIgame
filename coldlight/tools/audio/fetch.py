# -*- coding: utf-8 -*-
"""依 sources.json 下載原始素材到 raw/（已存在就略過，可重跑）。"""
import json, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
FFSL = "https://raw.githubusercontent.com/buddingmonkey/FreeFirearmsSFXLibrary/main/"
FSD = "https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/"
UA = {"User-Agent": "Mozilla/5.0 (generic-client)"}


def jobs(src):
    for key, path in src["ffsl"].items():
        yield FFSL + urllib.parse.quote(path), RAW / "ffsl" / f"{key}.wav"
    for cid, m in src["fsd"].items():
        yield f"{FSD}{m['split']}/{cid}.wav", RAW / "fsd" / f"{cid}.wav"


def get(job):
    url, out = job
    if out.exists() and out.stat().st_size > 1000:
        return 0
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read()
            # 錯誤頁或 LFS 指標檔也會回 200，靠檔頭擋掉
            if data[:4] not in (b"RIFF", b"fLaC"):
                return f"{out.name}: 不是音檔 {data[:24]!r}"
            tmp = out.with_suffix(".part")
            tmp.write_bytes(data)
            tmp.replace(out)
            return len(data)
        except Exception as e:
            err = e
            time.sleep(1.5 * (attempt + 1))
    return f"{out.name}: {err}"


if __name__ == "__main__":
    src = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))
    for d in ("ffsl", "fsd"):
        (RAW / d).mkdir(parents=True, exist_ok=True)
    t = time.time()
    with ThreadPoolExecutor(14) as ex:
        res = list(ex.map(get, jobs(src)))
    bad = [r for r in res if isinstance(r, str)]
    print(f"{len(res)} 檔，新下載 {sum(r > 0 for r in res if isinstance(r, int))}，"
          f"{sum(r for r in res if isinstance(r, int)) / 1e6:.0f} MB，{time.time() - t:.0f} s，失敗 {len(bad)}")
    print("\n".join(bad))
    sys.exit(bool(bad))
