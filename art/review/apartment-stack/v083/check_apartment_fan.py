"""Check the radial apartment against the live scene served by serve_game.py."""
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.goto("http://127.0.0.1:8765/house-layout.js")
    result = page.evaluate("""async () => {
      const {config:c,makeWorld,advance,jump}=await import('/world.js');
      const {apartmentView}=await import('/apartment-lift.js');
      const {loadHouseArt}=await import('/house-art.js');
      const {stripPoint,connectingPoint,apartmentFloors,apartmentRoadAt,floorPitch,homeFloor,houseStart,houseEnd,liftAt,lobbyExit}=await import('/house-layout.js');
      function check(ok,message){if(!ok)throw Error(message)}
      function close(a,b){return Math.abs(a-b)<1e-7}
      const state=makeWorld(c,42,undefined,true),building=state.apartment,ring=building.ring;
      const strips=building.strips,height=floorPitch*apartmentFloors;
      check(strips.length===3,'facade strip count');
      check(close(strips[1].angle,(strips[0].angle+strips[2].angle)/2),'angle interpolation');
      for(const [i,strip] of strips.entries()){
        check(close(strip.width,strips[0].width)&&close(Math.hypot(strip.x,strip.y),ring.radius),'road footprint');
        if(i)check(strip.angle>strips[i-1].angle,'fan order');
        for(const h of [0,height/2,height]){
          const a=stripPoint(strip,-strip.width/2,h),b=stripPoint(strip,strip.width/2,h);
          check(close(b.x-a.x,strip.width*strip.cos)&&close(b.y-a.y,strip.width*strip.sin),'tapered strip');
          check(close(Math.hypot(a.x-stripPoint(strip,-strip.width/2,0).x,
            a.y-stripPoint(strip,-strip.width/2,0).y),h),'strip length');
        }
      }
      const last=strips.at(-1),seat=stripPoint(last,last.width/2,-last.foundation);
      const exitAngle=(lobbyExit-liftAt)/ring.radius;
      check(close(seat.x,ring.radius*Math.sin(exitAngle))&&close(seat.y,-ring.radius*Math.cos(exitAngle)),'plinth past exit');
      for(let n=1;n<=apartmentFloors;n++){
        const base=ring.radius+(n-1)*floorPitch;
        check(close((apartmentRoadAt(liftAt+1,building,n)-building.shaftAt)*base/c.radius,1),'walking scale');
        check(close(apartmentRoadAt(liftAt,building,n),building.shaftAt),'shaft column');
      }
      check(close(apartmentRoadAt(lobbyExit,building,1),lobbyExit),'exit');
      for(const hz of [30,60,120]){
        const s=makeWorld(c,42,undefined,true),stops=[];
        for(let i=0;i<hz*55;i++){
          if(s.home.step==='jump')jump(s);
          advance(s,1/hz,s.home.step==='forest',c);
          const v=apartmentView(s,c);
          if(s.home.step==='lift'){
            const floor=Math.round(v.floor);
            if(stops.at(-1)!==floor)stops.push(floor);
            const x=v.dx+v.zoom*v.playerX,y=v.dy+v.zoom*v.playerY;
            check(close(v.zoom,1)&&close(x,c.cx)&&close(y,c.cy-c.radius),'passenger scale or framing drift');
            check(close(s.distance,building.shaftAt),'shaft drift');
          }else if(s.home.step==='lobby'||v.floor===homeFloor){
            check(close(Math.hypot(v.playerX-ring.x,v.playerY-ring.y),ring.radius+(v.floor-1)*floorPitch),'foot radius');
            check(close(v.zoom,1),'indoor lens');
          }
          if(s.home.step==='done')break;
        }
        check(s.home.step==='done'&&stops.join()==='9,8,7,6,5,4,3,2,1','route at '+hz+' Hz');
      }
      const art=await loadHouseArt(),sheet=document.createElement('canvas');
      const ctx=sheet.getContext('2d',{willReadFrequently:true});
      state.home.step='lift';state.distance=building.shaftAt;state.home.rideElapsed=4.45;
      const v=apartmentView(state,c);
      const corners=strips.flatMap(strip=>[-strip.width/2-4,strip.width/2+4].flatMap(x=>[0,height+9].map(h=>{
        const p=stripPoint(strip,x,h);
        return [ring.x+p.x*Math.cos(v.angle)-p.y*Math.sin(v.angle),ring.y+p.x*Math.sin(v.angle)+p.y*Math.cos(v.angle)];
      })));
      const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      v.zoom=Math.min(920/(right-left),492/(bottom-top));
      v.dx=480-v.zoom*(left+right)/2;v.dy=270-v.zoom*(top+bottom)/2;
      let samples=0;
      for(const width of [480,960]){
        sheet.width=width;sheet.height=width*9/16;
        const scale=width/960;
        function raster(layer){
          ctx.resetTransform();ctx.clearRect(0,0,sheet.width,sheet.height);
          ctx.setTransform(scale*v.zoom,0,0,scale*v.zoom,scale*v.dx,scale*v.dy);
          art.drawLayer(ctx,layer,state,v,c);
          const rgba=ctx.getImageData(0,0,sheet.width,sheet.height).data;
          return p=>{
            const x=Math.floor(scale*(v.dx+v.zoom*(ring.x+p.x*Math.cos(v.angle)-p.y*Math.sin(v.angle))));
            const y=Math.floor(scale*(v.dy+v.zoom*(ring.y+p.x*Math.sin(v.angle)+p.y*Math.cos(v.angle))));
            check(x>=0&&x<sheet.width&&y>=0&&y<sheet.height,'exterior out of frame');
            samples++;return rgba[4*(sheet.width*y+x)+3];
          };
        }
        const facade=raster('apartmentStrips'),back=raster('apartmentBacking');
        for(const floor of [3.5,6.5,9.5,12.5]){
          const h=floor*floorPitch;
          for(const strip of strips){
            for(const u of [-.35,0,.35])check(facade(stripPoint(strip,strip.width*u,h))>245,'hole in window strip');
          }
          for(let i=1;i<3;i++){
            const p=connectingPoint(strips[i-1],strips[i],.5,h);
            check(back(p)>245&&facade(p)<10,'bridge must be filled only by backing');
          }
        }
        for(let i=1;i<3;i++){
          const p=connectingPoint(strips[i-1],strips[i],.5,height-5);
          check(back(p)<10&&facade(p)<10,'each roof must end separately');
        }
      }
      return {samples,stripWidth:strips[0].width,floors:apartmentFloors};
    }""")
    print(result)
