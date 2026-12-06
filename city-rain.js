// Airborne rain and droplets on the umbrella share the city weather intensity.
const fraction=n=>n-Math.floor(n);
const seed=n=>fraction(Math.sin(n*91.317+13.61)*43758.54);
const drops=Array.from({length:1298},(_,i)=>({
  x:seed(i+1)*1120,y:seed(i+254)*610,speed: .74+.55*seed(i+489),length:.65+.75*seed(i+738)
}));
function fade(elapsed,duration){
  if(duration<=0)return elapsed>=0?1:0;
  const t=Math.min(1,Math.max(0,elapsed/duration));
  return t*t*(3-2*t);
}
export function cityWeatherAt(time,{stageSeconds,fadeSeconds}){
  return {
    overcast:fade(time-stageSeconds,fadeSeconds),
    night:fade(time-2*stageSeconds,fadeSeconds)
  };
}

// Reuse the cut-paper cloud's grain and translucent edges across both banks.
export function prepareStormClouds(cloud){
  return ['brightness(.60) saturate(.62)','brightness(.32) saturate(.75)'].map(filter=>{
    const sheet=document.createElement('canvas');sheet.width=cloud.width;sheet.height=cloud.height;
    const g=sheet.getContext('2d');g.filter=filter;g.drawImage(cloud,0,0);
    return sheet;
  });
}
const cloudRows=[
  {period:1060,speed:7,widths:[430,480,390],heights:[112,129,105],bases:[82,112,90]},
  {period:1040,speed:13,widths:[425,515,390],heights:[159,173,146],bases:[124,107,143]}
];
export function stormClouds(g,time,weather,sheets){
  for(const [row,bank] of cloudRows.entries()){
    const opacity=row?weather.night:weather.overcast;
    if(!opacity)continue;
    g.save();g.globalAlpha*=opacity;
    for(let i=0;i<bank.widths.length;i++){
      const width=bank.widths[i],height=bank.heights[i];
      const origin=i*bank.period/3+row*167-(time*bank.speed)%bank.period;
      // Wrap the broad silhouettes only after the entire cutout leaves view.
      for(let x=origin-bank.period;x<960;x+=bank.period){
        if(x+width<0)continue;
        g.save();g.translate(x+width/2,bank.bases[i]);
        g.scale(i%2?-1:1,-1);g.drawImage(sheets[row],-width/2,0,width,height);g.restore();
      }
    }
    g.restore();
  }
}
export function rainfall(g,time,outsideFront,near,strength,cameraY,weather){
  if(!strength)return;
  g.save();g.translate(0,cameraY);g.clip(outsideFront,'evenodd');g.translate(0,-cameraY);g.lineCap='round';
  function sheet(from,to,opacity,speed,length,slant){
    if(!opacity)return;
    g.beginPath();
    for(let i=from;i<to;i++){
      const drop=drops[i],fall=time*drop.speed*(near?348:215)*speed;
      const y=(drop.y+fall)%610-30;
      const x=fraction((drop.x-slant*fall)/1120)*1120-70;
      const len=(near?21:10)*drop.length*length;
      g.moveTo(x,y);g.lineTo(x-len*slant,y+len);
    }
    g.globalAlpha=Math.min(1,strength*opacity*(near?.32:.16));g.lineWidth=near?2.15:1.15;g.strokeStyle='#465d74';g.stroke();
    g.globalAlpha=Math.min(1,strength*opacity*(near?.70:.49));g.lineWidth=near?1.05:.75;g.strokeStyle='#e7f5f7';g.stroke();
  }
  // Keep the original 308 drops at their original positions throughout the run.
  sheet(near?175:0,near?308:175,1,1,1,.22);
  sheet(near?534:308,near?655:534,weather.overcast*.70,1.45,1.22,.27);
  sheet(near?1070:655,near?1298:1070,weather.night*.74,1.95,1.58,.33);
  g.restore();
}
export function umbrellaRain(g,asset,width,time,strength){
  if(!strength)return;
  const h=width*asset.sourceSize[1]/asset.sourceSize[0];
  g.save();g.translate(-asset.anchor[0]*width,-asset.anchor[1]*h);
  g.lineCap='round';g.strokeStyle='#e2eff0';g.lineWidth=1.05;
  // Measured low tip and right rim of the canopy, in the umbrella's source UVs.
  for(const [i,[u,v]] of [[.07,.753],[.925,.135]].entries()){
    const f=fraction(time*2.4+i*.47),x=u*width-f*3,y=v*h+f*f*13;
    g.globalAlpha=Math.min(1,strength*(1-f)*.85);g.beginPath();g.moveTo(x,y);g.lineTo(x-.45,y+1.6+f);g.stroke();
  }
  g.restore();
}
