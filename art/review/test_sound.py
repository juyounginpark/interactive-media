"""Exercise the shipped audio graph in Chrome while serve_game.py is running."""
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 800, "height": 450})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    # Label PCM buffers in the test only. Observe real starts, gains and destination signal.
    page.add_init_script("""(() => {
      window.logAudio=[];window.stems={};window.decoded={};
      const dataIds=new WeakMap(),ids=new WeakMap();
      const arrayBuffer=Response.prototype.arrayBuffer;
      Response.prototype.arrayBuffer=async function(){const data=await arrayBuffer.call(this);
        if(this.url.endsWith('.ogg'))dataIds.set(data,this.url.split('/').pop().slice(0,-4));return data};
      const decode=AudioContext.prototype.decodeAudioData;
      AudioContext.prototype.decodeAudioData=async function(data){const id=dataIds.get(data);
        const buf=await decode.call(this,data);ids.set(buf,id);decoded[id]=buf.duration;return buf};
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(...args){
        if(this instanceof AudioBufferSourceNode)this.testGain=args[0];
        if(args[0] instanceof AudioDestinationNode){window.meter=this.context.createAnalyser();
          connect.call(this,meter);window.ac=this.context}
        return connect.apply(this,args)};
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){const id=ids.get(this.buffer);
        logAudio.push(id);if(this.loop)stems[id]={gain:this.testGain.gain,start:args};
        return start.apply(this,args)};
      window.signal=()=>{const x=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(x);
        return Math.sqrt(x.reduce((sum,v)=>sum+v*v,0)/x.length)};
    })()""")

    def expose_game(route):
        response = route.fetch()
        route.fulfill(response=response, body=response.text() +
                      "\nwindow.testGame={get state(){return state},setGesture,advance,keys};")

    page.route("**/game.js", expose_game)
    page.goto("http://127.0.0.1:8765/?crossing=cabinet-wall")
    page.wait_for_function("!!window.testGame", timeout=90000)
    page.locator("canvas").click()
    page.wait_for_function("Object.keys(stems).length===7 && Object.keys(decoded).length===25 && signal()>.001")
    page.wait_for_function("logAudio.includes('clock-tick')")
    page.wait_for_function("stems.rain.gain.value>.65")
    assert page.evaluate("stems['city-score'].start[0]===stems['forest-score'].start[0]")
    assert page.evaluate("stems['city-score'].start[1]===stems['forest-score'].start[1]")
    assert page.evaluate("Math.abs(decoded['city-score']-96)<.01 && Math.abs(decoded['wall-pulse']-71)<.01 && Math.abs(decoded['forest-score']-69.19)<.01")
    page.keyboard.down("Space")
    page.wait_for_function("stems['forest-air'].gain.value>.99 && stems.rain.gain.value<.01 && signal()>.001")
    page.keyboard.down("z")
    page.keyboard.up("z")
    page.wait_for_function("logAudio.includes('forest-land')")
    page.keyboard.up("Space")
    page.wait_for_function("stems.rain.gain.value>.65")
    page.evaluate("testGame.setGesture(true,true)")
    page.wait_for_function("stems['forest-score'].gain.value>.99")
    page.evaluate("testGame.setGesture(false,false)")
    page.wait_for_function("stems['city-score'].gain.value>.99")
    assert page.evaluate("logAudio.includes('forest-entry') && logAudio.includes('city-entry')")
    assert page.evaluate("logAudio.filter(id=>id==='rain').length===1")
    assert page.evaluate("""async() => {
      const {makeWorld,advance}=await import('./world.js');
      const s=makeWorld(undefined,17);
      s.objects=s.objects.filter(o=>o.collisionType!=='pickup');
      for(const value of [10,50,100,500])s.objects.push({at:0,radialOffset:33,value,collisionType:'pickup'});
      s.onSound=testGame.state.onSound;
      const start=logAudio.length;
      advance(s,.01,true);
      if(s.score)return false;
      for(let i=0;i<12;i++)advance(s,.01,false);
      return s.score===660 && [10,50,100,500].every(value=>
        logAudio.slice(start).filter(id=>id==='won-'+value).length===1);
    }""")
    page.evaluate("""() => {
      const {state:s,advance}=testGame;
      window.fastTo=(t,held)=>{while(s.time<t)advance(s,1/60,held)};
      fastTo(47,false)
    }""")
    page.wait_for_function("stems['heavy-rain'].gain.value>.85")
    page.evaluate("fastTo(88,false)")
    page.wait_for_function("stems.downpour.gain.value>.9")
    page.keyboard.down("Space")
    page.evaluate("fastTo(179.98,true)")
    page.wait_for_function("testGame.state.time>=180 && testGame.state.themeBlend===0")
    page.keyboard.up("Space")
    page.keyboard.down("Space")
    page.evaluate("testGame.setGesture(true,false)")
    page.wait_for_function("testGame.state.time>181 && testGame.state.themeBlend===0 && !testGame.state.target")
    page.keyboard.up("Space")
    page.keyboard.down("z")
    assert page.evaluate("!testGame.state.grounded && !testGame.state.target")
    page.keyboard.up("z")
    page.evaluate("testGame.setGesture(false,false);fastTo(184,false)")
    page.wait_for_function("logAudio.includes('city-clock') && stems['wall-pulse'].gain.value>.98 && stems['city-score'].gain.value<.02")
    assert page.evaluate("logAudio.filter(id=>id==='city-clock').length===1 && logAudio.includes('impact')")
    assert page.locator("#message-flood").is_hidden()
    page.wait_for_function("document.querySelectorAll('#chat-feed .chat-row').length===8")
    page.evaluate("fastTo(189.65,false)")
    assert page.locator("#message-flood").is_hidden()
    page.locator("#message-flood").wait_for(state="visible")
    page.evaluate("""() => {
      const feed=document.querySelector('#message-flood');
      window.rushCheck={start:testGame.state.time, deliveries:0,maxBatch:0};
      window.tickCount=()=>logAudio.filter(id=>id==='clock-tick').length;
      rushCheck.ticks=tickCount();
      const observer=new MutationObserver(records=>{
        const count=records.reduce((n,r)=>n+r.addedNodes.length,0);
        rushCheck.deliveries+=count;
        rushCheck.maxBatch=Math.max(rushCheck.maxBatch,count);
      });
      observer.observe(feed,{childList:true});
    }""")
    page.wait_for_function("testGame.state.time-rushCheck.start>=1.25")
    page.evaluate("rushCheck.early= rushCheck.deliveries; rushCheck.earlyTicks=tickCount()-rushCheck.ticks")
    page.evaluate("fastTo(197,false)")
    page.wait_for_function("testGame.state.time>=197.1")
    page.evaluate("rushCheck.start=testGame.state.time;rushCheck.deliveries=0;rushCheck.ticks=tickCount()")
    page.wait_for_function("testGame.state.time-rushCheck.start>=1.25")
    assert page.evaluate("rushCheck.early>0 && rushCheck.deliveries>0 && rushCheck.maxBatch===1 && tickCount()-rushCheck.ticks>=rushCheck.earlyTicks")
    assert page.evaluate("""async()=>{
      const flyers=[...document.querySelectorAll('#message-flood > .flood-flyer')];
      const y=e=>new DOMMatrixReadOnly(getComputedStyle(e).transform).m42;
      const before=flyers.map(y);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const travel=flyers.flatMap((e,i)=>e.isConnected?[before[i]-y(e)]:[]);
      return travel.length>=3 && Math.min(...travel)>0 && Math.max(...travel)>Math.min(...travel) &&
        new Set(flyers.map(e=>e.style.left)).size>=3;
    }""")
    page.locator("#sound").click()
    page.wait_for_function("ac.state==='suspended'")
    page.locator("#sound").click()
    page.wait_for_function("ac.state==='running' && signal()>.001")
    page.evaluate("""() => {Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'))}""")
    page.wait_for_function("ac.state==='suspended'")
    page.evaluate("""() => {delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}""")
    page.wait_for_function("ac.state==='running' && signal()>.001")
    assert page.locator('.flood-strip').count()==0
    for timestamp in [202.1,205.2,206]:
        page.evaluate("t=>fastTo(t,false)",timestamp)
        page.wait_for_function("""() => {
          const paper=[...document.querySelectorAll('.flood-strip .chat-bubble')].map(e=>e.getBoundingClientRect());
          return Array.from({length:100},(_,i)=>{
            const x=(i%10+.5)*innerWidth/10,y=(Math.floor(i/10)+.5)*innerHeight/10;
            return paper.some(r=>r.left<=x && x<=r.right && r.top<=y && y<=r.bottom);
          }).every(Boolean);
        }""")
        assert not page.locator("#ending").is_visible()
    for coins in [12340,0]:
        page.evaluate("""coins=>{
          const s=testGame.state;
          while(s.time<206.3)testGame.advance(s,1/30,false);
          s.score=coins;
        }""",coins)
        assert not page.locator("#ending").is_visible()
        page.locator("#ending").wait_for(state="visible")
        assert page.locator("#ending-score span").inner_text()==f"{coins:,}"
        assert page.evaluate("testGame.state.time===207")
        page.wait_for_function("ac.state==='suspended'")
        frozen=page.evaluate("testGame.state.distance")
        page.keyboard.press("Escape")
        page.keyboard.press("z")
        assert page.locator("#ending").is_visible() and page.evaluate("testGame.state.distance")==frozen
        page.get_by_role("button",name="다시 하기").click()
        page.wait_for_function("testGame.state.time<3 && testGame.state.score===0 && !testGame.state.themeBlend && !document.querySelector('#ending').open")
        assert page.locator("#chat-feed .chat-row").count()==0
        assert page.locator("#message-flood").is_hidden() and page.locator(".flood-flyer").count()==0
        page.wait_for_function("ac.state==='running' && stems.rain.gain.value>.65")
        page.keyboard.down("Space")
        page.wait_for_function("testGame.state.themeBlend===1")
        page.keyboard.up("Space")
    page.keyboard.down("Space")
    page.wait_for_function("testGame.state.themeBlend===1")
    page.keyboard.press("z")
    page.evaluate("testGame.state.score=12340;window.skipLogStart=logAudio.length")
    page.keyboard.press("q")
    page.wait_for_function("testGame.state.time>=180 && testGame.state.time<181 && !testGame.state.target")
    assert page.evaluate("""() => {
      const s=testGame.state,events=logAudio.slice(skipLogStart);
      return s.score===12340 && Math.abs(s.forestReturnSafeUntil-180.7)<.001 &&
        s.objects.some(o=>o.joinedWall && Math.abs(o.entry-s.obstacleRoute.firstWallEntry)<.01) &&
        Math.abs(s.distance-s.obstacleRoute.firstWallEntry)<100 &&
        events.filter(id=>id==='city-clock').length===1 && !events.some(id=>id?.startsWith('won-'));
    }""")
    page.keyboard.up("Space")
    page.wait_for_function("testGame.state.time>=180.75")
    page.keyboard.press("q")
    assert page.evaluate("testGame.state.time>=180.75 && testGame.state.score===12340")
    page.wait_for_function("testGame.state.time>=190 && !document.querySelector('#message-flood').hidden")
    page.locator("#ending").wait_for(state="visible",timeout=45000)
    assert page.locator("#ending-score span").inner_text()=="12,340"
    assert not errors, errors
    print("Q skip, individual messages, full-screen surge, 207s ending and replay OK")
    browser.close()
