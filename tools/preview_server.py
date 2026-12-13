#!/usr/bin/env python3
"""Static-only TrafficOptima preview server with SPA route fallback."""
from __future__ import annotations

import json
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent


class TrafficOptimaHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def translate_path(self, path: str) -> str:
        route = urlsplit(path).path
        try:
            manifest = json.loads((ROOT / "manus-routes.json").read_text(encoding="utf-8"))
            routes = {entry["path"] for entry in manifest.get("routes", [])}
        except (OSError, ValueError, KeyError, TypeError):
            routes = {"/"}
        if route in routes:
            path = "/index.html"
        return super().translate_path(path)


def main() -> None:
    host = "0.0.0.0"
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
    server = ThreadingHTTPServer((host, port), TrafficOptimaHandler)
    print(f"TrafficOptima static preview listening on {host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
