"""Capture the real approach frame for each obstacle in both themes."""
import argparse
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("label",choices=["before","after"])
args=parser.parse_args()
root=Path(__file__).parent/"crossings"
root.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":960,"height":540})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def inspect(route):
        r=route.fetch()
        js=r.text().replace("function reset()", "window.review=state;function reset()")
        js=js.replace("while(dt>0)", "dt=0;while(dt>0)")
        js=js.replace("function player(){","function player(){if(window.hideSubjects)return;")
        js=js.replace("function coins(g){","function coins(g){if(window.hideSubjects)return;")
        js=js.replace("case 'nearObstacles':","case 'nearObstacles':if(window.disableMatte)break;")
        route.fulfill(response=r,body=js)
    page.route("**/game.js",inspect)
    page.goto("http://127.0.0.1:8765")
    page.wait_for_function("window.review && document.querySelector('canvas').width===960")
    specs=page.evaluate("async()=>(await import('./obstacle-world.js')).rules.types")
    for theme in ["city","forest"]:
        sheet=Image.new("RGB",(1000,((len(specs)+3)//4)*192),"#ede8dc")
        d=ImageDraw.Draw(sheet)
        for i,spec in enumerate(specs):
            kind,group=spec["id"],spec["group"]
            page.evaluate("""async ([kind,theme])=>{
                const {makeWorld,advance,config}=await import('./world.js');
                Object.assign(review,makeWorld(config,6417));
                let o;
                while(!(o=review.objects.find(o=>o.layer==='obstacles'&&o.kind===kind&&o.at>review.distance+100)))advance(review,1/60,false);
                while(review.distance<o.at-65)advance(review,1/120,false);
                review.themeBlend=theme==='forest'?1:0;document.querySelector('aside').hidden=true;
                window.hideSubjects=false;window.disableMatte=false;
                await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            }""",[kind,theme])
            box=(485,242,155,120) if group=="ground" else (405,52,345,310)
            x,y,w,h=box
            frame=Image.open(BytesIO(page.screenshot(clip={"x":x,"y":y,"width":w,"height":h})))
            if args.label=="after":
                changed=page.evaluate("""async()=>{
                    window.hideSubjects=true;
                    const g=document.querySelector('canvas').getContext('2d');
                    async function sample(disabled){
                      window.disableMatte=disabled;
                      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                      return g.getImageData(0,0,960,540).data;
                    }
                    const on=await sample(false),off=await sample(true);
                    let changed=0;
                    for(let i=0;i<on.length;i++)if(on[i]!==off[i])changed++;
                    return changed;
                }""")
                assert changed==0,(theme,kind,changed)
            frame.thumbnail((246,168),Image.Resampling.LANCZOS)
            x,y=(i%4)*250,(i//4)*192
            sheet.paste(frame,(x+(250-frame.width)//2,y+18+(168-frame.height)//2))
            d.text((x+6,y+3),kind,fill="#252823")
        sheet.save(root/f"{theme}-{args.label}.jpg",quality=93)
    assert not errors,errors
