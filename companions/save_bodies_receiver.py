import http.server, os, re
OUT = os.path.dirname(os.path.abspath(__file__))
class H(http.server.BaseHTTPRequestHandler):
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', 'http://127.0.0.1:8772'); self.send_header('Access-Control-Allow-Methods', 'POST'); self.send_header('Access-Control-Allow-Headers', '*')
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def do_POST(self):
        # only the sim page on this computer may save, and only a companion body
        name, size = self.path.strip('/'), self.headers.get('Content-Length', '')
        if self.headers.get('Origin') != 'http://127.0.0.1:8772' or not re.fullmatch(r'[a-z0-9-]+\.bin', name) or not re.fullmatch(r'[0-9]{1,8}', size):
            self.send_response(403); self.end_headers(); return
        data = self.rfile.read(int(size))
        open(os.path.join(OUT, name), 'wb').write(data)
        self.send_response(200); self.cors(); self.end_headers(); self.wfile.write(str(len(data)).encode())
http.server.HTTPServer(('127.0.0.1', 8796), H).serve_forever()
