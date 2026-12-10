import {fillSilhouette,homeInk} from './silhouette.js';
import {bays,ceilingHeight,ceilingTrimDepth,entranceGeometry,frontDoorHeight,furniture,houseStart,houseEnd,
  neighbourBays,neighbourFittings,neighbourStart,neighbourLength} from './street-home.js';
import {roadRing,roadLanes,roadPointAt,ringPoint,curbDrop} from './road-geometry.js';

const materials={
  'bedroom-paper':'paper/bedroom-paper.webp',wallpaper:'paper/wallpaper.webp',
  skirting:'base-trim.webp',wood:'planks.webp',end:'end-post.webp',tiles:'paper/backsplash.webp',
  shingles:'shingles.webp',edge:'paper/board-edge.webp',boards:'paper/oak-floor.webp',
  settee:'props/settee.webp',sidewall:'plaster.webp','gable-fanlight':'props/gable-fanlight.webp',
  exterior:'props/long-cottage-shell.webp','door-recess':'props/door-recess.webp',
  'green-door':'door.webp',planter:'planter.webp','entry-mirror':'props/entry-mirror.webp',
  'linen-wardrobe':'props/linen-wardrobe.webp','reading-bookcase':'props/reading-bookcase.webp'
};
const paperScale=1.5;
async function loadArt(){
  const names=new Set([...Object.keys(materials),'glazing','contact-shadow','portal-frame','unit-door',
    ...[...furniture,...neighbourFittings].flatMap(group=>group.parts.map(part=>part.art)).filter(name=>name!=='view')]);
  const images={};
  await Promise.all([...names].map(async name=>{
    const image=new Image();
    image.src='assets/intro/room/'+(materials[name]||'paper/'+name+'.png');
    await image.decode();images[name]=fillSilhouette(image,homeInk(name));
  }));
  return images;
}

function readTexture(image,maxWidth=512){
  const sheet=document.createElement('canvas');
  sheet.width=Math.min(maxWidth,image.width);sheet.height=Math.round(image.height*sheet.width/image.width);
  const ctx=sheet.getContext('2d');ctx.drawImage(image,0,0,sheet.width,sheet.height);
  return {rgba:new Uint32Array(ctx.getImageData(0,0,sheet.width,sheet.height).data.buffer),w:sheet.width,h:sheet.height};
}

// Inverse-map the source paper onto one bay of the existing curb. The cache contains
// only building materials. The window openings, furniture and door keep separate pivots.
function curveBay(bay,radius,roadRadius,metre,textures){
  const at=(bay.from+bay.to)/2,half=(bay.to-bay.from)/2;
  const ceiling=ceilingHeight*metre,roofTop=ceiling+(bay.exterior ? .76*metre : 25),top=roofTop+2;
  const x=Math.ceil((radius+top)*Math.sin((half+2)/roadRadius))+2;
  const y=Math.ceil(top)+1;
  const sheet=document.createElement('canvas');sheet.width=Math.ceil(2*x*paperScale);
  sheet.height=Math.ceil((y+radius*(1-Math.cos((half+2)/roadRadius))+5)*paperScale);
  const lid=document.createElement('canvas');lid.width=sheet.width;lid.height=sheet.height;
  const ctx=sheet.getContext('2d'),pixels=ctx.createImageData(sheet.width,sheet.height);
  const roofCtx=lid.getContext('2d'),roofPixels=roofCtx.createImageData(lid.width,lid.height);
  const wallInk=new Uint32Array(pixels.data.buffer),roofInk=new Uint32Array(roofPixels.data.buffer);
  const exterior=bay.exterior&&textures.exterior;
  for(let row=0;row<sheet.height;row++){
    const radial=radius+y-(row+.5)/paperScale;
    for(let col=0;col<sheet.width;col++){
      const lateral=(col+.5)/paperScale-x;
      const station=at+roadRadius*Math.atan2(lateral,radial);
      if(station<bay.from-.45||station>bay.to+.45)continue;
      const height=Math.hypot(lateral,radial)-radius;
      if(height< -2||height>roofTop)continue;
      const dst=row*sheet.width+col;
      if(exterior){
        const x=Math.floor((station-neighbourStart)/neighbourLength*exterior.w);
        if(x<0||x>=exterior.w)continue;
        const v=height>=ceiling ? .35*(roofTop-height)/(roofTop-ceiling) : .35+.65*(ceiling-height)/(ceiling+2);
        const y=Math.min(exterior.h-1,Math.floor(v*exterior.h));
        const ink=exterior.rgba[y*exterior.w+x];
        // Keep the roof and siding independently composited, with a subpixel underlap at the gutter.
        if(y<exterior.h*.35)roofInk[dst]=ink;
        if(y>=exterior.h*.35-2)wallInk[dst]=ink;
        continue;
      }
      let material=bay.paper,periodX=116,periodY=116,u=station-houseStart,v=-height;
      if(height>ceiling+4){
        material='shingles';periodX=98;periodY=49;v=ceiling+25-height;
      }else if(height>ceiling-3){
        material='edge';periodX=75;periodY=12;v=ceiling+5-height;
      }else if(height>ceiling-ceilingTrimDepth){
        material='end';periodX=84;periodY=15;v=ceiling-height;
      }else if(station<houseStart+6||station>houseEnd-6){
        material='end';periodX=15;periodY=96;
      }else if(height<4 || Math.abs(height-.66*metre)<1.7){
        material='skirting';periodX=140;periodY=6;
      }else if(height<metre*.66){
        material='wood';periodX=118;periodY=45;
      }else if(bay.id==='kitchen' && height<metre*1.88){
        material='tiles';periodX=59;periodY=59;
      }else if(Math.abs(height-2.58*metre)<1.8){
        material='edge';periodX=125;periodY=7;
      }
      const tex=textures[material],sx=((u/periodX%1+1)%1*tex.w)|0,sy=((v/periodY%1+1)%1*tex.h)|0;
      const ink=tex.rgba[sy*tex.w+sx];
      if(height>ceiling-ceilingTrimDepth)roofInk[dst]=ink;
      if(height<ceiling-ceilingTrimDepth+2)wallInk[dst]=ink;
    }
  }
  ctx.putImageData(pixels,0,0);roofCtx.putImageData(roofPixels,0,0);
  for(const item of furniture.filter(item=>!exterior&&item.parts[0].art==='view')){
    const part=item.parts[0],w=part.width*metre,h=part.height*metre;
    const a=(item.at-at)/roadRadius,r=radius+(item.lift+(part.y||0))*metre;
    ctx.save();ctx.scale(paperScale,paperScale);ctx.translate(x+r*Math.sin(a),y+radius-r*Math.cos(a));ctx.rotate(a);
    ctx.clearRect(-w/2,-h,w,h);ctx.restore();
  }
  return {wall:sheet,roof:lid,x,y};
}

export async function prepareStreetHome(assets,c,fx){
  const images=await loadArt(),textures={};
  const metre=assets['city.pose0'].displaySize[1]*fx.adultScale/1.70;
  const rearMetre=metre*fx.farCurbScale;
  const rear=roadRing(c,roadLanes.far),center=roadRing(c,roadLanes.center);
  const back=roadRing(c,-.5),front=roadRing(c,.5);
  for(const name of ['bedroom-paper','wallpaper','skirting','wood','end','tiles','shingles','edge'])
    textures[name]=readTexture(images[name]);
  textures.exterior=readTexture(images.exterior,images.exterior.width);
  const shells=new Map([...bays,...neighbourBays].map(b=>[b.id,curveBay(b,rear.radius,c.radius,rearMetre,textures)]));
  const forestView=assets['forest.vista'].image;
  const floorImage=images.boards;
  function walls(g,state){
    for(const o of state.objects){
      if(o.layer!=='homeWall'||Math.abs(o.at-state.distance)>2.55*c.radius)continue;
      const panel=shells.get(o.kind),p=roadPointAt(rear,o.at,state.distance,c.radius);
      g.save();g.translate(p.x,p.y);g.rotate(p.angle);
      const w=panel.wall.width/paperScale,h=panel.wall.height/paperScale;
      g.drawImage(panel.wall,-panel.x,-panel.y,w,h);g.drawImage(panel.roof,-panel.x,-panel.y,w,h);
      g.restore();
    }
  }
  function floor(g,state){
    if(!state.home||state.distance>houseEnd+1.8*c.radius)return;
    const step=12,period=120;
    const start=Math.max(houseStart,state.distance-1.68*c.radius),end=Math.min(houseEnd,state.distance+1.68*c.radius);
    for(let from=houseStart+Math.floor((start-houseStart)/step)*step;from<end;from+=step){
      const lo=Math.max(start,from),hi=Math.min(end,from+step);
      const a=(lo-state.distance)/c.radius,b=(hi-state.distance)/c.radius,mid=(a+b)/2;
      const p=ringPoint(back,a),q=ringPoint(back,b),far=ringPoint(back,mid),near=ringPoint(front,mid);
      const u=((from-houseStart)%period+lo-from)/period;
      const sw=(hi-lo)/period;
      g.save();g.transform(q.x-p.x,q.y-p.y,near.x-far.x,near.y-far.y,p.x,p.y);
      g.drawImage(floorImage,u*floorImage.width,0,sw*floorImage.width,floorImage.height,-.04,-.02,1.08,1.04);g.restore();
    }
  }
  function contents(g,state,forest){
    for(const o of state.objects){
      if(o.layer!=='homeFurniture'||Math.abs(o.at-state.distance)>2.4*c.radius)continue;
      const group=o.furnishing;
      const size=group.floor?metre:rearMetre,ring=group.floor?center:rear;
      const seat=group.support?curbDrop(ring.radius,group.support*size/2):0;
      const p=roadPointAt(ring,o.at,state.distance,c.radius,(group.lift||0)*size-seat);
      g.save();g.translate(p.x,p.y);g.rotate(p.angle);
      if(group.support){
        const width=group.support*size;
        g.save();g.globalAlpha*=.50;g.drawImage(images['contact-shadow'],-width*.57,-2,width*1.14,7);g.restore();
      }
      for(const part of group.parts){
        const pic=part.art==='view'?(forest?forestView:images.glazing):images[part.art];
        const w=part.width*size,h=(part.height??part.width*pic.height/pic.width)*size;
        const x=(part.x||0)*size-w/2,y=-(part.y||0)*size-h;
        g.save();
        if(part.drop){
          // Extend only the straight section of the original photographed paper cord.
          // Its ceiling rose and shade retain the proportions of the source cutout.
          const scale=w/pic.width,rose=17,shade=62;
          const drop=part.drop*size,shadeH=(pic.height-shade)*scale,cordH=drop-rose*scale-shadeH;
          g.drawImage(pic,0,0,pic.width,rose,x,0,w,rose*scale);
          g.drawImage(pic,0,rose,pic.width,shade-rose,x,rose*scale-.3,w,cordH+.6);
          g.drawImage(pic,0,shade,pic.width,pic.height-shade,x,drop-shadeH,w,shadeH);
        }else if(part.art==='view'){
          const sw=Math.min(pic.width,pic.height*w/h),sh=sw*h/w;
          const sx=Math.min(pic.width-sw,pic.width*.27);
          g.drawImage(pic,sx,(pic.height-sh)*.5,sw,sh,x,y,w,h);
        }else if(group.floor){
          g.drawImage(pic,x,-h*.47,w,h);
        }else g.drawImage(pic,x,y,w,h);
        g.restore();
      }
      g.restore();
    }
  }
  function entrance(g,state,foreground){
    if(Math.abs(state.distance-houseEnd)>2.4*c.radius)return;
    const {back,up,depth,tangent,hinge,leaf,thickness,actorSplit}=entranceGeometry(c,state.distance,metre);
    const head=2.31*metre,ceiling=ceilingHeight*rearMetre;
    const lo=foreground ? .5 : 0,hi=foreground ? 1 : .5;
    function along(p,v,length){return {x:p.x+v.x*length,y:p.y+v.y*length}}
    // The bitmap's horizontal axis follows the width of the road (or the swinging
    // door leaf). Its other axis can be vertical or tangent, for the threshold.
    function face(image,base,width,axis,height,left=lo,right=hi){
      if(right<=left)return;
      g.save();
      g.transform(width.x,width.y,-axis.x*height,-axis.y*height,base.x+axis.x*height,base.y+axis.y*height);
      g.drawImage(image,left*image.width,0,(right-left)*image.width,image.height,left,0,right-left,1);
      g.restore();
    }
    face(images.sidewall,along(back,up,head-1),depth,up,ceiling-head+5);
    const cheek=foreground ? .962 : 0;
    face(images.end,along(back,up,head-1),depth,up,ceiling-head+5,cheek,cheek+.038);
    const transom=along(along(back,depth,.16),up,head+.03*metre);
    face(images['gable-fanlight'],transom,{x:depth.x*.68,y:depth.y*.68},up,ceiling-head-.09*metre);
    face(images.shingles,along(back,up,ceiling+4),depth,up,21);
    face(images.edge,along(back,up,ceiling-4),depth,up,9);
    face(images.end,along(back,tangent,-4),depth,tangent,9);
    // Reveal and outer casing occupy distinct positions along the path.
    face(images['portal-frame'],along(back,tangent,-.065*metre),depth,up,head);
    const first=foreground?actorSplit:0,last=foreground?1:actorSplit;
    if(last>first){
      const latch=along(hinge,leaf,1);
      if(last===1)face(images.end,latch,thickness,up,frontDoorHeight*metre,0,1);
      face(images['unit-door'],hinge,leaf,up,frontDoorHeight*metre,first,last);
    }
    face(images['portal-frame'],back,depth,up,head);
  }
  return {walls,floor,contents,entrance};
}
