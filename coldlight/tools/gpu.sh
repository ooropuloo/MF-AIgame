# 烘焙和壓縮貼圖用的 GPU 主機，由各支腳本載入（先要有 R＝專案根目錄），設好 H（主機）和 W（主機上的工作夾）。
#   export COLD_GPU_HOST=帳號@主機      要能用 ssh 免密碼登入
#   export COLD_GPU_DIR=/完整/路徑      沒設就讀 bake/remote_dir.txt
# 不想每次打，就把「名稱=值」一行一個寫進專案的 .runtime/local.env（不進版控）
if [ -f "$R/.runtime/local.env" ]; then while IFS='=' read -r k v; do case $k in COLD_*) [ -n "${!k:-}" ] || export "$k=$v" ;; esac; done < <(tr -d '\r' < "$R/.runtime/local.env"); fi
H=${COLD_GPU_HOST:-}; [ -n "$H" ] || { echo '還沒指定 GPU 主機。請先執行：export COLD_GPU_HOST=帳號@主機（要能用 ssh 免密碼登入）' >&2; exit 1; }
W=${COLD_GPU_DIR:-$(cat "$R/bake/remote_dir.txt" 2>/dev/null || true)}; [ -n "$W" ] || { echo '還沒指定 GPU 主機上的工作夾。請先執行：export COLD_GPU_DIR=/完整/路徑' >&2; exit 1; }
