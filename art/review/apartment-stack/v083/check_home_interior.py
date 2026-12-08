"""Check the 901 tutorial stops using the live game's sprites and foreground layers."""
from playwright.sync_api import sync_playwright


PROBE = """
window.inspectRoomStops = () => {
  wakeStage = 'ready';
  state = makeWorld(c, 6741, undefined, true);
  const readings = [];
  for (const stop of ['jump', 'forest']) {
    for (let i = 0; state.home.step !== stop && i < 5000; i++) {
      if (state.home.step === 'jump') jump(state);
      advance(state, 1/120, false, c);
    }
    if (state.home.step !== stop) throw Error('Missing tutorial stop ' + stop);
    weather = cityWeatherAt(state.time, fx.cityWeather);
    for (const width of [480, 960]) {
      paintWorld({}, width);
      const actor = document.createElement('canvas'), front = document.createElement('canvas');
      for (const sheet of [actor, front]) {
        sheet.width = width;
        sheet.height = canvas.height;
      }
      const g = front.getContext('2d', {willReadFrequently: true}), v = buildingView;
      const scale = width/960;
      g.setTransform(scale*v.zoom, 0, 0, scale*v.zoom, scale*v.dx, scale*v.dy);
      homeArt.drawLayer(g, 'apartmentFront', state, v, c);
      render(actor, 'city', 'actor');
      const mask = g.getImageData(0, 0, width, front.height).data;
      const ink = actor.getContext('2d').getImageData(0, 0, width, front.height).data;
      let opaque = 0, blocked = 0;
      for (let i = 3; i < ink.length; i += 4) {
        if (ink[i] < 192) continue;
        opaque++;
        if (mask[i] > 128) blocked++;
      }
      if (opaque < 450*scale*scale || blocked !== 0)
        throw Error(JSON.stringify({stop, width, opaque, blocked}));
      const still = canvas.toDataURL();
      paintWorld({}, width);
      if (still !== canvas.toDataURL()) throw Error('Unstable paused frame ' + stop);
      readings.push({stop, width, opaque, blocked});
    }
  }
  return readings;
};
"""


def instrument(route):
    response = route.fetch()
    route.fulfill(response=response, body=response.text() + PROBE)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.route("**/game.js*", instrument)
        page.goto("http://127.0.0.1:8765/")
        page.wait_for_function("typeof inspectRoomStops === 'function'")
        print(page.evaluate("inspectRoomStops()"))
