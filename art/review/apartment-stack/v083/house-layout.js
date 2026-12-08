import {roadRing,roadLanes,curbDrop} from '../../../../road-geometry.js';
export const houseStart=-175;
export const houseEnd=840;
export const frontDoorAt=houseEnd;
export const liftAt=1190;
export const lobbyExit=1440;
export const rideSeconds=6.2;
export const apartmentFloors=13;
export const homeFloor=9;
export function ease(value){
  const t=Math.min(1,Math.max(0,value));
  return t*t*(3-2*t);
}
export function liftPosition(elapsed){
  return homeFloor-(homeFloor-1)*ease((elapsed-1.6)/3);
}
export function cabinDepth(elapsed){
  return ease(elapsed/.7)*(1-ease((elapsed-5.5)/.7));
}
export const jumpMark=174;
export const forestMark=458;

export const floorPitch=252;
export const streetEntry=lobbyExit+285;

// x is walking distance on a floor, measured from the shared lift shaft.
export function apartmentRoadAt(x,building,floor=homeFloor){
  const base=building.ring.radius+(floor-1)*floorPitch;
  return building.shaftAt+(x-liftAt)*building.roadRadius/base;
}
export const rooms=[
  ['wallpaper',houseStart,166],['backsplash',166,520],
  ['entry-wall',520,748],['shoe-tile',748,houseEnd],['plaster',houseEnd,lobbyExit]
];
const props=[];
function prop(id,asset,at,width,height,lift=0,x=0,flip=false){
  props.push({id,asset,at,width,height,lift,x,flip});
}
prop('bed-glass','glazing',-57,131,80,109);
prop('bed-sash','window-sash',-57,146,96,102);
prop('bed-curtains','window-drapes',-57,160,93,108);
prop('bed','single-bed',-45,195,80,18);
prop('blanket','quilt-drape',-45,126,41,33,31);
prop('bedside-drawers','nightstand',92,51,47,20);
prop('alarm','alarm-clock',92,22,24,66);
prop('bed-light','sconce',92,26,42,99);
prop('kitchen-lamp','hanging-light',465,32,48,178);
prop('cupboard','upper-cabinet',311,142,49,152);
prop('upper-shelf','shelf',425,63,10,143);
prop('blue-mug','mug',425,13,14,151,-13);
prop('second-mug','cream-mug',425,13,14,151,10);
prop('basin','kitchen-base',333,181,101,20,-42);
prop('washing-machine','washer-enamel',333,76,83,20,87);
prop('hall-window','sliding-window',583,83,58,132);
prop('rack','coat-hooks',677,63,14,178);
prop('raincoat','coat',677,38,79,101,-5);
prop('entry-seat','shoe-cabinet',662,106,54,21);
prop('woven-mat','entry-mat',773,84,19,10);
prop('house-shoes','slippers',773,32,14,15,9);
prop('entry-intercom','intercom',756,13,20,119);
prop('landing-window','sliding-window',1005,101,71,123);
export const homeParts=props;
export const apartmentLayers=['apartmentWalls','apartmentSlabs','apartmentWindows','apartmentFurniture','apartmentLift'];

// The three facade strips are rigid in the roadside mount's coordinate frame.
// Only the paper between the facing edges changes width with height.
export function stripPoint(strip,x,h){
  return {x:strip.x+x*strip.cos+h*strip.sin,y:strip.y+x*strip.sin-h*strip.cos};
}
export function connectingPoint(left,right,u,h){
  const a=stripPoint(left,left.width/2-6,h),b=stripPoint(right,-right.width/2+6,h);
  return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
}
export function makeApartment(c){
  const curb=roadLanes.far,ring=roadRing(c,curb);
  const shaftAt=lobbyExit-(lobbyExit-liftAt)*c.radius/ring.radius;
  const homeBase=ring.radius+(homeFloor-1)*floorPitch;
  const windowWidth=homeParts.find(p=>p.id==='hall-window').width;
  const width=3*windowWidth+8,midAngle=((houseEnd+lobbyExit)/2-liftAt)/ring.radius;
  const spacing=2*Math.asin((width+6)/(2*ring.radius));
  function inclination(footAngle,homeX){
    const homeAngle=(homeX-liftAt)/homeBase;
    return Math.atan2(homeBase*Math.sin(homeAngle)-ring.radius*Math.sin(footAngle),
      homeBase*Math.cos(homeAngle)-ring.radius*Math.cos(footAngle));
  }
  // Seat the outside edge, including its plinth, on the curb at the exit.
  // A curb anchor at the centre of a wide strip would overhang the door.
  const firstFoot=midAngle-spacing,exitAngle=(lobbyExit-liftAt)/ring.radius;
  const first=inclination(firstFoot,houseStart+width/2),last=inclination(exitAngle,lobbyExit);
  const lastFoot=last+Math.asin(Math.sin(exitAngle-last)-width/(2*ring.radius));
  const strips=Array.from({length:3},(_,i)=>{
    const footAngle=firstFoot+(lastFoot-firstFoot)*i/2,angle=first+(last-first)*i/2;
    const x=ring.radius*Math.sin(footAngle),y=-ring.radius*Math.cos(footAngle);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const cross=ring.radius*Math.sin(footAngle-angle);
    const seat=ring.radius-curbDrop(ring.radius,Math.min(ring.radius,Math.abs(cross)+width/2));
    return {angle,cos,sin,width,x,y,foundation:ring.radius*Math.cos(footAngle-angle)-seat};
  });
  const layers=Object.fromEntries([...apartmentLayers,'apartmentFront'].map(layer=>[layer,[]]));
  function add(layer,n,x,kind,options={}){
    const base=ring.radius+(n-1)*floorPitch;
    layers[layer].push({...options,kind,floor:n,x,base,angle:(x-liftAt)/base});
  }
  for(const n of [1,homeFloor]){
    const regions=n===homeFloor?rooms:[['plaster',houseEnd,lobbyExit]];
    for(const [asset,start,end] of regions){
      const count=Math.ceil((end-start)/320),width=(end-start)/count;
      for(let i=0;i<count;i++){
        const x=start+(i+.5)*width;
        const panel={asset,width,leftEdge:i===0&&start===regions[0][1],
          rightEdge:i===count-1&&end===regions.at(-1)[2]};
        add('apartmentWalls',n,x,'wall',panel);
        add('apartmentSlabs',n,x,'floor',{...panel,floorStock:n===homeFloor&&end<=748?'oak-floor':'landing-floor'});
      }
    }
    if(n===homeFloor){
      add('apartmentFurniture',n,houseStart,'room-end');
      for(const [at,width] of [[166,48],[520,34]]){
        add('apartmentFurniture',n,at,'passage-back',{width});
        add('apartmentFront',n,at,'passage-front',{width});
      }
      for(const p of homeParts){
        const window=p.asset==='sliding-window'||p.asset==='glazing'||p.asset==='window-sash'||p.asset==='window-drapes';
        add(window?'apartmentWindows':'apartmentFurniture',n,p.at,'prop',{...p,offsetX:p.x});
      }
    }
    if(n===1)add('apartmentFurniture',n,990,'mail');
    add('apartmentFurniture',n,1317,'notice');
    const door=n===1?lobbyExit-43:frontDoorAt;
    add('apartmentFurniture',n,door,'door');add('apartmentFront',n,door,'jamb');
  }
  for(const n of [1,homeFloor]){
    add('apartmentLift',n,liftAt,'landing');
    add('apartmentFront',n,liftAt,'lift-face');
  }
  return {kind:'apartment',layer:'apartment',collisionType:'none',curb,at:lobbyExit,
    roadRadius:c.radius,ring,shaftAt,strips,layers};
}
