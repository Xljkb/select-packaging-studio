"""Rebuild the redistributable from the current static app. Python 3 standard library."""
from base64 import b64encode
from hashlib import sha256
import json
import base64
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent
ROOT = DIST = DEST = HERE
APP = """index.html studio.css select.svg boot.js updates.js app.js studio.js geometry.js transport.js liner.js
flex.js film.js coating.js library.js print.js trio.js edits.js XL-artwork.svg XL-guides.svg
Select-Rose.svg ZIP-artwork.svg ZIP-wine.svg ZIP-template.svg ZIP-sketch.svg
VPP-black.svg VPP-teal.svg VPP-red.svg VPP-red-pair.svg VPP-pair.svg VPP-template.svg""".split()
assets = {name:(DIST/name).read_bytes() for name in APP}
assets.update({name:base64.b64decode(value) for name,value in json.loads((HERE/'pdf-assets.json').read_text()).items()})
html = assets['index.html'].decode()
def portable():
    files = {f:b64encode(data).decode() for f,data in assets.items()
             if f not in ('index.html','studio.css','boot.js') and not Path(f).name.startswith('LICENSE')}
    script = 'const files = '+json.dumps(files, separators=(',',':'))+'\n'+(HERE/'portable.js').read_text(encoding='utf-8')
    page = html.replace('src="select.svg"', 'src="data:image/svg+xml;base64,'+files['select.svg']+'"')
    page = page.replace('href="XL-guides.svg"', 'href="data:image/svg+xml;base64,'+files['XL-guides.svg']+'"')
    page,n = re.subn(r'<link rel="stylesheet" href="studio\.css[^"]*">',lambda _:'<style>'+assets['studio.css'].decode()+'</style>',page)
    assert n==1
    boot = assets['boot.js'].decode()
    assert '</script' not in (script+boot).lower()
    runtime = '<script id="studio-package" type="text/plain">'+script+'</script>\n<script type="module">'+boot+'</script>'
    page,n = re.subn(r'<script type="module" src="boot\.js[^"]*"></script>',lambda _:runtime,page)
    assert n==1
    return page.encode()

(ROOT/'Select-Studio.html').write_bytes(portable())
extras = 'README.md AGENTS.md GUIDE.md preview.mjs Start.command Start.cmd Start.sh build.py portable.js Select-Studio.html pdf-assets.json THIRD_PARTY_NOTICES.txt'.split()
hashes = {name:sha256((ROOT/name).read_bytes().replace(b'\r\n',b'\n')).hexdigest() for name in APP+extras}
(ROOT/'files.json').write_text(json.dumps(hashes,sort_keys=True,indent=2))
print('Checked', len(hashes), 'files')
