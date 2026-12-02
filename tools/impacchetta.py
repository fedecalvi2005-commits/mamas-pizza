"""Impacchetta modelli (media/strati3d/*.glb) e foto (media/strati/*.webp) in
media/strati-js/<chiave>.js: script normali, cosi il 3D funziona anche aprendo
index.html con doppio clic (file://), dove il browser blocca moduli e fetch.
Uso: python impacchetta.py <cartella del sito>"""
import sys, json, struct, base64, pathlib
root = pathlib.Path(sys.argv[1])
src, img, out = root / 'media/strati3d', root / 'media/strati', root / 'media/strati-js'
out.mkdir(exist_ok=True)
CT = {5126: 4, 5123: 2, 5125: 4, 5121: 1}
for g in sorted(src.glob('*.glb')):
    b = g.read_bytes()
    jl = struct.unpack_from('<I', b, 12)[0]
    js = json.loads(b[20:20 + jl])
    bin_ = b[20 + jl + 8:]
    def acc(i):
        a = js['accessors'][i]; v = js['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']] * a['count'] * CT[a['componentType']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return bin_[off:off + n], a['componentType']
    prim = js['meshes'][0]['primitives'][0]
    p, _ = acc(prim['attributes']['POSITION'])
    u, _ = acc(prim['attributes']['TEXCOORD_0'])
    ix, it = acc(prim['indices'])
    d = {'p': base64.b64encode(p).decode(), 'u': base64.b64encode(u).decode(), 'i': base64.b64encode(ix).decode(),
         'it': 32 if it == 5125 else 16,
         'img': 'data:image/webp;base64,' + base64.b64encode((img / f'{g.stem}.webp').read_bytes()).decode()}
    (out / f'{g.stem}.js').write_text(f'(window.__S3=window.__S3||{{}})[{json.dumps(g.stem)}]={json.dumps(d)};\n')
print(len(list(out.glob('*.js'))), 'file')
