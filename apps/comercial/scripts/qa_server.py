"""Serve instrumented browser checks on localhost; reports stay in ignored release/."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import base64

ROOT=Path(__file__).resolve().parents[1]
REPORT=ROOT/'release/qa'
REPORT.mkdir(parents=True,exist_ok=True)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def do_GET(self):
        if self.path in ['/__qa/landing','/__qa/tryon']:
            name='index.html' if self.path.endswith('landing') else 'provador.html'
            content=(ROOT/name).read_text()
            test=(ROOT/'tests/browser-check.js').read_text()
            content=content.replace('<head>','<head><base href="/"><script>'+test+'</script>',1)
            self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.end_headers();self.wfile.write(content.encode());return
        super().do_GET()
    def do_POST(self):
        if self.path!='/__report':self.send_error(404);return
        value=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if value.get('type')=='capture':
            name=value['id']
            if not name.replace('-','').isalnum():self.send_error(400);return
            (REPORT/(name+'.png')).write_bytes(base64.b64decode(value.pop('image').split(',',1)[1]))
        with (REPORT/'report.jsonl').open('a') as file:file.write(json.dumps(value,ensure_ascii=False)+'\n')
        self.send_response(200);self.end_headers();self.wfile.write(b'ok')

if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',4257),Handler)
    print('Browser checks: http://127.0.0.1:4257/__qa/landing and /__qa/tryon',flush=True)
    server.serve_forever()
