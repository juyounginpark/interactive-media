"""Capture full road props and transverse paper planes through the game renderer."""
import argparse
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
args = parser.parse_args()
cases = [
    ("Road drain", "props", "drain", 0, 105, (487, 229, 285, 150)),
    ("Vent house", "props", "vent", 0, 127, (460, 124, 305, 245)),
    ("Water tower", "props", "tower", 0, 90, (493, 0, 314, 350)),
    ("Mossy rock", "props", "drain", 1, 105, (487, 229, 285, 150)),
    ("City turnstile / approach", "props", "verge-gate", 0, 100, (515, 175, 215, 192)),
    ("Forest wind grass / approach", "props", "verge-gust", 1, 100, (515, 175, 215, 192)),
]
sheet = Image.new("RGB", (720, 3*240), "#e7e2d7")
captions = ImageDraw.Draw(sheet)
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width":960,"height":540})
    def instrument(route):
        response = route.fetch()
        js = response.text().replace("function reset()", "window.review=state;function reset()")
        js = js.replace("while(dt>0)", "dt=0;while(dt>0)")
        route.fulfill(response=response, body=js)
    page.route("**/game.js", instrument)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8765")
    page.wait_for_function("window.review && document.querySelector('canvas').width===960")
    for i,(label,layer,kind,blend,offset,clip) in enumerate(cases):
        page.evaluate("""async ([layer,kind,blend,offset])=>{
          const {makeWorld,advance,config}=await import('./world.js');
          Object.assign(review,makeWorld(config,6417));
          let target;
          while(!(target=review.objects.find(o=>o.kind===kind&&o.layer===layer&&o.at>review.distance+offset+5)))advance(review,1/60,false);
          const end=target.at-offset;
          const {timeAtDistance}=await import('./running.js'),endTime=timeAtDistance(end,config);
          while(review.time<endTime-1e-8)advance(review,Math.min(1/90,endTime-review.time),false);
          window.target=target;
          review.themeBlend=blend;document.querySelector('aside').hidden=true;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        }""", [layer,kind,blend,offset])
        x,y,w,h=clip
        frame=Image.open(BytesIO(page.screenshot(clip={"x":x,"y":y,"width":w,"height":h})))
        visible=page.evaluate("""async ([x,y,w,h])=>{
          const g=document.querySelector('canvas').getContext('2d');
          const sample=()=>g.getImageData(x,y,w,h).data;
          const present=sample(),layer=target.layer;
          target.layer='hidden-for-review';
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const absent=sample();target.layer=layer;
          let count=0;
          for(let i=0;i<present.length;i+=4)
            if(Math.max(...[0,1,2].map(k=>Math.abs(present[i+k]-absent[i+k])))>24)count++;
          return count;
        }""", clip)
        print(label,visible,flush=True)
        assert visible>700, f"{label} almost disappears at the tested angle"
        frame.thumbnail((356,218),Image.Resampling.LANCZOS)
        col,row=i%2,i//2
        sheet.paste(frame,(col*360+(360-frame.width)//2,row*240+20+(218-frame.height)//2))
        captions.text((col*360+10,row*240+3),label,fill="#302c27")
    assert not errors,errors
args.output.parent.mkdir(exist_ok=True,parents=True)
sheet.save(args.output,quality=94)
