import {roadLanes,roadRing,ringPoint} from './road-geometry.js';

// Normalised contact points measured on the opaque soles of the cutouts.
const prints={
  'city.tunnel':{left:.15,right:.85,base:.992,ridge:[[.08,.20],[.25,.026],[.74,.026],[.92,.19]],stock:[.23,.027,.54,.085],lining:[.055,.48,.12,.24]},
  'forest.tunnel':{left:.16,right:.83,base:.984,ridge:[[.12,.29],[.31,.060],[.73,.052],[.86,.17]],stock:[.35,.078,.29,.19],lining:[.10,.74,.13,.16]},
  'city.wash':{left:.092,right:.91,base:.992},
  'forest.wash':{left:.16,right:.83,base:.994},
};

// Both feet have exactly the same travel angle. The camera's road projection
// alone determines where the front and back curbs appear on the screen.
export function portalFrame(angle,near,far,print,height,upright=angle){
  const n=ringPoint(near,angle),f=ringPoint(far,angle);
  const ux=(f.x-n.x)/(print.right-print.left),uy=(f.y-n.y)/(print.right-print.left);
  const vx=-Math.sin(upright)*height,vy=Math.cos(upright)*height;
  return {ux,uy,vx,vy,x:n.x-print.left*ux-print.base*vx,y:n.y-print.left*uy-print.base*vy};
}
export function point(frame,[u,v]){
  return {x:frame.x+frame.ux*u+frame.vx*v,y:frame.y+frame.uy*u+frame.vy*v};
}
export function drawPortalFace(g,matrix,image){
  g.save();g.transform(matrix.ux,matrix.uy,matrix.vx,matrix.vy,matrix.x,matrix.y);
  g.drawImage(image,0,0,1,1);g.restore();
}
let lantern,waterfall;
function archLantern(img){
  if(lantern)return lantern;
  const sheet=document.createElement('canvas');sheet.width=40;sheet.height=66;
  const ink=sheet.getContext('2d');
  ink.beginPath();
  for(const [x,y] of [[.16,.49],[.21,.33],[.30,.26],[.31,.13],[.43,.025],[.61,.015],[.72,.14],[.72,.30],[.86,.38],[.89,.52],[.77,.55],[.74,.78],[.66,.91],[.5,.99],[.33,.87],[.25,.72],[.24,.54]])
    ink.lineTo(x*40,y*66);
  ink.closePath();ink.clip();ink.drawImage(img,img.width*.132,img.height*.184,img.width*.157,img.height*.253,0,0,40,66);
  lantern=sheet;return sheet;
}
function waterfallFace(img){
  if(waterfall)return waterfall;
  const sheet=document.createElement('canvas');sheet.width=img.width;sheet.height=img.height;
  const ink=sheet.getContext('2d');ink.drawImage(img,0,0);
  ink.scale(img.width,img.height);ink.globalCompositeOperation='source-atop';
  ink.fillStyle='rgba(35,130,143,.24)';
  for(const path of [[[.34,.17],[.43,.11],[.35,.35],[.32,.87],[.27,.92],[.27,.50]],
    [[.74,.19],[.78,.32],[.81,.87],[.76,.91],[.73,.63]]]){
    ink.beginPath();for(const [x,y] of path)ink.lineTo(x,y);ink.closePath();ink.fill();
  }
  waterfall=sheet;return sheet;
}
const shadeCache=new WeakMap();
export function shadedPaper(img){
  if(shadeCache.has(img))return shadeCache.get(img);
  const sheet=document.createElement('canvas');sheet.width=img.width;sheet.height=img.height;
  const ink=sheet.getContext('2d');ink.drawImage(img,0,0);
  ink.globalCompositeOperation='source-atop';
  const shade=ink.createLinearGradient(0,0,0,sheet.height);
  shade.addColorStop(0,'rgba(32,30,37,.39)');shade.addColorStop(1,'rgba(40,38,42,.19)');
  ink.fillStyle=shade;ink.fillRect(0,0,sheet.width,sheet.height);
  shadeCache.set(img,sheet);return sheet;
}
function backWall(g,frames,print,img){
  const sheet=shadedPaper(img);
  const top=frames.map(f=>point(f,print.ridge.at(-1)));
  const base=frames.map(f=>point(f,[print.right,print.base]));
  const mid=frames[Math.floor(frames.length/2)],angle=Math.atan2(-mid.vx,mid.vy);
  const cos=Math.cos(angle),sin=Math.sin(angle),origin=base[Math.floor(base.length/2)];
  const polygon=[...top,...base.reverse()];
  let left=Infinity,right=-Infinity,upper=Infinity,lower=-Infinity;
  g.save();g.translate(origin.x,origin.y);g.rotate(angle);g.beginPath();
  for(const [i,p] of polygon.entries()){
    const dx=p.x-origin.x,dy=p.y-origin.y,x=cos*dx+sin*dy,y=-sin*dx+cos*dy;
    if(!i)g.moveTo(x,y);else g.lineTo(x,y);
    left=Math.min(left,x);right=Math.max(right,x);upper=Math.min(upper,y);lower=Math.max(lower,y);
  }
  g.closePath();g.clip();g.drawImage(sheet,left,upper,right-left,lower-upper);g.restore();
}
export function drawRoof(g,frames,print,img){
  const [u,v,w,h]=print.stock,segments=frames.length-1;
  // Lay the stock from far shoulder to near shoulder. Its longitudinal
  // edges follow the same circle as the entrance and exit, including off-centre.
  for(let band=print.ridge.length-1;band>0;band--){
    let last=point(frames[0],print.ridge[band]);
    for(let i=0;i<segments;i++){
      const end=point(frames[i+1],print.ridge[band]),edge=point(frames[i],print.ridge[band-1]);
      const slices=print.continuous?segments:6,fraction=(i%slices)/slices;
      g.save();g.transform(end.x-last.x,end.y-last.y,edge.x-last.x,edge.y-last.y,last.x,last.y);
      g.drawImage(img,(u+w*fraction)*img.width,v*img.height,w*img.width/slices,h*img.height,0,0,1+Math.min(.04,segments*.003),1.015);
      g.restore();last=end;
    }
  }
}
export function drawRoadPortal(g,c,o,distance,theme,img,nearMatte,mask,assets){
  const print=prints[theme+'.'+o.kind],near=roadRing(c,roadLanes.near),far=roadRing(c,roadLanes.far);
  const mid=(o.at-distance)/c.radius;
  const frame=at=>portalFrame((at-distance)/c.radius,near,far,print,o.spec.height,mid+.36*(at-o.at)/c.radius);
  const face=mask?nearMatte:img;
  if(!o.spec.covered){
    drawPortalFace(g,frame(o.at+4),shadedPaper(face));
    const f=frame(o.at);drawPortalFace(g,f,theme==='forest'&&!mask?waterfallFace(face):face);
    if(theme==='city'){
      const head=assets['city.wash-head'].image;
      g.save();g.transform(f.ux,f.uy,f.vx,f.vy,f.x,f.y);
      g.drawImage(head,-.06,.025,1.12,.27);g.restore();
    }
    return;
  }
  const segments=Math.ceil(o.spec.width/10);
  const frames=Array.from({length:segments+1},(_,i)=>frame(o.entry+(o.exit-o.entry)*i/segments));
  if(!mask)backWall(g,frames,print,assets[theme+'.tunnel-lining'].image);
  function mouth(at,direction){
    const inner=shadedPaper(face);
    for(let i=5;i>0;i--)drawPortalFace(g,frame(at+direction*i*2.4),inner);
    drawPortalFace(g,frame(at),face);
    if(theme==='city'){
      const front=frame(at),bearing=mid+.36*(at-o.at)/c.radius;
      // The lanterns project out of the arch. Keep their globes round in elevation.
      for(const u of [.212,.812]){
        const p=point(front,[u,.315]);g.save();g.translate(p.x,p.y);g.rotate(bearing);
        g.drawImage(archLantern(img),-7,-11,14,22);g.restore();
      }
    }
  }
  mouth(o.exit,-1);
  const roof=assets[theme+'.tunnel-roof'].image;
  for(let i=print.ridge.length-1;i>0;i--){
    const stock={ridge:print.ridge.slice(i-1,i+1),continuous:true,stock:[0,(i-1)/3,1,1/3]};
    drawRoof(g,frames,stock,i===1?shadedPaper(roof):roof);
  }
  // The cutaway keeps the runner visible. Carry the front sill to the
  // second portal on the near curb so the floor reads as one passage.
  const sill={ridge:[[print.left,print.base],[print.left,print.base-.062]],
    stock:theme==='city'?[.055,.833,.14,.074]:[.10,.813,.14,.10]};
  drawRoof(g,frames,sill,img);
  mouth(o.entry,1);
}
