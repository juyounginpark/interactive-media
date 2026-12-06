"""Build aligned structural relief maps and cached Pixi lighting plates from the project root."""
import base64
import io
import json
import math
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from playwright.sync_api import sync_playwright

out=Path('assets/lighting')
out.mkdir(exist_ok=True)
cfg=json.loads(Path('lighting.json').read_bytes())
manifest=json.loads(Path('manifest.json').read_bytes())['assets']
relief=['shared.umbrella',*sorted(k for k in manifest if k.startswith('shared.won-')),'city.wheel','city.module','city.disc','forest.disc',
        'forest.umbrellaPine','forest.side','forest.hollowTrunk']
def url(im):
    b=io.BytesIO();im.save(b,'PNG')
    return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
def unpack(data):
    return Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).copy()

def structure(key,im):
    w,h=im.size
    y,x=np.mgrid[0:h,0:w];x=x/(w-1);y=y/(h-1)
    def dome(cx,cy,rx,ry):
        return np.sqrt(np.maximum(0,1-((x-cx)/rx)**2-((y-cy)/ry)**2))
    def pipe(ax,ay,bx,by,r):
        dx,dy=bx-ax,by-ay
        t=np.clip(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1)
        return np.sqrt(np.maximum(0,1-((x-ax-dx*t)**2+(y-ay-dy*t)**2)/r**2))
    alpha=im.getchannel('A')
    body=np.asarray(alpha.filter(ImageFilter.GaussianBlur(max(2,w*.009))))/255
    height=.16+.31*body
    if key=='shared.umbrella':
        height+=.29*dome(.42,.28,.67,.56)
        for px,py in [(0,.68),(.24,.47),(.56,.3),(.88,.15)]:
            height+=.09*pipe(.14,.06,px,py,.018)
    elif key=='city.wheel' or key.startswith('shared.won-'):
        r=np.hypot(x-.5,y-.5)
        height+=.18*np.exp(-((r-.39)/.028)**2)+.22*dome(.5,.5,.19,.19)
    elif key=='city.module':
        for a in [(.15,.1,.52,.1,.058),(.15,.1,.15,.65,.052),(.55,.25,.89,.25,.053),(.48,.71,.84,.71,.14)]:
            height+=.24*pipe(*a)
    elif key=='city.disc':
        for a in [(.30,.18,.46,.18,.075),(.847,.32,.847,.66,.073),(.19,.66,.19,.91,.037),(.38,.76,.70,.76,.035)]:
            height+=.23*pipe(*a)
        for a in [(.535,.515,.14,.14),(.29,.61,.09,.09)]:height+=.15*dome(*a)
    elif key=='forest.disc':
        for cy in [.09,.15,.22,.30,.38,.52,.67,.81]:
            height+=.12*np.exp(-((y-cy-.013*np.sin(10*x))/.009)**2)
    else:
        height+=.23*pipe(.37,.96,.46,.40,.065)
        for a in [(.31,.30,.24,.19),(.50,.23,.26,.18),(.73,.31,.23,.14)]:height+=.16*dome(*a)
    height=np.clip(height,0,1)*np.asarray(alpha)/255
    gray=Image.fromarray(np.uint8(height*255))
    ao=np.clip((np.asarray(gray.filter(ImageFilter.GaussianBlur(max(3,w*.015)))).astype(float)-height*255)*3.4,0,175)
    gray=gray.convert('RGBA');gray.putalpha(alpha)
    occ=Image.fromarray(np.uint8(255-ao)).convert('RGBA');occ.putalpha(alpha)
    return gray,occ

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page();page.goto(os.getenv('PAPER_GAME_ORIGIN','http://127.0.0.1:8765')+'/lighting.json')
    page.evaluate('window.THREE={}')
    for script in ['/art/tools/normalmap-online/NormalMapShader.js','/node_modules/pixi.js/dist/pixi.min.js','/node_modules/pixi-filters/dist/pixi-filters.js','/art/lighting_baker.js']:
        page.add_script_tag(url=script)
    page.evaluate('initBaker()')
    for key in relief:
        im=Image.open(manifest[key]['path']).convert('RGBA')
        height,ao=structure(key,im)
        height.save(out/(key+'.height.png'));ao.save(out/(key+'.ao.png'))
        normal=unpack(page.evaluate('normalFromHeight',url(height)))
        normal.putalpha(im.getchannel('A'));normal.save(out/(key+'.normal.png'))
    for key,points in cfg['emitters'].items():
        im=Image.open(manifest[key]['runtimePath']).convert('RGBA')
        w,h=im.size;y,x=np.mgrid[0:h,0:w];x=x/w;y=y/h
        light=np.zeros((h,w));emission=light.copy()
        dw,dh=manifest[key]['displaySize']
        normal=None
        if key in relief:
            normal=np.asarray(Image.open(out/(key+'.normal.png'))).astype(float)/255
        for cx,cy,rx,ry,radius in points:
            dist=((x-cx)/rx)**2+((y-cy)/ry)**2
            emission=np.maximum(emission,np.clip(1.4-dist,0,1))
            # Irradiance from a lamp slightly above the card. Position, radius
            # and gradients are calculated in logical pixels, including on the disc.
            dx=(cx-x)*dw;dy=(cy-y)*dh
            radius*=cfg['lamps']['spread']
            depth=max(6,radius*.24)
            atten=np.maximum(0,1-np.hypot(dx,dy)/radius)**2
            facing=1
            if normal is not None:
                lateral=(2*normal[:,:,0]-1)*dx+(2*normal[:,:,1]-1)*dy
                facing=np.clip((lateral*cfg['surface']['normalStrength']+normal[:,:,2]*depth)/
                               np.sqrt(dx**2+dy**2+depth**2),0,1)
            light=np.maximum(light,atten*(.25+.75*facing))
        # Window mullions and the paper housing occlude the luminous aperture.
        rgb=np.asarray(im)[:,:,:3].astype(float)
        if key=='city.side':emission*=np.clip((rgb[:,:,0]-rgb[:,:,2]-4)/37,0,1)
        emission*=np.asarray(im.getchannel('A'))/255
        mask=Image.new('RGBA',im.size,'white');mask.putalpha(Image.fromarray(np.uint8(emission*255)))
        mask.save(out/(key+'.emission.png'))
        lm=Image.fromarray(np.uint8(light*255)).convert('RGB');lm.save(out/(key+'.lightmap.png'))
        luminous=Image.new('RGB',im.size,'black')
        luminous.paste('white',(0,0,w,h),mask.getchannel('A'))
        for mode,src in [('light',im),('bloom',luminous)]:
            baked=unpack(page.evaluate('filterPlate',[mode,url(src),url(lm)]))
            if mode=='light':
                amount=np.asarray(baked.convert('L')).astype(float)*1.5
                baked=Image.new('RGBA',im.size,'white')
                baked.putalpha(Image.fromarray(np.uint8(np.clip(amount,0,255)*np.asarray(im.getchannel('A'))/255)))
            else:
                glow=baked.convert('L')
                baked=Image.new('RGBA',im.size,'white');baked.putalpha(glow)
            baked.save(out/(key+'.'+mode+'.png'))
    angle=-math.degrees(math.atan2(-cfg['sun']['x'],-cfg['sun']['y']))
    ray=unpack(page.evaluate('filterPlate',['rays',url(Image.new('RGBA',(960,540),'black')),None,angle]))
    ray.convert('L').save(out/'godray.png')
    (out/'index.json').write_text(json.dumps(dict(relief=relief,emitters=list(cfg['emitters'])),indent=2))
