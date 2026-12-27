# -*- coding: utf-8 -*-
"""檢查瞄準鏡內的畫面方向：鏡內看到的，要跟「拿掉槍、把鏡頭拉近到同樣倍率」直接看到的一致。
用法：python tools/test/scope.py [輸出資料夾] [網址前綴]　　上下或左右反了就 exit 1。"""
import subprocess, sys, os
import numpy as np
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'compare', 'scope'); os.makedirs(out, exist_ok=True); pre = os.path.join(out, 's_').replace('\\', '/')
init = "G.manual=true; G.settings.quality='mid'; G.action('play'); await wait(1.0); G.god=true; window.step=(n)=>{ for(let i=0;i<n;i++){ G.tick(1/60,1/60); G.input.end(); } G.draw(1/60); G.draw(1/60); }; step(5); G.mission.cancel(); G.dir.clear(); G.hud.root&&(G.hud.root.style.display='none'); window.look=(x,z,yaw,pitch)=>{ const p=G.player; p.spawn(x,z,yaw); p.pitch=pitch*Math.PI/180; G.input.down.add('ads'); step(45); }; window.plain=()=>{ const c=G.e.cam; G.vm.root.visible=false; G.e.pipOn=false; c.fov=11.5; c.updateProjectionMatrix(); G.draw(1/60); G.draw(1/60); }; window.back=()=>{ G.vm.root.visible=true; step(2); }; return 1"
cams = {'a': '-14.6,5.2,0,-1', 'b': '-14.6,4.6,-52,3', 'c': '-13.4,4.4,64,-12'}
steps = ['_i=' + init] + sum([[f"{k}1=look({v}); return 1", f"{k}2=plain(); return 1", f"_{k}=back(); return 1"] for k, v in cams.items()], [])
r = subprocess.run(['node', 'tools/play.mjs', pre, '--q=q=mid', *steps] + ([f'--base={sys.argv[2]}'] if len(sys.argv) > 2 else []), cwd=root, capture_output=True, text=True, encoding='utf-8')
if r.returncode: print(r.stdout[-800:], r.stderr[-800:]); sys.exit(2)
def grey(im): a = np.asarray(im.convert('L').resize((72, 72), Image.LANCZOS), float); return a
bad = 0; yy, xx = np.mgrid[-1:1:72j, -1:1:72j]; m = (np.hypot(xx, yy) < .82) & (np.abs(xx) > .06) & (np.abs(yy) > .06)
for k in cams:
    A, B = Image.open(f'{pre}{k}1.png'), Image.open(f'{pre}{k}2.png'); w, h = A.size; b = grey(B.crop(((w - h) // 2, 0, (w + h) // 2, h))); best = {}
    for R in range(int(h * .115), int(h * .155), 3):   # 鏡片在螢幕上的半徑約 .13 個畫面高
        for dy in range(-8, 9, 4):
            a = grey(A.crop((w // 2 - R, h // 2 - R + dy, w // 2 + R, h // 2 + R + dy)))
            for n, t in {'正確': a, '上下反': a[::-1], '左右反': a[:, ::-1], '轉 180 度': a[::-1, ::-1]}.items(): c = np.corrcoef(t[m], b[m])[0, 1]; best[n] = max(best.get(n, -1), c)
    top = max(best, key=best.get); print(k, '→', top, '　', '　'.join(f'{n} {v:.2f}' for n, v in best.items())); bad += top != '正確'
print('方向正確' if not bad else f'{bad} 個鏡位方向不對'); sys.exit(1 if bad else 0)
