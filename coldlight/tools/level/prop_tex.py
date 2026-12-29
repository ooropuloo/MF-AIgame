"""道具貼圖 png → webp（1024 / 512）。後面加名稱就只轉那幾件。"""
import cv2,glob,os,sys
import numpy as np
from concurrent.futures import ThreadPoolExecutor
R=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
def corr(a):
    """法線慣例檢定：真實凹凸必須滿足 ∂nx/∂y＝∂ny/∂x。影像往上為 +y（OpenGL）時相關係數為正，往下為 +y（DirectX）時為負。"""
    a=a.astype(np.float32); x,y=a[...,2]/127.5-1,a[...,1]/127.5-1; u=-(x[2:,1:-1]-x[:-2,1:-1]); v=y[1:-1,2:]-y[1:-1,:-2]; m=np.abs(u)+np.abs(v)>.02
    return float((u[m]*v[m]).sum()/max(1e-9,np.sqrt((u[m]**2).sum()*(v[m]**2).sum()))) if m.sum()>200 else 0.
def smooth(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
AGE={'wheelchair':(.50,.55,.55)}   # 名稱: 烤漆顏色（BGR，顯示值）
def aged(p,a):
    """乾淨的外部模型做舊：淺色烤漆換成指定顏色，照掃描鐵件的剝漆分布露出鏽，輪胎與布面蒙灰。"""
    n,kind=os.path.basename(p)[:-6],p[-6:-4]
    if n not in AGE: return a
    h=a.shape[0]; scan=lambda k:cv2.resize(cv2.imread(f'{R}/assets_src/ph/tex/{k}/diff.jpg'),(h,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    g,d=scan('green_metal_rust'),scan('dirty_concrete').mean(-1,keepdims=True); rust=smooth(g[...,2]-g[...,1],.0,.10)[...,None]; lum=g.mean(-1,keepdims=True); lum=lum/lum.mean(); dirt=smooth(d,*np.percentile(d,(8,75)))
    c=(a if kind=='_c' else cv2.imread(p[:-6]+'_c.png',cv2.IMREAD_UNCHANGED))[...,:3].astype(np.float32)/255; hi,lo=c.max(-1,keepdims=True),c.min(-1,keepdims=True); paint=smooth(lo,.45,.65)*(1-smooth(hi-lo,.08,.2)); tyre=1-smooth(hi,.02,.07); o=a.astype(np.float32)/255
    if kind=='_c': o[...,:3]=o[...,:3]*(1-paint-tyre)*(.70+.30*dirt)+(np.array(AGE[n],np.float32)*(.5+.5*lum)*(.62+.38*dirt)*(1-rust)+g*.9*rust)*paint+(.07+.10*(1-dirt))*tyre
    else: o[...,:1]=o[...,:1]*(1-paint-tyre)+(.44+.40*rust+.12*(1-dirt))*paint+.82*tyre; o[...,3:]*=1-paint-tyre   # PNG 讀進來是 B＝粗糙、A＝金屬
    return (np.clip(o,0,1)*255+.5).astype(np.uint8)
def f(p):
    a=aged(p,cv2.imread(p,cv2.IMREAD_UNCHANGED))
    # 道具的 V 向下（貼圖不翻轉），著色器要的是「影像往下為 +y」；外部模型兩種慣例都有，逐張檢定後統一
    if p.endswith('_n.png') and sum(np.sign(corr(cv2.resize(a,None,fx=1/k,fy=1/k,interpolation=cv2.INTER_AREA)) if k>1 else corr(a)) for k in (1,2,4))>0: a[...,1]=255-a[...,1]
    o=f'{R}/public/assets/tex/props/{os.path.basename(p)[:-4]}.webp'; cv2.imwrite(o,a[...,:3] if p.endswith('_c.png') else a,[cv2.IMWRITE_WEBP_QUALITY,88 if p.endswith('_c.png') else 86]); return os.path.getsize(o)
with ThreadPoolExecutor(8) as ex: s=list(ex.map(f,[p for p in glob.glob(R+'/bake/props/*.png') if not sys.argv[1:] or os.path.basename(p)[:-6] in sys.argv[1:]]))
print(len(s),'files',sum(s)//1024,'KB')
