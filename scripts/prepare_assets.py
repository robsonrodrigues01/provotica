"""Incorpora somente os óculos existentes, sem gerar ou modificar seus modelos."""
from pathlib import Path
import base64
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / 'assets/models/manifest.json').read_text())
models = {}
data_file = ROOT / 'assets/tryon/data.js'
tryon = json.loads(data_file.read_text().split(' = ', 1)[1].strip().rstrip(';'))
for old in ['angular', 'redondo']:
    tryon.pop(old, None)
for model_id in ['guess', 'next']:
    binary = (ROOT / f'assets/models/{model_id}.glb').read_bytes()
    assert hashlib.sha256(binary).hexdigest() == manifest[model_id]['sha256'], 'Modelo 3D existente alterado'
    models[model_id] = base64.b64encode(binary).decode()
    tryon[model_id] = base64.b64encode((ROOT / f'assets/{model_id}-frente.png').read_bytes()).decode()
(ROOT / 'assets/models-data.js').write_text('window.PROVADOR_MODELS = ' + json.dumps(models, separators=(',', ':')) + ';\n')
data_file.write_text('// Recursos incorporados para prova local, inclusive por file://.\nwindow.PROVADOR_TRYON_ASSETS = ' + json.dumps(tryon, separators=(',', ':')) + ';\n')
print('Óculos existentes incorporados: Guess GU2827 052 e NEXT redondo preto.')
