# Export generated cutouts and tileable surface samples for the apartment.
from PIL import Image,ImageOps
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art/sources/apartment-paper'
OUTPUT = ROOT / 'assets/intro/room/paper'
TRIM = {'coping', 'slab', 'cornice', 'plinth', 'wainscot', 'jamb'}


def load(name):
    with Image.open(SOURCE / (name + '.png')) as sheet:
        return sheet.convert('RGBA')


def sprite(name, image, width, height):
    alpha = image.getchannel('A')
    bounds = alpha.point(lambda value: 255 if value >= 12 else 0).getbbox()
    if bounds is None:
        raise ValueError(f'Empty source cell for {name}')
    left, top, right, bottom = bounds
    piece = image.crop((max(0, left-2), max(0, top-2),
                        min(image.width, right+2), min(image.height, bottom+2)))
    piece.putalpha(piece.getchannel('A').point(lambda value: 0 if value < 6 else value))
    piece.thumbnail((width * 3, height * 3), Image.Resampling.LANCZOS)
    if name not in TRIM:
        piece = ImageOps.expand(piece, border=1, fill=(0, 0, 0, 0))
    piece.save(OUTPUT / (name + '.png'), optimize=True)


def row(image, top, bottom, edges, items):
    for left, right, (name, width, height) in zip(edges, edges[1:], items):
        sprite(name, image.crop((left, top, right, bottom)), width, height)


def export():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    im=load('windows')
    row(im,0,512,[0,512,1024,1536],[('sash-curtain',151,112),('sash-blind',151,112),('sash-plant',151,112)])
    row(im,512,1024,[0,512,1024,1536],[('curtained-window',106,71),('mailboxes',118,61),('notices',70,62)])
    im=load('doors')
    row(im,0,760,[0,515,1024],[('cabin',122,194),('landing-doors',118,187)])
    row(im,760,1536,[0,510,1024],[('unit-door',90,188),('glass-door',90,188)])
    im=load('furniture')
    row(im,0,460,[0,605,955,1536],[('platform-bed',127,52),('nightstand',59,54),('fitted-counter',145,83)])
    row(im,460,1024,[0,430,1100,1536],[('washer',72,82),('shelf',83,16),('coat',37,74)])
    im=load('accessories')
    row(im,0,581,[0,450,1080,1536],[('alarm-clock',22,23),('quilt',65,17),('hanging-light',33,55)])
    row(im,581,1024,[0,635,1080,1536],[('coat-hooks',56,13),('mug',14,14),('intercom',12,18)])
    im = load('materials').convert('RGB')
    for i, name in enumerate(['cladding', 'wallpaper', 'backsplash', 'shaft', 'board-edge', 'oak-floor']):
        x, y = (i % 3) * 512, (i // 3) * 512
        tile = im.crop((x+7, y+7, x+505, y+505))
        if name == 'shaft':
            tile = tile.resize((284, 504), Image.Resampling.LANCZOS)
        else:
            # Reflect the scanned material at each boundary for continuous wrapping.
            tile = tile.resize((256, 256), Image.Resampling.LANCZOS)
            repeat = Image.new('RGB', (512, 512))
            repeat.paste(tile, (0, 0))
            repeat.paste(ImageOps.mirror(tile), (256, 0))
            repeat.paste(ImageOps.flip(repeat.crop((0, 0, 512, 256))), (0, 256))
            tile = repeat
        tile.save(OUTPUT / (name + '.webp'), quality=89, method=5)

    im=load('mouldings')
    for (y0,y1),name in zip([(110,220),(270,380),(415,510),(540,664),(685,808),(840,935)],
                           ['coping','slab','cornice','plinth','wainscot','jamb']):
        sprite(name,im.crop((0,y0,im.width,y1)),340,36)
    im=load('hardware')
    row(im,0,450,[0,460,915,1360,1774],[('ui-paper',280,95),('sign',66,26),('portal-frame',134,196),('call-button',12,25)])
    row(im,450,887,[0,465,872,1350,1774],[('sconce',28,49),('slippers',34,19),('print',42,31),('cream-mug',14,14)])
    im=load('glazing')
    row(im,0,535,[0,583,1116,1536],[('sash-frame',106,70),('glazing',106,70),('curtain',28,62)])
    row(im,535,1024,[0,565,1012,1536],[('blind',76,32),('drawer-chest',59,54),('blue-quilt',65,17)])


if __name__ == '__main__':
    export()
