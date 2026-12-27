#!/bin/bash
# 在 GPU 主機壓縮貼圖：上傳 → 轉檔 → 抓回 → 比對 sha256 → 刪掉主機上那一份。用法：bash tools/tex/remote.sh [bc7|astc|all] [--force]
set -euo pipefail; R="$(cd "$(dirname "$0")/../.." && pwd)"; . "$R/tools/gpu.sh"; W=$W/tex_$$; T=public/assets/tex; cd "$R"
ssh $H "mkdir -p $W"; tar cf - $T/*.webp $T/props/*.webp $(find $T/bc7 $T/astc -type f 2>/dev/null) tools/tex/pack.py tools/tex/run_remote.sh $(ls tools/tex/src.json 2>/dev/null) | ssh $H "tar xmf - --no-same-permissions --no-same-owner -C $W"
ssh $H "bash $W/tools/tex/run_remote.sh $*"
ssh $H "cd $W/$T && find bc7 astc -type f 2>/dev/null | tar cf - -T -" | tar xf - -C "$R/$T"; ssh $H "cat $W/tools/tex/src.json" > "$R/bake/tex_src.json"; ssh $H "cat $W/sum.txt" > "$R/bake/tex_sum.txt"; (cd "$R/$T" && sha256sum -c --quiet "$R/bake/tex_sum.txt") && echo 雜湊一致 && cp "$R/bake/tex_src.json" "$R/tools/tex/src.json" && ssh $H "rm -rf $W; ls -d $W 2>&1 | tail -1"
