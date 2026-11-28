#!/usr/bin/env python3
"""ARS Polska CAD / PDF / Image / RFQ Extraction Microservice.

Runs locally as a background daemon (127.0.0.1:8799) and inside a Cloudflare Container in production.
Endpoints:
  GET  /health
  POST /extract   { "files": [{ "name": "...", "b64": "..." }], "redact": true, "client_code": "KTR-A" }
"""
from __future__ import annotations

import gc
import json
import os
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from ars_extract import extract_bundle


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        if self.path in ("/", "/health"):
            return self._send(200, {"ok": True, "service": "ars-polska-extractor"})
        return self._send(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/extract":
            return self._send(404, {"error": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            req = json.loads(raw.decode("utf-8"))
            files = req.get("files") or []
            redact = bool(req.get("redact", True))
            client_code = str(req.get("client_code") or "KTR-ZAMAWIAJACY")
            result = extract_bundle(files, redact=redact, client_code=client_code)
            return self._send(200, result)
        except Exception as exc:
            traceback.print_exc()
            return self._send(500, {"error": str(exc)})
        finally:
            gc.collect()

    def log_message(self, fmt, *args):
        print(f"[extractor] {self.address_string()} {fmt % args}", flush=True)


def main():
    host = os.environ.get("EXTRACTOR_HOST", "0.0.0.0")
    port = int(os.environ.get("PORT") or os.environ.get("EXTRACTOR_PORT") or "8799")
    srv = ThreadingHTTPServer((host, port), Handler)
    print(f"[extractor] Listening on http://{host}:{port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
