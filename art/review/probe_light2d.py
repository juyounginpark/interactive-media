"""Probe the optional Pixi renderer in isolation. Pass an npm prefix containing its peers."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

modules=Path(sys.argv[1])/'node_modules'
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
    page=browser.new_page()
    page.on('console',lambda msg: print(msg.text[:250]) if msg.type=='error' else None)
    page.goto(os.getenv('PAPER_GAME_ORIGIN','http://127.0.0.1:8765')+'/lighting.json')
    for script in ['pixi.js/dist/pixi.min.js','@esotericsoftware/spine-pixi-v8/dist/iife/spine-pixi-v8.min.js',
                   'pixijs-light2d/dist/pixi-light2d.umd.js']:
        page.add_script_tag(path=str(modules/script))
    print(page.evaluate("""async()=>{
      const {AmbientLight,PointLight,light2DSystem,shadowSystem,LightSpritePipe,LightSprite}=PixiLight2D;
      PIXI.extensions.add(LightSpritePipe);
      const app=new PIXI.Application();
      await app.init({width:200,height:200,preference:'webgl',autoStart:false});
      const gear=new LightSprite({texture:await PIXI.Assets.load('/assets/finished/city.wheel.png'),
        normalMap:await PIXI.Assets.load('/assets/lighting/city.wheel.normal.png')});
      gear.anchor.set(.5);gear.position.set(100,100);gear.setSize(128,128);app.stage.addChild(gear);
      light2DSystem.addAmbientLight(new AmbientLight({color:0xffffff,intensity:.25}));
      const lamp=new PointLight({color:0xffc078,intensity:1.2,radius:180});
      app.stage.addChild(lamp);light2DSystem.addLight(lamp);
      function pixels(x,t){
        lamp.position.set(x,65);app.renderer.render(app.stage);light2DSystem.update(t);
        shadowSystem.update(app.renderer,[{position:lamp.position,radius:lamp.radius}]);
        app.renderer.render(app.stage);
        const copy=document.createElement('canvas');copy.width=copy.height=200;
        const ctx=copy.getContext('2d');ctx.drawImage(app.canvas,0,0);
        return ctx.getImageData(0,0,200,200).data;
      }
      const a=pixels(40,1),b=pixels(160,2);
      const diff=(l,r)=>l.reduce((s,v,i)=>s+(v!==r[i]),0);
      // This release reserves its first four slots for the shadow atlas.
      // Isolate its direct-light shader as a second measurement.
      light2DSystem.lights.splice(0);
      for(let i=0;i<4;i++)light2DSystem.addLight(new PointLight({intensity:0}));
      light2DSystem.addLight(lamp);
      const left=pixels(40,3),right=pixels(160,4);
      return {shadowSlotChangedBytes:diff(a,b),directSlotChangedBytes:diff(left,right),total:a.length,
        litPixels:a.filter((v,i)=>i%4===0&&v>0).length};
    }"""))
