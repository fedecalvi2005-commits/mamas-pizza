"""Mama's Pizza – modelli 3D degli strati, costruiti con Blender (bpy 4.2).

Per ogni foto scontornata in media/strati/<chiave>.webp crea una mesh con
spessore vero e la esporta in media/strati3d/<chiave>.glb (solo geometria +
UV dall'alto: nel sito la texture e' la stessa foto webp).

- impasto: profilo a tornio (centro sottile, cornicione alto e arrotondato)
- piatto: profilo a tornio con bordo rialzato
- tutto il resto: "rilievo" ricavato dalla foto: dove c'e' il pezzo la mesh si
  alza (bordo morbido dall'alfa sfocata + dettaglio dalla luminosita'),
  dove non c'e' niente non c'e' geometria.

Uso:  python modella.py <cartella media/strati> <cartella uscita>
Unita': raggio della pizza = 1 (il lato della foto = 2 * scala).
"""
import sys, math, pathlib
import numpy as np
from PIL import Image, ImageFilter
import bpy, bmesh

SRC, DST = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
DST.mkdir(parents=True, exist_ok=True)

# chiave: (altezza massima, sfocatura bordo px su 128, peso luminosita', griglia)
DEF = (0.035, 2.0, 0.35, 104)
P = {
    'pomodoro': (0.012, 3.0, 0.25, 72),
    'mozzarella': (0.05, 2.5, 0.35, 112), 'bufala': (0.055, 2.5, 0.35, 112),
    'origano': (0.006, 0.6, 0.2, 112), 'aglio': (0.018, 1.2, 0.2, 112),
    'acciughe': (0.02, 1.2, 0.3, 112), 'capperi': (0.03, 1.0, 0.3, 120),
    'olive': (0.022, 0.9, 0.2, 120), 'crudo': (0.035, 2.0, 0.4, 112),
    'cotto': (0.03, 2.0, 0.35, 112), 'funghi': (0.022, 1.2, 0.35, 112),
    'carciofi': (0.04, 1.6, 0.35, 112), 'gorgonzola': (0.045, 1.6, 0.35, 112),
    'scamorza': (0.05, 1.0, 0.25, 112), 'grana': (0.012, 1.0, 0.25, 112),
    'cipolla': (0.012, 0.7, 0.2, 120), 'salsiccia': (0.04, 1.4, 0.4, 112),
    'salameDolce': (0.014, 1.2, 0.2, 112), 'salamePiccante': (0.016, 1.2, 0.25, 112),
    'peperoni': (0.02, 1.2, 0.3, 112), 'porcini': (0.03, 1.4, 0.35, 112),
    'wurstel': (0.025, 1.4, 0.3, 112), 'patatine': (0.035, 1.0, 0.3, 120),
    'melanzane': (0.018, 1.4, 0.3, 112), 'zucchine': (0.018, 1.4, 0.3, 112),
    'asparagi': (0.03, 1.0, 0.3, 120), 'uovo': (0.06, 3.0, 0.5, 112),
    'pancetta': (0.012, 1.2, 0.25, 112), 'kebab': (0.03, 1.2, 0.4, 112),
    'brie': (0.04, 1.4, 0.3, 112), 'speck': (0.02, 1.6, 0.3, 112),
    'pomodorini': (0.045, 1.4, 0.35, 112), 'basilico': (0.012, 0.8, 0.25, 120),
    'ananas': (0.045, 1.2, 0.3, 112), 'fruttiMare': (0.04, 1.2, 0.4, 112),
    'salmone': (0.025, 1.4, 0.3, 112), 'gamberetti': (0.035, 1.2, 0.35, 112),
    'tonno': (0.035, 1.4, 0.4, 112), 'calamari': (0.035, 1.0, 0.3, 120),
    'rucola': (0.012, 0.6, 0.2, 120), 'bresaola': (0.014, 1.4, 0.25, 112),
    'pera': (0.02, 1.4, 0.25, 112), 'ricotta': (0.05, 2.5, 0.35, 112),
    'spinaci': (0.02, 1.2, 0.3, 112), 'friarielli': (0.02, 1.0, 0.3, 112),
    'tavola': (0.06, 0.6, 0.06, 112),
    'calzone': (0.32, 9.0, 0.25, 112),
    'kb-pane-sotto': (0.14, 3.0, 0.15, 96), 'kb-pane-sopra': (0.42, 12.0, 0.2, 104),
    'kb-panozzo-sotto': (0.09, 3.0, 0.15, 96), 'kb-panozzo-sopra': (0.2, 8.0, 0.2, 104),
    'kb-tortilla': (0.012, 1.5, 0.15, 88), 'kb-insalata': (0.04, 0.8, 0.4, 112),
    'kb-pomodori': (0.025, 1.4, 0.3, 112), 'kb-cipolle': (0.015, 0.8, 0.2, 112),
    'kb-salse': (0.012, 1.0, 0.2, 112),
}
LATHE = {'base', 'kb-piatto'}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export(obj, key):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(DST / f'{key}.glb'), export_format='GLB', use_selection=True,
        export_materials='NONE', export_normals=True, export_texcoords=True,
        export_apply=True, export_yup=True)


def new_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    return ob


def relief(key, img):
    h, blur, lumw, n = P.get(key, DEF)
    im = img.convert('RGBA').resize((n + 1, n + 1), Image.LANCZOS)
    a = np.asarray(im.split()[-1], dtype=np.float32) / 255
    ab = np.asarray(im.split()[-1].filter(ImageFilter.GaussianBlur(blur * n / 128)), dtype=np.float32) / 255
    lum = np.asarray(im.convert('L'), dtype=np.float32) / 255
    # forma: sale morbido verso il centro di ogni pezzo, piu dettaglio dalla luminosita
    shape = np.clip((ab - 0.08) / 0.75, 0, 1)
    shape = shape * shape * (3 - 2 * shape)
    z = h * shape * (1 - lumw + lumw * (0.55 + 0.45 * lum))
    keep = (np.maximum(a, ab) > 0.12)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    vid = -np.ones((n + 1, n + 1), dtype=np.int64)
    verts = []
    for j in range(n + 1):
        for i in range(n + 1):
            if keep[j, i]:
                x = (i / n) * 2 - 1
                y = 1 - (j / n) * 2
                verts.append(bm.verts.new((x, y, float(z[j, i]))))
                vid[j, i] = len(verts) - 1
    bm.verts.ensure_lookup_table()
    for j in range(n):
        for i in range(n):
            q = [vid[j, i], vid[j, i + 1], vid[j + 1, i + 1], vid[j + 1, i]]
            if min(q) < 0:
                continue
            f = bm.faces.new([verts[k] for k in q[::-1]])
            for lp in f.loops:
                co = lp.vert.co
                lp[uvl].uv = ((co.x + 1) / 2, (co.y + 1) / 2)
    ob = new_obj(key, bm)
    # meno triangoli dove la superficie e' piatta, stessa forma
    m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = 0.38; m.use_collapse_triangulate = True
    return ob


def lathe(key, profile, segs=96):
    """profile: lista (r, z) dal centro verso il bordo, sopra; UV proiettati dall'alto"""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    rings = []
    center = bm.verts.new((0, 0, profile[0][1]))
    for r, zz in profile[1:]:
        ring = []
        for s in range(segs):
            t = s / segs * 2 * math.pi
            # bordo un po' irregolare, come una pizza vera
            wob = 1 + (0.012 * math.sin(5 * t + 1.3) + 0.008 * math.sin(11 * t)) * (r > 0.8)
            ring.append(bm.verts.new((r * wob * math.cos(t), r * wob * math.sin(t), zz * (1 + 0.06 * math.sin(7 * t) * (r > 0.8)))))
        rings.append(ring)
    def uvf(f):
        for lp in f.loops:
            co = lp.vert.co
            rr = math.hypot(co.x, co.y)
            if rr > 0.955:
                # parete esterna: prende la foto del cornicione, piu' scura in basso
                ruv = 0.78 + 0.16 * min(1, co.z / 0.13)
                k = ruv / max(rr, 1e-6)
            else:
                k = 1
            lp[uvl].uv = ((co.x * k + 1) / 2, (co.y * k + 1) / 2)
    first = rings[0]
    for s in range(segs):
        uvf(bm.faces.new((center, first[s], first[(s + 1) % segs])))
    for a, b in zip(rings, rings[1:]):
        for s in range(segs):
            s2 = (s + 1) % segs
            uvf(bm.faces.new((a[s], b[s], b[s2], a[s2])))
    # fondo piatto
    last = rings[-1]
    bottom = bm.verts.new((0, 0, 0))
    for s in range(segs):
        uvf(bm.faces.new((bottom, last[(s + 1) % segs], last[s])))
    bm.normal_update()
    return new_obj(key, bm)


BASE = [(0, 0.035), (0.3, 0.036), (0.6, 0.038), (0.76, 0.045), (0.82, 0.075), (0.87, 0.115),
        (0.92, 0.135), (0.96, 0.125), (0.985, 0.095), (1.0, 0.055), (0.995, 0.02), (0.985, 0.0)]
PLATE = [(0, 0.012), (0.55, 0.012), (0.68, 0.025), (0.8, 0.06), (0.95, 0.075), (1.0, 0.072), (0.99, 0.05), (0.6, 0.0)]

for f in sorted(SRC.glob('*.webp')):
    key = f.stem
    reset()
    if key == 'base':
        ob = lathe(key, BASE)
    elif key == 'kb-piatto':
        ob = lathe(key, PLATE)
    else:
        ob = relief(key, Image.open(f))
    export(ob, key)
    print(key, (DST / f'{key}.glb').stat().st_size // 1024, 'KB', len(ob.data.vertices), 'v')
