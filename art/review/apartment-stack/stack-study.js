// House shell study, drawn entirely from the game's existing paper textures.
// Work in the building's ring frame. Each rail keeps its roadside position and angle.
export function makeStoreyStudy(images, building, pitch, count){
  const {ring,strips}=building;
  const bays=strips.map(s=>({...s,cross:s.x*s.cos+s.y*s.sin}));
  function boundary(bay,across,r){
    const t=bay.cross+across,z=Math.sqrt(r*r-t*t);
    return {x:t*bay.cos+z*bay.sin,y:t*bay.sin-z*bay.cos};
  }
  function infill(left,right,u,r){
    const a=boundary(left,left.width/2-3,r),b=boundary(right,-right.width/2+3,r);
    const from=Math.atan2(a.x,-a.y),to=Math.max(from,Math.atan2(b.x,-b.y));
    const angle=from+(to-from)*u;
    return {x:r*Math.sin(angle),y:-r*Math.cos(angle)};
  }
  const top=ring.radius+count*pitch;
  const edges=bays.flatMap(b=>[-1,1].flatMap(sign=>[ring.radius,top+12].map(r=>boundary(b,sign*(b.width/2+5),r))));
  const bounds={x:Math.floor(Math.min(...edges.map(p=>p.x)))-10,y:Math.floor(Math.min(...edges.map(p=>p.y)))-10};
  const sheet=document.createElement('canvas');
  sheet.width=Math.ceil(Math.max(...edges.map(p=>p.x))-bounds.x)+12;
  sheet.height=Math.ceil(Math.max(...edges.map(p=>p.y))-bounds.y)+12;
  const g=sheet.getContext('2d');
  g.translate(-bounds.x,-bounds.y);
  // Warp a real paper swatch between the two shared rims, with subpixel overlap.
  function band(image,point,r1,r2,steps){
    for(let i=0;i<steps;i++){
      const u=i/steps,v=(i+1)/steps;
      const a=point(u,r2),b=point(v,r2),d=point(u,r1);
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
      if(len<.01)continue;
      g.save();g.transform(dx,dy,d.x-a.x,d.y-a.y,a.x,a.y);
      const overlap=i+1<steps ? .7/len : 0;
      g.drawImage(image,u*image.width,0,image.width/steps,image.height,0,0,1+overlap,1);
      g.restore();
    }
  }
  const rear=document.createElement('canvas');
  rear.width=240;rear.height=252;
  const rg=rear.getContext('2d'),paper=images.get('cladding');
  rg.filter='brightness(.88) saturate(.75)';
  rg.drawImage(paper,paper.width*.05,paper.height*.17,paper.width*.4,paper.height*.58,0,0,240,252);
  const face=document.createElement('canvas');
  face.width=paper.width;face.height=paper.height;
  const fg=face.getContext('2d');fg.filter='brightness(1.27) saturate(.92) sepia(.12)';
  fg.drawImage(paper,0,0);
  const slab=images.get('slab'),coping=images.get('coping'),edge=images.get('board-edge');
  // All thirteen rows use this same section, with a glazed entrance in one ground-floor slot.
  for(let floor=1;floor<=count;floor++){
    const base=ring.radius+(floor-1)*pitch,ceiling=base+pitch;
    for(let i=1;i<bays.length;i++){
      const left=bays[i-1],right=bays[i];
      const point=(u,r)=>infill(left,right,u,r);
      const end=ceiling-(floor===count?60:0);
      const a=point(0,end),b=point(1,end);
      const steps=Math.max(2,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/6));
      band(rear,point,base,end+.7,steps);
      band(slab,point,base,base+10,steps);
      if(floor===count)band(coping,point,end-5,end,steps);
    }
    for(const bay of bays){
      const w=bay.width,point=(u,r)=>boundary(bay,(u-.5)*w,r);
      const steps=Math.ceil(w/5);
      band(face,point,base,ceiling+.7,steps);
      band(slab,point,base,base+11,steps);
      for(const start of [0,1-4/w]){
        const side=(u,r)=>point(start+u*4/w,r);
        band(edge,side,base,ceiling,2);
      }
      if(floor===count)band(coping,point,ceiling-5,ceiling+9,steps);
    }
    // The roadside rails overlap near the ground. Share the overlap between
    // neighbouring window bays before placing the same full-size sashes.
    const sill=base+90;
    const spans=bays.map(bay=>[-.5,.5].map(side=>{
      const p=boundary(bay,side*bay.width,sill);
      return Math.atan2(p.x,-p.y);
    }));
    for(let i=1;i<spans.length;i++)if(spans[i][0]<spans[i-1][1]){
      spans[i][0]=spans[i-1][1]=(spans[i][0]+spans[i-1][1])/2;
    }
    for(const [i,bay] of bays.entries()){
      const w=bay.width,iw=(w-34)/3;
      const [left,right]=spans[i].map(a=>sill*Math.sin(a-bay.angle)-bay.cross);
      const margin=Math.max(0,Math.min(12,(right-left-3*iw-8)/2));
      for(let col=0;col<3;col++){
        const seed=floor*7+i*5+col*3;
        const entrance=floor===1&&i===bays.length-1&&col===2;
        const key=entrance?'glass-door':seed%13===0?'sash-plant':seed%3===0?'sash-blind':'sash-curtain';
        const ih=entrance?185:145;
        const across=left+margin+iw/2+col*(right-left-2*margin-iw)/2;
        if(entrance){
          const door=(u,r)=>boundary(bay,w/2-iw+u*iw,r);
          band(images.get(key),door,base,base+ih,16);
          continue;
        }
        const p=boundary(bay,across,sill);
        g.save();g.translate(p.x,p.y);g.rotate(bay.angle);
        g.drawImage(images.get(key),-iw/2,-ih,iw,ih);g.restore();
      }
    }
  }
  return {sheet,...bounds};
}
