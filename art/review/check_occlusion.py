"""Capture identical production frames and measure how much opaque artwork hides the runner."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

baseline='--before' in sys.argv
out=Path(__file__).parent/'occlusion'
out.mkdir(exist_ok=True)
cases=[
    ('hurdle','archive',17,0,False),('jump','archive',17,0,True),
    ('transition','terrace',0,.5,False),('terrace','terrace',0,0,False),('clear','archive',104,0,False),
]
if not baseline:
    cases.extend([('post-near','post',16,0,False),('post-back','post',-24,0,False)])
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':960,'height':540})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def instrument(route):
        res=route.fetch()
        js=res.text().replace(':makeWorld()',':makeWorld(c,6417)').replace(
            'function reset()','window.s=state;function reset()').replace('while(dt>0)','dt=0;while(dt>0)')
        js=js.replace('function player(){','function player(){if(window.noPlayer)return;')
        for layer in ['nearObstacles','nearProps']:
            js=js.replace("case '"+layer+"':","case '"+layer+"': if(window.noNear)break;")
        js=js.replace("case 'props':","case 'props': if(window.noRear && layer==='props')break;")
        route.fulfill(response=res,body=js)
    page.route('**/game.js',instrument);page.goto('http://127.0.0.1:8765')
    page.wait_for_function('window.s && document.querySelector("canvas").width===960')
    for name,kind,offset,blend,jumping in cases:
        page.evaluate("""async ([kind,offset,blend,jumping,name])=>{
          const {makeWorld,config:c,advance,jump}=await import('./world.js');
          Object.assign(s,makeWorld(c,6417));let site;
          const eligible=o=>kind==='post'?o.layer==='props'&&(name==='post-near'?o.curb>0:o.curb<0):o.layer==='obstacles';
          let tries=0;
          while(!(site=s.objects.find(o=>eligible(o)&&o.kind===kind&&o.at>s.distance+120))){
            if(++tries>100000)throw Error('Missing scene '+name);
            advance(s,1/60,false);
          }
          const end=site.at-offset;
          const {timeAtDistance}=await import('./running.js'),endTime=timeAtDistance(end,c);
          while(s.distance<end){
            if(jumping&&endTime-s.time<=.95&&s.grounded)jump(s);
            advance(s,1/120,false);
          }
          s.themeBlend=blend;document.querySelector('aside').hidden=true;
          window.noPlayer=false;window.noNear=false;window.noRear=false;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        }""",[kind,offset,blend,jumping,name])
        if not baseline or name in ('hurdle','pillar','curtain'):
            page.screenshot(path=str(out/(name+('-before' if baseline else '')+'.jpg')),quality=93)
        if not baseline:
            result=page.evaluate("""async rearTest=>{
              const ctx=document.querySelector('canvas').getContext('2d');
              async function pixels(noPlayer,noNear,noRear=false){
                Object.assign(window,{noPlayer,noNear,noRear});
                await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                return ctx.getImageData(385,30,165,315).data;
              }
              const full=await pixels(false,false),empty=await pixels(true,false);
              const bare=await pixels(false,true),back=await pixels(true,true);
              const noRear=rearTest?await pixels(false,false,true):null,noRearOrPlayer=rearTest?await pixels(true,false,true):null;
              let visible=0,hidden=0,inFrontOfRear=0;
              for(let i=0;i<full.length;i+=4){
                const delta=(a,b)=>Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])));
                if(rearTest&&delta(empty,noRearOrPlayer)>18&&delta(noRear,noRearOrPlayer)>18&&delta(full,noRear)<4)inFrontOfRear++;
                if(delta(bare,back)>18){
                  if(delta(full,empty)<4)hidden++;
                  else if(delta(full,empty)>15)visible++;
                }
              }
              return {visible,hidden,inFrontOfRear};
            }""",name=='post-back')
            print(name,result,flush=True)
            assert result['visible']>30
            if name in ('hurdle','pillar','curtain','canopy','transition','post-near','terrace'):assert result['hidden']>15,(name,result)
            if name in ('jump','clear'):assert result['hidden']==0,(name,result)
            if name=='post-back':assert result['inFrontOfRear']>25,(name,result)
    assert not errors,errors
