#!/bin/bash
# 道具逐頂點光照（tools/level/pv.py）：所有關卡一次排完。用法：
#   bash tools/level/pv.sh start <關…>   撒取樣點、上傳場景、開烤（SPP 預設 160，實際取樣＝SPP×6）
#   bash tools/level/pv.sh wait  <關…>   前景等，最多 540 秒
#   bash tools/level/pv.sh fetch <關…>   抓回、逐檔比對 sha256、解回頂點、刪掉主機上那一份
set -u; R="$(cd "$(dirname "$0")/../.." && pwd)"; . "$R/tools/gpu.sh"; cmd=$1; shift; D="$W/pv"; SPP=${SPP:-160}
case $cmd in
start)
  python -X utf8 "$R/tools/level/pv.py" points "$@" || exit 1; ssh $H "mkdir -p $D && ls -A $D | wc -l" || exit 1; J=""
  for L in "$@"; do ssh $H "mkdir -p $D/$L/tmp $D/$L/out" && scp -q "$R/bake/$L/scene.blend" "$R/bake/$L/bake.json" "$R/bake/$L/pv.npz" "$R/tools/level/bake.py" $H:$D/$L/ || exit 1
    a=$(cd "$R/bake/$L" && sha256sum scene.blend pv.npz | tr -d '*' | awk '{print $1}'); b=$(ssh $H "cd $D/$L && sha256sum scene.blend pv.npz | awk '{print \$1}'"); [ "$a" = "$b" ] || { echo "$L 上傳後雜湊不一致"; exit 1; }
    P=pvsky; [ -f "$R/bake/$L/out/sun0.npy" ] && P=$P,pvsun; [ -f "$R/bake/$L/out/on0.npy" ] && P=$P,pvon; J="$J cd $D/$L && TMPDIR=$D/$L/tmp ~/tools/blender-5.2.4-linux-x64/blender -b scene.blend -P bake.py -- out $SPP $P > bake.log 2>&1 && touch ok;"; done
  ssh $H "cd $D && printf '%s\n' '#!/bin/bash' 'exec 9>$W/lock; flock 9' '$J' > run.sh && (setsid nohup bash run.sh > /dev/null 2>&1 < /dev/null &) ; echo started" ;;
wait)
  T=$(( $(date +%s) + 540 )); while [ $(date +%s) -lt $T ]; do s=$(ssh $H "cd $D; for L in $*; do test -f \$L/ok && echo \$L:OK || echo \$L:\$(grep -c BAKED \$L/bake.log 2>/dev/null); done | tr '\n' ' '"); [ "$(echo "$s" | grep -o ':OK' | wc -l)" = $# ] && { echo "DONE $s"; ssh $H "cd $D; grep -h 'BAKED\|Error\|PV ' */bake.log"; exit 0; }; sleep 10; done; echo "還沒好：$s"; exit 2 ;;
fetch)
  for L in "$@"; do ssh $H "test -f $D/$L/ok" || { echo "$L 還沒烤完"; exit 1; }; scp -q "$H:$D/$L/out/*.npy" "$R/bake/$L/out/" || exit 1; a=$(cd "$R/bake/$L/out" && sha256sum pv*.npy | tr -d '*' | awk '{print $1,$2}' | sort); b=$(ssh $H "cd $D/$L/out && sha256sum *.npy | awk '{print \$1,\$2}' | sort"); [ "$a" = "$b" ] || { echo "$L 雜湊不一致"; exit 1; }; echo "$L $(echo "$a" | wc -l) 檔雜湊一致"; done
  python -X utf8 "$R/tools/level/pv.py" solve "$@" && ssh $H "cd $D && rm -rf $* && ls $D; [ -z \"\$(ls -d $D/*/ 2>/dev/null)\" ] && rm -rf $D && echo 主機已清空" ;;   # 只刪抓回來的那幾關，其他關可能還在烤
esac
