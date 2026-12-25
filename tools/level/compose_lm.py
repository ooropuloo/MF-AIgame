# -*- coding: utf-8 -*-
"""把 GPU 主機的烘焙結果合成遊戲用光照：lm.webp（對數編碼輻照度）、lmd.webp（世界座標主方向）、probes.bin（SH L1）。
模型：E(n) = E0 * max(0, 1 + d·(n - N))，d 由三個傾斜法線的比值解出。
有 on* 時另外輸出一套「復電後」的 lm_on／lmd_on／probes_on。
用法：compose_lm.py <level> <in_dir> [sunGain] [skyGain] [onGain]"""
import sys,os,json,math
import numpy as np, cv2
from scipy import ndimage as nd
R=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..')); lv,src=sys.argv[1:3]; gs,gk,gn=([float(x) for x in sys.argv[3:6]]+[1,1,1])[:3]; O=f'{R}/public/assets/levels/{lv}/'
L=lambda n:np.load(f'{src}/{n}.npy').astype(np.float32); W=np.array([.2126,.7152,.0722],np.float32); g2=lambda v:np.stack([v[...,0],v[...,2],-v[...,1]],-1)
N=L('nrm')*2-1; N/=np.maximum(np.linalg.norm(N,axis=-1,keepdims=True),1e-6); up=np.where(np.abs(N[...,2:3])>.9,np.array([1,0,0],np.float32),np.array([0,0,1],np.float32)); T=np.cross(up,N); T/=np.maximum(np.linalg.norm(T,axis=-1,keepdims=True),1e-6); B=np.cross(N,T)
th=math.radians(52); ph=[k*2*math.pi/3 for k in range(3)]; M=8.0; K=64.0; rng=np.random.default_rng(1)
def wr(n,a,ql): a=np.clip(a[::-1]*255+.5,0,255).astype(np.uint8)[...,::-1]; cv2.imwrite(O+n+'.webp',a,[cv2.IMWRITE_WEBP_QUALITY,ql]); print(n,a.shape,os.path.getsize(O+n+'.webp')//1024,'KB')
j=json.load(open(O+'level.json',encoding='utf-8')); p=j['probes']; ok0=np.load(f'{R}/bake/{lv}/probe_ok.npy'); n=len(ok0); nx,ny,nz=p['n']
def darkfill(C,v,F):
    """牆裡的探針改取相鄰最暗的那一格。兩間房亮度差很多時，最近的一格可能剛好是曬到太陽的那側，暗房靠牆的人和槍會莫名發亮。level.json 的 probes.fill='dark' 才用。"""
    q=np.where(v,C[...,0,:]@W,np.inf); b=np.full(q.shape,np.inf); G=F.copy(); cut=lambda n,k:slice(max(0,k),n+min(0,k))
    for dz in(-1,0,1):
        for dx in(-1,0,1):
            s=np.full(q.shape,np.inf); t=np.zeros_like(C); a,c=(slice(None),cut(nz,-dz),cut(nx,-dx)),(slice(None),cut(nz,dz),cut(nx,dx)); s[a]=q[c]; t[a]=C[c]; k=~v&(s<b); G[k]=t[k]; b[k]=s[k]
    return G
def compose(sets,tag):
    """sets＝[(前綴, 增益)…]，逐組相加；tag 是輸出檔名尾碼。"""
    S=lambda k:sum(L(f'{q}{k}')*w for q,w in sets); E0=np.maximum(S(0),0); l0=np.maximum(E0@W,1e-4); r=np.clip(np.stack([np.maximum(S(k),0)/l0 for k in(1,2,3)],-1),0,3)
    m=r.mean(-1); dn=(1-m)/(1-math.cos(th)); dt=2/3*sum((r[...,k]-m)*math.cos(ph[k]) for k in range(3))/math.sin(th); db=2/3*sum((r[...,k]-m)*math.sin(ph[k]) for k in range(3))/math.sin(th)
    d=N*np.clip(dn,-.5,1.5)[...,None]+T*dt[...,None]+B*db[...,None]; q=np.linalg.norm(d,axis=-1,keepdims=True); d*=np.minimum(1,1.5/np.maximum(q,1e-6)); d=g2(cv2.GaussianBlur(d,(0,0),.7))
    enc=np.log2(1+np.minimum(E0,M)*K)/math.log2(1+M*K); enc+=(rng.random(enc.shape)-.5)/255; wr('lm'+tag,enc,95); wr('lmd'+tag,d/3+.5,90); print('E0 pct',[round(float(x),4) for x in np.percentile(l0[l0>1.1e-4],[5,25,50,75,95,99.5])],'|d| mean',round(float(q.mean()),3))
    a=sum(L('probe'+q)*w for q,w in sets).reshape(-1,3)[:n*6].reshape(n,6,3); ok=ok0&(a.sum((1,2))>1e-5); C=np.zeros((n,4,3),np.float32); C[:,0]=a.mean(1)
    for k in range(3): C[:,k+1]=(a[:,k*2]-a[:,k*2+1])*.5
    C=C.reshape(ny,nz,nx,4,3); v=ok.reshape(ny,nz,nx); i=nd.distance_transform_edt(~v,sampling=(1.4,1,1),return_distances=False,return_indices=True); C=darkfill(C,v,C[tuple(i)]) if p.get('fill')=='dark' else C[tuple(i)]
    for name,k in (p.get('dim') or {}).items():   # 指定房間的角色和槍調暗、牆面不變：站在暗處的人要比背後的牆暗，才是剪影
        o=j['rooms'][name]; ax=[np.linspace(p['min'][i],p['max'][i],p['n'][i]) for i in(0,2)]; C[:,np.ix_((ax[1]>o['z0']-.1)&(ax[1]<o['z1']+.1),(ax[0]>o['x0']-.1)&(ax[0]<o['x1']+.1))[0],np.ix_((ax[1]>o['z0']-.1)&(ax[1]<o['z1']+.1),(ax[0]>o['x0']-.1)&(ax[0]<o['x1']+.1))[1]]*=k
    C.transpose(0,1,2,4,3).astype(np.float16).tofile(O+f'probes{tag}.bin'); print('probes'+tag,C.shape,'valid',int(v.sum()),'L0 med',np.round(np.median(C[...,0,:].reshape(-1,3),0),4))
    if not tag: v.astype(np.uint8).tofile(O+'probes_ok.bin')
base=([('sun',gs)] if os.path.exists(src+'/sun0.npy') else [])+[('sky',gk)]   # 陰天關卡沒有太陽那幾趟
compose(base,'')
if os.path.exists(src+'/on0.npy'): compose(base+[('on',gn)],'_on')
