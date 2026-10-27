"""Create a self-contained release ZIP without Git metadata or dependencies."""
from pathlib import Path
import zipfile

ROOT=Path(__file__).resolve().parents[1]
output=ROOT/'release/provador-optico-comercial.zip'
output.parent.mkdir(exist_ok=True)
excluded={'.git','node_modules','release','__pycache__','.DS_Store'}
with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
    for file in sorted(ROOT.rglob('*')):
        if file.is_file() and not any(part in excluded for part in file.relative_to(ROOT).parts):
            archive.write(file,Path('provador-optico-comercial')/file.relative_to(ROOT))
print('Created release/provador-optico-comercial.zip')
