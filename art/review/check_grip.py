"""Inspect the real actor pass at the six pose keys, with a clear line of sight."""
import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument("label", choices=["before", "after"])
args=parser.parse_args()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":960,"height":540},device_scale_factor=2)
    def inspect(route):
        r=route.fetch()
        js=r.text().replace("function reset()", "window.review=state;function reset()")
        route.fulfill(response=r,body=js.replace("while(dt>0)", "dt=0;while(dt>0)"))
    page.route("**/game.js",inspect)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto("http://127.0.0.1:8765")
    page.wait_for_function("window.review && document.querySelector('canvas').width>0")
    page.evaluate("""async()=>{const {makeWorld,config}=await import('./world.js');
      Object.assign(review,makeWorld(config,6417));review.objects=[];
      document.querySelector('aside').hidden=true}""")
    sheet=Image.new("RGB",(6*150,3*165),"#ebe6dc")
    labels=ImageDraw.Draw(sheet)
    for row,blend in enumerate([0,.5,1]):
        for frame in range(6):
            page.evaluate("""async ([frame,blend])=>{
              Object.assign(review,{phase:(frame+.25)*Math.PI/2,grounded:frame!==4,height:frame===4?50:0,
                velocity:frame===4?230:0,landing:frame===5?.12:0,themeBlend:blend});
              await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}""",[frame,blend])
            # Locate the upper body from the actual source art at its display scale.
            y=round(318-(50 if frame==4 else 0)-(104-50*blend)*(0.83 if frame==4 else 1))
            frame_img=Image.open(BytesIO(page.screenshot(clip={"x":433,"y":y-42,"width":75,"height":72})))
            sheet.paste(frame_img,(frame*150,row*165+18))
            labels.text((frame*150+3,row*165+2),f"{['City','Blend','Forest'][row]} / {['walk 1','walk 2','walk 3','walk 4','jump','land'][frame]}",fill="#262b27")
    sheet.save(Path(__file__).with_name(f"grip-{args.label}.jpg"),quality=95)
    assert not errors,errors
