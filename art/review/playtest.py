"""Exercise native keyboard input on a seeded route using the game's frame clock."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

root=Path(__file__).parent
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':960,'height':540})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def inspect(route):
        r=route.fetch()
        route.fulfill(response=r,body=r.text().replace(':makeWorld()', ':makeWorld(c,9021)').replace('function reset()', 'window.s=state;function reset()'))
    page.route('**/game.js',inspect)
    page.goto('http://127.0.0.1:8765')
    page.wait_for_function('window.s && s.time>0')
    intervals=page.evaluate("""()=>new Promise(resolve=>{let last,values=[];function sample(t){if(last)values.push(t-last);last=t;if(values.length<100)requestAnimationFrame(sample);else resolve(values.sort((a,b)=>a-b))}requestAnimationFrame(sample)})""")
    page.reload()
    page.wait_for_function('window.s && s.time>0')
    page.locator('canvas').focus()
    def shot(n):page.screenshot(path=str(root/(n+'.jpg')),type='jpeg',quality=90)
    def tick(ms):
        page.evaluate("""ms=>new Promise(done=>{
          const end=s.time+ms/1000;
          function sample(){if(s.time>=end)done();else requestAnimationFrame(sample)}
          requestAnimationFrame(sample);
        })""",ms)
    shot('city')
    page.keyboard.down('Space');tick(208)
    assert page.evaluate('s.themeBlend>0 && s.themeBlend<1')
    shot('transition')
    page.keyboard.up('Space');tick(32);page.keyboard.down('Space');tick(500)
    assert page.evaluate('s.themeBlend===1')
    shot('forest')
    page.keyboard.down('z');tick(125);page.keyboard.up('Space');tick(150)
    assert page.evaluate('s.height>50 && s.themeBlend<1 && s.themeBlend>0')
    shot('air')
    page.keyboard.up('z');page.wait_for_function('s.grounded && s.themeBlend===0')
    page.keyboard.down('Space');tick(500)
    page.evaluate("window.dispatchEvent(new Event('blur'))");tick(520)
    assert page.evaluate('s.themeBlend===0')
    page.keyboard.up('Space')
    for i in range(100):
        tick(80)
        if page.evaluate('s.effects.length>0'):break
    assert page.evaluate('s.effects.length>0');shot('pickup')
    page.keyboard.down('Space')
    wallet=page.evaluate('s.score')
    tick(1100)
    assert page.evaluate("Number(getComputedStyle(document.querySelector('output')).opacity)===0 && s.themeBlend===1")
    assert page.evaluate('s.score')==wallet
    page.keyboard.up('Space');tick(160)
    assert page.evaluate('s.score')==wallet
    tick(400)
    assert page.evaluate("s.themeBlend===0 && document.querySelector('output span').textContent===s.score.toLocaleString('ko-KR')+'원'")
    assert page.evaluate('s.score')>=wallet
    stats=page.evaluate("""async()=>{
      const {config:c,makeWorld,advance}=await import('./world.js');
      const seed=9021,a=makeWorld(c,seed),b=makeWorld(c,seed),seen=new Map(),picked=new Map();
      let max=0;
      for(let i=0;i<4800;i++){
        advance(a,1/60,i%60<30);advance(b,1/60,false);
        if(a.distance!==b.distance||a.height!==b.height||a.score>b.score)throw Error('theme affected gameplay');
        max=Math.max(max,a.objects.length);
        for(const o of a.objects){
          if(o.layer==='props')seen.set(o.id,o);
          if(o.collected)picked.set(o.id,o.value);
        }
      }
      const marks=[...seen.values()].sort((x,y)=>x.at-y.at);
      const types=new Set(marks.map(o=>o.kind));
      if(types.size!==20||['platform','shelter','line'].some(k=>types.has(k)))throw Error('incorrect roadside landmark set');
      const tall=new Set(['tower','light','vent','stack']);
      const circumference=2*Math.PI*c.radius;
      const signatures=[0,1,2,3].map(lap=>marks.filter(o=>Math.floor(o.at/circumference)===lap)
        .map(o=>o.kind+':'+Math.round(o.at% circumference)).join(','));
      if(new Set(signatures).size!==4)throw Error('layout repeated a previous revolution');
      for(let i=0;i<marks.length;i++){
        if(marks.slice(Math.max(0,i-3),i).some(o=>o.kind===marks[i].kind))throw Error('recent landmark repeated');
        if(i && marks[i].at<=marks[i-1].at)throw Error('recycled spot');
        if(i&&(tall.has(marks[i].kind)||tall.has(marks[i-1].kind))&&marks[i].at-marks[i-1].at<(marks[i-1].kind.startsWith('verge-')?170:245)-1e-6)throw Error('tight skyline');
      }
      if(max>160||[...picked.values()].reduce((a,v)=>a+v,0)!==a.score||marks.length<24)throw Error('stream consistency');
      return {circles:a.distance/(Math.PI*2*c.radius),landmarks:marks.length,types:types.size,peakObjects:max,score:a.score};
    }""")
    tick(1500);shot('rotation')
    def seek(kind):
        page.evaluate("""async kind=>{
          const {advance,config}=await import('./world.js');
          let target;
          for(let i=0;i<10000;i++){
            target=s.objects.find(o=>(o.layer==='props'&&o.kind===kind)&&o.at>s.distance+145);
            if(target)break;
            advance(s,1/30,false);
          }
          if(!target)throw Error(kind);
          while(s.distance<target.at-136)advance(s,1/120,false);
        }""",kind)
    for mark in ['light']:
        seek(mark);tick(16);shot('city-'+mark)
        page.keyboard.down('Space');tick(190);shot('blend-'+mark)
        tick(300);page.keyboard.press('z');tick(150);shot('forest-'+mark)
        page.keyboard.up('Space');tick(950)
    for kind in ['tower','post','reel']:
        seek(kind);tick(16);shot('city-'+kind)
        page.keyboard.down('Space');tick(480);shot('forest-'+kind)
        page.keyboard.up('Space');tick(480)
    assert not errors,errors
    print(json.dumps(dict(stats=stats,median_ms=intervals[50],p95_ms=intervals[95])))
