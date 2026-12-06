"""Serve the game and its sprite sheets on the local loopback interface."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class GameServer(ThreadingHTTPServer):
    request_queue_size = 128


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parent))
    with GameServer(("127.0.0.1", 8765), handler) as server:
        print("http://127.0.0.1:8765/", flush=True)
        server.serve_forever()
