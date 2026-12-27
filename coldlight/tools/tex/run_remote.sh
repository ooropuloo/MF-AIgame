#!/bin/bash
# 由 remote.sh 在 GPU 主機的工作夾裡執行。那顆磁碟不能改檔案權限，pip 裝不進去，所以套件放 /tmp 的專用夾，結束就刪。
set -e; cd "$(dirname "$0")/../.."; W=$PWD; S=$(mktemp -d /tmp/aigame_tex_XXXX); trap 'rm -rf "$S"' EXIT; export TMPDIR=$S PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_CACHE_DIR=$S/pc PYTHONPATH=$S/site
python3 -m pip install -q --target "$S/site" etcpak astc-encoder-py numpy pillow 2>&1 | grep -v Retrying || true
sed 's/ProcessPoolExecutor(3)/ProcessPoolExecutor(12)/' tools/tex/pack.py > tools/tex/pack12.py; nice -n 10 python3 -u tools/tex/pack12.py "$@"
cd public/assets/tex; find bc7 astc -type f 2>/dev/null | sort | xargs sha256sum > $W/sum.txt; wc -l < $W/sum.txt
