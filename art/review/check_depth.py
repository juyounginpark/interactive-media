"""Check atmospheric perspective on identical city, forest and transition frames."""
import io
import os
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright


def inspect_game(route):
    source = route.fetch().text().replace('\r\n', '\n')
    source = source.replace('syncWorld(performance.now());\n  playContact',
                            'if (!window.frozen) syncWorld(performance.now());\n  playContact')
    source += """
    window.checkScenery = (blend, height) => {
      window.frozen = true;
      Object.assign(state, makeWorld(c, 6417));
      for(let i=0;i<266;i++) advance(state, 1/120, false);
      state.themeBlend=blend; state.height=height; state.grounded=!height; frame();
      return [...sceneryCache.keys()];
    };"""
    route.fulfill(content_type='text/javascript', body=source)


def neutral_settings(route):
    settings = route.fetch().json()
    for profile in settings['sceneryDepth'].values():
        profile.update(contrast=1, saturation=1, haze=0, shadow=1)
    route.fulfill(json=settings)


if __name__ == '__main__':
    reference = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome')
        for graded in (False, True):
            page = browser.new_page(viewport={'width':960,'height':540})
            errors = []
            page.on('pageerror',lambda error: errors.append(str(error)))
            page.route('**/game.js', inspect_game)
            if not graded:
                page.route('**/effects.json', neutral_settings)
            page.goto('http://127.0.0.1:8765/')
            page.wait_for_function('typeof checkScenery === "function"')
            assert page.locator('main canvas').count() == 1
            for scene,blend,height in [('city',0,0),('forest',1,0),('air',.5,152)]:
                keys = page.evaluate('([b,h])=>checkScenery(b,h)',[blend,height])
                data = page.locator('canvas').screenshot()
                frame = np.asarray(Image.open(io.BytesIO(data)).convert('RGB'),dtype=float)
                if folder := os.environ.get('SCENERY_REVIEW_DIR'):
                    Path(folder).mkdir(exist_ok=True,parents=True)
                    (Path(folder)/f'{scene}-{int(graded)}.png').write_bytes(data)
                if not graded:
                    reference[scene] = frame
                    continue
                delta = np.max(np.abs(reference[scene]-frame),axis=2)
                for plane in ('far','vista','mid','farCurb','nearCurb'):
                    assert any(k.startswith(plane+':') for k in keys),plane
                assert not any('.pose' in k or '.won-' in k for k in keys)
                assert (delta>2).sum()>1200,scene
                print(scene, int((delta>2).sum()), 'color-graded pixels')
            assert not errors, errors
            page.close()
        browser.close()
