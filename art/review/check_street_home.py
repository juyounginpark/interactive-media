"""Check the indoor lessons, room geometry, and both interactive input paths."""
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8765/"
PROBE = """
window.streetState=()=>({step:state.home?.step,distance:state.distance,score:state.score,exit:state.home?.exitAt});
window.checkStreetRoute=async()=>{
  const layout=await import('./street-home.js');
  const results=[],ring=roadRing(c,roadLanes.far);
  const metre=m.assets['city.pose0'].displaySize[1]*fx.adultScale/1.70;
  const rearMetre=metre*fx.farCurbScale;
  const start=makeWorld(c,42,undefined,true);
  const margin=256, width=960, height=540;
  const sheet=document.createElement('canvas');
  sheet.width=width+2*margin;
  sheet.height=height+2*margin;
  const view=sheet.getContext('2d',{willReadFrequently:true});
  view.translate(margin,margin);
  const hasInk=()=>view.getImageData(0,0,sheet.width,sheet.height).data.some(
    (value,index)=>index%4===3&&value>100);
  for(const id of ['cottage-door','cottage-living-window','cottage-front-window']){
    view.clearRect(-margin,-margin,sheet.width,sheet.height);
    homeArt.contents(view,{...start,objects:start.objects.filter(o=>o.kind===id)},false);
    if(!hasInk())throw Error('Missing from opening view: '+id);
    view.clearRect(0,0,width,height);
    if(hasInk())throw Error('Cropped by opening frame: '+id);
  }
  for(const rate of [30,60,120])for(const seed of [42,6741,9147]){
    const s=makeWorld(c,seed,undefined,true),h=s.home,sounds=[];
    const hasReachedDoor=()=>s.distance>=h.exitAt;
    s.onSound=cue=>sounds.push(cue);
    const rooms=s.objects.filter(o=>o.layer==='homeWall');
    const props=s.objects.filter(o=>o.layer==='homeFurniture');
    const sections=[...layout.bays,...layout.neighbourBays],fittings=[...layout.neighbourFittings,...layout.furniture];
    if(rooms.length!==sections.length||props.length!==fittings.length||h.exitAt<=layout.forestMark)
      throw Error('Incomplete indoor route');
    for(const bay of sections){
      if(!rooms.some(o=>o.kind===bay.id&&o.at===(bay.from+bay.to)/2))throw Error('Missing curved wall '+bay.id);
    }
    const widthRatio=layout.neighbourLength/(layout.houseEnd-layout.houseStart);
    const outerDoor=layout.neighbourFittings.find(g=>g.id==='cottage-door').parts.find(p=>p.art==='green-door');
    if(widthRatio<.9||widthRatio>1.05||layout.neighbourEnd>=layout.houseStart||outerDoor.height!==layout.frontDoorHeight)
      throw Error('Neighbour/door scale mismatch');
    for(const group of layout.furniture){
      for(const part of group.parts){
        if(part.drop && (group.lift>layout.ceilingHeight || group.lift-part.drop<2.2))throw Error('Pendant clearance');
      }
    }
    const door=layout.entranceGeometry(c,h.exitAt,metre);
    const runner=roadPointAt(roadRing(c,roadLanes.center),layout.doorAt,h.exitAt,c.radius);
    if(Math.abs((door.front.x+door.back.x)/2-runner.x)>1e-5||
       Math.abs((door.front.y+door.back.y)/2-runner.y)>1e-5||Math.abs(runner.x-c.cx)>1e-5)
      throw Error('Threshold does not span the running lane');
    for(const side of [-.5,.5]){
      const curb=roadPointAt(roadRing(c,side),layout.doorAt,h.exitAt,c.radius),post=side<0?door.back:door.front;
      if(Math.hypot(curb.x-post.x,curb.y-post.y)>1e-5)throw Error('Floating doorpost');
    }
    const closed=layout.entranceGeometry(c,h.exitAt-80,metre);
    if(closed.actorSplit!==.5||door.actorSplit!==1||Math.abs(closed.leaf.x-.79*closed.depth.x)>1e-5)
      throw Error('Door leaf does not rotate away from the runner');
    if(s.objects.some(o=>(o.layer==='people'||o.collisionType==='pickup')&&o.at<h.exitAt))throw Error('Street encounter inside');
    const phases=[h.step];
    let maxHeight=0,headroom,partial=0,retried=false;
    for(let i=0;i<rate*35&&s.distance<h.exitAt+230;i++){
      if(h.step==='jump')jump(s);
      if(h.step==='forest'&&partial===0&&s.themeBlend>.12)partial=1;
      if(partial===1&&s.themeBlend<.001){partial=2;retried=true}
      const prev=s.distance;
      advance(s,1/rate,h.step==='forest'&&partial!==1,c);
      if(s.distance<prev||s.distance-prev>c.speed*1.5/rate+.01)throw Error('Road discontinuity');
      if(!hasReachedDoor()&&(s.score||h.unfoldAt!==undefined||h.step==='done'))throw Error('Early exit');
      if(['jump','landing','forest','return','exit'].includes(h.step)&&h.unfoldAt!==undefined)throw Error('Outdoor lesson');
      if(s.height>maxHeight){
        maxHeight=s.height;
        const headY=c.cy-c.radius-s.height-m.assets['city.pose4'].displaySize[1]*fx.adultScale;
        for(let at=layout.jumpMark-45;at<layout.jumpMark;at+=.25){
          const roof=roadPointAt(ring,at,s.distance,c.radius,layout.ceilingHeight*rearMetre-layout.ceilingTrimDepth);
          if(Math.abs(roof.x-c.cx)<.4){headroom=headY-roof.y;break}
        }
      }
      if(phases.at(-1)!==h.step)phases.push(h.step);
    }
    if(phases.join()!=='start,jump,landing,window,forest,return,exit,done'||
       sounds.filter(x=>x==='door').length!==1||sounds.filter(x=>x==='canopy').length!==1||
       maxHeight>=c.maxJumpHeight||!(headroom>=-.1&&headroom<1)||!retried||!s.score)
      throw Error(JSON.stringify({rate,seed,phases,sounds,maxHeight,headroom,retried,score:s.score}));
    results.push({rate,seed,headroom:Math.round(headroom),score:s.score});
    jump(s);
    let outsidePeak=0;
    while(!s.grounded){
      advance(s,1/rate,false,c);
      outsidePeak=Math.max(outsidePeak,s.height);
    }
    if(Math.abs(outsidePeak-c.maxJumpHeight)>.12)throw Error('Outdoor jump capped');
  }
  const tap=makeWorld(c,42,undefined,true);
  jump(tap);releaseJump(tap);
  let tapPeak=0;
  while(!tap.grounded){
    advance(tap,1/120,false,c);
    tapPeak=Math.max(tapPeak,tap.height);
  }
  if(Math.abs(tapPeak-c.minJumpHeight)>.1)throw Error('Short indoor tap');
  const direct=makeWorld(c,42,'wall');
  if(direct.home||direct.objects.some(o=>o.layer==='homeWall'||o.layer==='homeFurniture'))throw Error('House outside opening');
  return results;
};
"""


def instrument(route):
    response = route.fetch()
    route.fulfill(response=response, body=response.text() + PROBE)


def inputs(browser, touch):
    page = browser.new_page(viewport={"width": 390 if touch else 960, "height": 844 if touch else 540},
                            is_mobile=touch, has_touch=touch)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/game.js*", instrument)
    page.goto(URL)
    page.wait_for_function("typeof streetState==='function'")
    if not touch:
        print(page.evaluate("checkStreetRoute()"), flush=True)
    start = page.locator("#wake button")
    (start.tap if touch else start.click)()
    page.wait_for_function("streetState().step==='jump'")
    if touch:
        page.locator('[data-key="KeyZ"]').tap()
    else:
        page.keyboard.press("z")
    page.wait_for_function("streetState().step==='forest'")
    if touch:
        cdp = page.context.new_cdp_session(page)
        box = page.locator('[data-key="Space"]').bounding_box()
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [
            {'x': box['x'] + box['width']/2, 'y': box['y'] + box['height']/2}]})
    else:
        page.keyboard.down("Space")
    page.wait_for_function("streetState().step==='return'")
    if touch:
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        page.keyboard.up("Space")
    page.wait_for_function("streetState().step==='done' && streetState().score>0")
    assert not errors, errors
    print("touch" if touch else "keyboard", page.evaluate("streetState()"), flush=True)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        inputs(browser, False)
        inputs(browser, True)
