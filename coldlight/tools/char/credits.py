# -*- coding: utf-8 -*-
"""產生角色素材的出處與授權：ASSETS.md 的「角色」一節，以及隨遊戲發佈的 CREDITS.txt。

只動 ASSETS.md 裡 char:start～char:end 之間的內容；還沒有這一節就附加在檔尾。
"""
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "public" / "assets" / "char"
A, B = "<!-- char:start 由 tools/char/credits.py 產生，請勿手改 -->", "<!-- char:end -->"
CC0, BY = "https://creativecommons.org/publicdomain/zero/1.0/", "https://creativecommons.org/licenses/by/4.0/"
SKF = "https://sketchfab.com/3d-models/"
VIA = "https://github.com/gokerabidine-gif/3d-fps"

# 名稱、作者、授權、網址、用在、改了什麼（CC BY 要求寫明有修改）
ITEMS = [
    ("SWAT operator", "Mateusz Woliński（jeandiz）；作者註明部分服裝與裝備來自 ErhanMatur、Bzovius、SrGeneroso、shedmon、Albin、Mayess", "CC BY 4.0", SKF + "swat-operator-9e82fabf26194896b5ad4a364d864eab", "敵兵身體、頭盔、夜視鏡、背心", "拿掉原槍與單位字樣、夜視鏡放下、減面成三級、貼圖併成一張圖集並壓黑、加裝護甲與無線電"),
    ("M4A1", "Firewarden", "CC BY 4.0", SKF + "m4a1-40d8ef818c7549a896371cbb1f64fec6", "步槍兵與狙擊手的槍", "拆掉手臂、減面、貼圖併入圖集、加裝消音器"),
    ("Generic Red Dot Scope / Rifle Attachment Lowpoly", "valterjherson1", "CC BY 4.0", SKF + "generic-red-dot-scope-rifle-attachment-lowpoly-8bf2794c30d04fa0aed1e3df92cd8a9e", "步槍兵的紅點鏡", "減面、貼圖併入圖集"),
    ("Nightforce ATACR 4-20x50 F1 Riflescope", "ense7en", "CC BY 4.0", SKF + "nightforce-atacr-4-20x50-f1-riflescope-2ae2ddbc7ee049e3afcc3117f4ce6aa5", "狙擊手的瞄準鏡", "減面、抹掉商標、貼圖併入圖集"),
    ("100STYLE", "Ian Mason、Sebastian Starke、Taku Komura", "CC BY 4.0", "https://zenodo.org/records/8127870", "走、小跑、跑、蹲走的下半身動作", "擷取成循環、重定向到本角色骨架"),
    ("FREE [Military Soldier] RIGGED", "BAMEN", "CC BY 4.0", SKF + "free-military-soldier-rigged-e9c56308a67d4a3db62e914fafa4d198", "動捕重定向的中介骨架（沒有放進遊戲）", "只讀取骨架與動作"),
    ("AK-47", "taradavies；由 Operation Steel Tide（AetherRadar）改編", "CC0 1.0；改編部分 MIT", "https://opengameart.org/content/ak-47-1", "衝鋒兵的槍、重裝兵的機槍", "拆掉手臂、減面、貼圖併入圖集；機槍加上彈鼓與長槍管"),
    ("Universal Animation Library（Standard）", "Quaternius", "CC0 1.0", "https://quaternius.com", "衝刺的下半身動作", "重定向到本角色骨架"),
    ("green_metal_rust", "Rob Tuytel（Poly Haven）", "CC0 1.0", "https://polyhaven.com/a/green_metal_rust", "重裝護甲的漆面", "去色壓黑、併入圖集"),
]
MIT = """MIT License

Copyright (c) 2026 AetherRadar

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE."""


def head(f):
    b = f.read_bytes()
    n = struct.unpack("<I", b[:4])[0]
    return json.loads(b[4:4 + n])


def main():
    m = head(DEST / "trooper.bin")
    zh = {"rifle": ("步槍兵", "m4"), "rusher": ("衝鋒兵", "ak"), "heavy": ("重裝兵", "lmg"), "sniper": ("狙擊手", "sniper")}
    tri = lambda rs: " / ".join(f"{r[1] // 3:,}" for r in rs)
    files = [f for f in sorted(DEST.iterdir()) if f.suffix in (".bin", ".webp")]
    size = sum(f.stat().st_size for f in files) / 1e6
    lic = lambda s: s.replace("CC BY 4.0", f"[CC BY 4.0]({BY})").replace("CC0 1.0", f"[CC0 1.0]({CC0})").replace("MIT", "[MIT](https://github.com/AetherRadar/operation-steel-tide/blob/main/LICENSE)")

    out = ["## 角色", "", A, "", f"`public/assets/char/`：{len(files)} 個檔、共 {size:.1f} MB，由 `node tools/char/build.mjs` 重建。",
           "必須標示的作者與修改說明，隨遊戲發佈在 `public/assets/char/CREDITS.txt`。", "",
           "| 素材 | 作者 | 授權 | 用在 | 修改 |", "|---|---|---|---|---|"]
    out += [f"| [{n}]({u}) | {a} | {lic(l)} | {w} | {c} |" for n, a, l, u, w, c in ITEMS]
    out += ["", f"M4A1、AK-47、兩支瞄具與 BAMEN 骨架取自 [IRONLINE]({VIA}) 整理過的 GLB；只用素材，沒有用它的程式，也沒有用它從 Fab 範本取得的步槍動作。",
            "護甲板、無線電、彈鼓、消音器、長槍管是 `tools/char/armor.mjs` 與 `build_mesh.mjs` 自製的硬表面零件；瞄準、換彈、丟手榴彈、近戰、中彈、踉蹌與布娃娃是程式動作，沒有外部素材。", "",
            "| 變體 | 身體三角形 LOD0 / 1 / 2 | 槍三角形 LOD0 / 1 / 2 |", "|---|---|---|"]
    out += [f"| {zh[k][0]} `{k}` | {tri(m['ranges'][k])} | {tri(m['guns'][zh[k][1]]['lod'])} |" for k in zh]
    out += ["", B]

    f = ROOT / "ASSETS.md"
    old = f.read_bytes().decode("utf-8") if f.exists() else "# 素材出處與授權\n"
    crlf = "\r\n" in old
    old, sec = old.replace("\r\n", "\n"), "\n".join(out)
    if A in old:
        i, j = old.index(A), old.index(B) + len(B)
        new = old[:i] + sec[sec.index(A):] + old[j:]
    else:
        new = old.rstrip("\n") + "\n\n" + sec + "\n"
    f.write_bytes((new.replace("\n", "\r\n") if crlf else new).encode("utf-8"))

    cr = ["角色素材出處與授權 / Character asset credits", ""]
    for n, a, l, u, w, c in ITEMS:
        cr += [f"{n}", f"  作者 / by: {a}", f"  授權 / licence: {l}" + (f"（{BY}）" if "CC BY" in l else ""), f"  來源 / source: {u}", f"  修改 / changes: {c}", ""]
    cr += ["Operation Steel Tide（AK-47 改編部分）https://github.com/AetherRadar/operation-steel-tide", "", MIT, ""]
    (DEST / "CREDITS.txt").write_bytes("\n".join(cr).encode("utf-8"))
    print(f"ASSETS.md「角色」一節與 CREDITS.txt 已更新：{len(ITEMS)} 項素材、{size:.1f} MB")


if __name__ == "__main__":
    main()
