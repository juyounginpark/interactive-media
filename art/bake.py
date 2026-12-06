"""Run from the game folder with localhost:8765 and npm ci available."""
import base64
import io
import os
import tempfile
import argparse
import json
from pathlib import Path
import zlib

import numpy as np
from PIL import Image, ImageOps, ImageFilter
from playwright.sync_api import sync_playwright

settings = json.loads(Path('effects.json').read_text())
manifest = json.loads(Path('manifest.json').read_text())
paper = Image.open('art/sources/Paper001_1K-JPG_Color.jpg').convert('L')
output = Path('assets/finished')
output.mkdir(exist_ok=True)
materials = Path('art/materials')
obstacle_types = json.loads(Path('obstacles.json').read_text())['types']
outlined_assets = {s[t+'AssetId'] for s in obstacle_types for t in ('city','forest')}
ground_art = outlined_assets
parser=argparse.ArgumentParser()
selection=parser.add_mutually_exclusive_group()
selection.add_argument('--ground-only',action='store_true',help='Bake ground obstacles only')
selection.add_argument('--center-only',action='store_true',help='Bake centreline obstacles only')
selection.add_argument('--obstacles-only',action='store_true',help='Bake all obstacle cutouts')
selection.add_argument('--route-only',action='store_true',help='Bake document stacks and relocated roadside cutouts')
selection.add_argument('--people-only',action='store_true',help='Bake the roadside cast, furniture and pedestrian frames')
selection.add_argument('--course-additions',action='store_true',help='Bake new traffic and paired office/forest obstacles')
options=parser.parse_args()
selected_assets=None
if options.people_only: selected_assets={k for k in manifest['assets'] if '.person-' in k}
if options.course_additions:
    selected_assets={k for k in manifest['assets'] if k.startswith(('city.car-','city.office-','forest.grove-'))}
if options.ground_only: selected_assets=ground_art
if options.obstacles_only: selected_assets=outlined_assets
if options.center_only:
    selected_assets=outlined_assets
if options.route_only:
    selected_assets=outlined_assets | {k for k in manifest['assets'] if '.verge-' in k or k.startswith('shared.won-')}

def material_for(key):
    theme, name = key.split('.')
    if name == 'rim': return 'edge'
    if name in ('module','wheel','disc','belt','tread') and theme == 'city': return 'metal'
    if name in ('side','mid') and theme == 'city': return 'concrete'
    if theme == 'city' and name not in ('torso','leg0','leg1'): return 'board'
    if theme == 'forest' and name not in ('torso','leg0','leg1'): return 'tissue'
    return 'fiber'

def grain(im, key, width):
    w,h = im.size
    family = material_for(key)
    tile = Image.open(materials/(family+'_albedo.png')).convert('L').resize((512,512))
    texture = Image.blend(ImageOps.autocontrast(paper).resize(tile.size),ImageOps.autocontrast(tile),.34)
    size = max(24,round(settings['grainTileWidth']*w/width))
    tile = np.asarray(texture.resize((size,size)))
    seed = zlib.crc32(key.encode())
    if seed%2: tile=tile.T
    grain = tile[(np.arange(h)[:,None]+seed%size)%size,(np.arange(w)+seed//size%size)%size].astype(float)
    rgba = np.array(im)
    strength = settings['paperTextureStrength']
    if '.person-' in key: strength *= settings['peopleGrainMultiplier']
    if '.pose' in key: grain[:round(h*.47)] = tile.mean()
    rgba[:,:,:3] = np.clip(rgba[:,:,:3]+(grain-tile.mean())[:,:,None]*strength,0,255)
    return Image.fromarray(rgba)

def collage_backing(im,key,display):
    """Die-cut two sheets around the alpha, with feathered pulp at the cut."""
    w,h=im.size
    dw,dh=display
    if key in ground_art:
        # These prints run across the full road. Baking at collision height
        # makes a five-pixel puddle acquire a broad rectangular paper mat.
        dw=max(64,dw)
        dh=max(dh,dw*h/w*.75)
    # Work in display space so a large portal and a small end post have a
    # comparable paper edge, independent of source PNG resolution.
    edge=min(1.8,.28+.065*min(dw,dh))
    margin=edge*1.65
    xpad=margin/dw;ypad=min(.21,margin/dh)
    px,py=max(1,round(w*xpad)),max(1,round(h*ypad))
    subject=Image.new('RGBA',im.size)
    subject.alpha_composite(im.resize((w-2*px,h-2*py),Image.Resampling.LANCZOS),(px,py))
    scale=4
    sz=(round(dw*scale),round(dh*scale))
    a=subject.getchannel('A').resize(sz,Image.Resampling.LANCZOS)
    # A soft distance contour avoids the square corners of a box dilation.
    # Isolated spray flecks keep their own alpha instead of receiving a large mat.
    solid=a.filter(ImageFilter.GaussianBlur(.48*scale)).point(lambda v:255 if v>112 else 0)
    fringe=np.asarray(solid.filter(ImageFilter.GaussianBlur(edge*scale)),dtype=float)
    tile=np.asarray(ImageOps.autocontrast(paper).resize((177,177)),dtype=float)/255
    yy,xx=np.indices((sz[1],sz[0]));seed=zlib.crc32(key.encode())
    grain=tile[(yy+seed//177)%177,(xx+seed)%177]
    mask=Image.fromarray(np.uint8(np.clip((fringe-34+(grain-.5)*26)*9,0,255)))
    def sheet(color,alpha):
        tint=np.clip(np.array(color)+(grain[:,:,None]-.5)*36,0,255).astype('uint8')
        stock=Image.fromarray(tint).convert('RGBA');stock.putalpha(alpha);return stock
    kraft=Image.new('RGBA',sz);kraft.alpha_composite(sheet([134,102,72],mask),(1,max(1,round(edge*1.6))))
    kraft.alpha_composite(sheet([243,226,190],mask))
    result=kraft.resize(im.size,Image.Resampling.LANCZOS)
    result.alpha_composite(subject);return result

with tempfile.TemporaryDirectory(dir=output) as pending, sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page()
    page.goto(os.environ.get('PAPER_GAME_ORIGIN','http://127.0.0.1:8765')+'/effects.json')
    for src in ['pixi.js/dist/pixi.min.js','pixi-filters/dist/pixi-filters.js']:
        page.add_script_tag(url='/node_modules/'+src)
    page.evaluate("""async()=>{window.app=new PIXI.Application();await app.init({preference:'webgl',width:32,height:32,backgroundAlpha:0,antialias:true,autoStart:false});}""")
    records = {k:(v['path'],v['displaySize'][0]) for k,v in manifest['assets'].items()}
    records['fx.spark']=('assets/shared/particles/spark_07.png',12)
    for key,(src,width) in records.items():
        if selected_assets is not None and key not in selected_assets: continue
        theme,name=key.split('.')
        im=Image.open(src).convert('RGBA')
        if name not in ('sky','cloud','spark'):
            im=grain(im,key,{'disc':660,'rim':660,'side':500,'far':950,'mid':570}.get(name,width))
        if key in outlined_assets:
            im=collage_backing(im,key,manifest['assets'][key]['displaySize'])
        buf=io.BytesIO();im.save(buf,format='PNG')
        data='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()
        result=page.evaluate("""async ([data,t,n,c])=>{
          const image=new Image();image.src=data;await image.decode();
          const tex=PIXI.Texture.from(image),s=new PIXI.Sprite(tex),f=PIXI.filters,filters=[];
          if(['city','forest'].includes(t)&&!n.startsWith('pose'))
            filters.push(new f.AdjustmentFilter(c[t+'ColorAdjustment']));
          if(n.startsWith('won-')||['wheel','rim'].includes(n))filters.push(new f.BevelFilter({rotation:45,thickness:c.bevelThickness,lightAlpha:.16,shadowAlpha:.12}));
          if(n.startsWith('person-')&&!n.endsWith('-arm'))filters.push(new f.BevelFilter({rotation:45,thickness:.85,lightAlpha:.19,shadowAlpha:.13}));
          if(n.startsWith('won-'))filters.push(new f.DropShadowFilter({offset:{x:2,y:2},blur:1.5,alpha:c.shadowOpacity}));
          if(n==='far')filters.push(new PIXI.BlurFilter({strength:c.backgroundBlur,quality:2}));
          if(n==='spark')filters.push(new f.AdvancedBloomFilter({threshold:.35,bloomScale:c.bloomStrength,blur:2,brightness:1}));
          s.filters=filters;app.renderer.resize(image.width,image.height);app.renderer.render(s);
          const out=app.renderer.extract.canvas({target:s,frame:new PIXI.Rectangle(0,0,image.width,image.height)}).toDataURL();
          s.destroy();tex.destroy(true);filters.forEach(f=>f.destroy());return out.split(',')[1];
        }""",[data,theme,name,settings])
        (Path(pending)/(key+'.png')).write_bytes(base64.b64decode(result))
    browser.close()
    for file in Path(pending).iterdir(): file.replace(output/file.name)

