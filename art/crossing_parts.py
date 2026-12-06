"""Isolate the printed facades, headers and lining stock from the two art masters."""
from pathlib import Path

import numpy as np
from PIL import Image


def crossing_parts():
    masters = Path('art/sources/masters')
    sheet = Image.open(masters/'crossing-facades.png').convert('RGBA')
    rows = [
        [('city','bridge-side'),('city','platform-side'),('forest','platform-side'),('forest','bridge-side')],
        [('city','rail-head'),('city','pipe-head'),('city','shutter-head'),('city','wash-head')],
        [('forest','rail-head'),('forest','pipe-head'),('forest','shutter-head'),('forest','awning-head')],
    ]
    row_edges = [0,398,756,sheet.height]
    for row,items in enumerate(rows):
        for col,(theme,name) in enumerate(items):
            cell = sheet.crop((col*362,row_edges[row],(col+1)*362,row_edges[row+1]))
            rgba = np.array(cell)
            # The master carries a nearly opaque off-white studio backing, including
            # inside the trusses. Recover coverage from its neutral paper colour.
            minimum = rgba[:,:,:3].min(axis=2).astype(float)
            coverage = np.clip((244-minimum)/26,0,1)
            for channel in range(3):
                ink = rgba[:,:,channel].astype(float)
                rgba[:,:,channel] = np.clip((ink-250*(1-coverage))/np.maximum(coverage,.01),0,255)
            rgba[:,:,3] = np.rint(255*coverage)
            piece = Image.fromarray(rgba)
            piece = piece.crop(piece.getbbox())
            size = (132,222) if row==0 else (86,{'shutter-head':48,'rail-head':42,'awning-head':34}.get(name,38))
            yield theme,name,piece,size

    stock = Image.open(masters/'tunnel-stock.png').convert('RGBA')
    for i,(theme,name) in enumerate([('city','tunnel-lining'),('forest','tunnel-lining'),
                                     ('city','tunnel-roof'),('forest','tunnel-roof')]):
        x,y = (i%2)*stock.width//2,(i//2)*stock.height//2
        piece = stock.crop((x+3,y+3,x+stock.width//2-3,y+stock.height//2-3))
        yield theme,name,piece,(252,180 if name=='tunnel-lining' else 75)
