# -*- coding: utf-8 -*-
"""把掃描材質（Poly Haven CC0）拆成遮罩與細節圖，輸出到 public/assets/tex。
距離場遮罩讓 shader 能連續調整剝落面積，而形狀仍然是實拍的。"""
import os,sys,glob
import numpy as np, cv2
from scipy import ndimage as nd
from concurrent.futures import ThreadPoolExecutor
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'); T=R+'/assets_src/ph/tex/'; O=R+'/public/assets/tex/'
os.makedirs(O,exist_ok=True)
def rd(i,n,sz=None):
    f=glob.glob(f'{T}{i}/{n}.*')[0]; a=cv2.imread(f,cv2.IMREAD_COLOR)[...,::-1].astype(np.float32)/255
    return cv2.resize(a,(sz,sz),interpolation=cv2.INTER_AREA) if sz and a.shape[0]!=sz else a
def wr(n,a,q=92):
    a=np.clip(a*255+0.5,0,255).astype(np.uint8); a=a[...,::-1] if a.shape[2]==3 else a[...,[2,1,0,3]]
    cv2.imwrite(O+n+'.webp',a,[cv2.IMWRITE_WEBP_QUALITY,q]); return n,os.path.getsize(O+n+'.webp')//1024
def gb(a,s): return cv2.GaussianBlur(np.pad(a,((256,256),(256,256))+((0,0),)*(a.ndim-2),'wrap'),(0,0),s)[256:-256,256:-256]
def lum(a): return a@np.array([.2126,.7152,.0722],np.float32)
def sdf(m,r):
    p=np.pad(m,256,'wrap'); d=nd.distance_transform_edt(p)-nd.distance_transform_edt(~p); return np.clip(d[256:-256,256:-256]/r*.5+.5,0,1).astype(np.float32)
def clean(m,o,c):
    k=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n)); p=np.pad(m.astype(np.uint8),64,'wrap')
    p=cv2.morphologyEx(p,cv2.MORPH_OPEN,k(o)); p=cv2.morphologyEx(p,cv2.MORPH_CLOSE,k(c)); return p[64:-64,64:-64].astype(bool)
def detail(l,s=40): return np.clip(l/np.maximum(gb(l,s),.03)*.5,0,1)
def norm01(a,lo=1,hi=99): x,y=np.percentile(a,[lo,hi]); return np.clip((a-x)/(y-x),0,1)

def paint():
    d,n,a=rd('peeling_painted_wall','diff'),rd('peeling_painted_wall','nor'),rd('peeling_painted_wall','arm')
    red=d[...,0]-d[...,1]; m0=red<.115; big=clean(m0,9,9); crack=np.clip(gb((m0&~big).astype(np.float32),1.2)*1.6,0,1)
    w,wn=rd('worn_plaster_wall','diff'),rd('worn_plaster_wall','nor')
    hsv=cv2.cvtColor(w,cv2.COLOR_RGB2HSV); m1=clean((hsv[...,1]>.235)&(lum(w)<.52),11,15)
    r=[wr('paint_a',np.dstack([sdf(big,72),sdf(m1,72),crack,detail(lum(d))]),94)]
    r.append(wr('paint_n',np.dstack([n[...,0],n[...,1],a[...,1],a[...,0]]),93)); return r
def plaster():
    d,n,a=rd('white_plaster_02','diff',1024),rd('white_plaster_02','nor',1024),rd('white_plaster_02','arm',1024)
    return [wr('plaster',np.dstack([n[...,0],n[...,1],a[...,1],detail(lum(d),30)]),92)]
def brick():
    d,n,a=rd('damaged_plaster','diff'),rd('damaged_plaster','nor'),rd('damaged_plaster','arm')
    hsv=cv2.cvtColor(d,cv2.COLOR_RGB2HSV); m=clean((hsv[...,1]>.36)&(hsv[...,0]<32),7,21)
    b,bn,bd,ba=rd('factory_brick','diff'),rd('factory_brick','nor'),rd('factory_brick','disp'),rd('factory_brick','arm')
    r=[wr('brick',np.dstack([b,norm01(lum(bd))]),90),wr('brick_n',np.dstack([bn[...,0],bn[...,1],ba[...,1],ba[...,0]]),92)]
    r.append(wr('break',np.dstack([sdf(m,110),n[...,0],n[...,1],detail(lum(d),60)]),93)); return r
def grunge():
    a=1-norm01(lum(rd('dirty_concrete','diff',1024))); b=norm01(lum(rd('concrete_floor_damaged_01','diff',1024)))
    c=1-norm01(lum(rd('blue_plaster_weathered','diff',1024))); c=nd.gaussian_filter1d(c,14,axis=0,mode='wrap'); c=norm01(c)
    e=norm01(gb(lum(rd('rust_coarse_01','diff',1024)),2)); return [wr('grunge',np.dstack([a,b,c,e]),90)]
def floor(i,out,sat=1,sz=2048):
    d,n,a=rd(i,'diff',sz),rd(i,'nor',sz),rd(i,'arm',sz); h=norm01(lum(rd(i,'disp',sz))); l=lum(d)[...,None]; d=l+(d-l)*sat
    return [wr(out,np.dstack([d,h]),90),wr(out+'_n',np.dstack([n[...,0],n[...,1],a[...,1],a[...,0]]),92)]
def wood():
    d,n,a=rd('wood_peeling_paint_weathered','diff',1024),rd('wood_peeling_paint_weathered','nor',1024),rd('wood_peeling_paint_weathered','arm',1024)
    m=clean((d[...,0]-d[...,2])>.06,3,3); return [wr('wood_a',np.dstack([sdf(m,26),detail(lum(d),24),gb(norm01(lum(d)),6),a[...,0]]),93),wr('wood_n',np.dstack([n[...,0],n[...,1],a[...,1]]),92)]
def metal():
    d,n,a=rd('green_metal_rust','diff',1024),rd('green_metal_rust','nor',1024),rd('green_metal_rust','arm',1024); r=rd('rust_coarse_01','diff',1024)
    rust=np.clip((d[...,0]-d[...,1]+.09)*5,0,1); return [wr('metal_a',np.dstack([gb(rust,1.0),detail(lum(d),40),lum(r),a[...,0]]),92),wr('metal_n',np.dstack([n[...,0],n[...,1],a[...,1]]),92),wr('rust',r,88)]
J=[paint,plaster,brick,grunge,wood,metal,lambda:floor('worn_tile_floor','floor_tile',.55),lambda:floor('concrete_floor_damaged_01','floor_conc',.5),lambda:floor('concrete_debris','debris',.75),lambda:floor('rubble','rubble',.6,1024)]
with ThreadPoolExecutor(10) as ex:
    for r in ex.map(lambda f:f(),J): print(r)
