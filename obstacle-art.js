import {roadLanes,roadRing,ringPoint} from './road-geometry.js';
import {rules} from './obstacle-world.js';

const wallSkirts=new Map();
export function prepareWallBases(assets,c){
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

export function drawObstacles(g,s,c,draw,forest){
  const lane=roadRing(c,roadLanes.center);
  for(const o of s.objects){
    if(o.layer!=='obstacles')continue;
    const a=(o.at-s.distance)/c.radius;
    if(Math.abs(a)>1.85+o.spec.width/(2*c.radius))continue;
    const p=ringPoint(lane,a);
    const age=o.impactAt===null?0:s.time-o.impactAt;
    const recoil=Math.sin(22*age)*Math.exp(-8*age);
    g.save();g.translate(p.x,p.y);g.rotate(p.angle);
    const id=forest?o.forestAssetId:o.cityAssetId,wall=o.collisionType==='wall';
    if(forest){
      const outside=Math.max(0,Math.abs(o.at-s.distance)-o.spec.width/2);
      const proximity=Math.max(0,1-outside/(wall?85:35));
      g.globalAlpha*=1-(wall?.87:.48)*proximity;
    }
    draw(g,id,0,1,o.spec.width,(o.spec.height+(wallSkirts.get(id)??0))*(1-(wall?.018:.22)*recoil),
      (wall?.003:.025)*recoil);
    g.restore();
  }
}

let audio,noise,heard=null;
export function unlockPaperSound(){
  if(!window.AudioContext)return;
  if(!audio){
    audio=new AudioContext();noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.09),audio.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-5*i/data.length);
  }
  if(audio.state==='suspended')audio.resume().catch(()=>{});
}
export function playContact(id){
  if(id===null||id===heard)return;
  heard=id;if(audio?.state!=='running')return;
  const source=audio.createBufferSource(),gain=audio.createGain(),filter=audio.createBiquadFilter();
  source.buffer=noise;filter.type='bandpass';filter.frequency.value=1600;gain.gain.value=.11;
  source.connect(filter).connect(gain).connect(audio.destination);source.start();
  source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()};
}
