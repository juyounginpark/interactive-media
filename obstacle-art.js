import {roadLanes,roadRing,ringPoint} from './road-geometry.js';
import {rules} from './obstacle-world.js';

const wallSkirts=new Map();
let wallGround;
export function prepareWallBases(assets,c){
  wallGround=new Path2D();wallGround.rect(-2048,-2048,5056,5056);wallGround.moveTo(c.cx+c.radius-2,c.cy);wallGround.arc(c.cx,c.cy,c.radius-2,0,2*Math.PI);
  for(const spec of rules.types.filter(type=>type.group==='wall')){
    const w=spec.width,h=spec.height,extra=c.radius-Math.sqrt(c.radius*c.radius-(w/2)**2);
    for(const id of [spec.cityAssetId,spec.forestAssetId]){
      const a=assets[id],src=a.image,sheet=document.createElement('canvas'),sy=src.height/h;
      sheet.width=src.width;sheet.height=src.height+Math.ceil(extra*sy);
      const g=sheet.getContext('2d'),seam=Math.round(src.height*.74),base=src.height-seam;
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
