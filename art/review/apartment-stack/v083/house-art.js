import {connectingPoint,homeParts,liftAt,homeFloor,apartmentFloors,floorPitch,ease} from './house-layout.js';

const materials=new Set(['cladding','wallpaper','backsplash','shaft','board-edge','oak-floor','shaft-lining','landing-floor',
  'bedroom-paper','oak-boards','soffit']);
const mouldings=['coping','slab','cornice','plinth','wainscot','jamb'];
const sashes=['sash-curtain','sash-blind','sash-plant'];
export async function loadHouseArt(){
  const assets=new Set([...homeParts.map(p=>p.asset),...materials,...mouldings,...sashes,
    'mailboxes','notices','cabin','landing-doors','unit-door','glass-door','sign','portal-frame',
    'call-button','sconce','slippers','print','cream-mug','sash-frame','glazing','curtain','blind','curtained-window',
    'drawer-chest','cabin-interior','resident-idle','partition-trim','contact-shadow']);
  assets.delete('sliding-window');
  const images=new Map(await Promise.all([...assets].map(async key=>{
    const im=new Image();
    im.src='assets/intro/room/paper/'+key+(materials.has(key)?'.webp':'.png');
    await im.decode();return [key,im];
  })));
  // Cool the common landing using the same printed stock as the bedroom.
  const paper=images.get('wallpaper'),landingStock=document.createElement('canvas');
  landingStock.width=paper.width;landingStock.height=paper.height;
  const stock=landingStock.getContext('2d');stock.drawImage(paper,0,0);
  stock.globalCompositeOperation='multiply';stock.fillStyle='#b5c7c8';stock.fillRect(0,0,paper.width,paper.height);
  images.set('landing-paper',landingStock);
  function litStock(key,filter){
    const original=images.get(key),sheet=document.createElement('canvas');
    sheet.width=original.width;sheet.height=original.height;
    const ctx=sheet.getContext('2d');
    ctx.filter=filter;ctx.drawImage(original,0,0);return sheet;
  }
  images.set('oak-boards',litStock('oak-boards','saturate(.64) brightness(.93)'));
  images.set('end-wall',litStock('bedroom-paper','brightness(.8) saturate(.72)'));
  const sash=images.get('window-sash'),woodTrim=document.createElement('canvas');
  woodTrim.width=Math.round(sash.width*.65);woodTrim.height=Math.round(sash.height*.035);
  woodTrim.getContext('2d').drawImage(sash,sash.width*.17,sash.height*.936,
    woodTrim.width,woodTrim.height,0,0,woodTrim.width,woodTrim.height);
  images.set('oak-trim',woodTrim);
  // Translucent tracing paper between the original opaque stiles and push bar.
  const door=images.get('glass-door'),glass=document.createElement('canvas');
  glass.width=door.width;glass.height=door.height;
  const glazing=glass.getContext('2d');glazing.drawImage(door,0,0);
  glazing.globalCompositeOperation='destination-out';glazing.globalAlpha=.58;
  for(const [y,h] of [[.089,.402],[.575,.346]]){
    glazing.fillRect(glass.width*.159,glass.height*y,glass.width*.683,glass.height*h);
  }
  images.set('glass-door',glass);
  let pixelsPerUnit=1;
  const reduced=new WeakMap();
  // At the wide shot a sash occupies about 18 pixels. Filter the original
  // paper progressively so individual fibres do not flash as the lens moves.
  function sampled(image,scale){
    while(scale<.5&&image.width>=8&&image.height>=8){
      if(!reduced.has(image)){
        const sheet=document.createElement('canvas');
        sheet.width=Math.ceil(image.width/2);sheet.height=Math.ceil(image.height/2);
        const ctx=sheet.getContext('2d');ctx.imageSmoothingQuality='high';
        ctx.drawImage(image,0,0,sheet.width,sheet.height);reduced.set(image,sheet);
      }
      image=reduced.get(image);scale*=2;
    }
    return image;
  }
  function stamp(g,key,x,y,w,h){
    const im=images.get(key);
    g.drawImage(sampled(im,pixelsPerUnit*Math.max(w/im.width,h/im.height)),x,y,w,h);
  }
  // A panel is a run of narrow radial staves. Both edges of every stave
  // sample the same two concentric rims as its neighbours. Bake the image
  // warp once in its tangent frame so zoom and motion cannot move the joins.
  const panels=new Map();
  // Sample the same piece of stock on both sides of a radial panel joint.
  // The second dimension is its projected depth on the shelf or floor.
  function tiledStock(image,width,height,start,[tileW,tileH]){
    const stock=document.createElement('canvas');
    stock.width=Math.ceil(width);stock.height=Math.ceil(height);
    const ctx=stock.getContext('2d'),phase=((start%tileW)+tileW)%tileW;
    ctx.scale(stock.width/width,stock.height/height);
    for(let y=0;y<height;y+=tileH)for(let x=-phase,i=Math.floor(start/tileW);x<width;x+=tileW,i++){
      ctx.save();ctx.translate(x+(i%2?tileW:0),y);ctx.scale(i%2?-1:1,1);
      ctx.drawImage(image,0,0,tileW+.25,tileH+.25);ctx.restore();
    }
    return stock;
  }
  function paperBand(g,key,o,low,high,from=0,to=1,tile){
    const {base,width}=o;
    const cacheKey=[key,base,width,low,high,from,to,o.leftEdge,o.rightEdge,tile&&o.x,tile].join('/');
    let panel=panels.get(cacheKey);
    if(!panel){
      const image=images.get(key),span=width/base;
      const im=tile?tiledStock(image,width*(to-from),high-low,o.x+width*(from-.5),tile):image;
      function point(u,h){
        const a=(u-.5)*span;
        return {x:(base+h)*Math.sin(a),y:base-(base+h)*Math.cos(a)};
      }
      const grid=[],count=Math.ceil((to-from)*width/16),rows=Math.ceil((high-low)/8);
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(let j=0;j<=rows;j++){
        const row=[],h=high-(high-low)*j/rows;
        for(let i=0;i<=count;i++){
          const p=point(from+(to-from)*i/count,h);
          left=Math.min(left,p.x);right=Math.max(right,p.x);
          top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);
          row.push(p);
        }
        grid.push(row);
      }
      // Internal joins overlap under minification. Side cuts end exactly at
      // their interpolated rim and receive a separate strip of board stock.
      const bleed=o.floor===homeFloor&&o.asset!=='plaster'?1.4:9;
      left=Math.floor(left)-bleed-2;top=Math.floor(top)-bleed-2;
      const sheet=document.createElement('canvas');
      sheet.width=Math.ceil(right)-left+bleed+2;sheet.height=Math.ceil(bottom)-top+bleed+2;
      const ctx=sheet.getContext('2d');
      for(let j=0;j<rows;j++)for(let i=0;i<count;i++){
        const a=grid[j][i],b=grid[j][i+1],d=grid[j+1][i],e=grid[j+1][i+1];
        const dx=b.x-a.x,dy=b.y-a.y,across=Math.hypot(dx,dy);
        const padL=i===0?(o.leftEdge||from>0?0:bleed):.6;
        const padR=i===count-1?(o.rightEdge||to<1?0:bleed):.6;
        // Follow the outside edge with the outside vertices on the last stave.
        const downX=i===count-1?e.x-b.x:d.x-a.x,downY=i===count-1?e.y-b.y:d.y-a.y;
        ctx.setTransform(dx,dy,downX,downY,a.x-left,a.y-top);
        ctx.drawImage(im,i*im.width/count,j*im.height/rows,im.width/count,im.height/rows,
          -padL/across,0,1+(padL+padR)/across,1+(j+1===rows?0:.7/Math.hypot(downX,downY)));
      }
      panel={sheet,x:left,y:top};panels.set(cacheKey,panel);
    }
    const sheet=sampled(panel.sheet,g?pixelsPerUnit:1/32);
    if(g)g.drawImage(sheet,panel.x,panel.y,panel.sheet.width,panel.sheet.height);
  }
  function wall(g,o){
    if(o.floor===homeFloor&&o.asset!=='plaster'){
      const bedroom=o.asset==='wallpaper',kitchen=o.asset==='backsplash';
      paperBand(g,bedroom?'bedroom-paper':'wallpaper',o,32,232,0,1,[202,202]);
      if(kitchen){
        paperBand(g,'backsplash',o,79,153,0,1,[141,141]);
        paperBand(g,'oak-trim',o,151,154);
      }else if(!bedroom){
        paperBand(g,'landing-paper',o,32,86,0,1,[175,175]);
        paperBand(g,'oak-trim',o,83,88);
      }
      paperBand(g,'oak-trim',o,32,41);
      return;
    }
    const key=o.asset==='backsplash'?'backsplash':
      o.asset==='plaster'?'landing-paper':'wallpaper';
    paperBand(g,key,o,0,floorPitch);
    if(o.asset!=='facade')paperBand(g,'wainscot',o,24,63);
    if(o.leftEdge)paperBand(g,'board-edge',o,0,floorPitch,0,16/o.width);
    if(o.rightEdge)paperBand(g,'board-edge',o,0,floorPitch,1-16/o.width,1);
  }
  function slab(g,o){
    if(o.floor===homeFloor&&o.asset!=='plaster'){
      paperBand(g,'board-edge',o,-4,6);
      const entryTile=o.floorStock==='landing-floor';
      paperBand(g,entryTile?'landing-floor':'oak-boards',o,4,34,0,1,entryTile?[90,43]:[250,67]);
      paperBand(g,'soffit',o,221,253,0,1,[275,32]);
      return;
    }
    paperBand(g,o.floor===1?'plinth':'slab',o,-3,24);
    paperBand(g,o.floorStock,o,4,23);
    paperBand(g,'cornice',o,230,253);
  }
  const exteriors=new WeakMap();
  function facadeStrip(strip,index){
    const sheet=document.createElement('canvas');
    sheet.width=Math.ceil(strip.width);sheet.height=apartmentFloors*floorPitch;
    const ctx=sheet.getContext('2d'),w=sheet.width;
    const gap=5,windowWidth=(w-2*12-2*gap)/3;
    for(let floor=1;floor<=apartmentFloors;floor++){
      const y=sheet.height-floor*floorPitch;
      ctx.filter='brightness(1.27) saturate(.92) sepia(.12)';
      ctx.drawImage(images.get('cladding'),0,y,w,floorPitch);
      ctx.filter='contrast(1.15) saturate(1.12)';
      for(let column=0;column<3;column++){
        const seed=floor*7+index*5+column*3;
        const key=seed%13===0?'sash-plant':seed%3===0?'sash-blind':'sash-curtain';
        ctx.drawImage(images.get(key),12+column*(windowWidth+gap),y+43,windowWidth,145);
      }
      ctx.filter='none';
      ctx.globalAlpha=.73;ctx.drawImage(images.get('slab'),0,y+floorPitch-7,w,7);ctx.globalAlpha=1;
    }
    ctx.drawImage(images.get('board-edge'),0,0,5,sheet.height);
    ctx.filter='brightness(.74) saturate(.7)';
    ctx.drawImage(images.get('board-edge'),w-11,0,11,sheet.height);
    ctx.filter='none';

    return sheet;
  }
  // Map paper across the two facing long edges. The endpoints are linear in
  // height; each cross-section interpolates from the left strip to the right.
  function connectingWall(left,right){
    const angle=(left.angle+right.angle)/2,cos=Math.cos(angle),sin=Math.sin(angle);
    const height=(apartmentFloors-.32)*floorPitch;
    function corner(u,h){
      const p=connectingPoint(left,right,u,h);
      return {x:p.x*cos+p.y*sin,y:-p.x*sin+p.y*cos};
    }
    const corners=[corner(0,-left.foundation),corner(1,-right.foundation),corner(1,height),corner(0,height)];
    const x=Math.floor(Math.min(...corners.map(p=>p.x)))-2,y=Math.floor(Math.min(...corners.map(p=>p.y)))-2;
    const density=.5,sheet=document.createElement('canvas');
    sheet.width=Math.ceil((Math.max(...corners.map(p=>p.x))-x+2)*density);
    sheet.height=Math.ceil((Math.max(...corners.map(p=>p.y))-y+2)*density);
    const ctx=sheet.getContext('2d'),paper=images.get('cladding');
    ctx.setTransform(density,0,0,density,-x*density,-y*density);
    ctx.beginPath();ctx.moveTo(corners[0].x,corners[0].y);
    for(const p of corners.slice(1))ctx.lineTo(p.x,p.y);
    ctx.closePath();ctx.clip();
    ctx.filter='brightness(.88) saturate(.86)';
    // Lay the same unprinted stock across the interpolated surface at a
    // fixed grain size. Mirrored repeats share identical boundary texels.
    const tile=192,sw=paper.width*.29,sh=Math.min(sw,paper.height*.65);
    for(let j=0;j<sheet.height/(density*tile);j++)for(let i=0;i<sheet.width/(density*tile);i++){
      ctx.save();ctx.translate(x+tile*(i+i%2),y+tile*(j+j%2));ctx.scale(i%2?-1:1,j%2?-1:1);
      ctx.drawImage(paper,.055*paper.width,.16*paper.height,sw,sh,0,0,tile+1,tile+1);
      ctx.restore();
    }
    return {sheet,x,y,angle,density};
  }
  function drawExterior(g,layer,v){
    const {building}=v,{ring,strips}=building,art=exteriors.get(building);
    g.save();g.translate(ring.x,ring.y);g.rotate(v.angle);
    if(layer==='apartmentBacking'){
      for(const p of art.walls){
        g.save();g.rotate(p.angle);
        g.drawImage(sampled(p.sheet,pixelsPerUnit/p.density),p.x,p.y,p.sheet.width/p.density,p.sheet.height/p.density);
        g.restore();
      }
    }else{
      strips.forEach((p,i)=>{
        const sheet=art.strips[i];
        g.save();g.translate(p.x,p.y);g.rotate(p.angle);
        stamp(g,'cladding',-p.width/2,-2,p.width,p.foundation+2);
        stamp(g,'board-edge',-p.width/2,-2,5,p.foundation+2);
        stamp(g,'board-edge',p.width/2-7,-2,7,p.foundation+2);
        stamp(g,'plinth',-p.width/2,p.foundation-12,p.width,12);
        g.drawImage(sampled(sheet,pixelsPerUnit),-p.width/2,-sheet.height,p.width,sheet.height);
        stamp(g,'coping',-p.width/2-4,-sheet.height-9,p.width+8,20);
        g.restore();
      });
    }
    g.restore();
  }
  function label(g,text,x,y,size){
    g.font='bold '+size+'px sans-serif';g.fillStyle='#f0e5c9';g.textAlign='center';g.fillText(text,x,y);
  }
  function plaque(g,text,x,y,w,h,size){
    stamp(g,'sign',x-w/2,y-h/2,w,h);label(g,text,x,y+size*.35,size);
  }
  function upright(g,x,y,w,h){
    g.save();g.translate(x,y+h);g.rotate(-Math.PI/2);
    stamp(g,'jamb',0,0,h,w);g.restore();
  }
  function roomEnd(g){
    const span=24,slices=12,sheet=images.get('end-wall');
    for(let j=0;j<slices;j++){
      const u=j/slices,top=-248+27*u,bottom=-1-33*u;
      g.drawImage(sheet,sheet.width*(1-u-1/slices),0,sheet.width/slices,sheet.height,
        span*u,top,span/slices+.45,bottom-top);
    }
    stamp(g,'board-edge',0,-252,5,254);
  }
  // Project the painted portal onto the front lip and back wall once. The
  // left stile goes in front of the actor; the head and back stile go behind.
  const portalSheet=document.createElement('canvas');
  portalSheet.width=144;portalSheet.height=3*256;
  const portalCtx=portalSheet.getContext('2d'),trim=images.get('partition-trim');
  for(let x=0;x<portalSheet.width;x++){
    const u=(x+.5)/portalSheet.width;
    const top=-286+63*u,height=289-77*u;
    portalCtx.drawImage(trim,u*(trim.width-1),0,1,trim.height,x,3*(252+top),1,3*height);
  }
  function passage(g,front,width){
    const split=43,start=front?0:split,end=front?split:portalSheet.width;
    const scale=width/portalSheet.width;
    g.drawImage(portalSheet,start,0,end-start,portalSheet.height,
      5-width+start*scale,-252,(end-start)*scale,256);
  }
  function portal(g,x,distance,glass,front){
    g.save();g.translate(x,0);
    const span=43,depth=23,open=ease((distance-x+118)/92)*(1-ease((distance-x-58)/92));
    // Both reveals use the existing oblique jamb projection.
    const lip=(y,h)=>{
      g.save();g.transform(1,depth/span,0,1,0,y);
      stamp(g,'jamb',0,0,span+3,h);g.restore();
    };
    if(!front){
      lip(-247,36);lip(-depth,7);
      stamp(g,'board-edge',-6,-247,8,224);
      const dx=span*(1-open)-71*open,dy=depth*(1-open);
      g.save();g.transform(dx/90,dy/90,0,1,0,-depth);
      stamp(g,glass?'glass-door':'unit-door',0,-188,90,188);g.restore();
      upright(g,0,-248,5,225);
    }else{
      stamp(g,'board-edge',span-7,-225,9,222);
      upright(g,span-5,-224,glass?9:8,225);lip(-248,24);
      if(glass)plaque(g,'EXIT',23,-219,34,13,8);
      else plaque(g,'901',span+18,-146,38,19,12);
    }
    g.restore();
  }
  function landing(g,n,s,front){
    const t=s.home.rideElapsed||0,riding=s.home.step==='lift',upper=n===homeFloor;
    const opening=riding?(upper?1-ease((t-.7)/.5):ease((t-5.05)/.5)):
      upper?(t?0:ease((s.home.walk-liftAt+128)/85)):(t?1-ease((s.home.walk-liftAt-28)/70):0);
    g.save();g.translate(16,-13);
    if(!front){
      stamp(g,'cabin',-59,-187,118,187);stamp(g,'portal-frame',-67,-195,134,195);
      plaque(g,String(n).padStart(2,'0'),0,-210,52,18,13);plaque(g,n+'F',-91,-124,36,19,12);
      stamp(g,'call-button',69,-94,10,21);
    }else{
      const w=59*(1-opening);
      if(w>0){
        const door=images.get('landing-doors'),half=door.width/2,portion=half*(1-opening);
        g.drawImage(door,half-portion,0,portion,door.height,-59,-187,w,187);
        g.drawImage(door,half,0,portion,door.height,59-w,-187,w,187);
      }
    }
    g.restore();
  }
  const bedroomPrints=new WeakMap();
  const floorContacts=new Set(['bed','bedside-drawers','basin','washing-machine','entry-seat']);
  function furnishings(g,o,s){
    if(o.kind==='mail'){stamp(g,'mailboxes',-59,-135,118,61);return}
    if(o.kind==='notice'){stamp(g,'notices',-35,-151,70,62);return}
    g.translate(o.offsetX||0,-o.lift);
    if(o.flip)g.scale(-1,1);
    const w=o.width,h=o.height;
    if(floorContacts.has(o.id)){
      g.save();g.globalAlpha*=.42;
      stamp(g,'contact-shadow',-w*.53,-4,w*1.07,9);g.restore();
    }
    if(o.asset==='sliding-window'){
      if(o.id==='hall-window'){stamp(g,'curtained-window',-w/2,-h,w,h);return}
      stamp(g,'glazing',-w*.46,-h*.94,w*.92,h*.87);
      stamp(g,'blind',-w*.44,-h*.93,w*.4,h*.32);
      stamp(g,'sash-frame',-w/2,-h,w,h);
      if(o.id==='landing-window')stamp(g,'print',w*.68,-h*.72,36,26);
    }else{
      let key=o.asset;
      if(o.id==='bedside-drawers'){
        // Choose finishes once per apartment without advancing the world's RNG.
        if(!bedroomPrints.has(s.home))bedroomPrints.set(s.home,(s.route.seed>>>12)&1);
        if(bedroomPrints.get(s.home))key='drawer-chest';
      }
      stamp(g,key,-w/2,-h,w,h);
    }
  }
  function rideInterior(g,v,amount){
    g.save();g.globalAlpha*=amount;
    g.translate(v.playerX,v.playerY);g.rotate(v.angle);
    // A section through the enclosed shaft. Its unmarked paper sides stay
    // quiet; the car and its fittings share the passenger's reference frame.
    stamp(g,'shaft-lining',-565,-398,1130,675);
    for(const x of [-165,165]){
      stamp(g,'shaft',x-11,-397,22,675);
      const travel=(v.floor-1)*floorPitch;
      for(let i=-2;i<=2;i++){
        stamp(g,'jamb',x-14,i*floorPitch+travel%floorPitch,28,5);
      }
    }
    stamp(g,'cabin-interior',-135,-220,290,232);
    plaque(g,String(Math.round(v.floor)).padStart(2,'0'),62,-169,35,15,11);
    g.restore();
  }
  function drawPassenger(g,height){
    const im=images.get('resident-idle'),w=height*im.width/im.height;
    g.drawImage(sampled(im,height*g.canvas.width/(960*im.height)),-w/2,-height,w,height);
  }
  function drawLayer(g,layer,s,v,c){
    const {building}=v;
    const ring=building.ring;
    pixelsPerUnit=v.zoom*g.canvas.width/960;
    if(layer==='apartmentBacking'||layer==='apartmentStrips'){
      if(!exteriors.has(building))prepare(building);
      drawExterior(g,layer,v);return;
    }
    const riding=s.home.step==='lift',t=s.home.rideElapsed||0;
    const interior=riding?ease((t-1.2)/.38)*(1-ease((t-4.65)/.38)):0;
    const front=layer==='apartmentFront';
    g.save();
    const inverse=g.getTransform().inverse();
    const corners=[[0,0],[g.canvas.width,0],[0,g.canvas.height],[g.canvas.width,g.canvas.height]]
      .map(([x,y])=>inverse.transformPoint({x,y}));
    const left=Math.min(...corners.map(p=>p.x)),right=Math.max(...corners.map(p=>p.x));
    const top=Math.min(...corners.map(p=>p.y)),bottom=Math.max(...corners.map(p=>p.y));
    for(const o of building.layers[layer]){
      const angle=v.angle+o.angle;
      if((s.home.step==='unfold'||s.home.step==='done')&&Math.abs(angle-ring.phase)>2.4+(o.width||150)/(2*o.base))continue;
      const sin=Math.sin(angle),cos=Math.cos(angle);
      const x=ring.x+o.base*sin,y=ring.y-o.base*cos;
      const midX=x+sin*floorPitch/2,midY=y-cos*floorPitch/2;
      const reach=Math.hypot(Math.abs(o.offsetX||0)+(o.width||150)/2*(1+floorPitch/o.base)+22,floorPitch/2+35);
      if(midX+reach<left||midX-reach>right||midY+reach<top||midY-reach>bottom)continue;
      g.save();g.translate(x,y);g.rotate(angle);
      if(o.kind==='wall')wall(g,o);
      else if(o.kind==='floor')slab(g,o);
      else if(o.kind==='room-end')roomEnd(g);
      else if(o.kind==='passage-back'||o.kind==='passage-front')passage(g,front,o.width);
      else if(o.kind==='door'||o.kind==='jamb'){
        if(front)g.globalAlpha*=1-interior;
        const walk=o.floor===1&&['unfold','done'].includes(s.home.step)?s.distance:s.home.walk;
        portal(g,0,walk-o.x,o.floor===1,front);
      }else if(o.kind==='landing'||o.kind==='lift-face'){
        if(!front)landing(g,o.floor,s,false);
        if(front===riding){
          if(front)g.globalAlpha*=1-interior;
          landing(g,o.floor,s,true);
        }
      }else furnishings(g,o,s);
      g.restore();
    }
    if(interior&&layer==='apartmentLift')rideInterior(g,v,interior);
    g.restore();
  }
  function prepare(building){
    if(!exteriors.has(building)){
      const strips=building.strips.map(facadeStrip);
      const walls=building.strips.slice(1).map((strip,i)=>connectingWall(building.strips[i],strip));
      exteriors.set(building,{strips,walls});
    }
    for(const o of building.layers.apartmentWalls)wall(null,o);
    for(const o of building.layers.apartmentSlabs)slab(null,o);
  }
  return {prepare,drawLayer,drawPassenger};
}
