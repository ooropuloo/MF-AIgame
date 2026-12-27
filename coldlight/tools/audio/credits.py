# -*- coding: utf-8 -*-
"""由建置紀錄產生出處與授權：ASSETS.md 的「音效」一節、隨遊戲發佈的 CREDITS.txt。

只動 ASSETS.md 裡 audio:start～audio:end 之間的內容；檔案不存在就建立。
同時把 sources.json 修剪成實際用到的素材，下載與出處才會一致。
"""
import json
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
DEST = ROOT / "public" / "assets" / "audio"
A, B = "<!-- audio:start 由 tools/audio/credits.py 產生，請勿手改 -->", "<!-- audio:end -->"
FFSL_URL = "https://github.com/buddingmonkey/FreeFirearmsSFXLibrary"
LIC = {"CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/", "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
       "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/"}


def usage():
    rows = [r for f in ("sfx.json", "loops.json") for r in json.loads((HERE / "out" / f).read_text(encoding="utf-8")).values()]
    used, synth = defaultdict(set), set()
    for r in rows:
        for k in r["src"]:
            used[k].add(r["name"])
        if not r["src"]:
            synth.add(r["name"])
    return rows, used, synth - {n for v in used.values() for n in v}


def brief(names):
    """gun_ak_near、gun_ak_far → 逐一列出，但同一前綴太多時收成「前綴*（數量）」。"""
    names = sorted(names)
    if len(names) <= 6:
        return "、".join(names)
    g = defaultdict(list)
    for n in names:
        g[n.split("_")[0]].append(n)
    return "、".join(v[0] if len(v) == 1 else f"{k}_*（{len(v)}）" for k, v in g.items())


def main():
    src = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))
    rows, used, synth = usage()
    miss = [k for k in used if k.split(":")[1] not in src[k.split(":")[0]]]
    assert not miss, f"用到但沒有登記出處：{miss}"
    src = {lib: {k: v for k, v in sorted(m.items()) if f"{lib}:{k}" in used} for lib, m in src.items()}
    (HERE / "sources.json").write_bytes((json.dumps(src, ensure_ascii=False, indent=1) + "\n").encode("utf-8"))

    fsd = src["fsd"]
    by = sorted((k for k in fsd if fsd[k]["lic"] != "CC0 1.0"), key=lambda k: (fsd[k]["by"].lower(), int(k)))
    zero = sorted((k for k in fsd if fsd[k]["lic"] == "CC0 1.0"), key=int)
    bad = [k for k in fsd if fsd[k]["lic"] not in LIC]
    assert not bad, f"授權不在允許清單：{bad}"
    link = lambda k: f"https://freesound.org/people/{fsd[k]['by']}/sounds/{k}/"
    size = sum(f.stat().st_size for f in DEST.iterdir() if f.is_file()) / 1e6
    n_sfx = sum(r["file"].endswith(".flac") for r in rows)

    esc = lambda s: s.replace("|", "/").strip()
    line = lambda k: f"| [{k}]({link(k)}) | {esc(fsd[k]['title'])} | {esc(fsd[k]['by'])} | {fsd[k]['lic']} | {brief(used['fsd:' + k])} |"
    head = ["| 編號 | 原標題 | 作者 | 授權 | 用在 |", "|---|---|---|---|---|"]
    guns = defaultdict(list)
    for k, p in src["ffsl"].items():
        guns[p.split("/")[1]].append(k)
    md = [
        "## 音效", "", A, "",
        f"`public/assets/audio/`：短音 {n_sfx} 檔（打包在 `sfx.bin`）、循環與配樂 {len(rows) - n_sfx} 檔，共 {size:.1f} MB。",
        "全部由 `tools/audio/build.py` 從下列素材裁切、變調、濾波、混合而成，沒有直接使用任何商業遊戲的音檔。", "",
        "| 來源 | 授權 | 檔數 | 說明 |", "|---|---|---|---|",
        f"| [Free Firearm Sound Library]({FFSL_URL})（Ben Jaszczak） | [CC0 1.0]({LIC['CC0 1.0']}) | {len(src['ffsl'])} | 槍聲、槍機、換彈 |",
        f"| Freesound（經 [FSD50K](https://zenodo.org/records/4060432) 取得） | [CC0 1.0]({LIC['CC0 1.0']}) | {len(zero)} | 擊中、腳步、門、爆炸、坦克、環境、樂器取樣 |",
        f"| Freesound（經 FSD50K 取得） | CC BY（逐檔列於下表） | {len(by)} | **必須標示作者**，隨遊戲發佈的 `public/assets/audio/CREDITS.txt` 已列出 |",
        f"| 程式合成（numpy） | 自製 | — | 完全不含外部素材：{brief(synth)}。另有低頻推力、殘響、弦樂質感、低鳴等合成層混在其他音效裡 |", "",
        "殘響脈衝與爆炸耳鳴由 `src/core/audio.js` 即時合成，沒有音檔。", "",
        "### CC BY：需要標示作者", "", *head, *map(line, by), "",
        "### CC0：Freesound", "", *head, *map(line, zero), "",
        "### CC0：Free Firearm Sound Library", "", "| 資料夾 | 檔案 | 用在 |", "|---|---|---|",
        *(f"| {g} | {'、'.join(v)} | {brief(set().union(*(used['ffsl:' + k] for k in v)))} |" for g, v in sorted(guns.items())), "", B]
    p = ROOT / "ASSETS.md"
    text = p.read_bytes().decode("utf-8") if p.exists() else "# 素材出處與授權\n"
    crlf = "\r\n" in text
    text = text.replace("\r\n", "\n")
    body = "\n".join(md)
    if A in text:
        i, j = text.index("## 音效"), text.index(B) + len(B)
        text = text[:i] + body + text[j:]
    else:
        text = text.rstrip("\n") + "\n\n" + body + "\n"
    p.write_bytes((text.replace("\n", "\r\n") if crlf else text).encode("utf-8"))

    txt = ["COLDLIGHT 音效素材", "", "以下素材依 CC BY 授權使用，已裁切、變調、混音："]
    txt += [f"- \"{fsd[k]['title']}\" — {fsd[k]['by']}（{fsd[k]['lic']}，{LIC[fsd[k]['lic']]}）{link(k)}" for k in by]
    txt += ["", f"槍聲：Free Firearm Sound Library，Ben Jaszczak（CC0）{FFSL_URL}",
            "其餘 CC0 素材來自 Freesound：" + "、".join(sorted({fsd[k]["by"] for k in zero}, key=str.lower)), ""]
    (DEST / "CREDITS.txt").write_bytes("\n".join(txt).encode("utf-8"))
    print(f"出處：FFSL {len(src['ffsl'])}、Freesound CC0 {len(zero)}、CC BY {len(by)}；純合成 {len(synth)} 種")


if __name__ == "__main__":
    main()
