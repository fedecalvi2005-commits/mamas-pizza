"""Mama's Pizza – sugo in volo a filamenti (come a meta' del video di riferimento Gemini).

Il pomodoro lanciato in tondo: grossi filamenti lucidi che girano a spirale,
si fondono in una rete con dei buchi e in punta si spezzano in file di gocce
(come un getto di liquido vero). Fatto con le metaball di Blender: le "perle"
messe lungo ogni filamento si fondono da sole in un liquido continuo.

Uso:
  blender -b --factory-startup -P tools/sugo-filamenti-blender.py -- <cartella uscita> [--frames N] [--still F]
--still F rende solo il fotogramma F (prova veloce).
"""
import sys, math, pathlib, random
import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = pathlib.Path(argv[0]).resolve() if argv else pathlib.Path('render').resolve()
NFR = int(argv[argv.index('--frames') + 1]) if '--frames' in argv else 120
STILL = int(argv[argv.index('--still') + 1]) if '--still' in argv else None
FPS = 24
TAU = math.pi * 2
R = random.Random(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = FPS
sc.frame_start, sc.frame_end = 0, NFR - 1

# ------------------------------------------------------------------ filamenti
NS = 16
STR = []
for i in range(NS):
    STR.append(dict(
        a=i / NS * TAU + R.uniform(-0.2, 0.2),   # dove parte
        span=R.uniform(1.6, 2.6),                # quanto gira
        r0=R.uniform(0.2, 0.4), grow=R.uniform(1.0, 1.5),
        th=R.uniform(0.036, 0.058),               # spessore
        z=R.uniform(-0.05, 0.05), ph=R.uniform(0, TAU),
        brk=R.uniform(0.84, 0.93),                # da dove si spezza in gocce
    ))
# ponti tra filamenti vicini: fanno la rete con i buchi
BR = [(i, (i + 1) % NS, R.uniform(0.02, 0.6), R.uniform(-0.05, 0.12)) for i in range(NS) for _ in range(4)]
PER = 150   # perle per filamento
PBR = 16    # perle per ponte
NFREE = 26  # gocce libere

def strand_point(S, s, t):
    """punto e spessore del filamento S a parametro s (0 = centro, 1 = punta) al tempo t (s)"""
    th = S['a'] + 0.55 * t + s * S['span'] * (1 + 0.05 * t)      # tutto gira
    r = S['r0'] + s * S['grow'] * (1 + 0.12 * t) + 0.04 * math.sin(3 * s + S['ph'] + t)
    z = S['z'] * (1 + s) + 0.07 * math.sin(4 * s + S['ph'] + 1.3 * t) + 0.04 * math.sin(2 * th)
    rad = S['th'] * (1 + 0.4 * math.sin(17 * s + S['ph'] * 3 + 2.2 * t) + 0.25 * math.sin(41 * s - S['ph'] + 3.1 * t)) * (1 - 0.4 * s)
    return (math.cos(th) * r, math.sin(th) * r, z), rad

def layout(t):
    """tutte le perle (posizione, raggio) al tempo t"""
    out = []
    for S in STR:
        b = S['brk'] - 0.012 * t                           # col tempo si spezza di piu'
        for k in range(PER):
            s = k / (PER - 1)
            p, rad = strand_point(S, s, t)
            if s > b:
                # oltre il punto di rottura: perle che si stringono e poi gocce staccate
                u = (s - b) / (1 - b)
                bead = 0.5 + 0.5 * math.cos(u * 26 * math.pi)  # perline sul filo
                rad *= (1 - 0.55 * u) * (0.25 + 0.75 * bead ** 2)
                if bead < 0.55: rad *= 0.05 + 0.4 * (1 - u)    # il filo tra le perle si assottiglia
            out.append((p, rad))
    for (i, j, s, w) in BR:
        p1, r1 = strand_point(STR[i], s, t); p2, r2 = strand_point(STR[j], s + w, t)
        d = math.dist(p1, p2)
        k_on = 1.0 if d < 0.5 else max(0.0, 1 - (d - 0.5) / 0.2)  # i ponti si strappano quando si allontanano
        for k in range(PBR):
            u = (k + 0.5) / PBR
            p = tuple(a + (b2 - a) * u for a, b2 in zip(p1, p2))
            out.append((p, min(r1, r2) * 1.05 * k_on * (0.75 + 0.25 * math.sin(u * math.pi))))
    for k in range(NFREE):
        S = STR[k % NS]
        s = 1.0 + 0.05 + 0.07 * (k // NS) + 0.02 * math.sin(t + k)
        p, _ = strand_point(S, s, t)
        out.append(((p[0], p[1], p[2] + 0.05 * math.sin(k * 1.7 + t)), 0.018 + 0.012 * ((k * 7) % 5) / 4))
    return out

mb = bpy.data.metaballs.new('sugo')
mb.resolution = 0.03; mb.render_resolution = 0.008; mb.threshold = 0.6
ob = bpy.data.objects.new('sugo', mb); sc.collection.objects.link(ob)
ob.rotation_euler = (math.radians(-32), math.radians(8), 0)
N0 = len(layout(0))
ELS = [mb.elements.new(type='BALL') for _ in range(N0)]
for e in ELS: e.stiffness = 2.0

def update(t):
    for e, (p, rad) in zip(ELS, layout(t)):
        e.co = p
        e.radius = max(rad, 1e-4) * 1.55   # raggio d'influenza ~ raggio visibile
        e.hide = rad < 0.004

def on_frame(scene, depsgraph=None):
    update((scene.frame_current + scene.frame_subframe) / FPS)
bpy.app.handlers.frame_change_pre.append(on_frame)

# ------------------------------------------------------------------ materiale: pomodoro lucido
mat = bpy.data.materials.new('pomodoro')
nt = mat.node_tree if mat.node_tree else None
if nt is None:
    mat.use_nodes = True; nt = mat.node_tree
b = nt.nodes['Principled BSDF']
b.inputs['Base Color'].default_value = (0.26, 0.008, 0.008, 1)
b.inputs['Roughness'].default_value = 0.12
b.inputs['Subsurface Weight'].default_value = 0.5
b.inputs['Subsurface Radius'].default_value = (0.5, 0.06, 0.04)
b.inputs['Subsurface Scale'].default_value = 0.05
b.inputs['Coat Weight'].default_value = 0.6
b.inputs['Coat Roughness'].default_value = 0.05
# un filo di grana del pomodoro (bump)
nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 60
bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.08
nt.links.new(nz.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
mb.materials.append(mat)

# ------------------------------------------------------------------ fondo: quello del menu' del sito
# Il liquido si rende su sfondo trasparente; dietro va lo sfondo di .menu-stage
# (css/strati-3d.css) ricostruito pixel per pixel: muro rosso a 160 gradi, griglia
# da 38 px, bancone scuro dal 47% in giu', alone caldo del forno al centro.
w = bpy.data.worlds.new('w'); sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.045, 0.01, 0.008, 1)   # riflessi caldi
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
sc.render.film_transparent = True

def site_background(path, W=1280, H=720):
    import numpy as np
    def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
    y, x = np.mgrid[0:H, 0:W].astype(float) + 0.5
    a = math.radians(160); dx, dy = math.sin(a), -math.cos(a)
    L = abs(W * dx) + abs(H * dy)
    t = ((x - W / 2) * dx + (y - H / 2) * dy) / L + 0.5
    def ramp(t, stops):
        out = np.zeros(t.shape + (len(stops[0][1]),))
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            m = (t >= t0) & (t <= t1); u = ((t - t0) / max(t1 - t0, 1e-6))[m][:, None]
            out[m] = np.array(c0) * (1 - u) + np.array(c1) * u
        out[t < stops[0][0]] = stops[0][1]; out[t > stops[-1][0]] = stops[-1][1]
        return out
    col = ramp(t, [(0, hexc('#b3141c')), (0.6, hexc('#7e0b10')), (1, hexc('#5a070b'))])
    grid = ((np.floor(x) % 38 == 0) | (np.floor(y) % 38 == 0))[..., None]
    col = np.where(grid, col * 0.65, col)
    def over(col, rgba):
        a = rgba[..., 3:4]; return col * (1 - a) + rgba[..., :3] * a
    d1, d2 = hexc('#17110e'), hexc('#0f0b09'); k = (10 / 255, 4 / 255, 3 / 255)
    col = over(col, ramp(y / H, [(0, (*k, 0.15)), (0.46, (*k, 0.55)), (0.47, (*d1, 1)), (1, (*d2, 1))]))
    rr = np.sqrt(((x - 0.5 * W) / (0.7 * W)) ** 2 + ((y - 0.62 * H) / (0.55 * H)) ** 2)
    glow = np.clip(1 - rr / 0.7, 0, 1)[..., None] * 0.22
    col = col * (1 - glow) + np.array([1, 190 / 255, 120 / 255]) * glow
    img = bpy.data.images.new('fondo', W, H, alpha=True)
    px = np.concatenate([col, np.ones((H, W, 1))], 2)[::-1].astype(np.float32)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = str(path); img.file_format = 'PNG'; img.save()

# ------------------------------------------------------------------ luci e camera
def area(name, energy, loc, size, col=(1, 1, 1)):
    L = bpy.data.objects.new(name, bpy.data.lights.new(name, 'AREA'))
    L.data.energy = energy; L.data.size = size; L.data.color = col; L.location = loc
    sc.collection.objects.link(L); L.constraints.new('TRACK_TO').target = ob
area('key', 700, (-2.5, -3.0, 3.2), 2.5, (1, 0.95, 0.9))
area('rim', 1100, (2.8, 2.8, 1.2), 2.0, (1.0, 0.72, 0.45))   # controluce caldo: la luce del forno del sito
area('fill', 120, (0, -4, -1.5), 4, (1, 0.85, 0.8))

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 38
cam.location = (-0.75, -3.9, 0.8)
tgt = bpy.data.objects.new('mira', None); tgt.location = (0.25, 0.1, 0.15); sc.collection.objects.link(tgt)
cam.constraints.new('TRACK_TO').target = tgt
cam.data.dof.use_dof = True; cam.data.dof.focus_object = tgt; cam.data.dof.aperture_fstop = 1.2

for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: sc.render.engine = eng; break
    except TypeError: pass
try:
    sc.eevee.taa_render_samples = 32
except AttributeError: pass
sc.render.use_motion_blur = True
sc.render.motion_blur_shutter = 0.5
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.view_settings.look = 'AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [i.identifier for i in sc.view_settings.bl_rna.properties['look'].enum_items] else 'None'

OUT.mkdir(parents=True, exist_ok=True)
if not (OUT / 'fondo.png').exists(): site_background(OUT / 'fondo.png')
PART = [int(x) for x in argv[argv.index('--part') + 1].split('/')] if '--part' in argv else [0, 1]   # es. 0/2 e 1/2: due Blender in parallelo
frames = [STILL] if STILL is not None else range(PART[0], NFR, PART[1])
for f in frames:
    sc.frame_set(f)
    sc.render.filepath = str(OUT / f'f{f:04d}.png')
    bpy.ops.render.render(write_still=True)
print('fatto', OUT, len(ELS), 'perle')
