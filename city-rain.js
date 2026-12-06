// Airborne rain and droplets on the umbrella share the city weather intensity.
const fraction=n=>n-Math.floor(n);
const seed=n=>fraction(Math.sin(n*91.317+13.61)*43758.54);
const drops=Array.from({length:308},(_,i)=>({
  x:seed(i+1)*1120,y:seed(i+254)*610,speed: .74+.55*seed(i+489),length:.65+.75*seed(i+738)
}));
export function rainfall(g,time,outsideFront,near,strength,cameraY=0){
  if(!strength)return;
  g.save();g.translate(0,cameraY);g.clip(outsideFront,'evenodd');g.translate(0,-cameraY);g.lineCap='round';
  g.beginPath();
  const from=near?175:0,to=near?drops.length:175;
  for(let i=from;i<to;i++){
    const drop=drops[i],fall=time*drop.speed*(near?348:215);
    const y=(drop.y+fall)%610-30;
    const x=fraction((drop.x-.22*fall)/1120)*1120-70;
    const len=(near?21:10)*drop.length;
    g.moveTo(x,y);g.lineTo(x-len*.22,y+len);
  }
  g.globalAlpha=Math.min(1,strength*(near?.32:.16));g.lineWidth=near?2.15:1.15;g.strokeStyle='#465d74';g.stroke();
  g.globalAlpha=Math.min(1,strength*(near?.70:.49));g.lineWidth=near?1.05:.75;g.strokeStyle='#e7f5f7';g.stroke();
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
