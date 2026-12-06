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
 const returned=w.time;
 while(w.time+dt<returned+.7)tick(false);
 if(w.score!==70||barrier.impactAt!==null||w.lastHitTime!==-Infinity)throw Error('damage during return grace');
 tick(false);if(barrier.impactAt===null)tick(false);
 const stamp=barrier.impactAt;
 if(stamp<returned+.7-1e-9||stamp>returned+.7+dt+1e-9)throw Error('wrong grace duration');
 if(w.score!==59||w.lastLoss!==11||stamp===null)throw Error('mid-wall city hit or rounding');
 for(let i=0;i<100;i++)tick(i%2===0);
 if(w.score!==59||barrier.impactAt!==stamp)throw Error('duplicate penalty');
 for(const held of [true,false]){
  const run=makeWorld(config,71);let last=null,count=0;
  while(run.time<240){
   if(run.time<rules.wallRun.startSeconds && run.time+1/30>=rules.wallRun.startSeconds)run.score=10000;
   const before=run.distance,previousScore=run.score;
   advance(run,1/30,held,config);
   if(run.time>=rules.wallRun.startSeconds && (run.score<previousScore||
      (run.lastHitTime===run.time&&run.lastLoss!==0)))throw Error('late hit deducted coins');
   if(held && run.time>179 && run.time<180 && run.themeBlend!==1)throw Error('forest closed early');
   if(held && run.time>=180 && run.time<180.7 &&
      (Math.abs(run.forestReturnSafeUntil-180.7)>1e-9||run.lastHitTime!==-Infinity))throw Error('forced return grace');
   if(held && run.time>=181 && run.lastHitTime<180.7)throw Error('expired grace did not restore damage');
   if(run.time>=rules.wallRun.startSeconds && run.target)throw Error('forest input bypassed cutoff');
   if(run.time>rules.wallRun.startSeconds+config.transitionTime && run.themeBlend!==0)throw Error('forest still visible');
   for(const o of run.objects){
    if(run.obstacleRoute.firstWallEntry===undefined||o.layer!=='obstacles'||o.entry<run.obstacleRoute.firstWallEntry)continue;
    if(o.entry<=before||o.entry>run.distance)continue;
    if(!last&&Math.abs(run.time-rules.wallRun.startSeconds)>.04)throw Error('late wall run start');
    if(o.collisionType!=='wall'||(last&&(o.kind===last.kind||Math.abs(o.entry-last.exit-rules.wallRun.gap)>1e-6)))throw Error('interrupted wall run');
    last=o;count++;
   }
  }
  if(count<20)throw Error('missing continuous walls');
 }
 return '18 approach cases, mid-wall reversals, forest cutoff and continuous city walls passed.';
 }"""))
 b.close()
