import struct,json,sys
for f in sys.argv[1:]:
    d=open(f,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l]); acc=j['accessors']; bv=j['bufferViews']
    print('=====',f.split('/')[-1],len(d)//1000,'KB nodes',len(j['nodes']),'skins',[len(s['joints']) for s in j.get('skins',[])],'ext',j.get('extensionsUsed'))
    for a in j.get('animations',[]): print(' anim',a.get('name'),'ch',len(a['channels']),'dur',max(acc[s['input']]['max'][0] for s in a['samplers']))
    im=j.get('images',[]); tx=j.get('textures',[])
    def t(x):
        if not x: return None
        i=tx[x['index']]; s=i.get('source',i.get('extensions',{}).get('EXT_texture_webp',{}).get('source')); m=im[s]; o=bv[m['bufferView']]['byteLength']//1000 if 'bufferView' in m else m.get('uri'); return f"{s}:{o}K"
    for k,m in enumerate(j.get('materials',[])):
        p=m.get('pbrMetallicRoughness',{}); print(' mat',k,m.get('name'),'base',t(p.get('baseColorTexture')),'mr',t(p.get('metallicRoughnessTexture')),'n',t(m.get('normalTexture')),'e',t(m.get('emissiveTexture')),m.get('alphaMode'),p.get('baseColorFactor'))
    for i,n in enumerate(j['nodes']):
        if 'mesh' in n:
            m=j['meshes'][n['mesh']]
            for p in m['primitives']: print('  mesh',i,n.get('name'),'skin' if 'skin' in n else '-','tris',acc[p['indices']]['count']//3 if 'indices' in p else '?','verts',acc[p['attributes']['POSITION']]['count'],'mat',p.get('material'),[a for a in p['attributes'] if a not in('POSITION','NORMAL')])
