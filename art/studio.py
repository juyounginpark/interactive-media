"""Local art preview. Run from the game directory with python art/studio.py."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import math
import os
import subprocess
import sys
import threading

origin = 'http://127.0.0.1:8766'
config = Path('effects.json')
lock = threading.Lock()
baked = {'paperTextureStrength','grainTileWidth','bevelThickness','cityColorAdjustment','forestColorAdjustment','backgroundBlur','bloomStrength','shadowOpacity'}
def valid(old,new):
    if isinstance(old,dict):
        return isinstance(new,dict) and old.keys()==new.keys() and all(valid(v,new[k]) for k,v in old.items())
    return type(new) in (int,float) and math.isfinite(new) and 0<=new<=1024

class Studio(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def do_POST(self):
        if self.path!='/art/apply' or self.headers.get('Origin')!=origin or self.headers.get('Host')!='127.0.0.1:8766':
            return self.send_error(403)
        try:
            length=int(self.headers.get('Content-Length',0))
            if not 0<length<8192:return self.send_error(400)
            new=json.loads(self.rfile.read(length))
            with lock:
                old=json.loads(config.read_bytes())
                if not valid(old,new) or new['particleDensity']>48 or not 20<=new['grainTileWidth']<=512:
                    return self.send_error(400)
                config.write_text(json.dumps(new,indent=2))
                try:
                    if any(old[k]!=new[k] for k in baked):
                        subprocess.run([sys.executable,'art/bake.py'],env=dict(os.environ,PAPER_GAME_ORIGIN=origin),check=True)
                except Exception:
                    config.write_text(json.dumps(old,indent=2))
                    raise
            self.send_response(204);self.end_headers()
        except (ValueError,KeyError):
            self.send_error(400)
        except subprocess.CalledProcessError:
            self.send_error(500)
if __name__=='__main__':
    ThreadingHTTPServer(('127.0.0.1',8766),Studio).serve_forever()

