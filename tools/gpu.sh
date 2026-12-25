# 烘焙和壓縮貼圖用的 GPU 主機，由各支腳本載入（先要有 R＝專案根目錄），設好 H（主機）和 W（主機上的工作夾）。
#   export COLD_GPU_HOST=帳號@主機      要能用 ssh 免密碼登入
#   export COLD_GPU_DIR=/完整/路徑      沒設就讀 bake/remote_dir.txt
H=${COLD_GPU_HOST:-}; [ -n "$H" ] || { echo '還沒指定 GPU 主機。請先執行：export COLD_GPU_HOST=帳號@主機（要能用 ssh 免密碼登入）' >&2; exit 1; }
W=${COLD_GPU_DIR:-$(cat "$R/bake/remote_dir.txt" 2>/dev/null || true)}; [ -n "$W" ] || { echo '還沒指定 GPU 主機上的工作夾。請先執行：export COLD_GPU_DIR=/完整/路徑' >&2; exit 1; }
