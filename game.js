import {coinSilhouette,fillSilhouette,worldInk} from './silhouette.js';
import {houseEnd} from './street-home.js';
import {prepareStreetHome} from './street-home-art.js';
import {config as c,fx,manifest as m,makeWorld,advance,skipToWallRun,jump,releaseJump,position} from './world.js';
import {roadRing,ringPoint,roadPointAt,roadLanes,curbSeatingDepth} from './road-geometry.js';
import {createLighting} from './lighting.js';
import {drawObstacles,prepareWallBases,visibleObstacles} from './obstacle-art.js';
import {createSound,clockBeatAt} from './sound.js';
import {rules as obstacleRules} from './obstacle-world.js';
import {cityWeatherAt,prepareStormClouds,stormClouds,rainfall,umbrellaRain} from './city-rain.js';
import {setupCameraInput} from './camera-input.js';
import {drawPeople} from './people.js';
const GAME_VERSION = document.querySelector('meta[name="game-version"]').content;
const sceneSaturation=document.querySelector('#obstacle-ink feColorMatrix[type="saturate"]');
const canvas=document.querySelector('canvas'),screen=canvas.getContext('2d',{willReadFrequently:true}),score=document.querySelector('output span');
const pendingImages=Object.entries(m.assets).values();
const cityObstacleImages=new Set(obstacleRules.types.map(type=>type.cityAssetId));
async function loadImages(){
  for(const [id,a] of pendingImages){
    a.image=new Image();a.image.src=a.runtimePath;
    try{await a.image.decode()}catch{
      a.image.src=a.runtimePath+'?retry=1';await a.image.decode();
    }
    const coin=id.match(/^shared\.won-(\d+)$/);
    a.image=coin ? coinSilhouette(a.image,coin[1]) : fillSilhouette(a.image,cityObstacleImages.has(id)?'#ff1010':worldInk(id));
  }
}
await Promise.all(Array.from({length:4},loadImages));
const scoreIcon=m.assets['shared.won-10'].image.toDataURL();
for(const icon of document.querySelectorAll('[data-score-coin]'))icon.src=scoreIcon;
prepareWallBases(m.assets,c);
const particles={};
await Promise.all(Object.entries({mist:'assets/shared/particles/smoke_03.png',light:'assets/shared/particles/light_03.png',spark:'assets/finished/fx.spark.png'}).map(async ([k,path])=>{
  const image=new Image();image.src=path;await image.decode();particles[k]=fillSilhouette(image,'#eee');
}));
const firstCrossing=new URLSearchParams(location.search).get('crossing');
const homeArt=firstCrossing?null:await prepareStreetHome(m.assets,c,fx);
const newRun=()=>firstCrossing?makeWorld(c,6417,firstCrossing):makeWorld(c,undefined,undefined,true);
let state=newRun();
const keys=new Set();
const runClock=document.querySelector('#run-clock'),clockLimit=obstacleRules.wallRun.startSeconds;
const endTime=clockLimit+obstacleRules.wallRun.durationSeconds;
const floodStart=clockLimit+obstacleRules.wallRun.chatFloodDelaySeconds;
const ending=document.querySelector('#ending'),cameraButton=document.querySelector('#camera');
let resumeCamera=false;
const sound=createSound(state,clockLimit,fx.cityRainStrength,document.querySelector('#sound'));
state.onSound=sound.play;
const clockIndices=runClock.querySelector('.clock-indices');
for(let hour=0;hour<12;hour++){
  const mark=document.createElement('span');
  mark.className='clock-mark';
  mark.style.setProperty('--bearing',hour*30+'deg');
  clockIndices.append(mark);
}
runClock.setAttribute('aria-valuemax',clockLimit);
let lastClockSecond=-1;
function updateRunClock(time){
  const elapsed=Math.min(Math.floor(time),clockLimit);
  if(elapsed===lastClockSecond)return;
  lastClockSecond=elapsed;
  runClock.toggleAttribute('data-sweeping',elapsed>0&&elapsed<clockLimit);
  runClock.style.setProperty('--sweep',(clockLimit>0?360*elapsed/clockLimit:360)+'deg');
  runClock.setAttribute('aria-valuenow',elapsed);
  runClock.setAttribute('aria-valuetext',elapsed>=clockLimit?'연속 장벽 시작 · 도시 고정':elapsed+'초 경과');
}
const cloudBanks=prepareStormClouds(m.assets['city.cloud'].image);
const dusk='#555';
let weather=cityWeatherAt(state.time,fx.cityWeather);
const lighting=await createLighting(m.assets,false);
document.getElementById('game-version').textContent='v '+GAME_VERSION;
let renderTheme='city',cityLights=[],cameraY=0,frameObstacles=[];
const sceneryPlanes={far:'far',vista:'vista',mid:'mid',side:'mid',props:'farCurb',people:'farCurb',
  disc:'interior',module:'interior',wheel:'interior',belt:'interior',traffic:'farCurb',
  nearProps:'nearCurb',nearPeople:'nearCurb',foreground:'nearCurb'};
const sceneryCache=new Map();
let sceneryPlane;
function sceneryImage(id){
  const image=m.assets[id].image;
  if(!sceneryPlane||id.startsWith('forest.'))return image;
  const key=sceneryPlane+':'+id;
  if(sceneryCache.has(key))return sceneryCache.get(key);
  const profile=fx.sceneryDepth[sceneryPlane];
  const sheet=typeof OffscreenCanvas==='function'?new OffscreenCanvas(image.width,image.height):document.createElement('canvas');
  sheet.width=image.width;sheet.height=image.height;
  const tint=sheet.getContext('2d');
  tint.filter='saturate('+profile.saturation+') contrast('+profile.contrast+')';
  tint.drawImage(image,0,0);
  if(profile.haze){
    tint.filter='none';tint.globalCompositeOperation='source-atop';tint.globalAlpha=profile.haze;
    tint.fillStyle=renderTheme==='forest'?'#cde3cc':'#b9cad8';
    tint.fillRect(0,0,sheet.width,sheet.height);
  }
  tint.filter='none';lighting.bakeLamps(tint,id,sheet.width,sheet.height);
  const texture=sheet.transferToImageBitmap?sheet.transferToImageBitmap():sheet;
  sceneryCache.set(key,texture);return texture;
}
const shadowCache=new Map();
const shadowAssets=new Set(Object.keys(m.assets).filter(id=>m.assets[id].path.includes('/props/')||m.assets[id].path.includes('/obstacles/')||
  (id.includes('.person-')&&!id.endsWith('-arm'))||
  /\.(?:side|house|lamp|wheel|module|umbrella|arch|pose[0-5]|truck|belt)$/.test(id)));
function paperShadow(g,id,a,box){
  const settings=lighting.cfg[renderTheme],surface=lighting.cfg.surface,key=renderTheme+id;
  let shape=shadowCache.get(key);
  if(!shape){
    const [w,h]=a.displaySize,pad=Math.ceil(3*surface.shadowBlur)+1;
    const c=document.createElement('canvas');c.width=Math.ceil(w+2*pad);c.height=Math.ceil(h+2*pad);
    const ctx=c.getContext('2d');
    ctx.filter='blur('+surface.shadowBlur+'px)';ctx.drawImage(a.image,pad,pad,w,h);
    ctx.filter='none';ctx.globalCompositeOperation='source-in';ctx.fillStyle=settings.shadowColor;ctx.fillRect(0,0,c.width,c.height);
    shape={image:c,padX:pad/w,padY:pad/h};shadowCache.set(key,shape);
  }
  const [x,y,w,h]=box,tx=shape.padX*w,ty=shape.padY*h;
  const mtx=g.getTransform(),px=g.canvas.width/960,d=surface.shadowDistance;
  const norm=Math.hypot(lighting.cfg.sun.x,lighting.cfg.sun.y);
  g.save();g.globalAlpha*=settings.shadowOpacity*(sceneryPlane?fx.sceneryDepth[sceneryPlane].shadow:1);
  g.setTransform(mtx.a,mtx.b,mtx.c,mtx.d,mtx.e-d*px*lighting.cfg.sun.x/norm,mtx.f-d*px*lighting.cfg.sun.y/norm);
  g.drawImage(shape.image,x-tx,y-ty,w+2*tx,h+2*ty);g.restore();
}
const wakeLayer=document.querySelector('#wake'),wakeButton=wakeLayer.querySelector('button');
const guide=document.querySelector('#play-guide'),skipLesson=document.querySelector('#skip-lesson');
const gameArea=document.querySelector('main'),touchDevice=matchMedia('(pointer:coarse)');
let wakeStage='ready',wakeElapsed=0;
function armWake(){
  wakeStage=state.home?'dark':'ready';wakeElapsed=0;
  wakeLayer.hidden=!state.home;wakeLayer.style.opacity='1';wakeButton.hidden=false;
  if(state.home)wakeButton.focus();
}
async function wake(){
  if(wakeStage!=='dark')return;
  wakeStage='ringing';wakeButton.hidden=true;
  await sound.wake();
  wakeStage='opening';wakeElapsed=0;canvas.focus();
}
wakeButton.onclick=wake;
wakeLayer.addEventListener('click',e=>{if(e.target===wakeLayer)wake()});
wakeLayer.addEventListener('keydown',e=>{
  if(wakeStage==='dark'&&!e.repeat&&['KeyZ','Space','Enter'].includes(e.code)){e.preventDefault();wake()}
});
function updateHouseUI(){
  const home=state.home,step=home?.step;
  const inside=!!home&&step!=='done';
  gameArea.classList.toggle('at-home',inside);
  const hideSkip=!['jump','landing','forest','return'].includes(step);
  if(skipLesson.hidden!==hideSkip)skipLesson.hidden=hideSkip;
  const cameraOn=cameraButton.getAttribute('aria-pressed')==='true',touch=touchDevice.matches;
  let line='';
  if(step==='start'&&state.distance<home.exitAt)line=state.time<1?'지긋지긋하다!':'대체 언제쯤 쉴 수 있을까?';
  if(step==='jump')line=cameraOn?'주먹을 쥐어 점프해 보세요.':touch?'점프 버튼을 눌러 보세요.':'Z를 눌러 점프해 보세요.';
  if(step==='forest')line=cameraOn?'두 눈을 1초간 감아 숲으로 가 보세요.':touch?'숲 버튼을 꾹 눌러 보세요.':'Space를 꾹 눌러 숲으로 가 보세요.';
  if(step==='return')line=cameraOn?'눈을 뜨면 집으로 돌아와요.':'손을 떼면 집으로 돌아와요.';
  const hideGuide=line.length===0;
  if(guide.hidden!==hideGuide)guide.hidden=hideGuide;
  if(guide.textContent!==line)guide.textContent=line;
}
skipLesson.onclick=()=>{if(state.home&&state.home.unfoldAt===undefined)state.home.step='exit';canvas.focus()};
const touchKeys=new Set();
const pressed=key=>keys.has(key)||touchKeys.has(key);
let eyesClosed=false, fistHeld=false;
function setGesture(closed,fist){
  if(wakeStage!=='ready')return;
  if(closed===eyesClosed && fist===fistHeld)return;
  syncWorld(performance.now());
  if(state.time>=endTime)return;
  if(!pressed('KeyZ') && fist!==fistHeld){
    if(fist)jump(state);else releaseJump(state);
  }
  eyesClosed=closed;fistHeld=fist;
}
const camera=setupCameraInput(cameraButton,document.querySelector('#camera-status'),canvas,setGesture);
function reset(){syncWorld(performance.now());keys.clear();touchKeys.clear();camera.reset();if(state.time<endTime)releaseJump(state)}
canvas.focus();
canvas.onpointerdown=()=>{canvas.focus();sound.unlock()};
document.querySelector('#camera').addEventListener('click',sound.unlock);
window.addEventListener('blur',reset);canvas.onblur=reset;
document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
window.addEventListener('keydown',e=>{
  if(wakeStage!=='ready'||document.activeElement!==canvas||!['Space','KeyZ','KeyQ'].includes(e.code))return;
  if(e.code==='KeyQ'&&(e.ctrlKey||e.altKey||e.metaKey))return;
  e.preventDefault();if(e.repeat||keys.has(e.code))return;
  syncWorld(performance.now());if(state.time>=endTime)return;
  sound.unlock();keys.add(e.code);
  if(e.code==='KeyZ'&&!touchKeys.has('KeyZ')&&!fistHeld)jump(state);
  if(e.code==='KeyQ'&&skipToWallRun(state,pressed('Space')||eyesClosed)){
    sound.seek(cityWeatherAt(fx.cityRainStrength>0?state.time:0,fx.cityWeather),clockBeatAt(state.time,clockLimit,floodStart,endTime));
    previous=performance.now();
  }
});
window.addEventListener('keyup',e=>{
  if(!keys.has(e.code))return;
  syncWorld(performance.now());keys.delete(e.code);
  if(state.time<endTime&&e.code==='KeyZ'&&!pressed('KeyZ')&&!fistHeld)releaseJump(state);
});
for(const button of document.querySelectorAll('#touch-play button')){
  const key=button.dataset.key;
  button.addEventListener('pointerdown',e=>{
    if(wakeStage!=='ready'||ending.open||touchKeys.has(key))return;
    e.preventDefault();canvas.focus();button.setPointerCapture(e.pointerId);
    syncWorld(performance.now());sound.unlock();touchKeys.add(key);
    if(key==='KeyZ'&&!keys.has(key)&&!fistHeld)jump(state);
  });
  button.addEventListener('lostpointercapture',()=>{
    if(!touchKeys.has(key))return;
    syncWorld(performance.now());touchKeys.delete(key);
    if(key==='KeyZ'&&!keys.has(key)&&!fistHeld)releaseJump(state);
  });
}
function draw(g,id,x,y,w,h,angle=0,flip=1){
  const a=m.assets[id];w??=a.displaySize[0];h??=a.displaySize[1];
  g.save();g.translate(x,y);g.rotate(angle);g.scale(flip,1);
  const box=[-a.anchor[0]*w,-a.anchor[1]*h,w,h];
  if(lighting.enabled && shadowAssets.has(id))paperShadow(g,id,a,box);
  if(!lighting.enabled && /\.(?:side|house|lamp|wheel|module|umbrella|arch|pose[0-5])$/.test(id)){
    const scale=canvas.width/960;
    g.shadowOffsetX=fx.shadowDistance*scale;g.shadowOffsetY=fx.shadowDistance*scale;
    g.shadowBlur=2*scale;g.shadowColor='rgba(59,42,38,'+fx.shadowOpacity+')';
  }
  g.drawImage(sceneryImage(id),...box);lighting.drawSurface(g,id,box);g.restore();
}
const scene=document.createElement('canvas'),overlay=document.createElement('canvas');
const frontRing=roadRing(c,.5),backRing=roadRing(c,-.5),trafficRing=roadRing(c,roadLanes.far);
function mounted(o,asset){
  const lane=o.layer==='props'?roadRing(c,o.curb):frontRing;
  let offset=o.radialOffset;
  if(asset?.feet){
    const [w,h]=asset.displaySize;
    offset-=curbSeatingDepth(lane,asset.feet,asset.anchor[0],w,h,o.scale);
  }
  return roadPointAt(lane,o.at,state.distance,c.radius,offset);
}
const outsideFront=new Path2D();
outsideFront.rect(-5,-545,970,1090);
outsideFront.moveTo(frontRing.x+frontRing.radius,frontRing.y);
outsideFront.arc(frontRing.x,frontRing.y,frontRing.radius,0,2*Math.PI);
function collectCityLights(){
  const out=[];
  if(!lighting.enabled)return out;
  lighting.anchors(out,'city.disc',frontRing.x,frontRing.y,frontRing.radius*2,frontRing.radius*2,frontRing.phase-state.rotation);
  for(const o of state.objects){
    if(!lighting.cfg.emitters[o.cityAssetId])continue;
    const p=mounted(o,m.assets[o.cityAssetId]);
    const [w,h]=m.assets[o.cityAssetId].displaySize;
    const bob=o.layer==='module'?Math.sin(state.time*1.7+o.sectorId)*1.7*o.scale:0;
    lighting.anchors(out,o.cityAssetId,p.x,p.y+bob,w*o.scale,h*o.scale,p.angle);
  }
  for(const point of out)point.y+=cameraY;
  return out;
}
const patterns={};
const roadProfiles={};
const roadFace=new Path2D();
for(const ring of [backRing,frontRing]){
  roadFace.moveTo(ring.x+ring.radius,ring.y);
  roadFace.arc(ring.x,ring.y,ring.radius,0,Math.PI*2);
}
// Only the upper half can enter the viewport. Extend one chord beyond either
// side so the angular cutoff is below the screen, including the skewed back curb.
const roadCells=[];
const roadStep=Math.PI/96;
for(let i=-51;i<51;i++){
  const a=i*roadStep,b=a+roadStep;
  const back=ringPoint(backRing,a),end=ringPoint(backRing,b);
  const mid=(a+b)/2,near=ringPoint(frontRing,mid),far=ringPoint(backRing,mid);
  if(Math.min(back.y,end.y,near.y)>542)continue;
  roadCells.push({a,back,tx:end.x-back.x,ty:end.y-back.y,dx:near.x-far.x,dy:near.y-far.y});
}
function roadTexture(image,mirror){
  const width=Math.min(image.width,384),height=Math.min(image.height,128);
  const period=mirror?2*width:width;
  const sheet=document.createElement('canvas');sheet.width=period+width;sheet.height=height;
  const g=sheet.getContext('2d');
  g.drawImage(image,0,0,width,height);g.drawImage(image,period,0,width,height);
  if(mirror){g.translate(period,0);g.scale(-1,1);g.drawImage(image,0,0,width,height)}
  return {sheet,width,height,period};
}
for(const theme of ['city','forest']){
  patterns[theme]=roadTexture(m.assets[theme+'.surface'].image,true);
  // On the road, the surface normal turns from left to right across the arc.
  // The path and its projected daylight stay in screen space as the paper scrolls.
  const wash=screen.createLinearGradient(c.cx-c.radius,0,c.cx+c.radius,0);
  const sun=lighting.cfg.sun,shade=lighting.cfg[theme].shadowColor;
  for(let i=0;i<=16;i++){
    const nx=i/8-1,ny=-Math.sqrt(1-nx*nx),diffuse=(nx*sun.x+ny*sun.y)/Math.hypot(sun.x,sun.y);
    const value=diffuse-.48;
    const alpha=Math.round(255*Math.min(.45,Math.abs(value)*lighting.cfg.surface.normalStrength*.65));
    wash.addColorStop(i/16,(value>0?sun.color:shade)+alpha.toString(16).padStart(2,'0'));
  }
  roadProfiles[theme]=wash;
}
function renderSurface(g,t){
  g.save();g.clip(roadFace,'evenodd');
  const tex=patterns[t],sw=tex.width*12*roadStep/(2*Math.PI);
  for(const {a,back,tx,ty,dx,dy} of roadCells){
    const u=((a+state.rotation)*12*tex.width/(2*Math.PI)-sw*.07)%tex.period;
    g.save();g.transform(tx,ty,dx,dy,back.x,back.y);
    g.drawImage(tex.sheet,u<0?u+tex.period:u,0,sw*1.18,tex.height,-.07,-.025,1.18,1.06);
    g.restore();
  }
  if(lighting.enabled){
    g.fillStyle=roadProfiles[t];g.fill(roadFace,'evenodd');
  }
  g.restore();
}
function surfaceTraffic(g,t){
  for(const site of state.objects){
    if(site.layer!=='traffic')continue;
    const local=(site.at-state.distance)/c.radius;
    const angle=local*2.15;
    if(Math.abs(angle)>1.8)continue;
    const p=ringPoint(trafficRing,angle);
    g.save();g.translate(p.x,p.y+1);g.rotate(p.angle);
    if(t==='city'&&site.cityAssetId!=='city.truck'){
      const car=m.assets[site.cityAssetId],[w,h]=car.displaySize;
      const half=(car.axles[1]-car.axles[0])*w/2,diam=w*car.wheelDiameter;
      g.translate(0,trafficRing.radius-Math.sqrt(trafficRing.radius**2-half**2));
      draw(g,site.cityAssetId,0,0);
      for(const u of car.axles)draw(g,'city.car-wheel',(u-car.anchor[0])*w,(car.axleY-1)*h,
        diam,diam,local*c.radius*1.15/(diam/2));
      g.restore();continue;
    }
    const vehicleScale=t==='city'?3.25:.63;
    g.scale(vehicleScale,vehicleScale);
    if(t==='city')g.translate(0,(trafficRing.radius-Math.sqrt(trafficRing.radius**2-(22.5*vehicleScale)**2))/vehicleScale);
    g.fillStyle='rgba(49,40,32,.19)';g.beginPath();g.ellipse(0,.6,t==='city'?34:11,2.3,0,0,Math.PI*2);g.fill();
    if(t==='city'){
      for(const x of [-22.5,22.5])draw(g,'city.tire',x,-7.8,17,17,local*c.radius*1.15/(vehicleScale*8.5));
      draw(g,'city.truck',0,-7);
    }else draw(g,'forest.leaf',0,-1.5+Math.sin(state.time*3),32,14,.12*Math.sin(state.time*2));
    g.restore();
  }
}
function movingPaper(g,id,p){
  const asset=m.assets[id],pic=sceneryImage(id),[w,h]=asset.displaySize;
  g.save();g.translate(p.x,p.y);g.rotate(p.angle);
  if(lighting.enabled)paperShadow(g,id,asset,[-asset.anchor[0]*w,-h,w,h]);
  g.translate(-asset.anchor[0]*w,-h);
  const bands=28;
  for(let i=0;i<bands;i++){
    const v=i/bands;
    const weight=Math.max(0,1-v/.72);
    const sway=weight*2*Math.sin(state.time*1.8+v*2);
    g.drawImage(pic,0,pic.height*v,pic.width,pic.height/bands,
      sway,h*v,w,h/bands+.35);
  }
  g.restore();
}
const curbMasks=new Map();
for(const curb of Object.values(roadLanes)){
  const ring=roadRing(c,curb),mask=new Path2D();
  mask.rect(-1,-1,962,542);
  mask.moveTo(ring.x+ring.radius-1,ring.y);
  mask.arc(ring.x,ring.y,ring.radius-1,0,2*Math.PI);
  curbMasks.set(curb,mask);
}
const actorIndex=m.layers.indexOf('player');
const passes={world:m.layers.slice(0,actorIndex),actor:['player'],mask:['nearObstacles'],
  front:m.layers.slice(actorIndex+1).filter(layer=>layer!=='nearObstacles')};
const depthShift={sky:0,cloud:.1,far:.25,vista:.37,mid:.5,side:.65,foreground:0};
function makeInkSky(){
  const paper=document.createElement('canvas');
  paper.width=480;paper.height=270;
  const ctx=paper.getContext('2d');
  ctx.fillStyle='#fafafa';ctx.fillRect(0,0,480,270);
  let seed=79;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  // Short overlapping dry-brush strokes leave a ragged white opening.
  for(let i=0;i<44000;i++){
    const angle=random()*Math.PI*2, radius=.65+random()*1.75;
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const x=240+dx*radius*166,y=223+dy*radius*157;
    const length=2+random()*18;
    ctx.strokeStyle='rgba(36,36,36,'+Math.min(.76,(radius-.65)*1.7)+')';
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.lineTo(x+dx*length+(random()-.5)*4,y+dy*length);
    ctx.stroke();
  }
  return paper;
}
const inkFrames=[makeInkSky()];
for(let frame=1;frame<6;frame++){
  const paper=document.createElement('canvas');
  paper.width=480;paper.height=270;
  const ctx=paper.getContext('2d');
  for(let y=0;y<paper.height;y+=2){
    const shift=Math.round(1.6*Math.sin(y*.27+frame*2)+Math.sin(y*.08-frame));
    ctx.drawImage(inkFrames[0],0,y,480,2,shift,y,480,2);
    if(shift>0)ctx.drawImage(inkFrames[0],0,y,1,2,0,y,shift,2);
    if(shift<0)ctx.drawImage(inkFrames[0],479,y,1,2,480+shift,y,-shift,2);
  }
  inkFrames.push(paper);
}
const vignette=document.createElement('canvas');
vignette.width=480;vignette.height=270;
const shade=vignette.getContext('2d');
shade.scale(240,135);
const falloff=shade.createRadialGradient(1,1,.45,1,1,1.43);
falloff.addColorStop(0,'transparent');
falloff.addColorStop(.55,'rgba(0,0,0,.13)');
falloff.addColorStop(1,'rgba(0,0,0,.54)');
shade.fillStyle=falloff;shade.fillRect(0,0,2,2);
let inkFrame=0;
function render(buffer,t,pass){
  const g=buffer.getContext('2d'),forest=t==='forest';
  const homeVisible=state.home&&state.distance<houseEnd+c.radius*2.55;
  renderTheme=t;lighting.begin(t,forest?[]:cityLights);
  g.setTransform(buffer.width/960,0,0,buffer.height/540,0,0);
  const img=(n,...args)=>draw(g,t+'.'+n,...args);
  function repeat(n,y,w,h,rate){
    const shift=state.distance*rate%(2*w),half=(w+2)/2;
    for(let i=Math.ceil((shift-half)/w);i<=Math.floor((960+shift+half)/w);i++){
      img(n,i*w-shift,y,w+2,h,0,i%2?-1:1);
    }
  }
  function player(){
    const a=c.footAngle,r=c.radius+state.height;
    g.save();g.translate(c.cx+Math.sin(a)*c.radius,c.cy-Math.cos(a)*c.radius);g.rotate(a);
    const air=Math.min(1,state.height/c.maxJumpHeight);g.scale(1-.48*air,1);g.fillStyle='rgba(54,43,38,'+(fx.contactShadowOpacity*(1-.76*air))+')';
    g.beginPath();g.ellipse(0,1,21,3.4,0,0,Math.PI*2);g.fill();g.restore();
    g.save();g.translate(c.cx+Math.sin(a)*r,c.cy-Math.cos(a)*r);g.rotate(a);
    const hurt=state.time-state.lastHitTime;
    if(!forest&&hurt<.38)g.rotate(-.15*Math.sin(hurt*24)*Math.exp(-9*hurt));
    const waking=wakeStage==='opening'&&wakeElapsed<1.32;
    const frame=waking?5:state.grounded?(state.landing>0?5:Math.floor(state.phase/(Math.PI/2))):4;
    const blend=state.themeBlend;
    const adult=m.assets['city.pose'+frame],child=m.assets['forest.pose'+frame];
    const mix=(v,w)=>v+(w-v)*blend;
    // Match the two closed fists while keeping both soles fixed. Interpolating
    // head height would leave the adult and child grips at different heights.
    const gripHeight=mix((1-adult.hand[1])*adult.displaySize[1]*fx.adultScale,
      (1-child.hand[1])*child.displaySize[1]*fx.childScale);
    const pose=forest?child:adult;
    const height=mix(adult.displaySize[1]*fx.adultScale,child.displaySize[1]*fx.childScale);
    const width=height*pose.sourceSize[0]/pose.sourceSize[1];
    const squash=state.landing/.18;
    g.scale(1+fx.bodyRebound*squash,1-fx.bodyRebound*squash);
    const handX=-.15*gripHeight,handY=-gripHeight;
    const unwarpedGripX=(pose.hand[0]-pose.anchor[0])*width;
    const unwarpedGripY=(pose.hand[1]-1)*height;
    // Align the crown, fist and soles independently during the dissolve.
    // At either endpoint this is the original, undistorted paper cutout.
    function paintPose(withShadow){
      const stamp=()=>withShadow?img('pose'+frame,0,0,width,height):
        g.drawImage(pose.image,-pose.anchor[0]*width,-height,width,height);
      if(blend===0||blend===1){stamp();return}
      g.save();g.transform(1,0,(handX-unwarpedGripX)/handY,1,0,0);
      for(const upper of [false,true]){
        g.save();g.beginPath();g.rect(-width,upper?-height-12:handY,width*2,upper?height+12+handY:-handY+12);g.clip();
        const sy=upper?(height+handY)/(height+unwarpedGripY):handY/unwarpedGripY;
        g.translate(0,handY-sy*unwarpedGripY);g.scale(1,sy);stamp();g.restore();
      }
      g.restore();
    }
    const home=state.home;
    const outsideTime=home?(home.unfoldAt===undefined?-Infinity:state.time-home.unfoldAt):Infinity;
    if(outsideTime<.58){paintPose(true);g.restore();return}
    const opening=Math.min(4,Math.floor((outsideTime-.58)/.30));
    const canopy=mix(84*fx.adultScale,70*fx.childScale);
    const umbrella=m.assets['shared.umbrella'],canopyH=canopy*umbrella.sourceSize[1]/umbrella.sourceSize[0];
    g.save();g.translate(handX,handY);
    const tilt=fx.umbrellaMotionStrength*(Math.sin(state.phase-.4)+(state.grounded?-squash:state.velocity/c.jumpSpeed));
    const raise=[2.72,1.34,.40,.12,0][opening],spread=[.13,.16,.35,.70,1][opening];
    g.save();g.rotate(tilt+raise);g.scale(spread,1);
    // The shaft joins the smaller near-side hook inside the closed palm.
    const hookX=.66,hookY=.747;
    g.save();g.beginPath();g.rect(-2*canopy,-2*canopyH,4*canopy,4*canopyH);
    g.rect((hookX-umbrella.anchor[0])*canopy,(hookY-umbrella.anchor[1])*canopyH,canopy,canopyH);
    g.clip('evenodd');draw(g,'shared.umbrella',0,0,canopy,canopyH);g.restore();
    if(!forest&&opening===4)umbrellaRain(g,m.assets['shared.umbrella'],canopy,state.time,fx.cityRainStrength*(1+.16*weather.overcast+.18*weather.night));
    g.restore();
    g.restore();
    paintPose(true);
    // The J projects towards the viewer, in front of the sleeve. Keep the
    // closed fingers above it using their own pixels from this exact pose.
    g.save();g.translate(handX,handY);g.rotate(tilt+raise);g.scale(spread,1);
    g.scale(.64,.64);
    g.drawImage(umbrella.image,umbrella.image.width*hookX,umbrella.image.height*hookY,umbrella.image.width*(1-hookX),umbrella.image.height*(1-hookY),
      canopy*(hookX-umbrella.anchor[0]),canopyH*(hookY-umbrella.anchor[1]),canopy*(1-hookX),canopyH*(1-hookY));
    g.restore();
    g.save();
    const pixel=height/pose.sourceSize[1];
    g.beginPath();
    g.ellipse(handX,handY-pixel,(forest?21:17)*pixel,(forest?24:21)*pixel,forest?0:.12,0,2*Math.PI);
    g.clip();
    paintPose(false);
    g.restore();
    g.restore();
  }
  for(const layer of passes[pass]){
    sceneryPlane=sceneryPlanes[layer];
    g.save();
    g.translate(0,cameraY*(depthShift[layer]??1));
    switch(layer){
      case 'sky':
        if(forest)img('sky',0,0);
        else{
          g.imageSmoothingEnabled=false;
          g.drawImage(inkFrames[inkFrame],0,0,960,540);
        }
        break;
      case 'cloud':
        for(const [x,y,w,h] of [[160,105,137,49],[525,81,204,65],[917,62,155,55]])img('cloud',((x-state.distance*.045)%1250+1250)%1250-80,y,w,h);
        if(!forest)stormClouds(g,state.time,weather,cloudBanks);
        break;
      case 'far':g.save();g.globalAlpha=forest?.76:.58;repeat('far',549,...m.assets[t+'.far'].displaySize,.075);g.restore();break;
      case 'vista':{
        const period=1150,x=525-(state.distance*.15)%period;
        g.save();g.globalAlpha=forest?.62:.72;
        for(let i=0;i<2;i++){
          if(forest)img('vista',x+i*period,404);
          else img('vista',x+i*period,524,715,143);
        }
        g.restore();break;
      }
      case 'mid':repeat('mid',546,...m.assets[t+'.mid'].displaySize,.255);
        g.translate(0,-cameraY*depthShift.mid);lighting.beams(g);
        if(!forest){
          if(weather.overcast){
            g.save();g.globalCompositeOperation='multiply';g.fillStyle=dusk;
            g.globalAlpha=.24*weather.overcast+.65*weather.night;g.fillRect(0,0,960,540);g.restore();
          }
          rainfall(g,state.time,outsideFront,false,fx.cityRainStrength,cameraY,weather);
        }break;
      case 'side':
        if(!forest)break;
        for(const side of [0,1]){
          const width=side?356:407;
          const height=side?395:461;
          img('side',side?1015:-55,544,width,height,0,side?-1:1);
        }break;
      case 'surface':
        if(homeVisible)homeArt.walls(g,state);
        renderSurface(g,t);
        if(homeVisible)homeArt.floor(g,state);
        drawFootprints(g);
        break;
      case 'disc':
        img(layer,frontRing.x,frontRing.y,frontRing.radius*2,frontRing.radius*2,forest?0:frontRing.phase-state.rotation);break;
      case 'rim':img(layer,frontRing.x,frontRing.y,frontRing.radius*2,frontRing.radius*2,frontRing.phase-state.rotation);break;
      case 'traffic':
        surfaceTraffic(g,t);
        if(homeVisible){
          homeArt.contents(g,state,forest);
          homeArt.entrance(g,state,false);
        }
        break;
      case 'people':case 'nearPeople':
        drawPeople(g,state,c,t,layer==='people'?'far':'near',m.assets,draw,fx.farCurbScale);break;
      case 'nearObstacles':
        drawObstacles(g,state,c,draw,forest,frameObstacles);break;
      case 'nearProps':
        if(homeVisible)homeArt.entrance(g,state,true);
        for(const o of state.objects){
          if(o.layer!=='props'||o.curb<=0)continue;
          const id=forest?o.forestAssetId:o.cityAssetId,p=mounted(o,m.assets[id]);
          const [w,h]=m.assets[id].displaySize;
          if(p.y<540+h*o.scale){
            g.save();g.clip(curbMasks.get(o.curb),'evenodd');
            g.translate(p.x,p.y);g.scale(o.scale,o.scale);g.translate(-p.x,-p.y);
            draw(g,id,p.x,p.y,w,h,p.angle);g.restore();
          }
        }
        break;
      case 'obstacles':
        if(!forest){
          const exposure=state.home?Math.max(0,Math.min(1,(state.distance-state.home.exitAt)/70)):1;
          g.save();g.translate(0,-cameraY);
          rainfall(g,state.time,outsideFront,true,exposure*fx.cityRainStrength,cameraY,weather);g.restore();
        }
        drawObstacles(g,state,c,draw,forest,frameObstacles);break;
      case 'belt':case 'module':case 'wheel':case 'props':
        for(const o of state.objects.filter(o=>o.layer===layer)){
          if(layer==='props'&&o.curb>0)continue;
          const asset=forest?o.forestAssetId:o.cityAssetId;
          if(!asset)continue;
          const p=mounted(o,m.assets[asset]);if(p.y>540+m.assets[asset].displaySize[1]+100)continue;
          g.save();if(layer==='props')g.clip(curbMasks.get(o.curb),'evenodd');
          g.translate(p.x,p.y);g.scale(o.scale,o.scale);g.translate(-p.x,-p.y);
          if(layer==='module'&&!forest)p.y+=Math.sin(state.time*1.7+o.sectorId)*1.7;
          const angle=p.angle;
          if(asset==='forest.appleTree'){
            movingPaper(g,asset,p);g.restore();continue;
          }
          draw(g,asset,p.x,p.y,undefined,undefined,angle+(layer==='wheel'?state.time*.6:0));
          if(asset==='city.ventHouse'){
            const panel=m.assets[asset],pic=sceneryImage(asset),[w,h]=panel.displaySize;
            g.save();g.translate(p.x,p.y);g.rotate(angle);g.translate(-w/2,-h);
            draw(g,'city.fan',w*.52,h*.535,43,43,state.time*Math.PI*2/3);
            for(const y of [.435,.5,.565,.63])
              g.drawImage(pic,pic.width*.34,pic.height*y,pic.width*.35,pic.height*.017,w*.34,h*y,w*.35,h*.017);
            g.restore();
          }
          if(layer==='belt' && !forest){
            g.save();g.translate(p.x,p.y);g.rotate(angle);
            for(const [y,dir] of [[-15.8,1],[8.3,-1]]){
              g.save();g.beginPath();g.rect(-33,y,66,2.4);g.clip();
              const offset=(state.time*9)%24;
              for(let k=-1;k<5;k++)draw(g,'city.tread',-33+k*24+offset*dir,y,24.2,2.5);
              g.restore();
            }
            g.restore();
          }
          g.restore();
        }break;
      case 'environment':
        environment(g,forest);
        break;
      case 'player':player();break;
      case 'foreground':
        if(!forest || (state.home&&state.distance<state.home.exitAt))break;
        for(const side of [0,1]){
          const x=side?950:10,flip=side?-1:1;
          img('edge',x,554,190,99,0,flip);
          img('arch',side?902:62,95,350,164,.014*Math.sin(state.time*.8+side),flip);
        }break;
    }
    g.restore();
  }
  sceneryPlane=undefined;
  if(pass!=='mask')lighting.atmosphere(g,pass==='actor');
  if(!forest && weather.overcast && (pass==='world'||pass==='front')){
    // Tint only painted pixels so the near-curb cutouts cannot veil the actor.
    g.save();g.globalCompositeOperation='source-atop';g.fillStyle='#152440';
    g.globalAlpha=.075*weather.overcast+.23*weather.night;g.fillRect(0,0,960,540);g.restore();
  }
  if(pass==='world')lighting.pools(g);
}
function coins(g){
  for(const o of state.objects){if(o.layer!=='coins'||o.collected||Math.abs(o.at-state.distance)>2.4*c.radius)continue;
    const p=position(state,o),bob=Math.sin(state.time*2+o.angle*4)*2.4;
    if(p.y<575)draw(g,o.cityAssetId,p.x+Math.sin(p.angle)*bob,p.y-Math.cos(p.angle)*bob,o.size,o.size);
  }
  for(const e of state.effects){const f=(state.time-e.t)/.45;g.globalAlpha=1-f;
    for(let i=0;i<6;i++){const a=i*Math.PI/3;puff(g,'spark',e.x+Math.cos(a)*(9+f*24),e.y+Math.sin(a)*(9+f*24),12*(1-f)+3,fx.particleOpacity*2);}
    draw(g,e.assetId,e.x,e.y-32*f,e.size*(1+.35*f),e.size*(1+.35*f));}
  g.globalAlpha=1;
}
function drawFootprints(g){
  const lane=roadRing(c,roadLanes.center);
  for(const print of state.footprints){
    const age=(state.distance-print.at)/240;
    const p=roadPointAt(lane,print.at,state.distance,c.radius,print.side*2);
    g.save();g.translate(p.x,p.y);g.rotate(p.angle+print.side*.12);
    g.globalAlpha*=.8*(1-age);g.fillStyle='#292929';
    g.fillRect(-8,-2,4,4); // Heel, arch and wider toe of the shoe.
    g.fillRect(-2,-1,3,3);g.fillRect(1,-2,6,5);g.fillRect(7,-1,2,3);
    g.restore();
  }
}
function landingDust(g){
  if(state.landing>0){
    const f=1-state.landing/.18,a=c.footAngle;
    for(const dir of [-1,1])puff(g,'mist',c.cx+Math.sin(a)*c.radius+dir*f*19,c.cy-Math.cos(a)*c.radius-f*8,12+12*f,fx.particleOpacity*(1-f));
  }
}
function puff(g,img,x,y,size,opacity){
  g.save();g.globalAlpha*=Math.max(0,opacity);g.drawImage(particles[img],x-size/2,y-size/2,size,size);g.restore();
}
function environment(g,forest){
  landingDust(g);
  const hurt=state.time-state.lastHitTime;
  if(!forest&&hurt<.52){
    const f=hurt/.52,p=position(state,{at:state.hitDistance,radialOffset:state.hitHeight+36},c);
    g.save();g.globalAlpha*=1-f*f;
    for(let i=0;i<9;i++){
      const angle=-2.9+i*.38,range=(36+(i%3)*16)*f;
      const x=p.x+Math.cos(angle)*range,y=p.y+Math.sin(angle)*range+23*f*f;
      draw(g,i%2?'city.person-book':'city.documents-loose',x,y,8+i%4,5+i%3,f*(i%2?5:-4)+i);
    }
    g.restore();
  }
  for(let i=0;i<fx.particleDensity;i++){
    const f=(state.time*(forest?.14:.22)+i*.618)%1;
    const opacity=Math.sin(Math.PI*f)*fx.particleOpacity;
    if(forest||i%3===0){
      const x=(i*197+state.time*3)%1000-20;
      puff(g,'light',x,103+(i*43)%270-f*19,forest?6:4,opacity);
    }else{
      if(i>4)continue;
      const o=state.objects.find(o=>o.layer==='module');
      if(!o)continue;
      const p=position(state,o);if(p.y<570)puff(g,'mist',p.x+f*9,p.y-14-f*22,12+24*f,opacity*.7);
    }
  }
}
const castSheet=document.createElement('canvas');
const occlusionSheet=document.createElement('canvas');
function clearSheet(sheet){
  const g=sheet.getContext('2d');g.setTransform(1,0,0,1,0,0);
  g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,sheet.width,sheet.height);return g;
}
const pixelWidth=480;
// A shared threshold for all three channels keeps neutral shadows neutral.
const ditherLevels=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(rank=>
  Uint8Array.from({length:256},(_,value)=>17*Math.floor(value/17+(rank+.5)/16))
);
function ditherScene(width,height){
  const frame=screen.getImageData(0,0,width,height),pixels=frame.data;
  for(let y=0,i=0;y<height;y++){
    const row=(y&3)*4;
    for(let x=0;x<width;x++,i+=4){
      const levels=ditherLevels[row+(x&3)];
      pixels[i]=levels[pixels[i]];
      pixels[i+1]=levels[pixels[i+1]];
      pixels[i+2]=levels[pixels[i+2]];
    }
  }
  screen.putImageData(frame,0,0);
}
const cameraZoom=1.2;
let previous=performance.now(),stationaryView='';
function syncWorld(now){
  if(wakeStage!=='ready'){previous=now;return}
  let dt=document.hidden?0:Math.max(0,Math.min(.12,(now-previous)/1000));previous=now;
  dt=Math.min(dt,endTime-state.time);
  while(dt>0){const step=Math.min(dt,1/120,endTime-state.time);if(step<=0)break;
    advance(state,step,pressed('Space')||eyesClosed);dt-=step}
}
ending.addEventListener('cancel',e=>e.preventDefault());
document.querySelector('#restart').addEventListener('click',()=>{
  if(!ending.open)return;
  ending.close();
  state=newRun();state.onSound=sound.play;
  score.textContent=String(state.score);updateHouseUI();
  lastClockSecond=-1;
  sound.restart(state);canvas.focus();armWake();
  if(resumeCamera)cameraButton.click();
  previous=performance.now();
  frame();
});
function frame(){
  const now=performance.now();
  if(wakeStage==='dark'||wakeStage==='ringing'){
    previous=now;stationaryView='';
    requestAnimationFrame(frame);return;
  }
  if(wakeStage==='opening'){
    wakeElapsed+=document.hidden?0:Math.min(.12,Math.max(0,(now-previous)/1000));
    const progress=Math.min(1,Math.max(0,(wakeElapsed-.10)/.66));
    wakeLayer.style.opacity=String(1-progress*progress*(3-2*progress));
    if(wakeElapsed>=1.47){wakeLayer.hidden=true;wakeStage='ready';previous=now}
  }
  syncWorld(now);
  updateHouseUI();
  document.documentElement.classList.toggle('forest',state.themeBlend>=.5);
  if(state.time>=endTime){
    ending.querySelector('#ending-score span').textContent=state.score.toLocaleString('ko-KR');
    resumeCamera=cameraButton.getAttribute('aria-pressed')==='true';
    keys.clear();eyesClosed=false;fistHeld=false;
    sound.finish();camera.stop();ending.showModal();
    return;
  }
  weather=cityWeatherAt(fx.cityRainStrength>0?state.time:0,fx.cityWeather);
  const clockBeat=clockBeatAt(state.time,clockLimit,floodStart,endTime);
  sound.update(weather,clockBeat);
  const step=state.home?.step,b=state.themeBlend;
  const still=state.grounded&&state.landing===0&&(b===0||b===1)&&
    (step==='jump'||step==='forest'||step==='return')?step+b:'';
  const nextInkFrame=Math.floor(now/100)%inkFrames.length;
  const inkMoved=b<1&&nextInkFrame!==inkFrame;
  inkFrame=nextInkFrame;
  if(!still||still!==stationaryView||inkMoved||canvas.width!==pixelWidth)paintWorld(pixelWidth);
  stationaryView=still;
  requestAnimationFrame(frame);
}
function paintWorld(w){
  const saturation=String(state.themeBlend);
  if(sceneSaturation.getAttribute('values')!==saturation)sceneSaturation.setAttribute('values',saturation);
  const h=Math.round(w*9/16);
  for(const sheet of [canvas,scene,overlay,castSheet,occlusionSheet]){
    if(sheet.width!==w||sheet.height!==h){sheet.width=w;sheet.height=h}
  }
  const b=state.themeBlend;
  updateRunClock(state.time);
  const high=Math.max(0,state.height-65);
  cameraY=high*high/(high+65);
  cityLights=b<1?collectCityLights():[];
  frameObstacles=visibleObstacles(state,c);
  const hasCoins=b<1 && (state.effects.length>0||state.objects.some(o=>o.layer==='coins'&&!o.collected&&Math.abs(o.at-state.distance)<=2.4*c.radius));
  const nearCity=b<1 && state.objects.some(o=>(o.layer==='props'&&o.curb>0)||
    (o.layer==='people'&&o.lane==='near'&&Math.abs(o.at-state.distance)<=2.3*c.radius));
  screen.setTransform(1,0,0,1,0,0);
  screen.imageSmoothingEnabled=false;
  const viewWidth=w/cameraZoom,viewHeight=h/cameraZoom;
  const viewLeft=Math.round((w-viewWidth)*c.cx/960);
  const focusY=c.cy-c.radius-Math.max(0,state.height-cameraY);
  const viewTop=Math.round((h-viewHeight)*Math.max(0,Math.min(1,focusY/540)));
  const blending=b>0&&b<1;
  const ink=clearSheet(castSheet);
  if(blending){
    const poseBlend=b**4/(b**4+(1-b)**4);
    ink.globalCompositeOperation='lighter';
    for(const [theme,weight] of [['city',1-poseBlend],['forest',poseBlend]]){
      clearSheet(overlay);render(overlay,theme,'actor');
      ink.globalAlpha=weight;ink.drawImage(overlay,0,0);
    }
  }else{
    render(castSheet,b===0?'city':'forest','actor');
  }
  // Close each opaque theme scene in depth order before dissolving the two
  // results. A post opaque in both themes must stay opaque halfway through.
  for(const [theme,weight] of [['city',1-b],['forest',b]]){
    if(weight===0)continue;
    const destination=scene;
    const g=destination.getContext('2d');
    render(destination,theme,'world');g.setTransform(1,0,0,1,0,0);
    const mask=frameObstacles.length>0;
    const subjects=mask?clearSheet(overlay):g;
    if(theme==='city'&&hasCoins&&(!state.home||state.home.step==='done')){
      subjects.save();subjects.setTransform(w/960,0,0,h/540,0,cameraY*h/540);
      coins(subjects);subjects.restore();
    }
    subjects.drawImage(castSheet,0,0);
    if(mask){
      clearSheet(occlusionSheet);render(occlusionSheet,theme,'mask');
      subjects.globalCompositeOperation='destination-out';subjects.drawImage(occlusionSheet,0,0);
      g.drawImage(overlay,0,0);
    }
    if(theme==='forest'||nearCity||(state.home&&Math.abs(state.distance-state.home.exitAt)<c.radius*2.4)){
      clearSheet(overlay);render(overlay,theme,'front');g.drawImage(overlay,0,0);
    }
    screen.globalAlpha=theme==='forest'?b:1;
    screen.drawImage(scene,viewLeft,viewTop,viewWidth,viewHeight,0,0,w,h);
  }
  screen.globalAlpha=1;
  screen.drawImage(vignette,0,0,w,h);
  ditherScene(w,h);
  const amount=state.score.toLocaleString('ko-KR');
  if(score.textContent!==amount)score.textContent=amount;
  score.parentElement.style.opacity=1-b;
}
document.querySelector('.scene-loading')?.remove();
armWake();
previous=performance.now();
requestAnimationFrame(frame);
