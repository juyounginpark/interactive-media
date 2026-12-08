import {holdForHeight,sampleJump} from './jump.js';
import {distanceAtTime,timeAtDistance} from './running.js';
export const rules=await (await fetch(new URL('./obstacles.json',import.meta.url))).json();
const byId=new Map(rules.types.map(type=>[type.id,type]));
const hurdles=rules.types.filter(t=>t.group==='ground'),walls=rules.types.filter(t=>t.group==='wall');
const vehicles=['city.truck','city.car-taxi','city.car-post','city.car-compact'];

export function obstacleRoute(seed,firstCrossing){
  const opening=byId.has(firstCrossing)?[firstCrossing]:rules.tutorial;
  return {seed:seed^0x193ea725,coinRandom:{seed:seed^0x4fd81ec3},coinTail:[{at:0,height:rules.coinTrail.chestHeight}],
    deck:[],wallDeck:[],vehicleDeck:[],lastCar:null,nextWall:5,
    recent:[],groundRun:0,number:0,exit:0,landing:0,trafficAfter:6,opening};
}
function nextType(route,random,wallRun=false){
  const tutorial=route.opening[route.number];
  const wall=wallRun||(tutorial?byId.get(tutorial).group==='wall':route.number===route.nextWall);
  const deck=wall?route.wallDeck:route.deck;
  if(!deck.length)deck.push(...(wall?walls:hurdles));
  const fresh=deck.filter(t=>!route.recent.includes(t.id));
  const choices=fresh.length?fresh:(wallRun&&deck.length>1?deck.filter(t=>t.id!==route.recent.at(-1)):deck);
  const selected=tutorial?byId.get(tutorial):choices[Math.floor(random(route)*choices.length)];
  const idx=deck.indexOf(selected);if(idx>=0)deck.splice(idx,1);
  if(wall&&!wallRun)route.nextWall=route.number+rules.wallEvery[0]+Math.floor(random(route)*(rules.wallEvery[1]-rules.wallEvery[0]+1));
  route.recent=[...route.recent.slice(-3),selected.id];
  return selected;
}
function coinTrail(route,o,c,add,random){
  const {baseSpacing,density,chestHeight,denominations,widthScale,landingRoom,risePerObstaclePixel}=rules.coinTrail;
  const spacing=baseSpacing/density;
  const padding=Math.min((widthScale-1)*(o.at-o.launch),landingRoom/4);
  const wall=o.spec.group==='wall';
  const start=wall?o.entry-85:o.launch-padding,end=o.landing+padding;
  // Carry the previous descent into this stretch. Both crowns are anchors;
  // crossing a landing or a takeoff never restarts the coin spacing.
  const points=route.coinTail,previousEnd=points.at(-1).at,run=start-previousEnd;
  const total=denominations.reduce((sum,d)=>sum+d.weight,0);
  function coin(at,height){
    let draw=random(route.coinRandom)*total;
    const d=denominations.find(d=>(draw-=d.weight)<0);
    const item=add(at,'coin','coins',height,'shared.won-'+d.value,null);
    item.value=d.value;item.size=d.size;
  }
  const wave=random(route.coinRandom)<.45;
  const connectorSteps=Math.max(1,Math.ceil(run/(spacing/4)));
  for(let i=1;i<=connectorSteps;i++){
    const f=i/connectorSteps;
    points.push({at:previousEnd+f*run,height:chestHeight-(wave?21*Math.sin(Math.PI*f)**2:0)});
  }
  function arch(f){
    const x=2*f-1,x2=x*x;
    // A level tangent at both feet and a broad, rounded crown.
    const lift=(1-x2)**2*(1+1.6*x2);
    const nominal=chestHeight+o.spec.height*risePerObstaclePixel;
    // Low, broad trays require a longer hop than a narrow pile of paper.
    // Keep their crest within pickup reach at the apex of the guided jump.
    const peak=o.spec.sheet?Math.max(nominal,sampleJump(0,c.jumpSpeed,o.arc.hold,c).height+18):nominal;
    const height=chestHeight+(peak-chestHeight)*lift;
    const at=f<.5?start+2*f*(o.at-start):o.at+(2*f-1)*(end-o.at);
    return {at,height};
  }
  if(wall){
    route.coinTail=[{at:o.exit+24,height:chestHeight}];
  }else{
    for(let i=1;i<=32;i++)points.push(arch(i/64));
    route.coinTail=[points.at(-1)];
    for(let i=33;i<=64;i++)route.coinTail.push(arch(i/64));
  }

  // Chord length on the projected planet, including the difference in height.
  const lengths=[0];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    const across=2*Math.sqrt((c.radius+a.height)*(c.radius+b.height))*Math.sin((b.at-a.at)/(2*c.radius));
    lengths.push(lengths[i-1]+Math.hypot(b.height-a.height,across));
  }
  const length=lengths.at(-1),segments=Math.max(1,Math.ceil(length/spacing));
  let j=1;
  for(let i=1;i<=segments;i++){
    const d=length*(i/segments);
    while(j<points.length-1 && lengths[j]<d)j++;
    const a=points[j-1],b=points[j],f=(d-lengths[j-1])/(lengths[j]-lengths[j-1]);
    coin(a.at+f*(b.at-a.at),a.height+f*(b.height-a.height));
  }
}
export function populateObstacles(s,far,add,random,c){
  const route=s.obstacleRoute;
  const start=rules.wallRun.startSeconds;
  const predictedDistance=t=>s.distance+distanceAtTime(t,c)-distanceAtTime(s.time,c);
  // Leave a warning window plus time for the previous city's hit slowdown to expire.
  const reserveFrom=predictedDistance(start-rules.wallWarningSeconds-rules.cityHit.recoverySeconds);
  while(route.exit<far+rules.warning){
    if(route.waitingForWallRun){
      if(s.distance<route.exit || s.time-s.lastHitTime<rules.cityHit.recoverySeconds)return;
      route.waitingForWallRun=false;
      route.firstWallEntry=predictedDistance(start);
    }
    const late=route.firstWallEntry!==undefined;
    const firstLate=late && route.exit<route.firstWallEntry;
    const spec=nextType(route,random,late);
    let entry=late?(firstLate?route.firstWallEntry:route.exit+rules.wallRun.gap):rules.firstEntry+(route.startAt||0);
    if(!late){
      const rest=route.groundRun>=2;
      const gap=rest?rules.restGap:rules.minimumGap;
      route.groundRun=rest?1:route.groundRun+1;
      if(route.number>0)entry=route.exit+gap+random(route)*rules.gapJitter;
    }
    if(!late && route.number===route.trafficAfter && route.exit+145+rules.warning+105<reserveFrom){
      // Let the entire vehicle pass the runner before the next warning begins.
      const crossing=route.exit+145;
      if(!route.vehicleDeck.length)route.vehicleDeck.push(...vehicles);
      const choices=route.vehicleDeck.filter(id=>id!==route.lastCar);
      const car=choices[Math.floor(random(route)*choices.length)];
      route.vehicleDeck.splice(route.vehicleDeck.indexOf(car),1);route.lastCar=car;
      add(crossing,'serviceTraffic','traffic',0,car,'forest.leaf').lane='far';
      entry=Math.max(entry,crossing+rules.warning+105);
      route.trafficAfter+=6+(route.seed>>>8)%4;
    }
    if(spec.group==='wall'){
      if(!late){
        const clearTime=timeAtDistance(route.landing+rules.coinTrail.landingRoom,c);
        entry=Math.max(entry,distanceAtTime(clearTime+rules.wallWarningSeconds,c));
      }
      const at=entry+spec.width/2,exit=entry+spec.width;
      if(!late && exit>reserveFrom){route.waitingForWallRun=true;continue}
      const o=add(at,spec.id,'obstacles',0,spec.cityAssetId,spec.forestAssetId);
      Object.assign(o,{spec,lane:'center',entry,exit,launch:entry,landing:exit,joinedWall:late&&rules.wallRun.gap===0,
        warningAt:distanceAtTime(timeAtDistance(entry,c)-rules.wallWarningSeconds,c),
        collisionType:'wall',result:'ahead',impactAt:null,enteredAt:null});
      if(!late||firstLate)coinTrail(route,o,c,add,random);
      route.landing=route.exit=exit;route.number++;route.groundRun=2;
      continue;
    }
    const rise=holdForHeight(spec.height+8,c),halfSpan=spec.width/2+rules.bodyHalfWidth+3;
    const ready=timeAtDistance(route.landing+rules.coinTrail.landingRoom,c);
    const at=Math.max(entry+spec.width/2,distanceAtTime(ready+rise,c)+halfSpan);
    // Centre the jump on the encounter at the speed the runner will have there.
    const crest=timeAtDistance(at,c);
    const approach=crest-timeAtDistance(at-halfSpan,c);
    const departure=timeAtDistance(at+halfSpan,c)-crest;
    const hold=Math.min(c.jumpHoldSeconds,rise+Math.max(approach,departure));
    const launch=distanceAtTime(crest-hold,c),landing=distanceAtTime(crest+hold,c);
    if(landing>reserveFrom){route.waitingForWallRun=true;continue}
    entry=at-spec.width/2;
    const o=add(at,spec.id,'obstacles',0,spec.cityAssetId,spec.forestAssetId);
    Object.assign(o,{spec,lane:'center',entry,exit:entry+spec.width,
      collisionType:spec.group,result:'ahead',impactAt:null,enteredAt:null});
    Object.assign(o,{arc:{hold,flight:2*hold},launch,landing});
    coinTrail(route,o,c,add,random);
    route.landing=o.landing;
    route.exit=o.exit;route.number++;
  }
}
export function stepObstacles(s,c,prevDistance,prevHeight,prevVelocity,wasGrounded,dt){
  const start=prevDistance+c.radius*c.footAngle,end=s.distance+c.radius*c.footAngle;
  function timeAt(at){
    if(at<=start)return 0;
    if(at>=end)return dt;
    return dt*(at-start)/(end-start);
  }
  const heightAt=t=>wasGrounded?0:sampleJump(prevHeight,prevVelocity,t,c).height;
  const vulnerableFrom=(s.forestReturnSafeUntil??-Infinity)-(s.time-dt);
  for(const o of s.objects){
    if(o.layer!=='obstacles'||o.result==='passed')continue;
    const passage=o.spec.group==='passage';
    const halfContact=o.spec.width*rules.colliderScale/2+rules.bodyHalfWidth;
    const first=passage?o.entry:o.at-halfContact,last=passage?o.exit:o.at+halfContact;
    if(end<first||start>last)continue;
    const a=timeAt(first),b=timeAt(last);
    if(o.enteredAt===null){
      o.enteredAt=s.time-dt+a;o.enterHeight=heightAt(a);o.result='inside';
    }
    if(!passage&&!s.target&&o.impactAt===null&&b>=vulnerableFrom){
      const contactStart=Math.max(a,vulnerableFrom);
      const low=Math.min(heightAt(contactStart),heightAt(b));
      if(low<=o.spec.height*rules.colliderScale){
        o.impactAt=s.time;s.lastImpact=o.id;
        s.onSound?.('impact');
        s.lastHitTime=s.time;
        s.lastLoss=s.time<rules.wallRun.startSeconds?Math.round(s.score*rules.cityHit.lossFraction):0;
        s.hitDistance=s.distance;s.hitHeight=heightAt(contactStart);
        s.score-=s.lastLoss;
      }
    }
    if(end>=last)o.result='passed';
  }
}
