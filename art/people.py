"""Split the generated people masters and register each paper piece at game scale."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


SOURCE = Path('art/sources/people')
LEADS = ['deskHost', 'speaker', 'passenger', 'clerk', 'whisperer', 'caller', 'carrier', 'photographer']
COMPANY = ['listener', 'latecomer', 'giverLeft', 'giverRight', 'poser', 'newcomer']
PROPS = ['table', 'bench', 'book', 'bag']
HEIGHTS = {
    'city': [126, 128, 95, 117, 119, 129, 117, 125, 122, 124, 127, 121, 122, 121],
    'forest': [119, 121, 94, 116, 59, 114, 78, 124, 60, 79, 125, 118, 80, 83],
}

# Hand-facing side, sleeve hinge (in trimmed image UV), vertical silhouette
# limits. A few pixels of sleeve underlap the rotating paper joint.
SLEEVES = {
    'city': {'deskHost':(1,.57,.29,.215,.36), 'speaker':(-1,.47,.265,.12,.33),
             'passenger':(1,.63,.35,.24,.55), 'clerk':(1,.60,.31,.22,.39),
             'caller':(-1,.41,.30,.20,.39), 'giverLeft':(1,.42,.32,.18,.43),
             'giverRight':(-1,.52,.37,.24,.46), 'photographer':(1,.58,.27,.035,.34)},
    'forest': {'deskHost':(1,.57,.405,.29,.51), 'speaker':(1,.64,.34,.105,.405),
               'passenger':(1,.60,.46,.33,.56), 'clerk':(1,.69,.36,.15,.65),
               'whisperer':(1,.60,.43,.20,.52), 'photographer':(1,.62,.30,.06,.36),
               'giverLeft':(1,.59,.33,.23,.42), 'giverRight':(-1,.51,.39,.26,.49)}
}

# Face-only print registration on the city masters, including each gait frame.
# Coordinates refer to the trimmed original before separating any sleeve.
CITY_FACES = [
    (.39,.04,.62,.225),(.52,.035,.80,.225),(.325,.045,.525,.245),(.315,.025,.54,.235),
    (.59,.025,.925,.24),(.395,.035,.665,.235),(.41,.03,.705,.235),(.18,.03,.425,.22),
    (.012,.025,.34,.216),(.124,.035,.318,.23),(.09,.028,.276,.188),(.545,.027,.795,.23),
    (.365,.008,.62,.18),(.418,.032,.83,.22),
    (.43,.05,.725,.245),(.44,.05,.89,.25),(.39,.053,.71,.26),(.31,.045,.925,.27),
    (.345,.052,.67,.275),(.44,.05,.905,.27),(.4,.052,.71,.28),(.398,.05,.905,.275)
]

def black_paper_face(im, face):
    x0,y0,x1,y1=(round(v*n) for v,n in zip(face,[im.width,im.height]*2))
    # Stamp a stable 5-by-5 charcoal paper mosaic. The same blocks follow
    # the face on every stride; transparent pixels keep their original alpha.
    ink=np.array(im)
    edges_x=np.linspace(x0,x1,6).round().astype(int)
    edges_y=np.linspace(y0,y1,6).round().astype(int)
    tones=((22,34,28,18,31),(32,16,38,24,16),(17,29,19,37,24),
           (32,20,35,15,30),(22,33,17,28,21))
    for row in range(5):
        for col in range(5):
            a=tones[row][col]
            ink[edges_y[row]:edges_y[row+1],edges_x[col]:edges_x[col+1],:3]=(a,a+1,a+2)
    return Image.fromarray(ink)

def split_sleeve(im, joint):
    side,u,v,top,bottom=joint
    def region(edge):
        mask=Image.new('L',im.size)
        lo,hi=sorted((edge,1 if side>0 else 0))
        ImageDraw.Draw(mask).rectangle((round(lo*im.width),round(top*im.height),
            round(hi*im.width),round(bottom*im.height)),fill=255)
        return mask
    arm=Image.new('RGBA',im.size)
    arm.paste(im,(0,0),region(u-side*.026))
    box=arm.getbbox()
    base=im.copy()
    base.paste((0,0,0,0),(0,0,im.width,im.height),region(u+side*.025))
    anchor=[(u*im.width-box[0])/(box[2]-box[0]),(v*im.height-box[1])/(box[3]-box[1])]
    return base,arm.crop(box),anchor


def cells(sheet):
    im = Image.open(SOURCE / (sheet + '.png')).convert('RGBA')
    alpha = im.getchannel('A').point(lambda a: max(0, min(255, (a-18)*255/229)))
    im.putalpha(alpha)
    ink = np.array(alpha) > 40

    def gutter(counts, fraction, margin):
        center = round(len(counts)*fraction)
        radius = round(margin*len(counts))
        return min(range(center-radius, center+radius), key=lambda i: (counts[i], abs(i-center)))

    cut = gutter(ink.sum(axis=1), .5, .08)
    result = []
    for top, bottom in [(0, cut), (cut, im.height)]:
        counts = ink[top:bottom].sum(axis=0)
        xs = [0] + [gutter(counts, i/4, .055) for i in range(1, 4)] + [im.width]
        for left, right in zip(xs, xs[1:]):
            cell = im.crop((left, top, right, bottom))
            bounds = cell.getchannel('A').point(lambda a: 255 if a > 44 else 0).getbbox()
            result.append(cell.crop(bounds))
    return result


def build_people():
    entries = {}
    furniture = cells('furniture')
    for ti, theme in enumerate(('city', 'forest')):
        folder = Path('assets') / theme / 'people'
        folder.mkdir(parents=True, exist_ok=True)

        def save(name, image, size, anchor, animation, **extra):
            path = folder / (name+'.png')
            image.save(path)
            entries[theme+'.person-'+name] = dict(path=path.as_posix(), runtimePath=f'assets/finished/{theme}.person-{name}.png',
                sourceSize=image.size, displaySize=size, anchor=anchor, pivot=anchor,
                animation=animation, **extra)

        def foot(im):
            mask = np.asarray(im.getchannel('A')) > 80
            xs = np.where(mask[-max(2, round(im.height*.022)):])[1]
            return round(float(xs.mean()+.5)/im.width, 4) if len(xs) else .5

        figures = cells(theme+'-cast') + cells(theme+'-company')[:len(COMPANY)]
        for index,(name, im, h) in enumerate(zip(LEADS+COMPANY, figures, HEIGHTS[theme], strict=True)):
            if theme=='city':
                im=black_paper_face(im,CITY_FACES[index])
            size = [round(h*im.width/im.height, 3), h]
            anchor=[foot(im),1]
            joint=SLEEVES[theme].get(name)
            if joint:
                im,arm,pivot=split_sleeve(im,joint)
                scale=h/im.height
                save(name+'-arm',arm,[arm.width*scale,arm.height*scale],pivot,'sleeve hinge')
                save(name,im,size,anchor,'encounter gesture',sleeve=[joint[1],joint[2],joint[0]])
            else:
                save(name,im,size,anchor,'encounter gesture')
        frames = cells(theme+'-strides')
        for style, h in enumerate((122, 124) if theme=='city' else (115, 82)):
            row = frames[4*style:4*style+4]
            # Center the character's hips over the moving root in every phase.
            for i, im in enumerate(row):
                if theme=='city':
                    im=black_paper_face(im,CITY_FACES[14+style*4+i])
                waist = np.asarray(im.getchannel('A'))[int(im.height*.51)]>100
                waist_x = (np.where(waist)[0].mean()+.5)/im.width
                save(f'walk{style}-{i}', im, [round(h*im.width/im.height,3),h],
                     [round(float(waist_x),4),1], 'four-frame distance-driven walk')
        for i, (name, size) in enumerate(zip(PROPS, [(112,60 if ti else 73),(100,40),(35,14),(25,21)])):
            support={'supportRadius':size[0]*.4} if name in ('table','bench') else {}
            save(name, furniture[ti*4+i], size, [.5,1], 'furniture / hand prop',**support)
    return entries
