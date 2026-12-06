"""Run against the local game server. Check generated courses and capture the production renderer."""
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path(__file__).parent/'course-frames'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page(viewport={'width':960,'height':540})
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    def inspect(route):
        res=route.fetch()
        src=res.text().replace(':makeWorld()',':makeWorld(c,6417)').replace(
            'function reset()','window.s=state;function reset()').replace('while(dt>0)','if(window.freeze)dt=0;while(dt>0)')
        route.fulfill(response=res,body=src)
    page.route('**/game.js',inspect)
    page.goto('http://127.0.0.1:8765/')
    page.wait_for_function('window.s && s.time>0')
    print(page.evaluate("""async()=>{
      const {makeWorld,advance,jump,releaseJump,config:c}=await import('./world.js');
      const {rules,stepObstacles}=await import('./obstacle-world.js');
      const {timeAtDistance,distanceAtTime}=await import('./running.js');
      const check=(b,msg)=>{if(!b)throw Error(msg)};
      check(rules.types.filter(t=>t.group==='wall').length===3&&rules.types.every(t=>t.layout==='center'),'wall count or lane');
      const retired=['bridge','platform','awning','tunnel','rail','pipe','shutter','wash','curtain','gate','gust','roll','plate'];
      for(const name of retired){
        const first=makeWorld(c,6417,name).objects.find(o=>o.layer==='obstacles');
        check(first.kind===rules.tutorial[0],'old preview resurrected '+name);
      }
      window.freeze=true;
      const speeds=[];
      for(const hz of [30,120]){
        const paceWorld=makeWorld(c,6417);
        // Measure base acceleration in the city without collision slowdown over this five-minute run.
        paceWorld.forestReturnSafeUntil=Infinity;
        for(let second=0;second<=301;second++){
          if([0,60,150,300,301].includes(second)){
            const ramp=Math.min(second,c.speedRampSeconds);
            const expected=distanceAtTime(second,c);
            check(Math.abs(paceWorld.distance-expected)<1e-6,'distance drift at '+hz+' Hz');
            const before=paceWorld.distance;
            advance(paceWorld,.001,false);
            const measured=(paceWorld.distance-before)/.001;
            check(Math.abs(measured-c.speed*(1+(c.topSpeedMultiplier-1)*ramp/c.speedRampSeconds))<.001,'wrong speed at '+second);
            if(hz===120)speeds.push(+measured.toFixed(2));
            advance(paceWorld,1/hz-.001,false);
          }else advance(paceWorld,1/hz,false);
          for(let i=1;i<hz;i++)advance(paceWorld,1/hz,false);
        }
      }
      for(const spec of rules.types.filter(type=>type.group==='ground')){
        const o={id:1,layer:'obstacles',spec,at:100,entry:100-spec.width/2,exit:100+spec.width/2,
          result:'ahead',enteredAt:null,impactAt:null};
        check(rules.colliderScale===.7,'obstacle collider scale');
        const edge=o.at-spec.width*.7/2-rules.bodyHalfWidth;
        const w={objects:[o],distance:edge-.05,time:1,score:1000};
        stepObstacles(w,c,edge-1,0,0,true,.95/c.speed);check(o.impactAt===null,'early ground hit');
        w.distance=edge+.05;stepObstacles(w,c,edge-.05,0,0,true,.10/c.speed);check(o.impactAt!==null,'missed ground contact');
        for(const extra of [-.1,.1]){
          o.impactAt=null;
          w.distance=o.at;w.time=timeAtDistance(w.distance,c);
          stepObstacles(w,c,o.at-.01,spec.height*.7+extra,0,false,.0001);
          check((o.impactAt!==null)===(extra<0),'wrong collider height: '+spec.id);
        }
      }
      const vergeKinds=new Set(),trail=rules.coinTrail;
      let maxCoinGap=0,gapCount=0;
      for(let seed=0;seed<45;seed++){
        const w=makeWorld(c,seed),seen=new Set(),recent=[];
        let prev,run=0,lastCoin={at:0,radialOffset:trail.chestHeight,id:-1};const lanes=new Set();
        for(let i=0;i<1800;i++){
          advance(w,.08,false);
          for(const o of w.objects){
            if(o.layer==='coins'&&o.id>lastCoin.id){
              const delta=o.at-lastCoin.at;
              check(delta>0,'duplicate or out-of-order trail');
              const across=2*Math.sqrt((c.radius+o.radialOffset)*(c.radius+lastCoin.radialOffset))*Math.sin(delta/(2*c.radius));
              const gap=Math.hypot(o.radialOffset-lastCoin.radialOffset,across);
              const wall=w.objects.some(h=>h.collisionType==='wall'&&h.at>lastCoin.at&&h.at<o.at);
              if(!wall){check(gap<=trail.baseSpacing/trail.density+.1,'broken trail: '+gap);
                maxCoinGap=Math.max(maxCoinGap,gap);gapCount++}lastCoin=o;
            }
            if(o.layer==='props'){
              check(!['platform','shelter','line'].includes(o.kind),'sideways platform');
              lanes.add(o.lane);if(o.kind.startsWith('verge-'))vergeKinds.add(o.kind);
              check(Math.abs(o.curb)>.4 && o.collisionType==='none','scenery in running lane');
              check(!w.objects.some(h=>h.layer==='obstacles'&&o.at>=h.entry&&o.at<=h.exit),'cluttered entrance');
            }
            if(o.layer!=='obstacles'||seen.has(o.id))continue;
            check(o.lane==='center'&&o.cityAssetId===o.spec.cityAssetId&&o.forestAssetId===o.spec.forestAssetId,'incorrect hazard artwork or lane');
            seen.add(o.id);check(!recent.slice(-4).includes(o.kind),'repeat');
            const crest=w.objects.find(k=>k.layer==='coins'&&Math.abs(k.at-o.at)<.001);
            if(o.collisionType==='wall')check(!crest,'unreachable wall crown coin');
            else {
              const nominal=trail.chestHeight+o.spec.height*trail.risePerObstaclePixel;
              const apex=c.jumpSpeed*o.arc.hold-c.gravity*o.arc.hold**2/2;
              const target=o.spec.sheet?Math.max(nominal,apex+18):nominal;
              check(crest&&Math.abs(crest.radialOffset-target)<.001,'missing arch or incorrect crown height');
            }
            if(prev && o.entry-prev.exit>=rules.restGap-1e-6)run=0;
            run=o.spec.group==='ground'?run+1:0;check(run<=2,'jump streak');
            if(prev)check(o.entry-prev.exit+1e-6>=rules.minimumGap,'gap');
            if(prev)check(o.launch-prev.landing+1e-6>=rules.coinTrail.landingRoom,'launch before recovery');
            recent.push(o.kind);prev=o;
          }
          for(const van of w.objects.filter(o=>o.layer==='traffic')){
            check(!w.objects.some(o=>o.layer==='obstacles'&&van.at>o.entry-rules.warning-104&&van.at<o.exit+144),'truck in warning window');
          }
        }
        check(lanes.has('near')&&lanes.has('far'),'empty roadside');
        for(const group of ['ground','wall']){
          const ids=rules.types.filter(t=>t.group===group).map(t=>t.id),pool=recent.filter(id=>ids.includes(id));
          for(let i=0;i+ids.length<=pool.length;i+=ids.length)check(new Set(pool.slice(i,i+ids.length)).size===ids.length,'deck');
        }
      }
      check(vergeKinds.size===11,'missing relocated props');
      let count=0;
      for(const input of ['walk','jump']){
        for(const theme of ['city','forest','blend']){
          const w=makeWorld(c,6417),done=new Map(),aimed=new Set(),entries=new Map();
          for(let step=0;step<12000&&done.size<6;step++){
            const target=w.objects.find(o=>o.layer==='obstacles'&&!aimed.has(o.id)&&w.distance>=o.launch);
            if(target){aimed.add(target.id);if(input==='jump'&&target.arc){jump(w);w.guideRelease=w.time+target.arc.hold}}
            if(w.time>=w.guideRelease){releaseJump(w);w.guideRelease=Infinity}
            advance(w,1/120,theme==='forest'||(theme==='blend'&&step%45<23));
            for(const o of w.objects){
              if(o.layer!=='obstacles'||o.enteredAt===null)continue;
              if(entries.has(o.id))check(o.enteredAt===entries.get(o.id),'trigger restarted');
              entries.set(o.id,o.enteredAt);
              if(o.result!=='passed'||done.has(o.kind))continue;
              const hit=o.impactAt!==null;
              if(theme!=='blend')check(hit===(theme==='city'&&(input==='walk'||o.collisionType==='wall')),o.kind+input+theme);
              if(input==='jump'&&o.spec.group==='passage')check(o.enterHeight>90,'air entry');
              done.set(o.kind,[hit,o.enterHeight]);
            }
          }
          check(done.size===6,'six encounters');
          check(theme==='city'?w.score>0:w.score===0,'city-only currency');
          count+=done.size;
        }
      }
      return {seeds:45,encounterChecks:count,retiredPreviews:retired.length,gapCount,maxCoinGap,speeds};
    }"""))
    print(page.evaluate("""async()=>{
      const {config:c,makeWorld,jump,releaseJump,advance}=await import('./world.js');
      const counts={10:0,50:0,100:0,500:0};
      for(let seed=0;seed<24;seed++){
        const w=makeWorld(c,seed),checked=new Set(),picked=new Set();
        let sum=0,nextRelease=Infinity;
        for(let i=0;i<5400;i++){
          const h=w.objects.find(o=>o.arc && o.launch<=w.distance && !checked.has(o.id));
          if(h){
            if(!w.grounded)throw Error('airborne at next launch '+h.id);
            checked.add(h.id);jump(w);nextRelease=w.time+h.arc.hold;
          }
          if(w.time>=nextRelease){releaseJump(w);nextRelease=Infinity}
          const wall=w.objects.some(o=>o.collisionType==='wall'&&w.distance>=o.entry-35&&w.distance<o.exit-5);
          advance(w,1/60,wall);
          for(const o of w.objects){
            if(o.layer==='obstacles' && o.impactAt!==null)throw Error('guide jump hit '+o.kind);
            if(o.layer!=='coins')continue;
            if(o.at<w.distance-36 && !o.collected)throw Error('missed guide coin '+o.id);
            if(o.collected&&!picked.has(o.id)){counts[o.value]++;sum+=o.value;picked.add(o.id)}
          }
        }
        if(sum!==w.score)throw Error('wallet mismatch');
      }
      if(!(counts[10]>counts[50]&&counts[50]>counts[100]&&counts[100]>counts[500]&&counts[500]>0))throw Error(JSON.stringify(counts));
      return counts;
    }"""))
    # Real keyboard input through the focused production canvas.
    page.evaluate("""async()=>{
      const {advance,makeWorld,config}=await import('./world.js');
      Object.assign(s,makeWorld(config,6417));
      const first=s.objects.find(o=>o.kind==='loose'&&o.layer==='obstacles');
      while(s.distance<first.launch)advance(s,1/120,false);
    }""")
    page.keyboard.down('z');page.keyboard.down('Space');page.evaluate('window.freeze=false')
    page.wait_for_function('!s.grounded&&s.velocity<=0&&s.themeBlend>0');page.keyboard.up('z');page.keyboard.up('Space')
    page.wait_for_function('s.grounded&&s.themeBlend===0')
    assert page.evaluate("s.objects.some(o=>o.kind==='loose'&&o.result==='passed'&&o.impactAt===null)")
    page.evaluate('window.freeze=true;')
    for label,kind,dist in [('loose','loose',80),('archive','archive',100),('terrace','terrace',100)]:
        page.evaluate("""async ([kind,offset])=>{
          const {advance,makeWorld,config}=await import('./world.js');
          Object.assign(s,makeWorld(config,6417));
          let target;while(!(target=s.objects.find(o=>o.layer==='obstacles'&&o.kind===kind&&o.at>s.distance+offset)))advance(s,1/60,false);
          while(s.distance<target.at-offset)advance(s,1/120,false);
        }""",[kind,dist])
        for theme,b in [('city',0),('forest',1)]:
            page.evaluate('b=>s.themeBlend=b',b)
            page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
            page.screenshot(path=str(out/(label+'-'+theme+'.jpg')),type='jpeg',quality=89)
            if label=='archive' and theme=='city':
                page.set_viewport_size({'width':480,'height':270})
                page.wait_for_function('document.querySelector("canvas").width===480')
                page.screenshot(path=str(out/'archive-city-small.jpg'),type='jpeg',quality=92)
                page.set_viewport_size({'width':960,'height':540})
                page.wait_for_function('document.querySelector("canvas").width===960')
    rain=page.evaluate("""async()=>{
      const {fx}=await import('./world.js'),strength=fx.cityRainStrength;
      const g=document.querySelector('canvas').getContext('2d');
      async function sky(blend,rain){
        s.themeBlend=blend;fx.cityRainStrength=rain;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        return g.getImageData(200,12,525,100).data;
      }
      const changes=[];
      for(const blend of [0,.5,1]){
        const dry=await sky(blend,0),wet=await sky(blend,strength);
        changes.push(wet.reduce((total,v,i)=>total+Math.abs(v-dry[i]),0));
      }
      return changes;
    }""")
    assert rain[0]>rain[1]>0 and rain[2]==0,rain
    print('Rain RGB difference in city, transition, forest:',rain)
    assert not errors,errors
