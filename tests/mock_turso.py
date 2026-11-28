#!/usr/bin/env python3
"""Tiny stand-in for Turso's HTTP API (POST /v2/pipeline, hrana v2) backed by sqlite, used by the sync tests.
Usage: mock_turso.py PORT TOKEN"""
import json, sqlite3, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT, TOKEN = int(sys.argv[1]), sys.argv[2]
db = sqlite3.connect(':memory:', check_same_thread=False)
lock = threading.Lock()

def val(a):
    t = a.get('type')
    if t == 'null': return None
    if t == 'integer': return int(a['value'])
    if t == 'float': return float(a['value'])
    return a['value']

def cell(v):
    if v is None: return {'type': 'null'}
    if isinstance(v, int): return {'type': 'integer', 'value': str(v)}
    if isinstance(v, float): return {'type': 'float', 'value': v}
    return {'type': 'text', 'value': str(v)}

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'authorization, content-type')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get('content-length', 0))) or b'{}')
        if self.headers.get('authorization') != 'Bearer ' + TOKEN:
            self.send_response(401); self._cors(); self.end_headers(); return
        out = []
        with lock:
            for r in body.get('requests', []):
                if r['type'] == 'execute':
                    try:
                        cur = db.execute(r['stmt']['sql'], [val(a) for a in r['stmt'].get('args', [])]); db.commit()
                        rows = [[cell(c) for c in row] for row in cur.fetchall()]
                        out.append({'type': 'ok', 'response': {'type': 'execute', 'result': {'cols': [], 'rows': rows, 'affected_row_count': 0}}})
                    except Exception as e:
                        out.append({'type': 'error', 'error': {'message': str(e)}})
                else:
                    out.append({'type': 'ok', 'response': {'type': 'close'}})
        data = json.dumps({'baton': None, 'base_url': None, 'results': out}).encode()
        self.send_response(200); self._cors(); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)

ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
