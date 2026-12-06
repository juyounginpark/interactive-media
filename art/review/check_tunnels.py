"""Old overhead preview URLs must enter the open road without loading retired art."""
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(__file__).parent
retired = ("tunnel", "platform", "bridge", "rail", "awning", "pipe", "shutter", "wash", "curtain")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 960, "height": 540})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    def inspect(route):
        res = route.fetch()
        route.fulfill(response=res, body=res.text().replace("function reset()", "window.review=state;function reset()"))
    page.route("**/game.js", inspect)
    for kind in retired:
        page.goto("http://127.0.0.1:8765/?crossing=" + kind)
        page.wait_for_function("window.review && review.time>0")
        assert page.evaluate("review.objects.find(o=>o.layer==='obstacles').kind") == "loose", kind
        loaded = page.evaluate("performance.getEntriesByType('resource').map(e=>e.name)")
        assert not any("obstacle-"+name+".png" in url or "/tunnel-art.js" in url
                       for url in loaded for name in retired), kind
    page.keyboard.down("Space")
    page.keyboard.down("z")
    page.wait_for_function("review.themeBlend>0 && review.height>30")
    page.keyboard.up("z")
    page.wait_for_function("review.themeBlend===1 && review.grounded")
    page.screenshot(path=str(out/"open-road-forest.jpg"), quality=92)
    page.keyboard.up("Space")
    page.wait_for_function("review.themeBlend===0")
    page.screenshot(path=str(out/"open-road-city.jpg"), quality=92)
    assert not errors, errors
    print("Verified", len(retired), "retired preview URLs and live keyboard input")
