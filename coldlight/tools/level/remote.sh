#!/bin/bash
# 在 GPU 主機烘焙的一條龍。用法：
#   bash tools/level/remote.sh start <關卡>          上傳場景並排隊開烤（同時只烤一關，後到的自動等前一關）
#   bash tools/level/remote.sh wait  <關卡> [秒]     前景等，預設最多 540 秒；印 DONE 或目前進度（沒完成就再跑一次）
#   bash tools/level/remote.sh fetch <關卡>          抓回、逐檔比對 sha256、合成光照貼圖、刪掉主機上那一份
set -u; R="$(cd "$(dirname "$0")/../.." && pwd)"; . "$R/tools/gpu.sh"; cmd=$1; L=$2; D="$W/$L"; SPP=${SPP:-160}; P=nrm,sky0,sun0,sky1,sky2,sky3,sun1,sun2,sun3,probesky,probesun
grep -q '"group": "on"' "$R/bake/$L/bake.json" && P=$P,on0,on1,on2,on3,probeon
case $cmd in
start)
  ssh $H "mkdir -p $D/tmp $D/out && rm -f $D/ok $D/bake.log && ls $D/out | wc -l" && scp -q "$R/bake/$L/scene.blend" "$R/bake/$L/bake.json" "$R/tools/level/bake.py" $H:$D/ || exit 1
  a=$(cd "$R/bake/$L" && sha256sum scene.blend bake.json | tr -d '*' | awk '{print $1}'); b=$(ssh $H "cd $D && sha256sum scene.blend bake.json | awk '{print \$1}'"); [ "$a" = "$b" ] || { echo 上傳後雜湊不一致; exit 1; }
  ssh $H "cd $D && printf '%s\n' '#!/bin/bash' 'exec 9>$W/lock; flock 9' 'cd $D; export TMPDIR=$D/tmp LD_LIBRARY_PATH=/usr/lib/wsl/lib' '~/tools/blender-5.2.4-linux-x64/blender -b scene.blend -P bake.py -- out $SPP $P > bake.log 2>&1 && touch ok' > run.sh && (setsid nohup bash run.sh > /dev/null 2>&1 < /dev/null &) ; echo started" ;;
wait)
  T=$(( $(date +%s) + ${3:-540} )); while [ $(date +%s) -lt $T ]; do s=$(ssh $H "test -f $D/ok && echo DONE; grep -c BAKED $D/bake.log 2>/dev/null; pgrep -f '$D/out|bash run.sh' >/dev/null && echo RUN; tail -1 $D/bake.log 2>/dev/null | cut -c1-160"); case "$s" in DONE*) echo DONE; exit 0;; esac; sleep 20; done; echo "還沒好：$s"; exit 2 ;;
fetch)
  ssh $H "test -f $D/ok" || { echo 還沒烤完; exit 1; }; mkdir -p "$R/bake/$L/out" && scp -q "$H:$D/out/*.npy" "$H:$D/bake.log" "$R/bake/$L/out/" || exit 1
  (cd "$R/bake/$L/out" && sha256sum *.npy | tr -d '*' | awk '{print $1,$2}' | sort) > "$R/bake/$L/local.txt"; ssh $H "cd $D/out && sha256sum *.npy | awk '{print \$1,\$2}' | sort" > "$R/bake/$L/remote.txt"; cmp "$R/bake/$L/local.txt" "$R/bake/$L/remote.txt" || { echo 雜湊不一致; exit 1; }; echo "$(wc -l < "$R/bake/$L/local.txt") 檔雜湊一致"
  python "$R/tools/level/compose_lm.py" $L "$R/bake/$L/out" ${GAIN:-} && ssh $H "rm -rf $D && ls -d $D 2>&1 | tail -1" ;;
esac
