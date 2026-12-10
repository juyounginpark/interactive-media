import {bays,furniture,neighbourBays,neighbourFittings,neighbourStart,houseEnd,doorwayAt,jumpMark,forestMark,ceilingAboveRunner} from './street-home.js';
import {Tween,Easing} from './vendor/tween.esm.js';
import {obstacleRoute,populateObstacles,stepObstacles,rules} from './obstacle-world.js';
import {sampleJump} from './jump.js';
import {distanceAtTime,timeAtDistance} from './running.js';
import {roadRing,roadPointAt,roadLanes,laneSpan,roadsideScale} from './road-geometry.js';
import {peopleRoute,populatePeople} from './people.js';
export const fx=await (await fetch(new URL('./effects.json',import.meta.url))).json();
export const manifest=await (await fetch(new URL('./manifest.json',import.meta.url))).json();
const adultJumpHeight=manifest.assets['city.pose4'].displaySize[1]*fx.adultScale;
const childJumpHeight=manifest.assets['forest.pose4'].displaySize[1]*fx.childScale;
const pace=1.8;
export const config = {cx:480,cy:649,radius:331,footAngle:0,sectors:12,speed:63*pace,
  speedRampSeconds:300,topSpeedMultiplier:1.5,
  minJumpHeight:12,maxJumpHeight:250,jumpHoldSeconds:1,transitionTime:fx.transitionDuration,
  get jumpSpeed(){return 2*this.maxJumpHeight/this.jumpHoldSeconds},
  get gravity(){return this.jumpSpeed/this.jumpHoldSeconds}};
const TAU=Math.PI*2;
const landmarks=(await (await fetch(new URL('./landmarks.json',import.meta.url))).json()).filter(mark=>!mark.sourceOnly);
const streetPost=landmarks.find(mark=>mark.id==='post');
const streetscape=landmarks.filter(mark=>!mark.atlasCell&&!mark.openingSprite);
const roadsideItems=landmarks.filter(mark=>mark.atlasCell);
const machinery={vent:['module',-91],stack:['wheel',-153],cabinet:['belt',-120]};
const tall=new Set(['tower','stack','light','vent']);

// Mulberry32: a fresh seed per play, repeatable only when explicitly supplied for review.
function random(route){
  route.seed=(route.seed+0x6d2b79f5)>>>0;
  let n=route.seed;
  n=Math.imul(n^(n>>>15),n|1);
  n^=n+Math.imul(n^(n>>>7),n|61);
  return ((n^(n>>>14))>>>0)/4294967296;
}
function nextLandmark(q){
  const small=q.nextSmall;
  q.nextSmall=!small;
  const deck=small?q.smallDeck:q.remaining;
  if(!deck.length)deck.push(...(small?roadsideItems:streetscape));
  const choices=deck.filter(mark=>!q.recent.includes(mark.id));
  const mark=choices[Math.floor(random(q)*choices.length)];
  if(tall.has(mark.id)||tall.has(q.recent.at(-1)))q.nextSite+=70;
  deck.splice(deck.indexOf(mark),1);
  q.recent=[...q.recent.slice(-2),mark.id];
  return {mark,variation:.93+random(q)*.14};
}
function populate(s,c){
  const q=s.route,near=s.distance-2.4*c.radius;
  let far=s.distance+2.4*c.radius;
  if(s.objects.some(o=>o.at<near))s.objects=s.objects.filter(o=>o.at>=near);
  function add(at,kind,layer,offset,city,forest,scale=1){
    const angle=at/c.radius;
    const o={id:q.serial++,kind,at,angle,sectorId:Math.floor(at/(TAU*c.radius)*c.sectors),
      layer,radialOffset:offset,cityAssetId:city,forestAssetId:forest,scale,
      collisionType:layer==='coins'?'pickup':'none',collected:false};
    s.objects.push(o);return o;
  }
  function placeLandmark(mark,at,lane,variation){
    const curb=roadLanes[lane],ring=roadRing(c,curb);
    let scale=variation*(lane==='near'?1:fx.farCurbScale);
    for(const theme of ['city','forest']){
      const [,w,h]=mark[theme],feet=mark.feet[theme];
      const anchor=(feet[0][0]+feet.at(-1)[0])/2;
      scale=Math.min(scale,roadsideScale(ring,w*Math.max(anchor,1-anchor),h));
    }
    const city='city.'+mark.city[0],forest=mark.openingSprite?city:'forest.'+mark.forest[0];
    const prop=add(at,mark.id,'props',0,city,forest,scale);
    prop.lane=lane;prop.curb=curb;
    if(machinery[mark.id]){
      const [layer,offset]=machinery[mark.id];
      add(at,mark.id,layer,offset,'city.'+layer,null);
    }
    return prop;
  }
  if(s.home&&!s.home.placed){
    for(const bay of [...neighbourBays,...bays])add((bay.from+bay.to)/2,bay.id,'homeWall',0,null,null);
    for(const item of [...neighbourFittings,...furniture]){
      const o=add(item.at,item.id,'homeFurniture',0,null,null);
      o.furnishing=item;
    }
    const postWidth=streetPost.city[1]*fx.farCurbScale;
    const post=placeLandmark(streetPost,neighbourStart-postWidth/2-22,'far',1);
    s.home.leftEdge=post.at-postWidth/2;
    s.home.placed=true;
  }
  populateObstacles(s,far+590,add,random,c);
  const knownRoad=s.obstacleRoute.waitingForWallRun?s.obstacleRoute.exit:Infinity;
  populatePeople(s,Math.min(far+340,knownRoad),c,add,random);
  far=Math.min(far,knownRoad);
  while(q.nextSite<far){
    q.pending??=nextLandmark(q);
    const {mark,variation}=q.pending;
    const halfWidth=Math.min(c.radius,variation*Math.max(mark.city[1],mark.forest[1])/2);
    // Keep prominent roadside silhouettes clear of the running lane,
    // and leave room to read a low hurdle on its approach.
    function openSite(near){
      let at=q.nextSite;
      const clearance=near?halfWidth+14:Math.min(65,halfWidth)+8;
      const curbShift=near?Math.abs(laneSpan(c.footAngle).x*roadLanes.near):0;
      // Alternate these checks until both the runner's warning area and
      // the shared footprints of people on this curb are clear.
      let previous;
      do{
        previous=at;
        if(s.home&&at+halfWidth+22>s.home.leftEdge&&at-halfWidth-22-curbShift<houseEnd){
          at=houseEnd+halfWidth+22+curbShift;
        }
        for(const person of s.objects){
          if(person.layer!=='people')continue;
          // A post on the front curb projects across the back curb too.
          const sameLane=person.lane===(near?'near':'far');
          const room=person.span+halfWidth+(sameLane?12:Math.abs(laneSpan(0).x)+10);
          if(Math.abs(at-person.at)<room)at=person.at+room;
        }
        for(const hurdle of s.objects){
          if(hurdle.layer!=='obstacles')continue;
          const lead=hurdle.collisionType==='ground'?32:8;
          const exit=hurdle.exit+clearance+curbShift;
          if(at>=hurdle.entry-clearance-lead&&at<exit)at=exit;
        }
      }while(at>previous);
      return at;
    }
    let near=mark.nearCurb&&q.lastLane!=='near',at=openSite(near);
    // If the foreground is booked through another entire scenery interval,
    // try the back curb before pushing this landmark down the course.
    if(near && at-q.nextSite>198){
      const back=openSite(false);
      if(back<at){at=back;near=false}
    }
    // The next batch of obstacles must be known before committing this site.
    if(at>=far)break;
    q.nextSite=at;
    q.pending=null;
    const lane=near?'near':'far';
    q.lastLane=lane;
    placeLandmark(mark,q.nextSite,lane,variation);
    q.nextSite+=(mark.atlasCell?100:175)+random(q)*85;
  }
}
export function makeWorld(c=config,seed=crypto.getRandomValues(new Uint32Array(1))[0],firstCrossing,withHome=false){
  const s={objects:[],peopleRoute:peopleRoute(seed),obstacleRoute:obstacleRoute(seed,firstCrossing),lastImpact:null,lastHitTime:-Infinity,lastLoss:0,route:{seed,nextSite:-520,serial:0,recent:[],remaining:[],smallDeck:[],nextSmall:false},
    distance:0,rotation:0,height:0,velocity:0,grounded:true,landing:0,score:0,time:0,themeBlend:0,forestReturnSafeUntil:-Infinity,phase:0,effects:[],footprints:[]};
  if(withHome){
    const rearMetre=manifest.assets['city.pose0'].displaySize[1]*fx.adultScale/1.70*fx.farCurbScale;
    s.home={step:'start',wait:0,exitAt:doorwayAt(c),overhead:ceilingAboveRunner(c,rearMetre)};
    const firstCoinAt=s.home.exitAt+96;
    s.peopleRoute.nextTime=timeAtDistance(s.home.exitAt+235,c);
    s.obstacleRoute.startAt=firstCoinAt;
    s.obstacleRoute.landing=firstCoinAt;
    s.obstacleRoute.coinTail[0].at=firstCoinAt;
  }
  populate(s,c);
  return s;
}
export function jump(s,c=config){
  if(!s.grounded)return;
  if(s.home?.step==='jump')s.home.step='landing';
  s.velocity=c.jumpSpeed;
  s.grounded=false;s.jumpReleased=false;s.landing=0;
  s.onSound?.(s.target?'forest-jump':'city-jump');
}
export function releaseJump(s,c=config){
  if(s.grounded||s.jumpReleased||s.velocity<=0)return;
  const remaining=Math.max(0,c.minJumpHeight-s.height);
  s.jumpReleased=true;
  // A tap completes the minimum hop. Otherwise retrace the ascent from
  // the release point with the same speed at each height.
  s.velocity=remaining?Math.min(s.velocity,Math.sqrt(2*c.gravity*remaining)):-s.velocity;
}
export function position(s,o,c=config){
  return roadPointAt(roadRing(c,o.curb??roadLanes.center),o.at,s.distance,c.radius,o.radialOffset??0);
}
export function skipToWallRun(s,forestRequested,c=config){
  const destination=rules.wallRun.startSeconds;
  if(s.time>=destination)return false;
  // Generate the course in order so the first joined wall is placed at the new playhead.
  while(s.time<destination){
    advance(s,Math.min(.1,destination-s.time),forestRequested,c,true);
  }
  s.effects=s.effects.filter(e=>s.time-e.t<.45);
  return true;
}
export function advance(s,dt,forestRequested,c=config,skipping=false){
  const prevDistance=s.distance,prevHeight=s.height,prevVelocity=s.velocity,wasGrounded=s.grounded;
  const start=s.time,home=s.home;
  if(skipping&&home&&home.step!=='done'){
    home.step='done';
  }
  const waiting=home&&['jump','landing','forest','return'].includes(home.step);
  if(waiting)home.wait+=dt;else s.time+=dt;
  const motionTime=s.time+(home?.wait||0);
  const forest=forestRequested && s.time<rules.wallRun.startSeconds &&
    (!home||['forest','return','done'].includes(home.step));
  const baseDistance=distanceAtTime(s.time,c)-distanceAtTime(start,c);
  const hit=rules.cityHit,age=start-s.lastHitTime;
  let distance=baseDistance;
  if(!forest && age<hit.recoverySeconds){
    const active=Math.min(dt,hit.recoverySeconds-age);
    const drag=(1-hit.speedMultiplier)*(1-(age+active/2)/hit.recoverySeconds);
    distance-=baseDistance*(active/dt)*drag;
  }
  s.distance+=distance;
  s.rotation=(s.distance/c.radius)%TAU;
  if(home){
    if(!skipping&&prevDistance<home.exitAt-75&&s.distance>=home.exitAt-75)s.onSound?.('door');
    if(prevDistance<home.exitAt&&s.distance>=home.exitAt){
      home.unfoldAt=s.time;
      if(home.step==='exit')home.step='done';
    }
    if(!skipping&&start-home.unfoldAt<1.48&&s.time-home.unfoldAt>=1.48)s.onSound?.('canopy');
    if(home.step==='start'&&s.distance>=jumpMark)home.step='jump';
    if(home.step==='window'&&s.distance>=forestMark)home.step='forest';
  }
  populate(s,c);
  s.phase=(s.distance/9)%TAU;s.landing=Math.max(0,s.landing-dt);
  const target=forest?1:0;
  if((s.target??0)!==target){
    if(!forest){
      const returnedAt=forestRequested&&s.time>=rules.wallRun.startSeconds?rules.wallRun.startSeconds:start;
      s.forestReturnSafeUntil=returnedAt+hit.forestReturnGraceSeconds;
    }
    s.transition?.stop();s.target=target;
    s.transition=new Tween(s).to({themeBlend:target},Math.max(1,1000*c.transitionTime*Math.abs(target-s.themeBlend)))
      .easing(Easing.Sinusoidal.InOut).start((motionTime-dt)*1000);
  }
  s.transition?.update(motionTime*1000);
  if(home?.step==='forest'&&s.themeBlend>=.999)home.step='return';
  if(home?.step==='return'&&!forest&&s.themeBlend<=.001)home.step='exit';
  if(!s.grounded){
    let motion=sampleJump(s.height,s.velocity,dt,c);
    if(home && prevDistance<home.exitAt){
      const body=adultJumpHeight+(childJumpHeight-adultJumpHeight)*s.themeBlend;
      const limit=home.overhead-body;
      const clearance=limit-prevHeight;
      // Solve for first contact within the portion of this step spent under the roof.
      const indoorTime=s.distance>home.exitAt ? dt*(home.exitAt-prevDistance)/(s.distance-prevDistance) : dt;
      const speedSq=prevVelocity*prevVelocity-2*c.gravity*clearance;
      if(clearance<0){
        motion=sampleJump(limit,Math.min(0,prevVelocity),dt,c);
      }else if(prevVelocity>0 && speedSq>=0){
        const hitTime=2*clearance/(prevVelocity+Math.sqrt(speedSq));
        if(hitTime<=indoorTime)motion=sampleJump(limit,0,dt-hitTime,c);
      }
    }
    Object.assign(s,motion);
    if(s.height<=0){if(home?.step==='landing')home.step='window';s.height=0;s.velocity=0;s.grounded=true;s.landing=.18;
      if(!skipping)s.onSound?.(s.target?'forest-land':'city-land')}}
  const prints=s.footprints;
  while(prints.length&&s.distance-prints[0].at>=240)prints.shift();
  if(skipping)return;
  const stride=9*Math.PI; // Two footfalls per four-pose running cycle.
  const beat=Math.floor(s.distance/stride);
  if(s.grounded&&(!wasGrounded||beat>Math.floor(prevDistance/stride))){
    prints.push({at:wasGrounded?beat*stride:s.distance,side:prints.length?-prints[prints.length-1].side:1});
  }
  stepObstacles(s,c,prevDistance,prevHeight,prevVelocity,wasGrounded,dt);
  if(home&&home.step!=='done')return;
  const foot=c.footAngle;
  for(const o of s.objects){if(forest||s.themeBlend>0||o.collisionType!=='pickup'||o.collected||Math.abs(o.at-s.distance)>2.4*c.radius)continue;
    const p=position(s,o,c),dx=p.x-c.cx,dy=p.y-c.cy;
    const tangent=dx*Math.cos(foot)+dy*Math.sin(foot);
    const radial=dx*Math.sin(foot)-dy*Math.cos(foot)-c.radius-s.height;
    if(Math.abs(tangent)<27 && radial>-10 && radial<97){
      o.collected=true;s.score+=o.value;s.effects.push({x:p.x,y:p.y,t:s.time,assetId:o.cityAssetId,size:o.size});
      s.onSound?.('won-'+o.value);
    }
  }
  s.effects=s.effects.filter(e=>s.time-e.t<.45);
}

