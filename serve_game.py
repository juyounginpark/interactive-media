"""Serve the game and its sprite sheets on the local loopback interface."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path


class GameServer(ThreadingHTTPServer):
    request_queue_size = 128
    # Windows allows two live servers on the same port with SO_REUSEADDR.
    allow_reuse_address = os.name != "nt"


class GameHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    handler = partial(GameHandler, directory=str(Path(__file__).resolve().parent))
    with GameServer(("127.0.0.1", 8765), handler) as server:
        print("http://127.0.0.1:8765/", flush=True)
        server.serve_forever()
