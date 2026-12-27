"""抓 Poly Haven 模型（CC0，glTF 1k/2k）到 assets_src/ph/mdl/<id>/。"""
import sys,json,os,urllib.request
from concurrent.futures import ThreadPoolExecutor
O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','assets_src','ph','mdl'); H={'User-Agent':'Mozilla/5.0 (generic-client)'}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=60).read()
def files(i):
    j=json.loads(get('https://api.polyhaven.com/files/'+i))['gltf']; g=j[sys.argv[1]]['gltf']; r=[(g['url'],f'{O}/{i}/{i}.gltf')]+[(v['url'],f'{O}/{i}/{k}') for k,v in g['include'].items()]; return r
def dl(j):
    os.makedirs(os.path.dirname(j[1]),exist_ok=True)
    if not os.path.exists(j[1]): open(j[1],'wb').write(get(j[0]))
    return os.path.getsize(j[1])
with ThreadPoolExecutor(16) as ex: fs=[f for r in ex.map(files,sys.argv[2:]) for f in r]; print(len(fs),'files MB',sum(ex.map(dl,fs))/1e6)
