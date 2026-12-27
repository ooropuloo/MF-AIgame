import sys
from PIL import Image,ImageDraw
out,cols,w,h=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); fs=sys.argv[5:]
o=Image.new('RGB',(cols*w,-(-len(fs)//cols)*h))
for i,f in enumerate(fs):
    try: im=Image.open(f).convert('RGB').resize((w,h),Image.LANCZOS)
    except Exception as e: print(f,e); continue
    o.paste(im,((i%cols)*w,(i//cols)*h)); ImageDraw.Draw(o).text(((i%cols)*w+6,(i//cols)*h+h-16),f.replace('\\','/').split('/')[-1][:-4],fill=(255,230,90))
o.save(out)
