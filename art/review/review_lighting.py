"""Capture the same location, objects, pose and time through the production draw path."""
from pathlib import Path
import os
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

out=Path(__file__).parent/'lighting'
out.mkdir(exist_ok=True)
origin=os.getenv('PAPER_GAME_ORIGIN','http://127.0.0.1:8765')
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome')
    for mode in ['off','on']:
        page=browser.new_page(viewport={'width':960,'height':540})
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        def freeze(route):
            resp=route.fetch()
            source=resp.text().replace(':makeWorld()',':makeWorld(c,9021)').replace(
                'function reset()','window.world=state; function reset()').replace('while(dt>0)','dt=0;while(dt>0)')
            route.fulfill(response=resp,body=source)
        page.route('**/game.js',freeze)
        page.goto(origin+'/?lighting='+mode)
        page.wait_for_function('window.world && document.querySelector("canvas").width===960')
        page.evaluate("""async()=>{
          const {advance}=await import('./world.js'),s=world;
          while(!s.objects.some(o=>o.kind==='light'&&o.layer==='props'&&o.at>s.distance+136))advance(s,1/60,false);
          const lamp=s.objects.find(o=>o.kind==='light'&&o.layer==='props'&&o.at>s.distance+136);
          while(s.distance<lamp.at-136)advance(s,1/120,false);
          document.querySelector('aside').hidden=true;
        }""")
        for scene,blend in [('city',0),('transition',.5),('forest',1)]:
            page.evaluate('b=>{world.themeBlend=b}',blend)
            page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
            page.screenshot(path=str(out/(scene+'-'+mode+'.png')))
        print(mode,page.evaluate('({distance:world.distance,score:world.score,phase:world.phase})'))
        if mode=='on':
            stats=page.evaluate("""async()=>{
              const {createLighting}=await import('./lighting.js');
              const {assets}=await (await fetch('manifest.json')).json();
              const arch=new Image();arch.src=assets['forest.arch'].runtimePath;await arch.decode();
              assets['forest.arch'].image=arch;
              const light=await createLighting(assets);
              function tile(){
                const c=document.createElement('canvas');c.width=c.height=128;return c;
              }
              function pass(id,m,dx,dy){
                const c=tile(),g=c.getContext('2d');
                g.translate(64,64);g.transform(m.a,m.b,m.c,m.d,0,0);
                light.cfg.sun.x=dx;light.cfg.sun.y=dy;light.begin('forest',[]);
                light.drawSurface(g,id,[-64,-64,128,128]);return c;
              }
              let maxError=0,lit=0;
              for(const id of ['city.wheel','city.disc','shared.umbrella']){
                for(const m of [new DOMMatrix().rotate(90),new DOMMatrix().scale(-1,1)]){
                  const local=pass(id,new DOMMatrix(),-1,0);
                  const actual=pass(id,m,-m.a,-m.b).getContext('2d').getImageData(0,0,128,128).data;
                  const expected=tile().getContext('2d');
                  expected.translate(64,64);expected.transform(m.a,m.b,m.c,m.d,0,0);expected.drawImage(local,-64,-64);
                  const pixels=expected.getImageData(0,0,128,128).data;
                  for(let i=3;i<pixels.length;i+=4){maxError=Math.max(maxError,Math.abs(actual[i]-pixels[i]));if(actual[i]>8)lit++}
                }
              }
              return {maxAlphaError:maxError,shadedSamples:lit};
            }""")
            print('rendered rotation and mirror',stats)
            assert stats['maxAlphaError']<=1 and stats['shadedSamples']>100
        assert not errors,errors
        page.close()
for scene in ['city','transition','forest']:
    a,b=[np.asarray(Image.open(out/(scene+'-'+mode+'.png')).convert('RGB')).astype(float) for mode in ['off','on']]
    print(scene,'mean absolute RGB delta',np.round(np.abs(b-a).mean(),2),'lit mean RGB',np.round(b.mean((0,1)),1))
    assert np.abs(a-b).mean()>1
