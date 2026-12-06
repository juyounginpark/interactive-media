from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome');page=b.new_page();page.goto('http://127.0.0.1:8765/world.js')
 print(page.evaluate("""async()=>{
 const {makeWorld,advance,jump,config}=await import('./world.js');
 const {rules}=await import('./obstacle-world.js');
 const {timeAtDistance}=await import('./running.js');
 const outcomes=[]; const dt=1/120;
 for(const spec of rules.types.filter(k=>k.sheet)){
  for(const mode of ['cityJump','forestGround','cityGround']){
   const c={...config,speed:config.speed*config.topSpeedMultiplier,topSpeedMultiplier:1},s=makeWorld(c,48,spec.id);
   const o=s.objects.find(x=>x.layer==='obstacles');
   const wall=o.spec.group==='wall';
   if(wall){
    if((timeAtDistance(o.entry,c)-timeAtDistance(o.warningAt,c))<2.19)throw Error('short warning');
    if(s.objects.some(x=>x.layer==='coins'&&x.at>o.entry&&x.at<o.exit))throw Error('coins inside wall');
   }
   s.score=1000;let takeoff=false,hit=0,slow=false,recovered=false;
   const held=mode==='forestGround';
   for(let i=0;i<5000;i++){
    s.objects.filter(x=>x.layer==='coins').forEach(x=>x.collected=true);
    if(mode==='cityJump'&&!takeoff&&s.time>=timeAtDistance(o.at,c)-1){jump(s,c);takeoff=true}
    const prev=s.distance,was=s.lastHitTime;
    advance(s,dt,held,c);
    if(s.lastHitTime!==was)hit++;
    const ratio=(s.distance-prev)/(c.speed*dt);
    if(s.time>s.lastHitTime+.01&&s.time<s.lastHitTime+.2&&ratio<.79)slow=true;
    if(hit&&s.time>s.lastHitTime+.83&&ratio>.999)recovered=true;
    if(o.result==='passed'&&(hit===0||recovered))break;
   }
   const expected=held?0:(wall||mode==='cityGround'?1:0);
   if(hit!==expected||s.score!==(expected?850:1000)||slow!==!!expected||o.result!=='passed')throw Error(JSON.stringify({kind:o.kind,mode,hit,expected,score:s.score,slow,recovered}));
   outcomes.push([o.kind,mode,hit,s.score,slow,recovered]);
  }
 }
 const w=makeWorld(config,71,'cabinet-wall');
 const barrier=w.objects.find(o=>o.collisionType==='wall');
 w.score=70;
 function tick(held){
   w.objects.filter(o=>o.layer==='coins').forEach(o=>o.collected=true);
   advance(w,dt,held,config);
 }
 while(w.distance<barrier.at)tick(true);
 if(w.score!==70||barrier.impactAt!==null)throw Error('forest entry');
 tick(false);const stamp=barrier.impactAt;
 if(w.score!==59||w.lastLoss!==11||stamp===null)throw Error('mid-wall city hit or rounding');
 for(let i=0;i<100;i++)tick(i%2===0);
 if(w.score!==59||barrier.impactAt!==stamp)throw Error('duplicate penalty');
 return '18 approach cases plus mid-wall theme reversals passed. Verified forest immunity, rounded 15% once, slowdown and recovery.';
 }"""))
 b.close()
