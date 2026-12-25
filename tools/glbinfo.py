import struct,json,sys
for f in sys.argv[1:]:
    d=open(f,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l]); n=j['nodes']
    par={c:i for i,x in enumerate(n) for c in x.get('children',[])}
    print('==',f.split('/')[-1]); js=set(j['skins'][0]['joints']) if j.get('skins') else set()
    def rec(i,dep):
        x=n[i]; tag='J' if i in js else ('M' if 'mesh' in x else '-')
        print('  '*dep+tag+' '+str(x.get('name')), end=';' if dep>40 else '\n')
        for c in x.get('children',[]): rec(c,dep+1)
    for r in j['scenes'][j.get('scene',0)]['nodes']: rec(r,0)
