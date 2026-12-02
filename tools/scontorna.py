"""Scontorna le immagini mp-*.jpg generate con Google Flow e le salva come
WebP trasparenti quadrate in media/strati/<chiave>.webp.
Uso: python scontorna.py <cartella_input> <cartella_output>"""
import sys, pathlib
from PIL import Image
from rembg import remove, new_session

src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
dst.mkdir(parents=True, exist_ok=True)
SIZE = 800
s = new_session('isnet-general-use')
for f in sorted(src.glob('mp-*')):
    if f.suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
        continue
    key = f.stem[3:]
    out = dst / f'{key}.webp'
    im = Image.open(f).convert('RGB')
    cut = remove(im, session=s, post_process_mask=True)
    a = cut.split()[-1].point(lambda v: 0 if v < 12 else v)
    cut.putalpha(a)
    bb = a.getbbox()
    if bb:
        cut = cut.crop(bb)
    w, h = cut.size
    side = max(w, h)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(cut, ((side - w) // 2, (side - h) // 2))
    sq = sq.resize((SIZE, SIZE), Image.LANCZOS)
    sq.save(out, 'WEBP', quality=82, method=6)
    print(key, out.stat().st_size // 1024, 'KB')
