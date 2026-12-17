import {roadLanes,roadRing,ringPoint} from './road-geometry.js';
import {rules} from './obstacle-world.js';

const wallSkirts=new Map();
let wallGround;
// Source coordinates. Trace the feet separately so the diffuse shadow
// on the page doesn't acquire a solid outline or hide the runner.
const drawings={
  low:{crop:[62,34,875,692],feet:[[62,539],[184,518],[184,610],[305,726],[477,726],[565,650],[823,633],[937,556]]},
  peak:{crop:[32,0,1010,1166],feet:[[32,762],[170,833],[269,1057],[550,1118],[596,1166],[694,1166],[1042,1071]]},
  tall:{crop:[96,19,681,1427],feet:[[96,1150],[216,1210],[257,1360],[365,1446],[777,1446]]}
};

function pixelDrawing(image,{crop,feet},spec,forest,mirror){
  const sheet=document.createElement('canvas');
  const w=sheet.width=Math.round(spec.width*.4),h=sheet.height=Math.round(spec.height*.4);
  const g=sheet.getContext('2d');
  g.imageSmoothingQuality='high';
  if(mirror){g.translate(w,0);g.scale(-1,1)}
  const [x,y,width,height]=crop;
  g.translate(1,1);
  g.scale((w-2)/width,(h-2)/height);
  g.translate(-x,-y);
  g.beginPath();g.moveTo(x,y);
  for(const point of feet)g.lineTo(...point);
  g.lineTo(x+width,y);g.clip();
  g.drawImage(image,0,0);
  const frame=g.getImageData(0,0,w,h),pixels=frame.data;
  // Keep the charcoal shading in a small palette. White paper, including
  // the holes inside the drawing, must also be clear in the occlusion mask.
  const palette=forest
    ? [0x30355c,0x345978,0x397c85,0x45968f,0x6fbf92,0x89d89e,0x9ceba7,0xbaf5bc]
    : [0x080808,0x222222,0x444444,0x666666,0x888888,0xaaaaaa,0xcccccc,0xeeeeee];
  for(let i=0;i<pixels.length;i+=4){
    const tone=pixels[i+1];
    if(pixels[i+3]<128||tone>218){pixels[i+3]=0;continue}
    pixels[i+3]=255;
    const color=palette[Math.min(7,Math.round(tone/30))];
    pixels[i]=color>>16;pixels[i+1]=(color>>8)&255;pixels[i+2]=color&255;
  }
  g.putImageData(frame,0,0);
  return sheet;
}

// Wind the stem around the opaque span of each row so it follows the cutout.
function wrapBriar(asset,spec,variant){
  const src=asset.image,w=spec.width,h=spec.height;
  const pixels=src.getContext('2d').getImageData(0,0,src.width,src.height).data;
  const rows=[];
  for(let y=0;y<src.height;y++){
    let left=src.width,right=-1;
    for(let x=0;x<src.width;x++){
      if(pixels[(y*src.width+x)*4+3]>128){left=Math.min(left,x);right=x}
    }
    rows.push(right<0?null:[left*w/src.width,(right+1)*w/src.width]);
  }
  const sheet=document.createElement('canvas');
  sheet.width=src.width;sheet.height=src.height;
  const g=sheet.getContext('2d');
  g.scale(src.width/w,src.height/h);
  g.lineCap='round';g.lineJoin='round';
  g.strokeStyle=g.fillStyle='#ff1717';
  const turns=(h>100?3:1.35)+(variant%3)*.27;
  const steps=Math.ceil(turns*92),weight=Math.min(6,Math.max(3,w*.035));
  const thickness=weight*.7;
  const points=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,angle=(variant%2?-1:1)*t*turns*2*Math.PI+variant*1.3;
    const y=h*(.91-.82*t+.022*Math.sin(angle));
    const span=rows[Math.floor(y*src.height/h)];
    if(!span){points.push(null);continue}
    const [left,right]=span;
    points.push({x:(left+right)/2+((right-left)/2+weight)*Math.cos(angle),y,front:Math.sin(angle)>=0});
  }
  for(const front of [false,true]){
    if(front)g.drawImage(src,0,0,w,h);
    g.lineWidth=thickness;
    g.beginPath();
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      if(!a||!b||b.front!==front)continue;
      g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);
    }
    g.stroke();
    let travel=0,thorn=0;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      if(!a||!b||b.front!==front)continue;
      const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
      travel+=length;
      if(travel<weight*3.8||!length)continue;
      travel=0;
      const ux=dx/length,uy=dy/length,side=++thorn%2?1:-1;
      const reach=weight*(3.2+.6*Math.sin(thorn+variant)),base=thickness*1.45;
      g.beginPath();g.moveTo(b.x-ux*base,b.y-uy*base);
      g.quadraticCurveTo(b.x-uy*side*reach*.4-ux*weight,b.y+ux*side*reach*.4-uy*weight,
        b.x-uy*side*reach-ux*weight,b.y+ux*side*reach-uy*weight);
      g.lineTo(b.x+ux*base,b.y+uy*base);g.fill();
    }
  }
  asset.image=sheet;
}

export async function prepareObstacles(assets,c){
  const images={};
  await Promise.all(Object.keys(drawings).map(async name=>{
    const image=new Image();
    image.src='assets/finished/obstacles/'+name+'.jpg';
    await image.decode();
    images[name]=image;
  }));
  for(const [variant,spec] of rules.types.entries()){
    const ratio=spec.width/spec.height;
    const name=ratio>1.15?'low':ratio<.74?'tall':'peak';
    for(const forest of [false,true]){
      const asset=assets[forest?spec.forestAssetId:spec.cityAssetId];
      asset.image=pixelDrawing(images[name],drawings[name],spec,forest,spec.atlasIndex%2===1);
    }
    wrapBriar(assets[spec.cityAssetId],spec,variant);
  }
  wallGround=new Path2D();wallGround.rect(-2048,-2048,5056,5056);wallGround.moveTo(c.cx+c.radius-2,c.cy);wallGround.arc(c.cx,c.cy,c.radius-2,0,2*Math.PI);
  for(const spec of rules.types.filter(type=>type.group==='wall')){
    const w=spec.width,h=spec.height,extra=c.radius-Math.sqrt(c.radius*c.radius-(w/2)**2);
    for(const id of [spec.cityAssetId,spec.forestAssetId]){
      const a=assets[id],src=a.image,sheet=document.createElement('canvas'),sy=src.height/h;
      sheet.width=src.width;sheet.height=src.height+Math.ceil(extra*sy);
      const g=sheet.getContext('2d'),seam=Math.round(src.height*.74),base=src.height-seam;
      g.imageSmoothingEnabled=false;
      g.drawImage(src,0,0,src.width,seam,0,0,src.width,seam);
      for(let x=0;x<sheet.width;x++){
        const across=((x+.5)/sheet.width-.5)*w;
        const drop=across**2/(c.radius+Math.sqrt(c.radius**2-across**2));
        g.drawImage(src,x,seam,1,base,x,seam,1,base+drop*sy);
      }
      a.image=sheet;a.displaySize=[w,h+extra];a.anchor=[.5,h/(h+extra)];
      wallSkirts.set(id,extra);
    }
  }
}

export function visibleObstacles(s,c){
  return s.objects.filter(o=>o.layer==='obstacles' &&
    Math.abs(o.at-s.distance)/c.radius<=(o.joinedWall?2.4:1.85+o.spec.width/(2*c.radius)));
}
export function drawObstacles(g,s,c,draw,forest,visible=visibleObstacles(s,c)){
  const lane=roadRing(c,roadLanes.center);
  for(const o of visible){
    const a=(o.at-s.distance)/c.radius;
    const p=ringPoint(lane,a);
    const age=o.impactAt===null?0:s.time-o.impactAt;
    const recoil=Math.sin(22*age)*Math.exp(-8*age);
    const id=forest?o.forestAssetId:o.cityAssetId,wall=o.collisionType==='wall';
    g.save();
    g.imageSmoothingEnabled=false;
    if(forest){
      const outside=Math.max(0,Math.abs(o.at-s.distance)-o.spec.width/2);
      const proximity=Math.max(0,1-outside/(wall?85:35));
      g.globalAlpha*=1-(wall?.87:.48)*proximity;
    }
    if(o.joinedWall){
      // Project neighbouring footprints onto the road, then seat the intact
      // cutout at the lower of its two supports in its own upright frame.
      const half=o.spec.width/(2*c.radius);
      const left=ringPoint(lane,a-half),right=ringPoint(lane,a+half);
      const x=(left.x+right.x)/2,y=(left.y+right.y)/2;
      const tilt=.22*Math.sin(a)*Math.abs(Math.sin(a));
      const depth=Math.abs((right.y-left.y)*Math.cos(tilt)-(right.x-left.x)*Math.sin(tilt))/2;
      g.clip(wallGround,'evenodd');
      g.translate(x,y);g.rotate(tilt);
      g.translate(0,depth+6);
      // Uniform overlap covers the torn margins where adjacent piles meet.
      g.scale(1.12,1.12);
      draw(g,id,0,0);
    }else{
      g.translate(p.x,p.y);g.rotate(p.angle);
      draw(g,id,0,1,o.spec.width,(o.spec.height+(wallSkirts.get(id)??0))*(1-(wall?.018:.22)*recoil),
        (wall?.003:.025)*recoil);
    }
    g.restore();
  }
}
