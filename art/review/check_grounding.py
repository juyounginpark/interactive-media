"""Photograph seeded encounters and probe the production artwork at its feet."""
import argparse
import base64
import json
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('label',choices=['before','after'])
label=parser.parse_args().label
out=Path(__file__).parent/'grounding'
out.mkdir(exist_ok=True)
rows=[('forest','vent'),('city','vent'),('city','rest'),('city','tower'),
      ('forest','tower'),('city','light'),('city','traffic'),('city','loose')]
proof=Image.new('RGB',(900,200*len(rows)), '#f5f1e9')
caption=ImageDraw.Draw(proof)
metrics=[]
with sync_playwright() as pw:
    page=pw.chromium.launch(channel='chrome').new_page(viewport={'width':960,'height':540})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def expose(route):
        r=route.fetch()
        js=r.text().replace('while(dt>0)','dt=0;while(dt>0)').replace('function reset()',
            'window.review={state,render,m};function reset()')
        js=js.replace('for(const layer of passes[pass]){','for(const layer of passes[pass]){if(window.probe && !window.probe.includes(layer))continue;')
        js=js.replace('function paperShadow(g,id,a,box){','function paperShadow(g,id,a,box){if(window.probe)return;')
        js=js.replace('g.ellipse(0,1,21,3.4,0,0,Math.PI*2);','if(!window.probe)g.ellipse(0,1,21,3.4,0,0,Math.PI*2);')
        js=js.replace("if(pass==='world')lighting.pools(g);","if(pass==='world'&&!window.probe)lighting.pools(g);")
        route.fulfill(response=r,body=js)
    page.route('**/game.js',expose)
    page.goto('http://127.0.0.1:8765/')
    page.wait_for_function('window.review && document.querySelector("canvas").width===960')
    marks=page.evaluate("async()=>(await (await fetch('./landmarks.json')).json()).filter(m=>!m.sourceOnly)")
    for kind in [m['id'] for m in marks]+['traffic','loose']:
        for theme in ['city','forest']:
            for col,offset in enumerate([135,0,-135]):
                photo=(theme,kind) in rows
                result=page.evaluate("""async ([kind,t,offset,photo])=>{
                  const {makeWorld,config:c,advance}=await import('./world.js');
                  const {roadRing,roadLanes,ringPoint}=await import('./road-geometry.js');
                  const {state:s,m,render}=review;
                  const mark=(await (await fetch('./landmarks.json')).json()).find(row=>row.id===kind);
                  Object.assign(s,makeWorld(c,6417));
                  const layer=kind==='traffic'?'traffic':kind==='loose'?'obstacles':'props';
                  let o;
                  for(let i=0;i<30000&&!o;i++){
                    o=s.objects.find(o=>o.layer===layer&&(layer==='traffic'||o.kind===kind)&&o.at>s.distance+165);
                    if(!o)advance(s,1/30,false);
                  }
                  const end=o.at-offset;
                  const {timeAtDistance}=await import('./running.js'),endTime=timeAtDistance(end,c);
                  while(s.time<endTime-1e-8)advance(s,Math.min(1/30,endTime-s.time),false);
                  s.themeBlend=t==='forest'?1:0;
                  const ring=roadRing(c,layer==='props'?o.curb:layer==='traffic'?roadLanes.far:0);
                  const pos=ringPoint(ring,offset/c.radius*(layer==='traffic'?2.15:1));
                  const afterFrame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                  const output={};
                  if(photo){
                    await afterFrame();
                    const canv=document.createElement('canvas');canv.width=300;canv.height=179;
                    const x=Math.min(660,Math.max(0,Math.round(pos.x-150))),y=Math.min(361,Math.max(0,Math.round(pos.y-118)));
                    canv.getContext('2d').drawImage(document.querySelector('canvas'),x,y,300,179,0,0,300,179);
                    output.jpg=canv.toDataURL('image/jpeg',.94).split(',')[1];
                  }
                  if(!mark && !(layer==='traffic'&&t==='city'))return output;
                  const asset=m.assets[t==='city'?o.cityAssetId:o.forestAssetId];
                  const samples=mark?mark.feet[t].map(([u])=>(u-asset.anchor[0])*o.scale*asset.displaySize[0]):[-73.125,73.125];
                  const plate=document.createElement('canvas');plate.width=960;plate.height=540;
                  const prev=s.objects;s.objects=[o];window.probe=layer==='traffic'?['traffic']:['props','nearProps'];
                  try{render(plate,t,'world');render(plate,t,'front')}finally{s.objects=prev;window.probe=null}
                  const pixels=plate.getContext('2d').getImageData(0,0,960,540).data;
                  const co=Math.cos(pos.angle),si=Math.sin(pos.angle);
                  if(kind==='vent'&&t==='forest'){
                    let trunkPixels=0;
                    for(let dy=-132;dy<-20;dy+=2)for(let dx=-55;dx<65;dx+=2){
                      const x=Math.round(pos.x+dx*co-dy*si),y=Math.round(pos.y+dx*si+dy*co);
                      if(pixels[(y*960+x)*4+3]>150)trunkPixels++;
                    }
                    output.trunkPixels=trunkPixels;
                  }
                  output.gaps=samples.map(x=>{
                    const arc=ring.radius-Math.sqrt(ring.radius**2-x**2);
                    for(let gap=0;gap<=32;gap++){
                      for(const dx of [-1,0,1]){
                        const px=Math.round(pos.x+co*(x+dx)-si*(arc-gap)),py=Math.round(pos.y+si*(x+dx)+co*(arc-gap));
                        if(pixels[(py*960+px)*4+3]>135)return gap;
                      }
                    }return null;
                  });
                  return output;
                }""",[kind,theme,offset,photo])
                if 'gaps' in result:
                    metrics.append(dict(theme=theme,kind=kind,offset=offset,gaps=result['gaps']))
                if label=='after' and 'trunkPixels' in result:
                    assert result['trunkPixels']>100,(offset,'only the apple tree footing is visible')
                if photo:
                    x,y=300*col,200*rows.index((theme,kind))
                    proof.paste(Image.open(BytesIO(base64.b64decode(result['jpg']))),(x,y+19))
                    caption.text((x+4,y+2),f"{theme} {kind} / {['approach','centre','departure'][col]}",fill='#30291e')
    if label=='after':
        counts=page.evaluate("""async()=>{
          const {makeWorld,config:c}=await import('./world.js');
          const {rules}=await import('./obstacle-world.js');
          const {state:s,render}=review;
          const sheet=document.createElement('canvas');sheet.width=960;sheet.height=540;
          const g=sheet.getContext('2d'),base=c.cy-c.radius;
          function footOnRoad(theme,layer){
            g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,960,540);
            window.probe=[layer];try{render(sheet,theme,layer==='player'?'actor':'world')}finally{window.probe=null}
            const data=g.getImageData(0,0,960,540).data;
            for(let dx=-48;dx<=48;dx++){
              const arc=c.radius-Math.sqrt(c.radius**2-dx**2);
              for(let dy=-2;dy<=2;dy++){
                const i=(Math.round(base+arc+dy)*960+c.cx+dx)*4;
                if(data[i+3]>150)return true;
              }
            }
            return false;
          }
          let obstacleChecks=0,poseChecks=0;
          for(const {id} of rules.types){
            Object.assign(s,makeWorld(c,6417,id));
            const target=s.objects.find(o=>o.layer==='obstacles');
            s.objects=[target];s.distance=target.at;
            for(const t of ['city','forest']){
              s.themeBlend=t==='forest'?1:0;
              if(!footOnRoad(t,'obstacles'))throw Error('Road gap: '+t+' '+id);
              obstacleChecks++;
            }
          }
          for(const frame of [0,1,2,3,5])for(const b of [0,.5,1]){
            s.phase=frame*Math.PI/2+.01;s.landing=frame===5?.15:0;s.themeBlend=b;
            for(const t of b===.5?['city','forest']:[b===1?'forest':'city']){
              if(!footOnRoad(t,'player'))throw Error('Sole gap: '+t+' '+frame+' '+b);
              poseChecks++;
            }
          }
          return {obstacleChecks,poseChecks};
        }""")
        print(counts)
        page.goto('http://127.0.0.1:8765/?crossing=plate')
        page.wait_for_function('window.review && document.querySelector("canvas").width===960')
        page.evaluate("async()=>{document.querySelector('aside').hidden=true;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}")
        page.screenshot(path=str(out/'city-environment-after.jpg'),quality=94)
    assert not errors,errors
proof.save(out/(label+'.jpg'),quality=95)
(out/(label+'.json')).write_text(json.dumps(metrics,indent=2))
gaps=[g for row in metrics for g in row['gaps']]
print(label,len(gaps),'samples; missed',gaps.count(None),'max observed gap',max(g for g in gaps if g is not None),flush=True)
if label=='after':
    assert all(g is not None and g<=2 for g in gaps),[row for row in metrics if any(g is None or g>2 for g in row['gaps'])]
