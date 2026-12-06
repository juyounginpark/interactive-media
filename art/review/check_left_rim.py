"""Compare the left curb at the same vent placement in both themes."""
import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("label", choices=["before", "after"])
args = parser.parse_args()
out = Path(__file__).parent
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 960, "height": 540}, device_scale_factor=2)
    def freeze(route):
        response = route.fetch()
        js = response.text().replace("function reset()", "window.review=state;function reset()")
        route.fulfill(response=response, body=js.replace("while(dt>0)", "dt=0;while(dt>0)"))
    page.route("**/game.js", freeze)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:8765")
    page.wait_for_function("window.review && document.querySelector('canvas').width > 0")
    page.evaluate("""async () => {
      const {makeWorld,advance,config}=await import('./world.js');
      Object.assign(review,makeWorld(config,6417));
      let line;
      while(!(line=review.objects.find(o=>o.kind==='vent' && o.at>0)))advance(review,1/60,false);
      const distance=line.at+.89*config.radius;
      const {timeAtDistance}=await import('./running.js'),endTime=timeAtDistance(distance,config);
      while(review.time<endTime-1e-8)advance(review,Math.min(1/60,endTime-review.time),false);
      document.querySelector('aside').hidden=true;
    }""")
    for name, blend in [("city", 0), ("forest", 1)]:
        page.evaluate("""async b=>{review.themeBlend=b;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}""", blend)
        frame = Image.open(BytesIO(page.screenshot(clip={"x":105,"y":260,"width":355,"height":280})))
        frame.save(out/f"left-rim-{name}-{args.label}.jpg", quality=94)
    if args.label=="after":
        widths=page.evaluate("""async()=>{
          const {roadRing,ringPoint,laneSpan}=await import('./road-geometry.js');
          const {config:c}=await import('./world.js'),front=roadRing(c,.5),back=roadRing(c,-.5);
          function radiusAlongRay(r,a){
            const x=r.x-c.cx,y=r.y-c.cy,across=x*Math.cos(a)+y*Math.sin(a);
            return x*Math.sin(a)-y*Math.cos(a)+Math.sqrt(r.radius**2-across**2);
          }
          const width=a=>radiusAlongRay(back,a)-radiusAlongRay(front,a);
          const angles=Array.from({length:720},(_,i)=>i*Math.PI/360);
          for(const a of angles){
            const f=ringPoint(front,a),b=ringPoint(back,a),v=laneSpan(a);
            const dx=v.x*Math.cos(a)-v.y*Math.sin(a),dy=v.x*Math.sin(a)+v.y*Math.cos(a);
            if(Math.hypot(f.x-b.x-dx,f.y-b.y-dy)>1e-7)throw Error('Obstacle feet miss curbs');
          }
          return [Math.min(...angles.map(width)),width(-.89),width(0)];
        }""")
        assert widths[0]>14 and 28<widths[1]<30 and 43<widths[2]<45,widths
        print("Road widths (full-circle minimum / vent / crown)",widths)
    assert not errors, errors
