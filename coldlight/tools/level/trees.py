# -*- coding: utf-8 -*-
"""枯樹產生器（純 numpy）。每種樹做近、遠兩級，輸出 public/assets/trees/dead.{json,bin.gz}；另畫一張遠景樹林全景 l4_far.webp。
頂點存的是「枝幹中心線＋半徑」，由頂點著色器把半徑撐到至少約半個像素，細枝在遠處才不會閃爍。
用法：python trees.py [far]"""
import sys,os,math,json,gzip
import numpy as np
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')); O=R+'/public/assets/trees/'
UP=np.array([0,1.,0])
def nz(v): return v/max(np.linalg.norm(v),1e-9)
def rot(v,a,t): c,s=math.cos(t),math.sin(t); return v*c+np.cross(a,v)*s+a*np.dot(a,v)*(1-c)
def perp(d,r): v=r.normal(size=3); return nz(v-d*np.dot(v,d))
# 名稱: 高, 底部半徑, 第一根枝的高度比例, 主枝數, 彎曲, 分叉高度比例(0＝不分叉), 枝長倍率, 折斷高度(0＝沒斷)
KIND=dict(pole=(15.5,.120,.30,17,.028,0,1.15,0), mid=(13.5,.150,.17,22,.050,0,1.40,0), fork=(14.0,.190,.20,18,.042,.34,1.25,0), thin=(9.0,.055,.22,14,.055,0,1.25,0), old=(15.0,.290,.20,18,.045,.52,1.60,0), snag=(5.2,.210,.45,4,.040,0,.8,5.2))
def grow(kind,seed):
    """回傳折線清單：(點 Nx3, 半徑 N, 層級)。"""
    H,r0,first,nb,wob,fork,bl,snap=KIND[kind]; r=np.random.default_rng(seed); L=[]
    def walk(p,d,ln,n,rad,gn,lift,fall=.9):
        P=[p]; D=[d]; st=ln/n
        for i in range(n): d=nz(d+r.normal(size=3)*gn+UP*lift*(1-d[1])); p=p+d*st; P.append(p); D.append(d)
        t=np.linspace(0,1,n+1); return np.array(P),rad*((1-t)**fall*.90+.10),np.array(D)
    def twigs(P,Q,D,ln,k,lv):
        for j in range(k):
            t=r.uniform(.25,.98); i=min(int(t*(len(P)-1)),len(P)-2); f=t*(len(P)-1)-i; p=P[i]*(1-f)+P[i+1]*f; d=nz(rot(D[i],perp(D[i],r),r.uniform(.45,.95))+UP*.12); q=walk(p,d,ln*r.uniform(.5,1.15),3 if lv<3 else 2,max(min(Q[i]*.55,.011),.0035),.20,.10,.7); L.append((q[0],q[1],lv))
            if lv<3 and r.random()<.75: twigs(q[0],q[1],q[2],ln*.52,int(r.integers(1,4)),3)
    def limbs(P,Q,D,n,lo,hi,az):
        cum=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); T=cum[-1]
        for j in range(n):
            h=lo+(hi-lo)*((j+r.uniform(-.35,.35))/max(n-1,1)); h=min(max(h,.02),.985)*T; i=min(np.searchsorted(cum,h)-1,len(P)-2); i=max(i,0); f=(h-cum[i])/(cum[i+1]-cum[i]); p=P[i]*(1-f)+P[i+1]*f; rr=Q[i]*(1-f)+Q[i+1]*f; az+=2.4+r.normal()*.45; up=h/T
            el=math.radians(r.uniform(22,50)+22*up); d=np.array([math.cos(az)*math.cos(el),math.sin(el),math.sin(az)*math.cos(el)]); ln=bl*(.9+2.3*(1-up)**.7)*r.uniform(.55,1.15)*(H/14)**.8; n_=max(4,int(ln/.42)); q=walk(p,d,ln,n_,max(rr*r.uniform(.24,.40),.010),.135,.050,.75); L.append((q[0],q[1],1)); k=max(2,int(ln*1.9))
            for m in range(k):
                t=.18+.80*(m+r.uniform(0,.8))/k; t=min(t,.97); i2=min(int(t*n_),n_-1); s=1 if m%2 else -1; ax=nz(np.cross(q[2][i2],UP)+1e-6); side=rot(ax,q[2][i2],r.uniform(-.7,.7)); d2=nz(q[2][i2]+side*s*r.uniform(.55,1.1)+UP*.18); l2=ln*(1-t*.55)*r.uniform(.30,.66); w=walk(q[0][i2],d2,l2,max(3,int(l2/.32)),max(q[1][i2]*.50,.0055),.17,.06,.75); L.append((w[0],w[1],2)); twigs(w[0],w[1],w[2],l2*.40,int(r.integers(1,4)),3)
            twigs(q[0],q[1],q[2],ln*.16,int(r.integers(2,4)),3)
    n=max(8,int(H/1.0)); P,Q,D=walk(np.zeros(3),nz(np.array([r.normal()*wob,1,r.normal()*wob])),H,n,r0,wob,.05,.80)
    if snap: Q=r0*(1-.32*np.linspace(0,1,n+1))
    flare=1+.55*np.exp(-P[:,1]/.28); # 根部外擴
    a,b=P[0].copy(),P[1].copy(); qa,qb=Q[0],Q[1]; e=(.06,.14,.26,.50); P=np.insert(P,1,[a+(b-a)*t for t in e],axis=0); Q=np.insert(Q,1,[qa+(qb-qa)*t for t in e]); D=np.insert(D,1,[D[0]]*4,axis=0); Q=Q*(1+.75*np.exp(-P[:,1]/.17)); P[0,1]-=.30
    if fork:
        i=int(fork*len(P)); a=perp(D[i],r); d=rot(D[i],a,.42); q=walk(P[i],d,H*(1-fork)*.88,n-4,Q[i]*.78,wob*1.2,.10,.8); L.append((q[0],q[1],0)); limbs(q[0],q[1],q[2],max(5,nb//2),.12,.97,r.uniform(0,6)); P[i+1:]=P[i+1:]+(rot(D[i],a,-.20)-D[i])*np.linalg.norm(P[i+1:]-P[i],axis=1)[:,None]; Q[i+1:]*=.90
    L.insert(0,(P,Q,0)); limbs(P,Q,D,nb,first,.97,r.uniform(0,6)); return L
def bush(seed,n=9,h=1.25):
    """灌木：從地面叢生的細枝。"""
    r=np.random.default_rng(seed); L=[]
    for j in range(n):
        a=j/n*6.283+r.uniform(-.4,.4); el=math.radians(r.uniform(38,80)); d=np.array([math.cos(a)*math.cos(el),math.sin(el),math.sin(a)*math.cos(el)]); ln=h*r.uniform(.6,1.15); m=5; p=np.array([math.cos(a)*.05,-.04,math.sin(a)*.05]); P=[p]; D=[d]
        for i in range(m): d=nz(d+r.normal(size=3)*.16+UP*.05); p=p+d*ln/m; P.append(p); D.append(d)
        P=np.array(P); Q=r.uniform(.006,.011)*(1-np.linspace(0,1,m+1)*.8); L.append((P,Q,1))
        for k in range(int(r.integers(4,8))):
            t=r.uniform(.25,.95)*m; i=min(int(t),m-1); f=t-i; b=P[i]*(1-f)+P[i+1]*f; d2=nz(rot(D[i],perp(D[i],r),r.uniform(.4,1.0))+UP*.1); l2=ln*r.uniform(.18,.42); e=b+d2*l2*.5; e2=e+nz(d2+r.normal(size=3)*.25)*l2*.5; L.append((np.array([b,e,e2]),np.array([.0045,.0035,.002]),2))
    return L
def grass(seed,n=30,h=.42):
    """枯草叢：一把往外彎的草葉。"""
    r=np.random.default_rng(seed); L=[]
    for j in range(n):
        a=r.uniform(0,6.283); q=math.sqrt(r.random())*.16; ln=h*r.uniform(.45,1.2); b=np.array([math.cos(a)*q,-.02,math.sin(a)*q]); o=np.array([math.cos(a+r.normal()*.6),0,math.sin(a+r.normal()*.6)]); s=r.uniform(.25,.95); P=np.array([b+UP*ln*t*(1-.35*s*t)+o*ln*s*t*t for t in (0,.35,.7,1.)]); L.append((P,np.array([.0042,.0040,.0028,.0008])*r.uniform(.8,1.3),2 if j%3 else 1))
    return L
def tube(P,Q,k,cap=False):
    """折線 → 管面。回傳 (中心, 半徑, 法線, uv, 面)。k=2 是兩片交叉的帶子。"""
    n=len(P); T=np.gradient(P,axis=0); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9); a=nz(np.cross(T[0],[.3,.1,.9])); A=[]
    for t in T: a=nz(a-t*np.dot(a,t)); A.append(a)
    A=np.array(A); B=np.cross(T,A); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); rep=max(1,round(2*math.pi*float(Q[0])/.62)); C=[];N=[];U=[];F=[];W=[]
    if k==2:   # 兩片十字帶，雙面畫
        for ax in (A,B):
            b=len(C)
            for i in range(n):
                for sg in (-1,1): C.append(P[i]); W.append(Q[i]); N.append(ax[i]*sg); U.append(((sg+1)*.12,s[i]/1.1))
            for i in range(n-1): j=b+i*2; F+=[(j,j+1,j+3),(j,j+3,j+2)]
        return C,W,N,U,F
    for i in range(n):
        for j in range(k+1): t=j/k*2*math.pi; C.append(P[i]); W.append(Q[i]); N.append(A[i]*math.cos(t)+B[i]*math.sin(t)); U.append((j/k*rep,s[i]/1.1))
    for i in range(n-1):
        for j in range(k): a_=i*(k+1)+j; b_=a_+k+1; F+=[(a_,a_+1,b_+1),(a_,b_+1,b_)]
    if cap: m=len(C); C.append(P[-1]+T[-1]*Q[-1]*.9); W.append(0); N.append(T[-1]); U.append((0,s[-1]/1.1)); q=(n-1)*(k+1); F+=[(q+j,q+j+1,m) for j in range(k)]
    return C,W,N,U,F
def slim(P,Q,m):
    if len(P)<=m: return P,Q
    i=np.unique(np.round(np.linspace(0,len(P)-1,m)).astype(int)); return P[i],Q[i]
def build(L,lod,snap=False,small=None):
    out=[[],[],[],[],[]]; r=np.random.default_rng(7)
    for P,Q,lv in L:
        if small:   # 灌木與草：全用帶子，遠一級只留一部分並加粗
            if lod and (lv==2 and r.random()<(.55 if lod==1 else .92)): continue
            k=2; P,Q=(P,Q) if lod==0 else slim(P,Q*(1.5 if lod==1 else 2.6),3 if lod==1 else 2)
        elif lod==0: k={0:11 if Q[0]>.1 else 8,1:5,2:3,3:2}[lv]
        elif lod==1:
            if lv==3 and r.random()<.45: continue
            k={0:6,1:3,2:2,3:2}[lv]; P,Q=slim(P,Q,{0:8,1:5,2:3,3:2}[lv])
            if lv==3: Q=Q*1.35
        else:   # 30 公尺外只剩兩三成對比：留主幹、主枝與一部分次枝
            if lv==3 or (lv==2 and r.random()<.40): continue
            k={0:4,1:2,2:2}[lv]; P,Q=slim(P,Q,{0:6,1:4,2:2}[lv])
            if lv==2: Q=Q*1.6
        C,W,N,U,F=tube(P,Q,k,snap and lv==0); b=len(out[0]); out[0]+=list(C); out[1]+=list(W); out[2]+=list(N); out[3]+=list(U); out[4]+=[tuple(b+i for i in f) for f in F]
    return [np.array(x,np.float32) for x in out[:4]]+[np.array(out[4],np.uint32)]
VAR=[('pole',3),('pole',11),('mid',5),('mid',21),('fork',8),('thin',2),('thin',14),('old',6),('snag',4),('bush',31),('bush',38),('grass',41),('grass',46)]
SMALL=dict(bush=dict(far=[34,44],tint=[.72,.66,.58]),grass=dict(far=[20,30],tint=[1.35,1.12,.74]))
def variants(): return [(k,s,bush(s) if k=='bush' else grass(s) if k=='grass' else grow(k,s)) for k,s in VAR]
def main():
    os.makedirs(O,exist_ok=True); head=[]; blob=[]; off=0
    def put(a):
        nonlocal off
        b=a.tobytes(); b+=b'\0'*(-len(b)%4); blob.append(b); o=off; off+=len(b); return o
    for k,s,L in variants():
        e=dict(kind=k,**SMALL.get(k,{}),axis=[] if k in SMALL else [[round(float(v),3) for v in (*p,q)] for p,q in zip(L[0][0],L[0][1]) if p[1]<5.5],lod=[]); P=np.concatenate([p for p,_,_ in L]); e['h']=round(float(P[:,1].max()),2); e['r']=round(float(np.hypot(P[:,0],P[:,2]).max()),2)
        for lod in (0,1,2):
            C,W,N,U,F=build(L,lod,k=='snag',k in SMALL); n=np.zeros((len(C),4),np.int8); n[:,:3]=np.round(N*127); e['lod'].append(dict(nv=len(C),ni=int(F.size),p=put(np.hstack([C,W[:,None]]).astype(np.float32)),n=put(n),u=put(U.astype(np.float32)),i=put(F.astype(np.uint16) if len(C)<65536 else F)))
        head.append(e); print(k,s,'枝',len(L),'高',e['h'],'寬',e['r'],'面',[l['ni']//3 for l in e['lod']],'點',[l['nv'] for l in e['lod']])
    raw=b''.join(blob); open(O+'dead.bin.gz','wb').write(gzip.compress(raw,6)); json.dump(head,open(O+'dead.json','w'),separators=(',',':')); print('KB',len(raw)//1024,os.path.getsize(O+'dead.bin.gz')//1024)
def far(W=4096,H=640,e0=-6.,e1=50.,k=.046):
    """遠景：真的把樹擺到 34～120 公尺的環上，從遠到近畫剪影，每棵依距離混霧。輸出單通道「被樹遮住的比例」。"""
    import cv2
    V=variants()[:9]; r=np.random.default_rng(12); SS=2; img=np.zeros((H*SS,W*SS),np.float32); px=W*SS/360; py=H*SS/(e1-e0); tr=[]
    for q0,q1,n in ((34,44,150),(44,58,240),(58,76,330),(76,110,460)):
        for _ in range(n): tr.append((math.sqrt(r.uniform(q0*q0,q1*q1)),r.uniform(0,2*math.pi)))
    tr.sort(reverse=True)
    for D,az in tr:
        kd=r.choice(len(V),p=np.array([.19,.19,.15,.14,.09,.10,.09,.03,.02])); L=V[kd][2]; sc=r.uniform(.8,1.25); ya=r.uniform(0,6.3); c,s=math.cos(ya),math.sin(ya); T=math.exp(-k*D); m=np.zeros_like(img[:, :1]); lay=[]
        for P,Q,lv in L:
            if lv==3 and D>70: continue
            x=(P[:,0]*c+P[:,2]*s)*sc; z=(-P[:,0]*s+P[:,2]*c)*sc; d=np.maximum(D+z,8); a=np.degrees(np.arctan2(x,d)); el=np.degrees(np.arctan2(P[:,1]*sc-1.6+r.normal()*0,d)); lay.append((a,el,np.degrees(Q*sc/d),lv))
        x0=math.degrees(az)*px; a_=np.concatenate([l[0] for l in lay]); w=int((a_.max()-a_.min())*px)+12; ox=a_.min()*px-6; m=np.zeros((H*SS,w),np.uint8)
        for a,el,q,lv in lay:
            X=(a*px-ox); Y=(e1-el)*py; w0=q*2*px
            for i in range(len(a)-1):
                t=(w0[i]+w0[i+1])*.5; g=int(min(255,255*min(1,t))); th=max(1,int(round(t))); cv2.line(m,(int(X[i]*16),int(Y[i]*16)),(int(X[i+1]*16),int(Y[i+1]*16)),g,th,cv2.LINE_AA,4) if th<=2 else cv2.fillConvexPoly(m,np.array([[X[i]-w0[i]/2,Y[i]],[X[i]+w0[i]/2,Y[i]],[X[i+1]+w0[i+1]/2,Y[i+1]],[X[i+1]-w0[i+1]/2,Y[i+1]]]).__mul__(16).astype(np.int32),255,cv2.LINE_AA,4)
        ix=(np.arange(w)+int(x0+ox))%(W*SS); cov=m.astype(np.float32)/255; cur=img[:,ix]; img[:,ix]=cur*(1-cov)+T*cov
    # 地平線以下的遠地面：比霧暗一點，越近越明顯
    yy=np.linspace(e1,e0,H*SS)[:,None]; gd=np.clip(-(yy+1.0)/5,0,1)*.22; img=np.maximum(img,gd); a=cv2.resize(img,(W,H),interpolation=cv2.INTER_AREA); a=cv2.GaussianBlur(np.pad(a,((0,0),(8,8)),'wrap'),(0,0),.6)[:,8:-8]; print('遮蔽',np.percentile(a,[50,90,99]).round(3),a.max())
    cv2.imwrite(R+'/public/assets/tex/l4_far.webp',np.clip(a*4*255,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,90]); print('l4_far',os.path.getsize(R+'/public/assets/tex/l4_far.webp')//1024,'KB')
if __name__=='__main__': far() if 'far' in sys.argv else main()
