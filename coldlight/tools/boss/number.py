# -*- coding: utf-8 -*-
"""砲塔編號 07（模板噴字）。字型 Barlow Condensed（OFL），從 @fontsource 的 woff 轉。"""
import sys, io, glob, os
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); f = [p for p in glob.glob(R + '/node_modules/@fontsource/barlow-condensed/files/*latin-700-normal.woff') if 'ext' not in p][0]
t = TTFont(f); t.flavor = None; b = io.BytesIO(); t.save(b); b.seek(0); im = Image.new('L', (1024, 512), 0); d = ImageDraw.Draw(im); F = ImageFont.truetype(b, 560); x0, y0, x1, y1 = d.textbbox((0, 0), '07', font=F); d.text(((1024 - x1 - x0) / 2, (512 - y1 - y0) / 2), '07', font=F, fill=255)
for x in (1024 // 2 - (x1 - x0) // 4 - 9, 1024 // 2 + (x1 - x0) // 4 - 9): d.rectangle((x, 0, x + 17, 512), fill=0)   # 模板的橋
im.save(sys.argv[1]); print('number', f.split('/')[-1], (x1 - x0, y1 - y0))
