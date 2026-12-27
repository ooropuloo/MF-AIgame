"""抓 Objaverse 模型並把作者、授權寫進 assets_src/obja/credits.json。用法：obja_get.py <idx.pkl> <uid8> ..."""
import sys,pickle,os,json,urllib.request,time
from concurrent.futures import ThreadPoolExecutor
idx,ids=sys.argv[1],sys.argv[2:]; O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets_src','obja')
R={x[0][:8]:x for _,_,x in pickle.load(open(idx,'rb'))}
def g(i):
    x=R[i[:8]]; f=os.path.join(O,i[:8]+'.glb')
    if not os.path.exists(f):
        u=f"https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/{x[1]}/{x[0]}.glb"
        for t in range(3):
            try: b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 (generic-client)'}),timeout=80).read(); break
            except Exception as e: err=str(e); time.sleep(1)
        else: return i,err,x
        open(f+'.tmp','wb').write(b); os.replace(f+'.tmp',f)
    return i,os.path.getsize(f),x
with ThreadPoolExecutor(16) as ex: r=list(ex.map(g,ids))
cj=os.path.join(O,'credits.json'); c=json.load(open(cj,encoding='utf-8')) if os.path.exists(cj) else {}
for i,s,x in r:
    print(i,s if isinstance(s,str) else f'{s/1e6:.1f}MB',x[2],'|',x[8])
    if not isinstance(s,str): c[i]={'uid':x[0],'title':x[2],'author':x[8],'license':'CC BY 4.0' if x[3]=='by' else 'CC0 1.0','url':x[12]}
json.dump(c,open(cj,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
