"""Mama's Pizza – il sugo a spirale per la vista "3D a strati" (come il video di riferimento a 0:08).

Il pomodoro non e' un disco: e' una rete di filamenti lucidi che girano a spirale
attorno al centro, si uniscono tra loro lasciando dei buchi e finiscono in gocce,
con altre gocce sparse attorno. Costruito in Blender con le metaball (i filamenti
si fondono da soli), poi trasformato in mesh e alleggerito.

Esce media/strati-js/pomodoro-spirale.js (window.__S3['pomodoro-spirale']):
  p  posizioni int16 / q (rete + gocce), i indici,
  c  per ogni vertice: centro della goccia (x, z) e 1 se e' una goccia, 0 se e' la rete.
Nel sito lo shader di js/strati-3d.js la fa girare, la allarga e stacca le gocce
quando la pizza si scompone.

Uso:
  blender -b --factory-startup -P tools/sugo-spirale-blender.py -- <cartella sito> [--preview <png>]
Unita': raggio della pizza = 1.
"""
import sys, math, json, base64, pathlib, random
import numpy as np
import bpy, bmesh

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ROOT = pathlib.Path(argv[0]).resolve() if argv else pathlib.Path('.').resolve()
PREVIEW = pathlib.Path(argv[argv.index('--preview') + 1]).resolve() if '--preview' in argv else None
TAU = math.pi * 2
R = random.Random(5)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ------------------------------------------------------------------ rete di filamenti (metaball)
mb = bpy.data.metaballs.new('rete')
mb.resolution = 0.02; mb.render_resolution = 0.008; mb.threshold = 0.6
web = bpy.data.objects.new('rete', mb); sc.collection.objects.link(web)
web.scale = (1, 1, 0.62)   # filamenti schiacciati: sugo, non tubi

def ball(p, rad):
    if rad < 0.004: return
    e = mb.elements.new(type='BALL'); e.co = p; e.radius = rad * 1.55; e.stiffness = 2.0

def lumpy(s, ph, base):
    return base * (1 + 0.32 * math.sin(19 * s + ph) + 0.18 * math.sin(47 * s - 2 * ph))

NA = 9
ARMS = []
for i in range(NA):
    ARMS.append(dict(a=i / NA * TAU + R.uniform(-0.15, 0.15), wind=R.uniform(4.0, 5.0),
                     r0=R.uniform(0.12, 0.2), th=R.uniform(0.026, 0.038), ph=R.uniform(0, TAU),
                     end=R.uniform(0.86, 1.0)))

def arm_pt(A, s):
    th = A['a'] + s * A['wind']
    r = A['r0'] + (1.0 - A['r0']) * s ** 0.92 + 0.025 * math.sin(9 * s + A['ph'])
    return (math.cos(th) * r, math.sin(th) * r, 0.0), th, r

for A in ARMS:
    n = 260
    for k in range(n):
        s = k / (n - 1) * A['end']
        p, _, _ = arm_pt(A, s)
        rad = lumpy(s, A['ph'], A['th']) * (1 - 0.35 * s)
        if s > A['end'] - 0.12:   # la punta si stringe in perle prima di staccarsi
            u = (s - (A['end'] - 0.12)) / 0.12
            bead = 0.5 + 0.5 * math.cos(u * 7 * math.pi)
            rad *= (1 - 0.5 * u) * (0.35 + 0.65 * bead ** 2)
        ball(p, rad)
    # rametti che escono dal filamento verso l'esterno e finiscono in una goccia
    for _ in range(4):
        s0 = R.uniform(0.25, 0.85)
        p0, th0, r0 = arm_pt(A, s0)
        d = th0 + math.pi / 2 * R.choice([0.6, -0.6]) + R.uniform(-0.3, 0.3)
        L = R.uniform(0.08, 0.2)
        for k in range(18):
            u = k / 17
            ball((p0[0] + math.cos(d) * L * u, p0[1] + math.sin(d) * L * u, 0),
                 A['th'] * (0.75 - 0.45 * u) * (1.25 if k == 17 else 1))

# ponti tra un giro e l'altro: e' qui che nascono i buchi della rete
for _ in range(80):
    A = ARMS[R.randrange(NA)]
    s = R.uniform(0.1, 0.9)
    p0, th0, r0 = arm_pt(A, s)
    # cerca il punto piu' vicino sugli altri filamenti, un giro piu' fuori o piu' dentro
    best = None
    for B in ARMS:
        if B is A: continue
        for k in range(120):
            sb = k / 119
            pb, _, rb = arm_pt(B, sb)
            dd = math.dist(p0, pb)
            if 0.05 < dd < 0.17 and (best is None or dd < best[0]): best = (dd, pb, B)
    if not best: continue
    _, pb, B = best
    w = min(A['th'], B['th']) * R.uniform(0.5, 0.8)
    for k in range(14):
        u = (k + 0.5) / 14
        ball(tuple(a + (b - a) * u for a, b in zip(p0, pb)), w * (0.85 + 0.25 * math.sin(u * math.pi)))

# ------------------------------------------------------------------ gocce (mesh vere, centro noto)
DROPS = []
for A in ARMS:                                  # in fila dopo la punta di ogni filamento
    for j in range(3):
        s = A['end'] + 0.035 + 0.05 * j
        p, _, _ = arm_pt(A, s)
        DROPS.append((p[0], p[1], A['th'] * (0.6 - 0.12 * j)))
while len(DROPS) < 95:                          # sparse attorno, piu' fitte verso fuori
    r = 0.55 + 0.75 * R.random() ** 0.7; a = R.uniform(0, TAU)
    DROPS.append((math.cos(a) * r, math.sin(a) * r, R.uniform(0.01, 0.032) * (1.25 if r > 1 else 1)))

bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
ICO_V = np.array([v.co[:] for v in bm.verts]); ICO_F = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()

# ------------------------------------------------------------------ dalla metaball alla mesh
dg = bpy.context.evaluated_depsgraph_get()
ev = web.evaluated_get(dg)
tmp = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=False, depsgraph=dg)
mo = bpy.data.objects.new('rete-mesh', tmp); sc.collection.objects.link(mo)
mo.scale = web.scale
dec = mo.modifiers.new('leggera', 'DECIMATE'); dec.ratio = min(1.0, 30000 / max(len(tmp.polygons), 1))
dg = bpy.context.evaluated_depsgraph_get()
me = mo.evaluated_get(dg).to_mesh()
me.calc_loop_triangles()
V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3) * np.array(mo.scale)
T = np.empty(len(me.loop_triangles) * 3, dtype=np.int64); me.loop_triangles.foreach_get('vertices', T)
mo.evaluated_get(dg).to_mesh_clear()
V[:, 2] += 0.016                                 # appoggiato sull'impasto
print('rete', len(V), 'vertici', len(T) // 3, 'triangoli')

pos = [V]; idx = [T]; cen = [np.zeros((len(V), 3))]
off = len(V)
for (x, y, rad) in DROPS:
    v = ICO_V * rad * np.array([1, 1, 0.75]) + np.array([x, y, 0.016 + rad * 0.5])
    pos.append(v); idx.append((ICO_F + off).ravel()); cen.append(np.tile([x, y, 1.0], (len(v), 1)))
    off += len(v)
P = np.concatenate(pos); I = np.concatenate(idx); C = np.concatenate(cen)

# ------------------------------------------------------------------ esporta (web: Y in alto, Z = -Y di Blender)
Pw = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype(np.float32)
Cw = np.stack([C[:, 0], -C[:, 1], C[:, 2]], 1).astype(np.float32)
it = np.uint16 if len(Pw) < 65536 else np.uint32
Q = 16000.0   # posizioni e centri in int16 (passo 0,06 mm): file meta' piu' leggero
assert np.abs(Pw).max() * Q < 32767
d = {'q': Q, 'p': base64.b64encode(np.round(Pw * Q).astype(np.int16).tobytes()).decode(),
     'c': base64.b64encode(np.round(Cw * Q).astype(np.int16).tobytes()).decode(),
     'i': base64.b64encode(I.astype(it).tobytes()).decode(), 'it': 16 if it == np.uint16 else 32}
out = ROOT / 'media/strati-js/pomodoro-spirale.js'
out.write_text(f'(window.__S3=window.__S3||{{}})["pomodoro-spirale"]={json.dumps(d)};\n')
print('scritto', out, len(Pw), 'vertici', len(I) // 3, 'triangoli', out.stat().st_size // 1024, 'KB')

# ------------------------------------------------------------------ anteprima
if PREVIEW:
    web.hide_render = True
    full = bpy.data.meshes.new('anteprima'); full.from_pydata(P.tolist(), [], I.reshape(-1, 3).tolist())
    for p in full.polygons: p.use_smooth = True
    fo = bpy.data.objects.new('anteprima', full); sc.collection.objects.link(fo)
    mo.hide_render = True
    mat = bpy.data.materials.new('pomodoro')
    if not mat.node_tree: mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.2, 0.006, 0.007, 1)
    b.inputs['Roughness'].default_value = 0.14
    b.inputs['Subsurface Weight'].default_value = 0.4
    b.inputs['Subsurface Radius'].default_value = (0.5, 0.06, 0.04)
    b.inputs['Subsurface Scale'].default_value = 0.04
    b.inputs['Coat Weight'].default_value = 0.7
    full.materials.append(mat)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.006, 0.03, 0.04, 1)
    for n, (e, loc, col) in {'key': (600, (-2, -2.5, 3.5), (1, .95, .9)), 'rim': (700, (2.5, 2.5, 1.5), (0.8, 0.95, 1))}.items():
        Lo = bpy.data.objects.new(n, bpy.data.lights.new(n, 'AREA')); Lo.data.energy = e; Lo.data.size = 2.5; Lo.data.color = col
        Lo.location = loc; sc.collection.objects.link(Lo); Lo.constraints.new('TRACK_TO').target = fo
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 40; cam.location = (0, -3.0, 2.0); cam.constraints.new('TRACK_TO').target = fo
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try: sc.render.engine = eng; break
        except TypeError: pass
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.render.filepath = str(PREVIEW)
    bpy.ops.render.render(write_still=True)
    print('anteprima', PREVIEW)
