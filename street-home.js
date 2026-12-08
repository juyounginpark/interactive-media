import {roadRing,roadPointAt,roadLanes} from './road-geometry.js';

// The runner starts at road station zero, just inside the bedroom's left wall.
export const houseStart=-50;
const jumpInside=474;
export const jumpMark=houseStart+jumpInside;
export const forestMark=houseStart+659;
export const frontDoorHeight=2.05;
export const ceilingHeight=2.85;
export const ceilingTrimDepth=10;

// Intersect the runner's radial jump axis with the underside of the curved trim.
export function ceilingAboveRunner(c,rearMetre){
  const ring=roadRing(c,roadLanes.far);
  const dx=c.cx-ring.x,dy=c.cy-ring.y;
  const along=dx*Math.sin(c.footAngle)-dy*Math.cos(c.footAngle);
  const across=dx*Math.cos(c.footAngle)+dy*Math.sin(c.footAngle);
  const radius=ring.radius+ceilingHeight*rearMetre-ceilingTrimDepth;
  return Math.sqrt(radius*radius-across*across)-along-c.radius;
}

// Author rooms and furniture from the same left wall, then register them on the road.
export const bays=[
  {id:'bedroom',from:0,to:242,paper:'bedroom-paper'},
  {id:'kitchen',from:242,to:362,paper:'wallpaper'},
  {id:'living',from:362,to:552,paper:'wallpaper'},
  {id:'window',from:552,to:698,paper:'wallpaper'},
  {id:'entry',from:698,to:826,paper:'bedroom-paper'}
].map(bay=>({...bay,from:houseStart+bay.from,to:houseStart+bay.to}));
export const houseEnd=bays.at(-1).to;
export const doorAt=houseEnd;
export const neighbourEnd=houseStart-16;
export const neighbourLength=(houseEnd-houseStart)*.96;
export const neighbourStart=neighbourEnd-neighbourLength;
export const neighbourBays=Array.from({length:4},(_,i)=>({
  id:'neighbour-'+i,exterior:true,
  from:neighbourStart+neighbourLength*i/4,to:neighbourStart+neighbourLength*(i+1)/4
}));

// Each cluster has its own road pivot. Children are independent cutouts, measured
// from their supporting surface. Dimensions use image aspect unless explicitly set.
export const furniture=[
  {id:'bedroom-window',at:82,lift:.95,parts:[
    {art:'view',y:.045,width:1.42,height:1.17},{art:'window-sash',width:1.55,height:1.28},
    {art:'window-drapes',width:1.68,height:1.34}]},
  {id:'linen-wardrobe',at:220,support:.72,parts:[{art:'linen-wardrobe',width:.84}]},
  {id:'bed',at:76,support:1.80,parts:[
    {art:'single-bed',width:2.00},{art:'quilt-drape',x:.31,y:.13,width:1.29}]},
  {id:'bedside',at:168,support:.42,parts:[
    {art:'nightstand',width:.49},{art:'alarm-clock',y:.43,width:.15}]},
  {id:'bedside-light',at:171,lift:1.52,parts:[{art:'sconce',width:.26}]},
  {id:'worktop',at:310,support:1.66,parts:[{art:'fitted-counter',width:1.77}]},
  {id:'dish-cupboard',at:287,lift:1.70,parts:[{art:'upper-cabinet',width:1.53}]},
  {id:'shelf',at:349,lift:1.45,parts:[
    {art:'shelf',width:.65},{art:'mug',x:-.14,y:.095,width:.13},{art:'cream-mug',x:.09,y:.095,width:.115}]},
  {id:'worktop-pendant',at:301,lift:ceilingHeight-.095,parts:[{art:'hanging-light',width:.38,drop:.52}]},
  {id:'living-print',at:403,lift:1.45,parts:[{art:'print',width:.84}]},
  {id:'settee',at:424,support:1.49,parts:[{art:'settee',width:1.70}]},
  {id:'reading-bookcase',at:526,support:.69,parts:[{art:'reading-bookcase',width:.80}]},
  {id:'fanlight',at:523,lift:2.02,parts:[{art:'gable-fanlight',width:1.32}]},
  {id:'living-rug',at:jumpInside,floor:true,parts:[{art:'entry-mat',width:1.36}]},
  {id:'garden-window',at:620,lift:.89,parts:[
    {art:'view',y:.045,width:1.80,height:1.19},{art:'window-sash',width:1.97,height:1.31},
    {art:'window-drapes',width:2.08,height:1.38}]},
  {id:'hall-cabinet',at:711,support:.84,parts:[
    {art:'shoe-cabinet',width:1.02},{art:'slippers',x:.62,width:.23}]},
  {id:'coat-rail',at:707,lift:1.64,parts:[
    {art:'coat-hooks',width:.75},{art:'coat',x:-.13,y:-.76,width:.51}]},
  {id:'entry-mirror',at:770,lift:.91,parts:[{art:'entry-mirror',width:.48}]},
  {id:'entry-pendant',at:764,lift:ceilingHeight-.095,parts:[{art:'hanging-light',width:.32,drop:.42}]},
  {id:'entry-mat',at:doorAt-houseStart-27,floor:true,parts:[{art:'entry-mat',width:.72}]}
].map(group=>({...group,at:houseStart+group.at}));
export const neighbourFittings=[
  {id:'cottage-bedroom-window',at:neighbourStart+125,lift:1.03,parts:[{art:'sash-blind',width:1.50}]},
  {id:'cottage-living-window',at:neighbourEnd-304,lift:.87,parts:[{art:'sash-curtain',width:1.57}]},
  {id:'cottage-front-window',at:neighbourEnd-167,lift:.89,parts:[{art:'sash-plant',width:1.81}]},
  {id:'cottage-planter',at:neighbourEnd-138,support:.57,parts:[{art:'planter',width:.66}]},
  {id:'cottage-door',at:neighbourEnd-67,lift:.05,parts:[
    {art:'door-recess',width:1.02,height:2.17},{art:'green-door',width:.87,height:frontDoorHeight}]},
  {id:'cottage-transom',at:neighbourEnd-67,lift:2.24,parts:[{art:'gable-fanlight',width:.72}]}
];

export function doorwayAt(c){
  return doorAt-c.radius*c.footAngle;
}

export function doorOpening(distance,threshold){
  function ease(x){const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}
  return ease((distance-threshold+75)/68)*(1-ease((distance-threshold-36)/75));
}

// The hinge, sill and jambs share one station across the full depth of the road.
export function entranceGeometry(c,distance,metre){
  const angle=(doorAt-distance)/c.radius;
  const back=roadPointAt(roadRing(c,-.5),doorAt,distance,c.radius);
  const front=roadPointAt(roadRing(c,.5),doorAt,distance,c.radius);
  const depth={x:front.x-back.x,y:front.y-back.y};
  const up={x:Math.sin(back.angle),y:-Math.cos(back.angle)};
  const tangent={x:Math.cos(angle),y:Math.sin(angle)};
  const opening=doorOpening(distance,doorwayAt(c))*Math.PI*.49;
  const hinge={x:back.x+.105*depth.x+up.x,y:back.y+.105*depth.y+up.y};
  const leaf={x:.79*depth.x*Math.cos(opening)+.88*metre*tangent.x*Math.sin(opening),
    y:.79*depth.y*Math.cos(opening)+.88*metre*tangent.y*Math.sin(opening)};
  const thickness={x:.045*metre*tangent.x*Math.cos(opening)-.045*depth.x*Math.sin(opening),
    y:.045*metre*tangent.y*Math.cos(opening)-.045*depth.y*Math.sin(opening)};
  return {back,front,depth,up,tangent,hinge,leaf,thickness,
    actorSplit:Math.min(1,.5/Math.cos(opening))};
}
