"""抓 Poly Haven 材質（CC0）到 assets_src/ph/tex/<id>/，並記錄實際尺寸。用法：get_tex.py <2k|4k> id ..."""
import sys,json,os,urllib.request,time
from concurrent.futures import ThreadPoolExecutor
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','assets_src','ph','tex')
H={'User-Agent':'Mozilla/5.0 (generic-client)'}
def get(u):
    for t in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=60).read()
        except Exception as e: err=e; time.sleep(1)
    raise err
res=sys.argv[1]
def meta(i): return i,json.loads(get(f'https://api.polyhaven.com/files/{i}')),json.loads(get(f'https://api.polyhaven.com/info/{i}'))
jobs=[]
with ThreadPoolExecutor(12) as ex:
    for i,f,inf in ex.map(meta,sys.argv[2:]):
        d=os.path.join(O,i); os.makedirs(d,exist_ok=True)
        m={}
        for k,v in f.items():
            kl=k.lower(); n={'diffuse':'diff','nor_gl':'nor','arm':'arm','displacement':'disp','rough':'rough','ao':'ao'}.get(kl) or ('diff' if kl.startswith(('diff','col')) and 'diff' not in m else None)
            if n and res in v:
                fm=v[res]; u=(fm.get('jpg') or fm.get('png'))['url']; m[n]=u
        if 'arm' in m: m.pop('rough',None); m.pop('ao',None)
        json.dump({'id':i,'mm':inf.get('dimensions'),'authors':list((inf.get('authors') or {}).keys()),'maps':m},open(os.path.join(d,'info.json'),'w'))
        print(i,inf.get('dimensions'),list(m)); jobs+=[(u,os.path.join(d,n+os.path.splitext(u)[1])) for n,u in m.items()]
    def dl(j):
        if not os.path.exists(j[1]): b=get(j[0]); open(j[1],'wb').write(b)
        return os.path.getsize(j[1])
    print('MB',sum(ex.map(dl,jobs))/1e6)
