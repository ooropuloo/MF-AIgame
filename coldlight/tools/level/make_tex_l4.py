# -*- coding: utf-8 -*-
"""第四關室外貼圖：地面三層（土、落葉、翻泥）、原木、樹皮、碉堡水泥。每組兩張：
  <名>.webp   rgb＝反照率（去掉大範圍明暗、調整飽和）、a＝高度
  <名>_n.webp 法線 xy、粗糙、AO
來源全是 Poly Haven（CC0）。用法：python make_tex_l4.py [名稱…]"""
import os,sys,glob
import numpy as np, cv2
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')); T=R+'/assets_src/ph/tex/'; O=R+'/public/assets/tex/'
def rd(i,n,sz):
    a=cv2.imread(glob.glob(f'{T}{i}/{n}.*')[0],cv2.IMREAD_COLOR)[...,::-1].astype(np.float32)/255
    if a.shape[0]!=a.shape[1]: a=a[:min(a.shape[:2]),:min(a.shape[:2])]
    return cv2.resize(a,(sz,sz),interpolation=cv2.INTER_AREA)
def wr(n,a,q):
    a=np.clip(a*255+.5,0,255).astype(np.uint8)[...,[2,1,0,3]]; cv2.imwrite(O+n+'.webp',a,[cv2.IMWRITE_WEBP_QUALITY,q]); print(n,a.shape,os.path.getsize(O+n+'.webp')//1024,'KB')
W=np.array([.2126,.7152,.0722],np.float32)
def gb(a,s): p=256; q=np.pad(a,((p,p),(p,p),(0,0)) if a.ndim==3 else p,'wrap'); return cv2.GaussianBlur(q,(0,0),s)[p:-p,p:-p]
def norm01(a,lo=1,hi=99): x,y=np.percentile(a,[lo,hi]); return np.clip((a-x)/(y-x),0,1)
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
def make(out,i,sz=1024,sat=.6,mean=None,flat=.55,tint=(1,1,1),con=1.,rot=False):
    """mean＝線性反照率平均目標；flat＝去掉大範圍明暗的比例；con＝局部對比。"""
    d,n,a,h=rd(i,'diff',sz),rd(i,'nor',sz),rd(i,'arm',sz),rd(i,'disp',sz)@W; c=lin(d); l=c@W; big=gb(l,sz/9); c=c/(np.maximum(big,1e-3)[...,None])**flat*(big.mean()**flat)
    l=(c@W)[...,None]; c=l+(c-l)*sat; m=(c@W).mean(); c=m*(np.maximum(c,1e-5)/m)**con; c=c*np.array(tint,np.float32)
    if mean: c*=mean/(c@W).mean()
    if rot: c,n,a,h=[np.rot90(x).copy() for x in (c,n,a,h)]; n[...,0],n[...,1]=1-n[...,1].copy(),n[...,0].copy()
    wr(out,np.dstack([srgb(np.clip(c,0,1)),norm01(h)]),90); wr(out+'_n',np.dstack([n[...,0],n[...,1],a[...,1],a[...,0]]),91); print('  平均反照率',np.round(c.reshape(-1,3).mean(0),3))
J=dict(l4_soil=lambda n:make(n,'mud_forest',sat=.30,mean=.085,tint=(1.02,1,.95)), l4_leaf=lambda n:make(n,'leaves_forest_ground',sat=.26,mean=.140,tint=(1.03,1,.92),con=1.08), l4_mud=lambda n:make(n,'brown_mud_03',sat=.45,mean=.095,tint=(1.02,1,.95)),
  l4_log=lambda n:make(n,'rough_wood',sat=.80,mean=.185,flat=.35,tint=(1.10,1,.80),con=1.15), l4_bark=lambda n:make(n,'bark_brown_02',sat=.28,mean=.085,flat=.5,con=1.1), l4_conc=lambda n:make(n,'concrete_wall_006',sat=.5,mean=.20,flat=.3), l4_sack=lambda n:make(n,'hessian_230',sat=.42,mean=.150,flat=.5,tint=(1.04,1,.86),con=1.1))
if __name__=='__main__':
  for k in sys.argv[1:] or J: J[k](k)
