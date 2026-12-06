"""Extract the existing service deck and root bridge into deck and two piers."""
from PIL import Image, ImageChops, ImageDraw


def bridge_parts(im, theme):
    w,h=im.size
    if theme=="city":
        regions=[
            [(0,0),(1,0),(1,.445),(0,.445)],
            [(0,.42),(.28,.42),(.17,.69),(.20,1),(0,1)],
            [(.72,.42),(1,.42),(1,1),(.81,1),(.83,.69)],
        ]
    else:
        regions=[
            [(.15,.45),(.15,0),(.88,0),(.88,.58),(.83,.66),(.74,.59),
             (.67,.57),(.58,.60),(.49,.68),(.40,.60),(.31,.55),(.23,.62)],
            [(.44,.46),(.57,.45),(.56,.62),(.52,.78),(.57,.96),(.56,1),
             (.40,1),(.40,.93),(.43,.82),(.40,.67)],
            [(.68,.45),(.78,.49),(.78,.68),(.81,.84),(.84,1),
             (.68,1),(.66,.94),(.71,.79),(.70,.66)],
        ]
    soles=[(.5,1),(.364,.988),(.638,.988)] if theme=="city" else [(.5,1),(.484,.991),(.496,.972)]
    for name,polygon,size,anchor in zip(["platform","platform-near","platform-far"],regions,
                                 [(96,36),(16,174),(16,174)],soles):
        mask=Image.new("L",im.size)
        ImageDraw.Draw(mask).polygon([(round(u*w),round(v*h)) for u,v in polygon],fill=255)
        part=im.copy()
        part.putalpha(ImageChops.multiply(im.getchannel("A"),mask))
        yield "obstacle-"+name,part.crop(part.getbbox()),size,anchor
