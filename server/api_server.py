#!/usr/bin/env python3
"""GTA 6 tracker server: serves public/ and stores one JSON state per profile in SQLite. Stdlib only."""
import json
import os
import re
import sqlite3
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(HERE, "..", "public")
DB_PATH = os.environ.get("DB_PATH", os.path.join(HERE, "data.db"))
PORT = int(os.environ.get("PORT", "8000"))
MAX_BYTES = 2_000_000
ROUTE = re.compile(r"^/api/state/([A-Za-z0-9]{1,40})$")

db = sqlite3.connect(DB_PATH, check_same_thread=False)
db.execute("CREATE TABLE IF NOT EXISTS state (profile TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at REAL NOT NULL)")
db.commit()
lock = threading.Lock()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC_DIR, **kwargs)

    def _send(self, code, payload):
        data = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self._send(204, {})

    def do_GET(self):
        path = self.path.split("?")[0]
        if not path.startswith("/api/"):
            return super().do_GET()
        m = ROUTE.match(path)
        if not m:
            return self._send(404, {"error": "not found"})
        with lock:
            row = db.execute("SELECT body, updated_at FROM state WHERE profile = ?", [m.group(1)]).fetchone()
        if not row:
            return self._send(200, {"state": None, "updated_at": None})
        self._send(200, {"state": json.loads(row[0]), "updated_at": row[1]})

    def do_PUT(self):
        m = ROUTE.match(self.path.split("?")[0])
        if not m:
            return self._send(404, {"error": "not found"})
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BYTES:
            return self._send(413, {"error": "too large"})
        try:
            body = json.loads(self.rfile.read(length))
        except ValueError:
            return self._send(400, {"error": "bad json"})
        if not isinstance(body, dict) or not isinstance(body.get("found"), dict):
            return self._send(400, {"error": "bad state"})
        now = time.time()
        with lock:
            db.execute(
                "INSERT INTO state (profile, body, updated_at) VALUES (?, ?, ?) "
                "ON CONFLICT(profile) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at",
                [m.group(1), json.dumps(body, ensure_ascii=False), now],
            )
            db.commit()
        self._send(200, {"ok": True, "updated_at": now})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
