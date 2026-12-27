#!/bin/bash
# 戰車貼圖一條龍：上傳 → GPU 主機烘 → 抓回比對 → 刪掉主機上那份 → 合成 webp 與幾何封包。用法：bash tools/boss/tank.sh [邊長 4096] [取樣 48]
set -eu; R="$(cd "$(dirname "$0")/../.." && pwd)"; . "$R/tools/gpu.sh"; D="$W/tank"; SZ=${1:-4096}; SPP=${2:-48}; T="$R/bake/tank"
mkdir -p "$T/tex" "$T/out"; for i in green_metal_rust rust_coarse_01 brown_mud_02 brown_mud_03 dirty_concrete; do for k in diff disp; do cp "$R/assets_src/ph/tex/$i/$k.jpg" "$T/tex/${i}_$k.jpg"; done; done; python "$R/tools/boss/number.py" "$T/tex/number.png"
ssh $H "mkdir -p $D/tex $D/tmp"; scp -q "$T/tank.blend" "$R/tools/boss/tank_bake.py" $H:$D/; scp -q "$T"/tex/* $H:$D/tex/
ssh $H "cd $D && export TMPDIR=$D/tmp && ~/tools/blender-5.2.4-linux-x64/blender -b tank.blend -P tank_bake.py -- $D/out $SZ $SPP > bake.log 2>&1; grep -E 'BAKED|ALLDONE|Error|error|Traceback' bake.log | tail -12; grep -q ALLDONE bake.log"
scp -q "$H:$D/out/*.npy" "$H:$D/bake.log" "$T/out/"; (cd "$T/out" && sha256sum *.npy | tr -d '*' | awk '{print $1,$2}' | sort) > "$T/local.txt"; ssh $H "cd $D/out && sha256sum *.npy | awk '{print \$1,\$2}' | sort" > "$T/remote.txt"; cmp "$T/local.txt" "$T/remote.txt" && echo "$(wc -l < "$T/local.txt") 檔雜湊一致"; ssh $H "rm -rf $D && ls -d $D 2>&1 | tail -1" || true
python "$R/tools/boss/tank_pack.py"
