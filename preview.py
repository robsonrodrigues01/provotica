"""Serve apenas esta pasta em localhost e abre a prévia no navegador."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser
import subprocess
import sys

root = Path(__file__).resolve().parent
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
url = f'http://127.0.0.1:{server.server_port}/'
print(f'Prévia: {url}\nPressione Ctrl+C para encerrar.', flush=True)
if sys.platform == 'darwin':
    # Abrir no navegador do sistema, com suas próprias permissões de câmera.
    chrome = Path('/Applications/Google Chrome.app')
    command = ['open', '-a', str(chrome), url] if chrome.exists() else ['open', '-a', 'Safari', url]
    subprocess.run(command, check=False)
else:
    webbrowser.open(url)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
