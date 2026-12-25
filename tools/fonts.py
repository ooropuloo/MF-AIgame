# -*- coding: utf-8 -*-
"""把思源黑體切成遊戲真的用到的字，三個字重各一檔。改了任何顯示文字就重跑一次。
   python tools/fonts.py"""
import re, glob, sys, io, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
txt = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(R + '/src/**/*.js', recursive=True) + [R + '/index.html'])
chars = set(re.sub(r'[\x00-\x1f]', '', txt)) | set(chr(c) for c in range(32, 127)) | set('，。、！？：；「」『』（）—…％＋－／０１２３４５６７８９　')
out = R + '/public/assets/fonts'; os.makedirs(out, exist_ok=True)
for w in (500, 700, 900):
    f = TTFont(R + '/assets_src/fonts/NotoSansTC.ttf'); f = instancer.instantiateVariableFont(f, {'wght': w})
    o = subset.Options(); o.layout_features = ['kern', 'palt', 'halt']; o.hinting = False; o.desubroutinize = True; o.name_IDs = [0, 1, 2, 13, 14]; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f); f.flavor = 'woff'; p = f'{out}/zh-{w}.woff'; f.save(p); print(p, len(chars), os.path.getsize(p) // 1024, 'KB')
