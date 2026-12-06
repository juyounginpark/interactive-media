import {roadLanes, roadRing, ringPoint} from './road-geometry.js';
import {distanceAtTime, timeAtDistance} from './running.js';

// The same cast, spacing and cue are sampled for both theme renders.
const scenes = [
  {id:'desk', cast:['deskHost'], offsets:[-12], span:78},
  {id:'palm', cast:['speaker'], offsets:[0], span:42, near:true},
  {id:'seat', cast:['passenger'], offsets:[-14], span:68},
  {id:'counter', cast:['clerk'], offsets:[-14], span:66},
  {id:'whisper', cast:['whisperer','listener'], offsets:[-21,21], span:60},
  {id:'queue', cast:['caller','latecomer'], offsets:[-26,26], span:75},
  {id:'load', cast:['giverLeft','carrier','giverRight'], offsets:[-44,0,44], span:83},
  {id:'photo', cast:['photographer','poser','newcomer'], offsets:[-53,9,51], span:96}
];
const assetId = (theme,part) => theme+'.person-'+part;
const clamp = n => Math.min(1,Math.max(0,n));
function ease(n){const t=clamp(n);return t*t*(3-2*t)}
const gestures={desk:.30,palm:-.31,seat:.27,counter:.21,whisper:-.18,queue:-.26,load:.26,photo:-.26};

export function peopleRoute(seed) {
  return {seed:seed^0x57e8a971, nextTime:2.7, deck:[], lastSolo:-1, lastGroup:-1, count:0};
}
function nextDeck(q,random){
  function shuffled(start,last){
    const ids=[start,start+1,start+2,start+3];
    for(let i=ids.length-1;i>0;i--){
      const j=Math.floor(random(q)*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];
    }
    if(!q.count){
      if(start===0){const boss=ids.indexOf(0);[ids[0],ids[boss]]=[ids[boss],ids[0]]}
    }else if(ids[0]===last){[ids[0],ids[1]]=[ids[1],ids[0]]}
    return ids;
  }
  const solos=shuffled(0,q.lastSolo),groups=shuffled(4,q.lastGroup);
  q.lastSolo=solos[3];q.lastGroup=groups[3];
  return solos.flatMap((solo,i)=>[solo,groups[i]]);
}

export function populatePeople(s,horizon,c,add,random){
  const q=s.peopleRoute;
  // Commit encounters in travel order. In particular, wait until a walker's
  // whole passage is within the truck planner's known horizon.
  while((q.walker?.at??distanceAtTime(q.nextTime,c))<horizon){
    if(q.walker){
      const {at,when,style}=q.walker;
      if(s.objects.every(o=>o.layer!=='traffic'||Math.abs(o.at-at)>205)){
        const part='walk'+style+'-0';
        const walker=add(at,'walker','people',0,assetId('city',part),assetId('forest',part));
        Object.assign(walker,{lane:'far',span:158,when,style,speed:style===0?33:-43});
      }
      q.walker=null;
      continue;
    }
    if(!q.deck.length)q.deck=nextDeck(q,random);
    const index=q.deck.shift(), scene=scenes[index];
    let at=distanceAtTime(q.nextTime,c);
    // Schedule on a clear curb. The near-side speaker needs room before
    // takeoff as well as under the obstacle itself.
    const traffic=s.objects.filter(o=>o.layer==='traffic');
    for(const truck of traffic){if(Math.abs(at-truck.at)<200)at=truck.at+200}
    for(const wall of s.objects){
      if(wall.collisionType==='wall'&&at>wall.entry-scene.span-60&&at<wall.exit+scene.span+60)at=wall.exit+scene.span+60;
    }
    const blocked=pos=>s.objects.some(o=>o.layer==='obstacles'&&pos>o.entry-scene.span-70&&pos<o.exit+scene.span+30);
    let near=scene.near;
    if(near && blocked(at)){
      const candidate=[45,90,135,180].map(d=>at+d).find(pos=>!blocked(pos)&&traffic.every(o=>Math.abs(pos-o.at)>=200));
      if(candidate!==undefined)at=candidate;else near=false;
    }
    const lead=scene.cast[0];
    const site=add(at,scene.id,'people',0,assetId('city',lead),assetId('forest',lead));
    Object.assign(site,{sceneIndex:index,lane:near?'near':'far',span:scene.span,
      cue:timeAtDistance(at-150,c)});
    const crossing=timeAtDistance(at,c);
    q.nextTime=crossing+7+random(q)*2.5;
    if(q.count%2===0){
      const when=(crossing+q.nextTime)/2;
      q.walker={when,at:distanceAtTime(when,c),style:(q.count/2)%2};
    }
    q.count++;
  }
}

export function drawPeople(g,state,c,theme,lane,assets,draw,farScale){
  const ring=roadRing(c,roadLanes[lane]),forest=theme==='forest';
  const depthScale=lane==='far'?farScale:1;
  const courseTime=timeAtDistance(state.distance,c);
  for(const o of state.objects){
    if(o.layer!=='people'||o.lane!==lane)continue;
    const local=o.at-state.distance;
    if(Math.abs(local)>c.radius*2.3)continue;
    if(o.kind==='walker'){
      const elapsed=courseTime-o.when;
      // A person walks in world space while the camera follows the runner.
      const travelled=125*Math.tanh(elapsed*o.speed/125);
      const step=Math.floor((travelled+125)/9)%4;
      const p=ringPoint(ring,(local+travelled)/c.radius,-1);
      const id=assetId(theme,'walk'+o.style+'-'+step),[w,h]=assets[id].displaySize;
      draw(g,id,p.x,p.y,w*depthScale,h*depthScale,p.angle,Math.sign(o.speed));
      continue;
    }
    const scene=scenes[o.sceneIndex], age=courseTime-o.cue;
    const reach=ease((age-.15)/.38), settle=ease((age-.72)/.35), beat=reach-.32*settle;
    const jab=forest?0:ease((age-.20)/.10)*(1-ease((age-.34)/.16))+
      .68*ease((age-.66)/.09)*(1-ease((age-.78)/.18));
    function place(part,offset,lift=0,lean=0,scale=1,gesture=0){
      const id=assetId(theme,part), sprite=assets[id], [w,h]=sprite.displaySize;
      const end=(sprite.supportRadius??0)*depthScale;
      const footDepth=end*end/(ring.radius+Math.sqrt(ring.radius**2-end**2));
      const p=ringPoint(ring,(local+offset*depthScale)/c.radius,lift*depthScale-1-footDepth);
      g.save();g.translate(p.x,p.y);g.rotate(p.angle+lean);g.scale(scale*depthScale,scale*depthScale);
      draw(g,id,0,0,w,h);
      if(sprite.sleeve){
        const [u,v,side]=sprite.sleeve;
        draw(g,id+'-arm',(u-sprite.anchor[0])*w,(v-1)*h,undefined,undefined,side*gesture);
      }
      g.restore();
    }
    if(scene.id==='seat')place('bench',0);
    scene.cast.forEach((part,i)=>{
      const response=ease((age-.16*i)/.46), second=i===1;
      let shift=0, tilt=0;
      switch(scene.id){
        case 'desk':case 'counter': tilt=beat*.075+.052*jab;break;
        case 'palm':tilt=beat*(forest?.065:-.048)-.045*jab;break;
        case 'seat':tilt=beat*(forest?.065:-.055);break;
        case 'whisper':shift=(second?1:-1)*(forest?5:-4)*response;tilt=(second?-1:1)*(forest?-.035:.07)*response;break;
        case 'queue':shift=(second?-1:1)*(forest?-8:8)*response;tilt=(second?-.085:.04)*jab;break;
        case 'load':tilt=(i===0?1:i===2?-1:.28)*(forest?-.075:.085)*response+(second?.08:0)*jab;break;
        case 'photo':shift=i===2?(forest?-10:8)*response:0;tilt=(second?-.04:.045)*response;break;
      }
      const handBeat=(scene.id==='counter'?beat+.32*Math.sin(age*26)*reach*(1-settle):response)+jab;
      const reverse=forest&&(scene.id==='seat'||scene.id==='load');
      place(part,scene.offsets[i]+shift,0,tilt,lane==='near'?1.13:1,gestures[scene.id]*handBeat*(reverse?-1:1));
    });
    if(scene.id==='desk'||scene.id==='counter'){
      place('table',19);
      const height=assets[assetId(theme,'table')].displaySize[1];
      if(scene.id==='desk'||!forest)place('book',27+beat*12+3*jab,height-2,-.035*beat);
    }
    if(scene.id==='seat'){
      const at=forest?18-27*reach:-6+27*reach;
      const bench=assets[assetId(theme,'bench')].displaySize[1];
      const lift=forest?11*reach:11*(1-reach);
      place('bag',at,bench+lift+4*Math.sin(Math.PI*reach));
    }
  }
}
