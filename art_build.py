"""Extract the art masters, measure registration points, and write the runtime manifest."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from art.people import build_people

ROOT = Path('art/sources/masters')
assets = {}
landmarks=json.loads(Path('landmarks.json').read_text())
layers = ['sky','cloud','far','vista','mid','side','surface','disc','module','belt','wheel','rim','props','people','traffic',
          'obstacles','environment','coins','player','nearProps','nearPeople','nearObstacles','foreground']

def master(name):
    return Image.open(ROOT/(name+'.png')).convert('RGBA')

def bounds(im):
    return im.getchannel('A').point(lambda a: 255 if a > 30 else 0).getbbox()

def fit_disc_edge(im):
    # Register the painted outer edge with the collision circle at every angle.
    pixels=np.asarray(im)
    center=(im.width-1)/2
    angles=np.arange(2048)*2*np.pi/2048
    radii=np.arange(int(center*.9),int(center)+1)[:,None]
    def index(v):
        return np.clip(np.rint(v).astype(int),0,im.width-1)
    alpha=pixels[index(center+radii*np.sin(angles)),index(center+radii*np.cos(angles)),3]
    edge=np.max(np.where(alpha>210,radii,0),axis=0)
    y,x=np.indices(pixels.shape[:2],dtype=float)
    dx,dy=x-center,y-center
    r=np.hypot(dx,dy)
    boundary=np.interp(np.arctan2(dy,dx),angles,edge,period=2*np.pi)
    # Only stretch the outer 15% so hubs and interior fittings stay registered.
    band=np.clip((r/center-.85)/.15,0,1)
    scale=1+band*(boundary-center-2)/np.maximum(r,1)
    result=pixels[index(center+dy*scale),index(center+dx*scale)].copy()
    result[:,:,3]=np.minimum(result[:,:,3],np.uint8(np.clip(center+.5-r,0,1)*255))
    return Image.fromarray(result)

def split_sheet(name,cols,rows):
    im=master(name)
    if name=='forest-office-course':
        im.putalpha(im.getchannel('A').point(lambda a:max(0,min(255,(a-229)*15))))
    if name=='forest-extra':
        # The pine overhangs the cave's column, while the stump reaches left of centre.
        w,h=im.size
        top=im.crop((0,0,w,round(h*.515)))
        pine=Image.new('L',top.size)
        ImageDraw.Draw(pine).polygon([(int(x*w),int(y*h)) for x,y in
            [(0,0),(.58,0),(.58,.16),(.45,.21),(.31,.30),(.31,.515),(0,.515)]],fill=255)
        pieces=[]
        for cut in (pine,ImageChops.invert(pine)):
            piece=top.copy()
            piece.putalpha(ImageChops.multiply(top.getchannel('A'),cut))
            pieces.append(piece)
        for l,r in [(0,.33),(.33,1)]:
            pieces.append(im.crop((int(l*w),top.height,int(r*w),h)))
        return [(piece.crop(bounds(piece)),(0,0)) for piece in pieces]
    if name=='city-landmarks':
        # Remove the pale semi-transparent matte between the cardstock pieces.
        im.putalpha(im.getchannel('A').point(lambda a: max(0,min(255,(a-203)*8))))
    alpha=np.asarray(im.getchannel('A'))>28
    def seams(n,counts):
        length=len(counts)
        cuts=[0]
        for i in range(1,n):
            mid=round(i*length/n)
            radius=round(length/n*.13)
            options=range(mid-radius,mid+radius+1)
            cuts.append(min(options,key=lambda pos:(counts[pos],abs(pos-mid))))
        return cuts+[length]
    x,y=seams(cols,alpha.sum(axis=0)),seams(rows,alpha.sum(axis=1))
    cells=[]
    for row in range(rows):
        for col in range(cols):
            part=im.crop((x[col],y[row],x[col+1],y[row+1]))
            l,t,r,b=bounds(part)
            cell=part.crop((l,t,r,b))
            # Erase neighbouring atlas ink across the transparent gutter.
            # Retain the original viewport so anchors and light maps still align.
            if name=='forest-landmarks' and row==1 and col==2:
                cell.paste((0,0,0,0),(0,0,round(cell.width*.23),cell.height))
            if name=='obstacle-forest-crossings' and row==1 and col==0:
                cell.paste((0,0,0,0),(round(cell.width*.935),0,cell.width,cell.height))
            cells.append((cell,(x[col]+l,y[row]+t)))
    return cells

def save(theme,folder,name,im,size,anchor=(.5,1),anim='static',**kwargs):
    key=f'{theme}.{name}'
    path=Path('assets')/theme/folder/(name+'.png')
    path.parent.mkdir(exist_ok=True,parents=True)
    im.save(path)
    assets[key]=dict(path=path.as_posix(),runtimePath=f'assets/finished/{key}.png',
                     sourceSize=im.size,displaySize=size,anchor=anchor,pivot=anchor,animation=anim,**kwargs)

def route_art():
    for theme in ('city','forest'):
        sheets={name:split_sheet('obstacle-'+theme+'-'+name,5,2) for name in ('ground','crossings')}
        for mark in landmarks:
            if 'atlasCell' not in mark: continue
            sheet,index=mark['atlasCell']
            name,w,h=mark[theme]
            feet=mark['feet'][theme]
            save(theme,'props',name,sheets[sheet][index][0],(w,h),((feet[0][0]+feet[-1][0])/2,1),feet=feet)
    rules=json.loads(Path('obstacles.json').read_text())
    def cut(sheet,cols,row_edge,index):
        row,col=divmod(index,cols)
        piece=sheet.crop((round(col*sheet.width/cols),row_edge if row else 0,
                          round((col+1)*sheet.width/cols),sheet.height if row else row_edge))
        # Suppress translucent atlas dust outside the colored paper contours.
        piece.putalpha(piece.getchannel('A').point(lambda a:max(0,min(255,(a-24)*255/231))))
        return piece.crop(bounds(piece))
    for theme,sheet,split in [('city','city-stacks',340),('forest','forest-piles',360)]:
        atlas=master(sheet)
        for spec in rules['types']:
            if spec.get('sheet'):continue
            name=spec[theme+'AssetId'].split('.')[1]
            save(theme,'obstacles',name,cut(atlas,3,split,spec['atlasIndex']),(spec['width'],spec['height']),anim='contact')
    coins=master('won-coins')
    for i,d in enumerate(rules['coinTrail']['denominations']):
        save('shared','coins','won-'+str(d['value']),cut(coins,2,600,i),(d['size'],d['size']),(.5,.5))

def write_manifest():
    assets.update(build_people())
    for mark in landmarks:
        if path := mark.get('openingSprite'):
            name, width, height = mark['city']
            feet = mark['feet']['city']
            pivot = [(feet[0][0] + feet[-1][0]) / 2, 1]
            with Image.open(path) as image:
                assets['city.' + name] = dict(path=path, runtimePath=path, sourceSize=image.size,
                    displaySize=[width, height], anchor=pivot, pivot=pivot, animation='static', feet=feet)
    for theme in ('city','forest'):
        cells=split_sheet(theme+'-office-course',3,2)
        for spec in json.loads(Path('obstacles.json').read_text())['types']:
            if spec.get('sheet')=='office-course':
                name=spec[theme+'AssetId'].split('.')[1]
                save(theme,'obstacles',name,cells[spec['atlasIndex']][0],(spec['width'],spec['height']),anim='contact')
    cars=split_sheet('city-cars',2,2)
    for (name,width,axles,axle_y,diameter),(im,_) in zip([
        ('car-taxi',250,[.206,.781],.803,.158),('car-post',241,[.246,.790],.837,.171),
        ('car-compact',196,[.195,.826],.795,.184)],cars[:3],strict=True):
        save('city','traffic',name,im,(width,width*im.height/im.width),(sum(axles)/2,1),'roll',
             axles=axles,axleY=axle_y,wheelDiameter=diameter)
    save('city','traffic','car-wheel',cars[3][0],(30,30),(.5,.5),'spin')
    pairs={k:k.replace('city.','forest.',1) for k in assets if k.startswith('city.') and k.replace('city.','forest.',1) in assets}
    pairs.update({'city.'+mark['city'][0]:('city.' if mark.get('openingSprite') else 'forest.')+mark['forest'][0]
                  for mark in landmarks if not mark.get('sourceOnly')})
    pairs.update({s['cityAssetId']:s['forestAssetId'] for s in json.loads(Path('obstacles.json').read_text())['types']})
    pairs.update({name:'forest.leaf' for name in ['city.truck','city.car-taxi','city.car-post','city.car-compact']})
    Path('manifest.json').write_text(json.dumps(dict(layers=layers,pairs=pairs,assets=assets),indent=2))

if '--people-only' in sys.argv:
    assets.update({k:v for k,v in json.loads(Path('manifest.json').read_text())['assets'].items() if '.person-' not in k})
    write_manifest()
    sys.exit()

if '--route-only' in sys.argv:
    old=json.loads(Path('manifest.json').read_text())['assets']
    assets.update({k:v for k,v in old.items() if '.obstacle-' not in k and not k.startswith('shared.documents-') and k not in ('city.side','city.arch','city.edge','shared.coin')})
    route_art()
    write_manifest()
    sys.exit()

for theme in ['city','forest']:
    cells=split_sheet(theme+'-atlas',3,3)
    for index,(name,folder,width) in enumerate([
        ('far','backgrounds',930),('mid','backgrounds',585),('side','backgrounds',370),
        ('arch','backgrounds',305),('edge','props',175),('cloud','backgrounds',170),
        ('house','props',44),('lamp','props',30),('module','machinery' if theme=='city' else 'planet',85)
    ]):
        if name in ('house','lamp') or (name=='module' and theme=='forest') or (theme=='city' and name in ('side','arch','edge')):
            continue
        im=cells[index][0]
        if name in ('far','mid'):
            panorama=master(theme+'-'+name)
            # Crop into both side edges for seamless mirrored parallax repeats.
            l,t,r,b=bounds(panorama)
            im=panorama.crop((l+4,t,r-4,b))
            width=960 if name=='far' else 920
            if theme=='forest' and name=='mid':
                rgb=np.asarray(im)[:,:,:3]
                white=(rgb.min(axis=2)>232).mean(axis=1)
                bottom=im.height
                while bottom>im.height*.8 and white[bottom-1]>.7:
                    bottom-=1
                im=im.crop((0,0,im.width,bottom-2))
            if name=='far':
                # Continue the distant layer below gaps in the middle skyline.
                extra=round(100*im.width/width)
                extended=Image.new('RGBA',(im.width,im.height+extra))
                extended.paste(im,(0,0))
                extended.paste(im.crop((0,im.height-50,im.width,im.height)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((im.width,extra)),(0,im.height))
                im=extended
        anchor=(.5,.5) if name=='module' else (.5,1)
        save(theme,folder,name,im,(width,width*im.height/im.width),anchor)
    save(theme,'backgrounds','sky',master(theme+'-sky').convert('RGB'),(960,540),(0,0))
    raw=master(theme+'-disc')
    body=fit_disc_edge(raw.crop(bounds(raw)).resize((1200,1200),Image.Resampling.LANCZOS))
    mask=Image.new('L',body.size)
    ImageDraw.Draw(mask).ellipse((0,0,1199,1199),fill=255)
    body.putalpha(ImageChops.multiply(body.getchannel('A'),mask))
    if theme=='forest':
        # Pack a full sequence of paper colours into the visible upper cap.
        y,x=np.indices((1200,1200),dtype=float)
        u,v=(x-599.5)/599.5,(y-599.5)/599.5
        band=(v+1)/.69
        source_v=-.84+1.68*(1-np.abs(1-band%2))
        chord=np.sqrt(np.maximum(.0001,1-v*v))
        source_u=.94*np.clip(u/chord,-1,1)*np.sqrt(1-source_v*source_v)
        sx=np.rint(599.5*(1+source_u)).astype(int)
        sy=np.rint(599.5*(1+source_v)).astype(int)
        paper=Image.fromarray(np.asarray(body)[sy,sx])
        interior=Image.fromarray(np.uint8(255*np.clip((.981-np.hypot(u,v))/.008,0,1)))
        body=Image.composite(paper,body,interior)
    # Front face is the interior sheet. The road/grass now lives on its own top surface.
    cut=78 if theme=='city' else 13
    body=body.crop((cut,cut,1200-cut,1200-cut)).resize((1200,1200),Image.Resampling.LANCZOS)
    body.putalpha(mask)
    save(theme,'planet','disc',body,(662,662),(.5,.5),'orbit' if theme=='city' else 'level paper layers')
    top=master(theme+'-surface').convert('RGB').resize((1024,224),Image.Resampling.LANCZOS)
    save(theme,'planet','surface',top,(160,32),(0,0),'circumferential texture')
    # Tinted physical paper fibres and four thin cut edges form the front lip.
    stock=Image.open('art/materials/'+('board' if theme=='city' else 'edge')+'_albedo.png').convert('L').resize((1200,1200))
    y,x=np.indices((1200,1200))
    depth=599.5-np.hypot(x-599.5,y-599.5)
    palette=np.array([[202,202,190],[157,151,140],[191,184,169],[112,105,97]] if theme=='city' else
                     [[168,184,93],[207,178,112],[174,142,94],[141,114,83]])
    plies=palette[np.clip((depth/3).astype(int),0,3)]
    grain=(np.asarray(stock,dtype=float)-np.asarray(stock).mean())*.48
    rgb=np.uint8(np.clip(plies+grain[:,:,None],0,255))
    rim=Image.fromarray(rgb).convert('RGBA')
    rim.putalpha(Image.fromarray(np.uint8(255*np.minimum(np.clip(depth+.5,0,1),np.clip(13-depth,0,1)))))
    save(theme,'planet','rim',rim,(662,662),(.5,.5),'orbit')
    vista=master(theme+'-vista')
    vista=vista.crop(bounds(vista))
    # Dissolve the lateral ends into the distant skyline.
    fade=np.minimum(np.arange(vista.width)+1,np.arange(vista.width,0,-1))/(vista.width*.08)
    vista.putalpha(Image.fromarray((np.asarray(vista.getchannel('A'))*fade.clip(0,1)).astype(np.uint8)))
    save(theme,'backgrounds','vista',vista,(715,715*vista.height/vista.width))
    sprites=split_sheet(theme+'-landmarks',4,2)+split_sheet(theme+'-extra',2,2)
    for mark,(sprite,_) in zip((m for m in landmarks if 'atlasCell' not in m and 'openingSprite' not in m),sprites,strict=True):
        if mark.get('sourceOnly'): continue
        name,width,height=mark[theme]
        feet=mark['feet'][theme]
        anchor=((feet[0][0]+feet[-1][0])/2,1)
        save(theme,'props',name,sprite,(width,height),anchor,feet=feet)

# Grip centres measured on the individual transparent cutouts.
for theme,sheet,height,grips in [
    ('city','adult',145,[(49,147),(46,145),(47,147),(48,146),(47,147),(50,150)]),
    ('forest','child',101,[(43,197),(42,197),(42,198),(42,197),(43,198),(37,197)])
]:
    cells=split_sheet(sheet,3,2)
    factor=height/cells[0][0].height
    for index,((im,_),(gx,gy)) in enumerate(zip(cells,grips)):
        hand=(gx/im.width,gy/im.height)
        # The common line from planted foot to fist keeps both rigs registered
        # while scaling around their soles during a theme transition.
        anchor=((gx+.15*(im.height-gy))/im.width,1)
        save(theme,'player','pose'+str(index),im,(im.width*factor,im.height*factor),anchor,
             ['stride','passing','stride','passing','jump','land'][index],hand=hand)

items=split_sheet('shared-atlas',2,2)
for (im,_),(theme,folder,name,width,anchor) in zip(items,[
    ('shared','player','umbrella',85,(395/549,438/572)),('shared','coins','coin',40,(.5,.5)),
    ('city','machinery','wheel',59,(.5,.5)),('forest','planet','wheel',22,(.5,.5))
]):
    if theme!='forest' and name!='coin':
        save(theme,folder,name,im,(width,width*im.height/im.width),anchor)
belt=master('belt')
belt=belt.crop(bounds(belt))
save('city','machinery','belt',belt,(108,32),(.5,.5),'moving belt')
w,h=belt.size
save('city','machinery','tread',belt.crop((w*.39,h*.05,w*.48,h*.12)),(24,2.5),(0,0),'loop')
atlas=master('passage')
def passage_piece(box):
    piece=atlas.crop(tuple(round(v*atlas.width/810) for v in box))
    return piece.crop(bounds(piece))

for theme,name,box,size,anchor in [
    ('city','truck',(341,38,628,185),(77,34),(.5,1)),
    ('city','tire',(636,31,805,210),(17,17),(.5,.5)),
    ('forest','leaf',(347,240,577,345),(32,14),(.5,1))
]:
    save(theme,'passage',name,passage_piece(box),size,anchor)
route_art()
fan=master('fan')
save('city','props','fan',fan.crop(bounds(fan)),(32,32),(.5,.5),'spin')
write_manifest()
