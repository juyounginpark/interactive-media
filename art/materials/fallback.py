"""Derive six albedo tiles from Paper 001 with the palette and grain direction of each graph."""
import json
from pathlib import Path
from PIL import Image, ImageOps, ImageFilter
root=Path(__file__).resolve().parent
paper=ImageOps.autocontrast(Image.open(root.parent/'sources/Paper001_1K-JPG_Color.jpg').convert('L')).resize((512,512))
for graph in root.glob('*.ptex'):
    nodes=json.loads(graph.read_text())['nodes']
    noise=nodes[0]['parameters']
    gradient=nodes[1]['parameters']['gradient']['points']
    rgb=[tuple(round(c[k]*255) for k in 'rgb') for c in gradient]
    aligned=paper.resize((int(noise['scale_x']*3),int(noise['scale_y']*3))).resize(paper.size,Image.Resampling.BICUBIC)
    grain=Image.blend(paper,aligned,.36)
    ImageOps.colorize(grain,*rgb).save(root/(graph.stem+'_albedo.png'))

