"""Exercise variable jump height through the focused production canvas."""
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 960, "height": 540})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    def inspect(route):
        response = route.fetch()
        source = response.text().replace("function reset()", "window.runner=state;window.flushJump=()=>syncWorld(performance.now());window.actorSheet=()=>castSheet;function reset()")
        route.fulfill(response=response, body=source)
    page.route("**/game.js", inspect)
    page.clock.install()
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_function("window.runner && runner.time>0")
    page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
    page.locator("canvas").focus()
    page.evaluate("""()=>{window.peaks=[];function observe(){
      peaks.push(runner.height);requestAnimationFrame(observe);
    }requestAnimationFrame(observe)}""")
    results = []
    for ms,expected in [(0,12),(100,47.5),(250,109.375),(500,187.5),(750,234.375),(1000,250),(3200,250)]:
        page.evaluate("peaks.length=0")
        page.keyboard.down("z")
        if ms: page.clock.run_for(ms)
        page.keyboard.up("z")
        page.evaluate("peaks.push(runner.height)")
        page.clock.run_for(1600)
        peak = page.evaluate("Math.max(...peaks)")
        assert abs(peak-expected)<1.5, (ms, peak, expected)
        if ms>=1000: assert 249.95<=peak<=250.000001,(ms,peak)
        assert page.evaluate("runner.grounded")
        if ms==3200:
            assert page.evaluate("peaks.filter((h,i)=>i>0&&h>0&&peaks[i-1]===0).length<=1")
        results.append((ms,round(peak,1)))
    # Flush to the same input-clock instants on both sides of the apex.
    for duration in [250,500,1000]:
        page.keyboard.down('z')
        page.clock.run_for(duration//2)
        up=page.evaluate('()=>{flushJump();return [runner.height,runner.velocity]}')
        page.clock.run_for(duration//2)
        page.keyboard.up('z')
        page.clock.run_for(duration//2)
        down=page.evaluate('()=>{flushJump();return [runner.height,runner.velocity]}')
        assert abs(up[0]-down[0])<1 and abs(up[1]+down[1])<1,(duration,up,down)
        page.clock.run_for(duration//2-16)
        assert page.evaluate('()=>{flushJump();return !runner.grounded}')
        page.clock.run_for(18)
        assert page.evaluate('()=>{flushJump();return runner.grounded}')
    page.keyboard.down("z");page.clock.run_for(100);page.keyboard.up("z")
    page.keyboard.down("Space");page.keyboard.down("z");page.clock.run_for(80)
    assert page.evaluate("runner.velocity<0 && runner.themeBlend>0")
    page.keyboard.up("z");page.keyboard.up("Space");page.clock.run_for(900)
    page.keyboard.down("z");page.clock.run_for(100)
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    page.clock.run_for(16)
    assert page.evaluate("runner.velocity<0")
    page.keyboard.up("z")
    page.clock.run_for(1000)
    out=Path(__file__).parent/'course-frames'
    out.mkdir(exist_ok=True)
    for theme in ['city','forest']:
        page.locator('canvas').focus()
        if theme=='forest':
            page.keyboard.down('Space')
            page.clock.run_for(450)
        page.keyboard.down('z')
        page.clock.run_for(1000)
        assert page.evaluate('Math.abs(runner.height-250)<.05')
        first=page.evaluate("""()=>{const s=actorSheet(),g=s.getContext('2d');
          const rgba=g.getImageData(0,0,s.width,s.height).data;
          return Math.floor((rgba.findIndex((v,i)=>i%4===3 && v>120)/4)/s.width)}""")
        assert first>5,(theme,first)
        page.screenshot(path=str(out/('apex-'+theme+'.jpg')),quality=91)
        page.keyboard.up('z')
        page.clock.run_for(1550)
        assert page.evaluate('runner.grounded')
    page.keyboard.up('Space')
    assert not errors, errors
    print(results)
