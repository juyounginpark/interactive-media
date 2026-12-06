"""Capture entry, contact, and exit in the production canvas at a fixed seed."""
from io import BytesIO
from pathlib import Path
import argparse
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--animation", type=Path)
args = parser.parse_args()
rows = [(kind, kind, theme, [50,16,0,-30])
        for kind in ('archive','terrace','clipped') for theme in (0,1)]
sheet = Image.new("RGB", (4*238, len(rows)*245), "#e7e3d9")
draw = ImageDraw.Draw(sheet)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 960, "height": 540})
    def instrument(route):
        res = route.fetch()
        js = res.text().replace(":makeWorld()", ":makeWorld(c,6417)").replace(
            "function reset()", "window.reviewState=state;function reset()").replace("while(dt>0)", "dt=0;while(dt>0)")
        route.fulfill(response=res, body=js)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/game.js", instrument)
    page.goto("http://127.0.0.1:8765")
    page.wait_for_function("window.reviewState && document.querySelector('canvas').width===960")
    def seek(kind, blend, offset):
        page.evaluate("""async ([kind,blend,offset])=>{
                const {makeWorld,config,advance}=await import('./world.js');
                const s=window.reviewState;
                Object.assign(s,makeWorld(config,6417));
                let site;
                while(!(site=s.objects.find(o=>o.layer==='obstacles'&&o.kind===kind&&o.at>s.distance+120)))advance(s,1/60,false);
                while(s.distance<site.at-offset)advance(s,1/120,false);
                s.themeBlend=blend;
                document.querySelector('aside').hidden=true;
                await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            }""", [kind, blend, offset])

    def capture():
        return Image.open(BytesIO(page.screenshot(clip={"x": 360, "y": 75, "width": 238, "height": 270})))

    for row, (label, kind, blend, offsets) in enumerate(rows):
        for col, offset in enumerate(offsets):
            seek(kind, blend, offset)
            shot = capture()
            x, y = 238*col, 245*row
            sheet.paste(shot.resize((198,225), Image.Resampling.LANCZOS), (x+20,y+19))
            draw.text((x+22,y+2), f"{label}   {offset:+} px", fill="#222222")
    if args.animation:
        args.animation.parent.mkdir(parents=True, exist_ok=True)
        frames = [Image.new("RGB", (3*238,270)) for _ in range(30)]
        for col, (kind,blend) in enumerate([("archive",0),("terrace",0),("clipped",1)]):
            seek(kind,blend,63)
            for frame in frames:
                frame.paste(capture(), (col*238,0))
                page.evaluate("""async blend=>{
                    const {advance}=await import('./world.js');
                    for(let i=0;i<5;i++)advance(reviewState,1/120,false);
                    reviewState.themeBlend=blend;
                    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                }""", blend)
        frames[0].save(args.animation, save_all=True, append_images=frames[1:],
                       duration=[42]*29+[400], loop=0, quality=90)
    assert not errors, errors
args.output.parent.mkdir(parents=True, exist_ok=True)
sheet.save(args.output, quality=92)
