// Lighting for the paper cutouts. All positions in the light list are in the
// game's 960 × 540 view, including emitters attached to rotating artwork.
const root='assets/lighting/';
const tau=Math.PI*2;
const surfaceCanvas=(w,h)=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
};
async function image(name){
  const i=new Image();i.src=root+name+'.png';await i.decode();return i;
}
function colorize(img,color){
  const c=surfaceCanvas(img.width,img.height),g=c.getContext('2d');
  g.drawImage(img,0,0);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,c.width,c.height);return c;
}
function read(img,w,h){
  const g=surfaceCanvas(w,h).getContext('2d');g.drawImage(img,0,0,w,h);return g.getImageData(0,0,w,h);
}
// Screen (right,down) -> tangent basis of the sprite. Signed columns also
// handle a mirrored cutout without mirroring the sun or the point lights.
export function localDirection(m,x,y){
  return [(m.a*x+m.b*y)/Math.hypot(m.a,m.b),(m.c*x+m.d*y)/Math.hypot(m.c,m.d)];
}
function directionalPlates(normal,ao,cfg){
  const scale=Math.min(1,420/Math.max(normal.width,normal.height));
  const w=Math.round(normal.width*scale),h=Math.round(normal.height*scale);
  const n=read(normal,w,h).data,occ=read(ao,w,h).data;
  return Array.from({length:8},(_,k)=>{
    const theta=k*tau/8,x=Math.cos(theta),y=Math.sin(theta);
    const c=surfaceCanvas(w,h),g=c.getContext('2d'),pixels=g.createImageData(w,h),d=pixels.data;
    for(let i=0;i<n.length;i+=4){
      if(n[i+3]<12)continue;
      const tilt=((n[i]-127.5)*x+(n[i+1]-127.5)*y)/127.5;
      const value=tilt*.48*cfg.normalStrength-(1-occ[i]/255)*cfg.aoStrength;
      const bright=value>0;
      d[i]=bright?255:44;d[i+1]=bright?235:48;d[i+2]=bright?190:62;
      d[i+3]=Math.min(.48,Math.abs(value))*n[i+3];
    }
    g.putImageData(pixels,0,0);return c;
  });
}
function canopyRays(noise,arch,sun){
  // Project the opacity of the actual two foreground boughs down the paper set.
  const w=480,h=270,mask=surfaceCanvas(w,h),g=mask.getContext('2d');
  for(const side of [0,1]){
    g.save();g.translate((side?902:62)/2,95/2);g.scale(side?-1:1,1);
    g.drawImage(arch,-87.5,-82,175,82);g.restore();
  }
  const canopy=g.getImageData(0,0,w,h).data;
  const rays=read(noise,w,h).data,result=g.createImageData(w,h),d=result.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x);let cover=0;
    for(let j=0;j<10;j++){
      const my=Math.min(y,j*5),mx=Math.round(x-(y-my)*sun.x/sun.y);
      if(mx>=0&&mx<w)cover+=canopy[4*(my*w+mx)+3]/255;
    }
    const aperture=1-Math.min(.90,cover/6);
    const beam=rays[i]/255;
    d[i]=d[i+1]=d[i+2]=255;
    d[i+3]=Math.min(1,beam*3.6)*aperture*(1-.65*y/h)*255;
  }
  g.putImageData(result,0,0);return colorize(mask,sun.color);
}
function penumbra(color){
  const c=surfaceCanvas(128,128),g=c.getContext('2d');
  const grad=g.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,color+'db');grad.addColorStop(.26,color+'91');
  grad.addColorStop(.64,color+'30');grad.addColorStop(1,color+'00');
  g.fillStyle=grad;g.fillRect(0,0,128,128);return c;
}
export async function createLighting(assets){
  const enabled=new URLSearchParams(location.search).get('lighting')!=='off';
  const cfg=await (await fetch('lighting.json')).json();
  const maps={},lamps={};
  let rays,halo,theme='city',points=[],commonBlend=0;
  if(enabled){
    const index=await (await fetch(root+'index.json')).json();
    await Promise.all(index.relief.map(async id=>{
      const [n,ao]=await Promise.all(['normal','ao'].map(map=>image(id+'.'+map)));
      maps[id]=directionalPlates(n,ao,cfg.surface);
    }));
    await Promise.all(index.emitters.map(async id=>{
      lamps[id]=await Promise.all(['light','emission','bloom'].map(async kind=>colorize(await image(id+'.'+kind),cfg.lamps.color)));
    }));
    rays=canopyRays(await image('godray'),assets['forest.arch'].image,cfg.sun);
    halo=penumbra(cfg.lamps.color);
  }
  function begin(t,lights,blend=0){theme=t;points=lights;commonBlend=blend}
  function drawSurface(g,id,box){
    if(!enabled)return;
    const plates=maps[id],lamp=lamps[id];
    if(!plates&&!lamp)return;
    const [x,y,w,h]=box;
    g.save();g.shadowColor='transparent';g.shadowBlur=0;
    const opacity=g.globalAlpha;
    if(plates){
      const matrix=g.getTransform(),scale=g.canvas.width/960;
      const px=(matrix.e+matrix.a*(x+w/2)+matrix.c*(y+h/2))/scale;
      const py=(matrix.f+matrix.b*(x+w/2)+matrix.d*(y+h/2))/scale;
      let dx=cfg.sun.x,dy=cfg.sun.y;
      const cityWeight=theme==='forest'?0:theme==='shared'?1-commonBlend:1;
      for(const p of points){
        const lx=p.x-px,ly=p.y-py,dist=Math.hypot(lx,ly);
        if(dist>=p.r||dist<1)continue;
        const influence=3.2*cfg.lamps.strength*cityWeight*(1-dist/p.r);
        dx+=influence*lx/dist;dy+=influence*ly/dist;
      }
      const [nx,ny]=localDirection(matrix,dx,dy),dir=(Math.atan2(ny,nx)/tau+1)%1*8;
      const k=Math.floor(dir),mix=dir-k;
      g.globalAlpha=opacity*(1-mix);g.drawImage(plates[k],...box);
      if(mix>.001){g.globalAlpha=opacity*mix;g.drawImage(plates[(k+1)%8],...box)}
    }
    if(lamp){
      g.globalCompositeOperation='screen';
      for(const [index,power] of [cfg.lamps.strength,.9*cfg.lamps.strength,cfg.lamps.bloomStrength].entries()){
        g.globalAlpha=opacity*power;g.drawImage(lamp[index],...box);
      }
    }
    g.restore();
  }
  function atmosphere(g,cast){
    if(!enabled)return;
    const settings=cfg[theme];
    g.save();g.globalCompositeOperation='source-atop';
    g.fillStyle=settings.ambientColor;g.globalAlpha=settings.ambientStrength*(cast?.52:1);g.fillRect(0,0,960,540);g.restore();
  }
  function beams(g){
    if(!enabled||theme!=='forest')return;
    g.save();g.globalAlpha=cfg.sun.rayStrength;g.globalCompositeOperation='screen';
    g.drawImage(rays,0,0,960,540);g.restore();
  }
  function pools(g){
    if(!enabled||theme!=='city')return;
    g.save();g.globalCompositeOperation='screen';g.globalAlpha=cfg.lamps.strength*.47;
    for(const p of points)g.drawImage(halo,p.x-p.r,p.y-p.r,2*p.r,2*p.r);
    g.restore();
  }
  function anchors(out,id,x,y,w,h,a=0,flip=1){
    if(!cfg.emitters[id])return;
    const pivot=assets[id].anchor,cos=Math.cos(a),sin=Math.sin(a);
    for(const [u,v,,,radius] of cfg.emitters[id]){
      const dx=(u-pivot[0])*w*flip,dy=(v-pivot[1])*h;
      const px=x+dx*cos-dy*sin,py=y+dx*sin+dy*cos,r=radius*cfg.lamps.spread;
      if(px+r>=0&&px-r<960&&py+r>=0&&py-r<540)out.push({x:px,y:py,r});
    }
  }
  return {cfg,enabled,begin,drawSurface,atmosphere,beams,pools,anchors};
}
