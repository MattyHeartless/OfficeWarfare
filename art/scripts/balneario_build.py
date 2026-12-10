"""Balneario del team building: terreno, albercas y construcciones (sin objetos sueltos).

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P art/scripts/balneario_build.py

Plano de 50 x 36 m, x al este, y al norte, z arriba. El piso del terreno esta en z = 0.
Sale art/export/OWBalneario.glb y balneario.json (colisiones, apariciones y volumenes de agua).
"""
import json
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

SRC = os.path.expanduser("~/Documents/codeprojects/OfficeWarfare/art/scripts/")
ROOT = os.path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
TEX, EXP, PREVIEW = f"{ROOT}/textures/balneario", f"{ROOT}/export", f"{ROOT}/preview/balneario"
for d in (TEX, EXP, PREVIEW, f"{ROOT}/blender"):
    os.makedirs(d, exist_ok=True)
exec(open(SRC + "level_lib.py").read())

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene
set_floor(0)
spawns, water = [], []

# ---------------------------------------------------------------- materiales
PALETTE = {  # color, rugosidad, metal, emision
    "blanco": ((0.82, 0.82, 0.80), 0.55), "negro_mate": ((0.018, 0.018, 0.02), 0.6),
    "metal": ((0.45, 0.47, 0.5), 0.3, 0.8), "metal_oscuro": ((0.09, 0.095, 0.11), 0.45, 0.7),
    "rojo": ((0.62, 0.03, 0.02), 0.35), "azul": ((0.02, 0.2, 0.62), 0.35),
    "amarillo": ((0.9, 0.58, 0.01), 0.4), "naranja": ((0.85, 0.22, 0.01), 0.4),
    "verde": ((0.04, 0.36, 0.1), 0.45), "turquesa": ((0.01, 0.45, 0.45), 0.4),
    "rosa": ((0.85, 0.2, 0.42), 0.45), "madera_oscura": ((0.14, 0.06, 0.025), 0.6),
    "tronco": ((0.2, 0.11, 0.05), 0.9), "hoja": ((0.03, 0.3, 0.04), 0.8),
    "hoja_clara": ((0.12, 0.45, 0.05), 0.8), "coco": ((0.12, 0.06, 0.02), 0.8),
    "pared": ((0.85, 0.68, 0.42), 0.9), "pared_azul": ((0.18, 0.46, 0.6), 0.9),
    "pared_coral": ((0.75, 0.25, 0.16), 0.9), "barda": ((0.7, 0.62, 0.45), 0.95),
    "techo": ((0.45, 0.1, 0.04), 0.75), "ladrillo": ((0.4, 0.11, 0.05), 0.9),
    "piedra": ((0.62, 0.6, 0.55), 0.8), "vidrio": ((0.35, 0.6, 0.75), 0.05),
    "luz_calida": ((0.9, 0.7, 0.3), 0.5, 0.0, (1.0, 0.65, 0.2)),
    "agua": ((0.04, 0.5, 0.65), 0.04),
}
materials, textures = {}, {}


def save_image(name, rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True)
    buf = np.ones((h, w, 4), np.float32)
    buf[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(buf.ravel())
    img.filepath_raw = f"{TEX}/{name}.png"
    img.file_format = "PNG"
    img.save()
    return img


def make_textures():
    """Colores en sRGB; cada textura cubre 2 x 2 metros."""
    n = 256
    r = np.random.default_rng(7)
    yy, xx = np.mgrid[0:n, 0:n]
    fine = r.random((n, n)).astype(np.float32) - 0.5
    coarse = np.kron(r.random((16, 16)), np.ones((16, 16))) - 0.5

    def col(base, grain=0.06, blot=0.0):
        a = np.ones((n, n, 3), np.float32) * np.array(base, np.float32)
        return a + (fine * grain + coarse * blot)[..., None]

    def tiles(base, size, joint, vary=0.06):
        a = col(base, 0.03)
        shade = r.random((n // size, n // size)) - 0.5
        a += np.kron(shade, np.ones((size, size)))[..., None] * vary
        a[(xx % size < 2) | (yy % size < 2)] = joint
        return a

    out = {
        "pasto": col((0.32, 0.55, 0.20), 0.14, 0.07),
        "arena": col((0.86, 0.74, 0.50), 0.12, 0.04),
        "adoquin": tiles((0.80, 0.66, 0.50), 64, (0.62, 0.5, 0.38), 0.12),
        "azulejo": tiles((0.45, 0.82, 0.88), 32, (0.85, 0.95, 0.97), 0.08),
        "azulejo_hondo": tiles((0.10, 0.42, 0.68), 32, (0.55, 0.75, 0.88), 0.08),
        "madera": col((0.62, 0.40, 0.22), 0.08),
        "paja": col((0.72, 0.56, 0.26), 0.25, 0.1),
    }
    for k in range(8):
        out["madera"][k * 32:k * 32 + 2] *= 0.6
    out["madera"] += (np.sin(xx * 0.35 + coarse * 8) * 0.025)[..., None]
    out["paja"] += (np.sin(xx * 1.9 + coarse * 12) * 0.09)[..., None]
    textures.update({k: save_image(k, v) for k, v in out.items()})


def material(name):
    if name in materials:
        return materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    spec = PALETTE.get(name, ((0.8, 0.8, 0.8), 0.85))
    color, rough = spec[0], spec[1]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if len(spec) > 2:
        b.inputs["Metallic"].default_value = spec[2]
    if len(spec) > 3:
        b.inputs["Emission Color"].default_value = (*spec[3], 1)
        b.inputs["Emission Strength"].default_value = 1.0
    alpha = {"vidrio": 0.3, "agua": 0.48}.get(name)
    if alpha:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    if name in textures:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = textures[name]
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
        color = tuple(np.array(textures[name].pixels[:3]) ** 2.2)
    m.diffuse_color = (*color, alpha or 1)
    m.use_backface_culling = False
    materials[name] = m
    return m


# ------------------------------------------------------------------ ayudas
def slab(mat, x0, y0, x1, y1, z0, z1, col=False):
    box(mat, (x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0)
    if col:
        solid(x0, y0, z0, x1, y1, z1)


def sign(text, x, y, z, facing, size=0.4, color="blanco", back="metal_oscuro", pad=0.15):
    """Letrero con letras de verdad. facing: 'S', 'N', 'E' u 'O' (hacia donde se lee)."""
    curve = bpy.data.curves.new("letras", "FONT")
    curve.body, curve.size = text, size
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    temp = bpy.data.objects.new("letras", curve)
    scene.collection.objects.link(temp)
    mesh = bpy.data.meshes.new_from_object(temp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    angle = {"S": 0, "E": 90, "N": 180, "O": 270}[facing]
    turn = Matrix.Rotation(math.radians(angle), 3, "Z") @ Matrix.Rotation(math.radians(90), 3, "X")
    center = Vector((x, y, z))
    out = Matrix.Rotation(math.radians(angle), 3, "Z") @ Vector((0, -1, 0))
    push(color, [center + turn @ v.co + out * 0.045 for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons])
    if back:
        xs, ys = [v.co.x for v in mesh.vertices], [v.co.y for v in mesh.vertices]
        w, h = max(xs) - min(xs) + pad * 2, max(ys) - min(ys) + pad * 2
        box(back, x, y, z - h / 2, w, 0.06, h, rz=angle)
    bpy.data.objects.remove(temp)
    bpy.data.meshes.remove(mesh)


def spawn(x, y, z=0.0):
    spawns.append({"piso": 0, "pos": [x, z, -y]})


def volume(name, x0, y0, x1, y1, floor, surface=-0.15):
    slab("agua", x0, y0, x1, y1, surface - 0.005, surface)
    water.append({"nombre": name, "superficie": surface, "caja": [x0, floor, -y1, x1, surface, -y0]})


def ground(area, holes, regions):
    """Terreno partido en rectangulos, dejando los huecos de las albercas."""
    boxes = holes + [r[1] for r in regions]
    xs = sorted({area[0], area[2], *(b[0] for b in boxes), *(b[2] for b in boxes)})
    ys = sorted({area[1], area[3], *(b[1] for b in boxes), *(b[3] for b in boxes)})
    inside = lambda b, x, y: b[0] < x < b[2] and b[1] < y < b[3]
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            if any(inside(h, cx, cy) for h in holes):
                continue
            mat = next((m for m, r in regions if inside(r, cx, cy)), "pasto")
            slab(mat, x0, y0, x1, y1, -0.12, 0.0)
            solid(x0, y0, -3.5, x1, y1, 0.0)


def basin(x0, y0, x1, y1, depth, mat, coping=True):
    """Paredes de azulejo y borde de piedra de una alberca."""
    t = 0.04
    for a in ((x0, y0, x1, y0 + t), (x0, y1 - t, x1, y1), (x0, y0, x0 + t, y1), (x1 - t, y0, x1, y1)):
        slab(mat, a[0], a[1], a[2], a[3], -depth, -0.02)
    if coping:
        c = 0.3
        for a in ((x0 - c, y0 - c, x1 + c, y0), (x0 - c, y1, x1 + c, y1 + c), (x0 - c, y0, x0, y1), (x1, y0, x1 + c, y1)):
            slab("piedra", a[0], a[1], a[2], a[3], 0.0, 0.05)


def stairs(mat, x0, y0, x1, y1, low, high, rise_to, base=None):
    """Escalones de 0.2 m como maximo que suben de `low` a `high` hacia rise_to (N, S, E, O)."""
    count = max(1, math.ceil((high - low) / 0.2 - 1e-6))
    base = low if base is None else base
    for i in range(count):
        top = low + (high - low) * (i + 1) / count
        a, b = i / count, (i + 1) / count
        if rise_to == "E":
            slab(mat, x0 + (x1 - x0) * a, y0, x0 + (x1 - x0) * b, y1, base, top, col=True)
        elif rise_to == "O":
            slab(mat, x1 - (x1 - x0) * b, y0, x1 - (x1 - x0) * a, y1, base, top, col=True)
        elif rise_to == "N":
            slab(mat, x0, y0 + (y1 - y0) * a, x1, y0 + (y1 - y0) * b, base, top, col=True)
        else:
            slab(mat, x0, y1 - (y1 - y0) * b, x1, y1 - (y1 - y0) * a, base, top, col=True)


def rail(x0, y0, x1, y1, z, h=1.0, mat="blanco"):
    length = math.hypot(x1 - x0, y1 - y0)
    n = max(1, int(length / 0.9))
    for i in range(n + 1):
        box(mat, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, z, 0.07, 0.07, h)
    for level in (h * 0.55, h):
        slab(mat, min(x0, x1) - 0.035, min(y0, y1) - 0.035, max(x0, x1) + 0.035, max(y0, y1) + 0.035, z + level - 0.05, z + level)
    solid(min(x0, x1) - 0.05, min(y0, y1) - 0.05, z, max(x0, x1) + 0.05, max(y0, y1) + 0.05, z + h)


def wall(mat, x0, y0, x1, y1, h=3.0, doors=(), t=0.2):
    """Muro recto con vanos. doors: (desde, hasta) a lo largo del eje del muro."""
    along_x = abs(x1 - x0) >= abs(y1 - y0)
    start, end = (x0, x1) if along_x else (y0, y1)
    cuts = [start, *[v for d in doors for v in d], end]
    piece = (lambda a, b, z0, z1: slab(mat, a, y0 - t / 2, b, y0 + t / 2, z0, z1, col=True)) if along_x else \
            (lambda a, b, z0, z1: slab(mat, x0 - t / 2, a, x0 + t / 2, b, z0, z1, col=True))
    for a, b in zip(cuts[::2], cuts[1::2]):
        if b - a > 0.01:
            piece(a, b, 0, h)
    for a, b in doors:
        if h > 2.4:
            piece(a, b, 2.4, h)


def palm(x, y, h=4.2, lean=0.5, turn=0.0):
    segments = 6
    for i in range(segments):
        k = i / segments
        cyl("tronco", x + math.cos(turn) * lean * k * k, y + math.sin(turn) * lean * k * k, h * k, 0.2 - 0.08 * k, h / segments + 0.04, 8)
    tx, ty = x + math.cos(turn) * lean, y + math.sin(turn) * lean
    for i in range(8):
        a = i / 8 * math.tau + turn
        mid = (tx + math.cos(a) * 1.1, ty + math.sin(a) * 1.1, h + 0.25)
        tip = (tx + math.cos(a) * 2.2, ty + math.sin(a) * 2.2, h - 0.45)
        side = Vector((-math.sin(a), math.cos(a), 0)) * 0.38
        for s in (side, -side):
            tri_prism("hoja" if i % 2 else "hoja_clara", [(tx, ty, h), (mid[0] + s.x, mid[1] + s.y, mid[2]), tip], 0.03)
    for i in range(3):
        ball("coco", tx + math.cos(i * 2.1) * 0.18, ty + math.sin(i * 2.1) * 0.18, h - 0.15, 0.14)
    solid(x - 0.2, y - 0.2, 0, x + 0.2, y + 0.2, 2.5)


def bush(x, y, s=1.0):
    for i in range(5):
        a = i / 5 * math.tau
        ball("hoja" if i % 2 else "hoja_clara", x + math.cos(a) * 0.32 * s, y + math.sin(a) * 0.32 * s, 0.28 * s, 0.34 * s)
    ball("hoja", x, y, 0.5 * s, 0.4 * s)
    for i in range(6):
        ball("rosa", x + math.cos(i * 1.1) * 0.35 * s, y + math.sin(i * 1.1) * 0.35 * s, (0.55 + 0.1 * (i % 2)) * s, 0.07 * s)
    solid(x - 0.5 * s, y - 0.5 * s, 0, x + 0.5 * s, y + 0.5 * s, 0.8 * s)


def palapa(x, y, r=2.0, hammock=False):
    cyl("tronco", x, y, 0, 0.14, 2.7, 10)
    solid(x - 0.16, y - 0.16, 0, x + 0.16, y + 0.16, 2.7)
    cyl("paja", x, y, 2.25, r, 0.55, 18, r2=r * 0.55)
    cyl("paja", x, y, 2.72, r * 0.68, 0.7, 18, r2=0.08)
    cyl("madera", x, y, 0.72, 0.75, 0.07, 18)
    solid(x - 0.55, y - 0.55, 0, x + 0.55, y + 0.55, 0.79)
    if hammock:
        hx = x + r + 0.5
        for dy in (-1.5, 1.5):
            cyl("tronco", hx, y + dy, 0, 0.1, 1.35, 8)
            solid(hx - 0.1, y + dy - 0.1, 0, hx + 0.1, y + dy + 0.1, 1.35)
        for i in range(10):
            k = -1 + (i + 0.5) / 5
            box(("rojo", "amarillo", "turquesa")[i % 3], hx, y + k * 1.35, 0.55 + 0.6 * k * k, 0.7, 0.28, 0.03, rx=math.degrees(math.atan(0.9 * k)))


# ================================================================== terreno
make_textures()
AREA = (-25, -18, 25, 18)
POOL = (-14, -6, 10, 9.2)
RIVER = (-7, -10.7, 10, -7.2)
KIDS = (-14, 10.8, -3.6, 16.6)
ground(AREA, [POOL, RIVER, KIDS], [
    ("arena", (12, -17, 23.5, -12.4)),
    ("adoquin", (-15.6, -11.9, 11.4, 10.6)),
    ("adoquin", (11.4, -11.9, 24, 7)),
    ("adoquin", (-3, 10.6, 11.4, 17.6)),
    ("adoquin", (-1.5, -17.8, 5.5, -11.9)),
])

# ------------------------------------------------------- alberca principal
px0, py0, px1, py1 = POOL
slab("azulejo", px0, py0, -2, py1, -1.4, -1.2, col=True)
slab("azulejo_hondo", -2, py0, px1, py1, -3.2, -3.0, col=True)
basin(*POOL, 3.0, "azulejo")
for a in ((-2, py0, px1, py0 + 0.05), (-2, py1 - 0.05, px1, py1), (px1 - 0.05, py0, px1, py1)):
    slab("azulejo_hondo", a[0], a[1], a[2], a[3], -3.0, -1.2)
stairs("azulejo", -2, py0 + 0.05, 1.2, py1 - 0.05, -3.0, -1.2, "O", base=-3.0)
stairs("azulejo", px0, py0, px0 + 2.1, py0 + 3.0, -1.2, 0.0, "O")       # salida de la parte baja
stairs("azulejo_hondo", 5.2, py0, px1, py0 + 2.0, -3.0, 0.0, "E")      # salida de la parte honda
volume("alberca", *POOL, -3.0)
for y in (-0.8, 2.4, 5.6):                                             # carriles en el fondo
    slab("azulejo_hondo", px0 + 2.4, y - 0.12, -2.2, y + 0.12, -1.2, -1.195)
    slab("blanco", 1.6, y - 0.12, px1 - 0.4, y + 0.12, -3.0, -2.995)
for x, y in ((3.5, 3.0), (7.5, 6.8)):                                  # columnas hundidas para esconderse
    slab("piedra", x - 0.4, y - 0.4, x + 0.4, y + 0.4, -3.0, -1.5, col=True)
for x in (4.0, 7.0):                                                   # trampolines
    slab("metal", x - 0.45, 9.5, x + 0.45, 10.2, 0.0, 0.35, col=True)
    slab("azul", x - 0.3, 7.7, x + 0.3, 10.0, 0.35, 0.42, col=True)
for x, y in ((px0 + 0.1, 4.0), (px1 - 0.1, 1.0)):                      # escaleras metalicas (adorno)
    for dy in (-0.25, 0.25):
        slab("metal", x - 0.03, y + dy - 0.03, x + 0.03, y + dy + 0.03, -1.0, 0.85)
    for k in range(4):
        slab("metal", x - 0.04, y - 0.25, x + 0.04, y + 0.25, -0.9 + k * 0.28, -0.86 + k * 0.28)
sign("1.20 m", -8, py0 - 0.7, 0.45, "S", 0.34, "azul", "blanco")
sign("3.00 m", 5, py1 + 0.9, 0.45, "S", 0.34, "rojo", "blanco")
for x, y, face in ((-15.1, 0.5, "E"), (10.9, -2.5, "O")):
    slab("metal", x - 0.04, y - 0.04, x + 0.04, y + 0.04, 0, 1.4, col=True)
sign("PROHIBIDO CLAVADOS\nSIN FORMATO F-27", -15.1, 0.5, 1.7, "E", 0.2, "blanco", "rojo")
sign("NO CORRER\n(excepto del jefe)", 10.9, -2.5, 1.7, "O", 0.2, "metal_oscuro", "amarillo")
# silla del salvavidas
for dx in (-0.45, 0.45):
    for dy in (-0.45, 0.45):
        slab("blanco", -6 + dx - 0.05, 10.05 + dy * 0.6 - 0.05, -6 + dx + 0.05, 10.05 + dy * 0.6 + 0.05, 0, 1.8)
slab("rojo", -6.55, 9.65, -5.45, 10.45, 1.8, 1.9)
slab("rojo", -6.55, 10.35, -5.45, 10.45, 1.9, 2.6)
solid(-6.55, 9.65, 0, -5.45, 10.45, 1.9)

# ------------------------------------------------------------- rio y puente
rx0, ry0, rx1, ry1 = RIVER
slab("azulejo", rx0, ry0, rx1, ry1, -1.1, -0.9, col=True)
basin(*RIVER, 0.9, "azulejo")
stairs("azulejo", rx0, ry0, rx0 + 1.5, ry1, -0.9, 0.0, "O")
stairs("azulejo", rx1 - 1.5, ry0, rx1, ry1, -0.9, 0.0, "E")
volume("rio", *RIVER, -0.9)
slab("madera", 1.0, ry0 - 0.5, 3.2, ry1 + 0.5, 0.0, 0.16, col=True)
for x in (1.05, 3.15):
    rail(x, ry0 - 0.2, x, ry1 + 0.2, 0.16, 0.9, "madera_oscura")

# ------------------------------------------------------------ chapoteadero
kx0, ky0, kx1, ky1 = KIDS
slab("azulejo", kx0, ky0, kx1, ky1, -0.6, -0.4, col=True)
basin(*KIDS, 0.4, "azulejo")
for a in ((kx0, ky0, kx1, ky0 + 0.35), (kx0, ky1 - 0.35, kx1, ky1), (kx0, ky0 + 0.35, kx0 + 0.35, ky1 - 0.35), (kx1 - 0.35, ky0 + 0.35, kx1, ky1 - 0.35)):
    slab("azulejo", a[0], a[1], a[2], a[3], -0.4, -0.2, col=True)
volume("chapoteadero", *KIDS, -0.4, -0.08)
cyl("amarillo", -8.8, 13.7, -0.4, 0.14, 2.4, 10)                       # hongo de agua
cyl("rojo", -8.8, 13.7, 1.9, 1.3, 0.45, 18, r2=0.25)
for i in range(7):
    ball("blanco", -8.8 + math.cos(i * 0.9) * 0.8, 13.7 + math.sin(i * 0.9) * 0.8, 2.17, 0.14, 0.4)
solid(-8.95, 13.55, -0.4, -8.65, 13.85, 2.0)

# ================================================================ escenario
stairs("madera", 1.5, 10.9, 5.5, 11.9, 0.0, 0.8, "N")
slab("madera", -1.6, 11.9, 8.6, 16.4, 0.0, 0.8, col=True)
slab("pared_azul", -1.8, 16.4, 8.8, 16.8, 0.0, 4.2, col=True)
sign("SOMOS UNA FAMILIA", 3.5, 16.35, 3.35, "S", 0.72, "blanco", "rosa", 0.25)
sign("TEAM BUILDING 2026 · asistencia obligatoria", 3.5, 16.35, 2.35, "S", 0.3, "metal_oscuro", "amarillo")
for x in (-1.3, 8.3):
    for k in range(3):
        slab("negro_mate", x - 0.45, 11.95, x + 0.45, 12.65, 0.8 + k * 0.62, 1.38 + k * 0.62)
        cyl("metal_oscuro", x, 11.92, 1.09 + k * 0.62, 0.2, 0.08, 12, axis="Y")
    solid(x - 0.45, 11.95, 0.8, x + 0.45, 12.65, 2.64)
    slab("metal", x - 0.07, 12.9, x + 0.07, 13.04, 0.8, 4.3, col=True)
slab("metal", -1.4, 12.9, 8.4, 13.04, 4.3, 4.44)
for i in range(6):
    x = -0.4 + i * 1.6
    cyl("metal_oscuro", x, 12.97, 4.0, 0.18, 0.3, 10, r2=0.1)
    ball("luz_calida", x, 12.97, 3.99, 0.11)

# ======================================================== torre de toboganes
deck = 4.8
slab("madera", 17.4, 12.6, 22.2, 16.8, deck - 0.2, deck, col=True)
for x in (17.55, 22.05):
    for y in (12.75, 16.65):
        slab("metal", x - 0.12, y - 0.12, x + 0.12, y + 0.12, 0, deck - 0.2, col=True)
        slab("metal", x - 0.06, y - 0.06, x + 0.06, y + 0.06, deck, deck + 2.4)
cyl("rojo", 19.8, 14.7, deck + 2.4, 3.4, 1.1, 4, r2=0.2, rz=0)
rail(17.45, 16.75, 22.15, 16.75, deck)
rail(17.45, 12.65, 22.15, 12.65, deck)
rail(17.45, 12.7, 17.45, 13.3, deck)
rail(17.45, 15.9, 17.45, 16.7, deck)
rail(22.15, 12.7, 22.15, 14.6, deck)
count = 24
for i in range(count):                                                 # escalera: 24 escalones de 0.2
    top = deck * (i + 1) / count
    y0 = 8.7 + i * 0.3
    slab("madera", 22.2, y0, 23.8, y0 + 0.3, top - 0.2, top, col=True)
    if i % 4 == 3:
        for x in (22.28, 23.72):
            slab("metal", x - 0.05, y0 + 0.1, x + 0.05, y0 + 0.2, 0, top - 0.2)
slab("madera", 22.2, 15.9, 23.8, 16.8, deck - 0.2, deck, col=True)
rail(23.75, 15.9, 23.75, 16.75, deck)
rail(22.2, 16.75, 23.75, 16.75, deck)
for i in range(0, count, 2):
    y0, top = 8.7 + i * 0.3, deck * (i + 1) / count
    slab("blanco", 23.74, y0, 23.8, y0 + 0.06, top, top + 0.95, col=False)
    slab("blanco", 23.72, y0, 23.82, y0 + 0.62, top + 0.95, top + 1.05)
solid(23.8, 8.7, 0, 23.95, 16.8, deck + 1.0)


def curve_point(points, t):
    pts = [Vector(p) for p in points]
    while len(pts) > 1:
        pts = [a.lerp(b, t) for a, b in zip(pts, pts[1:])]
    return pts[0]


def slide(mat, points, steps=34, width=1.0):
    """Canal en U que sigue una curva."""
    section = [(-width / 2, 0.42), (-width / 2 + 0.12, 0.08), (0, 0), (width / 2 - 0.12, 0.08), (width / 2, 0.42)]
    verts = []
    for i in range(steps + 1):
        t = i / steps
        here = curve_point(points, t)
        ahead = curve_point(points, min(1, t + 0.01)) - curve_point(points, max(0, t - 0.01))
        side = Vector((-ahead.y, ahead.x, 0)).normalized()
        verts += [here + side * s + Vector((0, 0, h)) for s, h in section]
        if i % 8 == 4 and here.z > 0.6:
            slab("metal", here.x - 0.06, here.y - 0.06, here.x + 0.06, here.y + 0.06, 0 if not (px0 < here.x < px1 and py0 < here.y < py1) else -1.2, here.z)
    n = len(section)
    push(mat, verts, [(i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k) for i in range(steps) for k in range(n - 1)], smooth=True)


slide("azul", [(17.4, 15.3, deck), (11.5, 18.2, 3.6), (10.5, 13.0, 1.6), (8.6, 8.4, 0.25)])
slide("amarillo", [(17.4, 13.9, deck), (13.5, 14.2, 3.4), (16.0, 6.5, 1.8), (9.4, 5.2, 0.2)])
sign("TOBOGÁN\nSolo con visto bueno de RH", 19.8, 12.5, deck - 0.75, "S", 0.24, "metal_oscuro", "amarillo")

# ============================================================ asadores
for y in (-3.6, 0.2, 4.0):
    slab("ladrillo", 21.4, y - 0.8, 22.4, y + 0.8, 0, 0.85, col=True)
    slab("metal_oscuro", 21.45, y - 0.7, 22.35, y + 0.7, 0.85, 0.9)
    for k in range(9):
        slab("metal", 21.5, y - 0.62 + k * 0.155, 22.3, y - 0.6 + k * 0.155, 0.9, 0.915)
    slab("ladrillo", 22.4, y - 0.8, 22.7, y + 0.8, 0, 1.6, col=True)
    slab("ladrillo", 22.4, y - 0.25, 22.7, y + 0.25, 1.6, 2.4)
for x in (13.0, 18.2, 23.4):
    for y in (-5.4, 0.2, 5.8):
        if x == 18.2 and y == 0.2:
            continue
        slab("madera_oscura", x - 0.12, y - 0.12, x + 0.12, y + 0.12, 0, 2.9, col=True)
for y in (-5.4, 0.2, 5.8):
    slab("madera_oscura", 12.8, y - 0.1, 23.6, y + 0.1, 2.9, 3.08)
for i in range(13):
    slab("madera", 12.8 + i * 0.89, -5.8, 13.0 + i * 0.89, 6.2, 3.08, 3.16)
for x, y in ((15.2, -2.8), (15.2, 3.2), (18.6, -2.8), (18.6, 3.2)):    # mesas de picnic
    slab("madera", x - 1.1, y - 0.45, x + 1.1, y + 0.45, 0.72, 0.8)
    for dy in (-0.8, 0.8):
        slab("madera", x - 1.1, y + dy - 0.18, x + 1.1, y + dy + 0.18, 0.42, 0.48)
    for dx in (-0.85, 0.85):
        slab("madera_oscura", x + dx - 0.06, y - 0.85, x + dx + 0.06, y + 0.85, 0.36, 0.42)
        slab("madera_oscura", x + dx - 0.06, y - 0.3, x + dx + 0.06, y + 0.3, 0, 0.72)
    solid(x - 1.1, y - 0.45, 0, x + 1.1, y + 0.45, 0.8)
sign("ÁREA DE ASADORES\nLa carne la pone cada quien", 18.2, -5.55, 2.5, "S", 0.26, "blanco", "madera_oscura")

# ========================================================= fuente de sodas
wall("pared_coral", 13.0, -7.4, 23.4, -7.4, 3.0, doors=[(21.6, 23.0)])
wall("pared_coral", 23.4, -11.4, 23.4, -7.4, 3.0)
wall("pared_coral", 13.0, -11.4, 13.0, -7.4, 3.0)
slab("madera", 13.1, -11.35, 20.6, -10.75, 0, 1.05, col=True)
slab("blanco", 13.05, -11.45, 20.65, -10.7, 1.05, 1.12)
slab("techo", 12.8, -11.6, 23.6, -7.2, 3.0, 3.2, col=True)
for i in range(12):
    mat = "rojo" if i % 2 else "blanco"
    box(mat, 13.25 + i * 0.9, -11.95, 2.65, 0.9, 0.9, 0.06, rx=18)
for x in (14.0, 15.4):
    slab("blanco", x, -8.3, x + 1.0, -7.55, 0, 2.0, col=True)
    slab("vidrio", x + 0.08, -8.34, x + 0.92, -8.3, 0.4, 1.85)
slab("metal", 17.4, -8.2, 19.8, -7.55, 0, 0.95, col=True)
for x in (13.15, 23.25):
    slab("madera_oscura", x - 0.08, -11.45, x + 0.08, -11.3, 1.12, 3.0)
sign("FUENTE DE SODAS", 18.2, -11.55, 3.55, "S", 0.55, "blanco", "azul", 0.2)
sign("Se aceptan vales\n(no es cierto)", 18.0, -7.54, 2.1, "S", 0.22, "metal_oscuro", "blanco")

# ============================================================== voleibol
for x in (13.4, 21.8):
    cyl("metal", x, -14.7, 0, 0.07, 2.5, 8)
    solid(x - 0.08, -14.78, 0, x + 0.08, -14.62, 2.5)
for k in range(6):
    slab("blanco", 13.4, -14.712, 21.8, -14.688, 1.45 + k * 0.19, 1.465 + k * 0.19)
for i in range(29):
    slab("blanco", 13.4 + i * 0.3, -14.712, 13.415 + i * 0.3, -14.688, 1.45, 2.4)
for a in ((13.0, -17.0, 22.2, -16.94), (13.0, -12.7, 22.2, -12.64), (13.0, -17.0, 13.06, -12.64), (22.14, -17.0, 22.2, -12.64)):
    slab("azul", *a, 0.0, 0.012)

# ============================================================ vestidores
wall("pared", -24.2, -17.0, -8.4, -17.0)
wall("pared", -24.2, -8.4, -8.4, -8.4, doors=[(-21.4, -19.8), (-13.2, -11.6)])
wall("pared", -24.2, -17.0, -24.2, -8.4)
wall("pared", -8.4, -17.0, -8.4, -8.4, doors=[(-13.6, -12.0)])
wall("pared_azul", -16.3, -17.0, -16.3, -8.4, doors=[(-10.6, -9.2)])
slab("techo", -24.5, -17.3, -8.1, -8.1, 3.0, 3.2, col=True)
for x0 in (-23.9, -16.0):
    for i in range(10):                                                # lockers
        x = x0 + 0.4 + i * 0.55
        if x > x0 + 6.2:
            break
        slab("turquesa" if i % 2 else "azul", x, -16.9, x + 0.5, -16.4, 0, 1.9, col=True)
        slab("metal", x + 0.34, -16.4, x + 0.4, -16.38, 0.9, 1.1)
    slab("madera", x0 + 0.9, -14.9, x0 + 4.9, -14.4, 0.4, 0.48)        # banca
    for x in (x0 + 1.1, x0 + 4.7):
        slab("metal_oscuro", x - 0.06, -14.85, x + 0.06, -14.45, 0, 0.4)
    solid(x0 + 0.9, -14.9, 0, x0 + 4.9, -14.4, 0.48)
for base in (-24.1, -11.9):                                            # regaderas
    for i in range(4):
        y = -13.6 + i * 1.2
        slab("pared_azul", base, y - 0.05, base + 1.2, y + 0.05, 0.15, 2.0, col=True)
        if i < 3:
            cyl("metal", base + 0.25, y + 0.6, 2.05, 0.09, 0.08, 10)
            slab("metal", base, y + 0.57, base + 0.25, y + 0.63, 2.13, 2.19)
sign("VESTIDORES", -16.3, -8.25, 2.72, "N", 0.42, "blanco", "azul")
sign("CABALLEROS", -20.6, -8.25, 2.58, "N", 0.2, "metal_oscuro", "blanco", 0.08)
sign("DAMAS", -12.4, -8.25, 2.58, "N", 0.2, "metal_oscuro", "blanco", 0.08)

# =============================================================== entrada
wall("barda", -25.0, -17.9, 25.0, -17.9, 3.2, t=0.2)
wall("barda", -25.0, 17.9, 25.0, 17.9, 3.2)
wall("barda", -24.9, -17.8, -24.9, 17.8, 3.2)
wall("barda", 24.9, -17.8, 24.9, 17.8, 3.2)
for a in ((-25, -18, 25, -17.78), (-25, 17.78, 25, 18), (-25, -17.8, -24.78, 17.8), (24.78, -17.8, 25, 17.8)):
    slab("techo", *a, 3.2, 3.32)
# tope invisible sobre la barda: desde la torre no se puede salir del mapa
for a in ((-25.2, -18.2, 25.2, -17.8), (-25.2, 17.8, 25.2, 18.2), (-25.2, -18.2, -24.8, 18.2), (24.8, -18.2, 25.2, 18.2)):
    solid(a[0], a[1], 3.2, a[2], a[3], 14.0)
for i in range(17):                                                    # porton cerrado
    slab("metal_oscuro", -0.4 + i * 0.3, -17.78, -0.32 + i * 0.3, -17.72, 0.1, 2.9)
for z in (0.3, 2.6):
    slab("metal_oscuro", -0.4, -17.79, 4.5, -17.71, z, z + 0.14)
for x in (-0.9, 4.9):
    slab("pared_coral", x - 0.35, -17.8, x + 0.35, -17.2, 0, 3.8, col=True)
sign("BALNEARIO LOS GODINES", 2.0, -17.5, 3.55, "N", 0.42, "blanco", "azul", 0.2)
wall("pared", -5.8, -15.4, -2.6, -15.4, 2.8)                           # taquilla
wall("pared", -5.8, -12.8, -2.6, -12.8, 2.8, doors=[(-5.3, -4.1)])
wall("pared", -5.8, -15.4, -5.8, -12.8, 2.8)
slab("pared", -2.7, -15.4, -2.5, -12.8, 0, 1.1, col=True)
slab("pared", -2.7, -15.4, -2.5, -12.8, 2.1, 2.8, col=True)
slab("madera", -2.75, -15.2, -2.3, -13.0, 1.1, 1.16)
slab("techo", -6.1, -15.7, -2.0, -12.5, 2.8, 3.0, col=True)
sign("TAQUILLA\nNiños y becarios: $50", -2.4, -14.1, 2.45, "E", 0.2, "metal_oscuro", "amarillo")
# autobus de la empresa
slab("amarillo", 5.8, -16.9, 11.2, -14.6, 0.55, 2.7, col=True)
slab("amarillo", 11.2, -16.9, 12.0, -14.6, 0.55, 1.6, col=True)
slab("blanco", 5.75, -16.95, 11.25, -14.55, 2.7, 2.85)
for y in (-16.94, -14.6):
    for i in range(6):
        slab("vidrio", 6.1 + i * 0.84, y, 6.75 + i * 0.84, y + 0.04, 1.65, 2.35)
    slab("metal_oscuro", 5.8, y, 12.0, y + 0.04, 1.2, 1.35)
slab("vidrio", 11.2, -16.8, 11.24, -14.7, 1.65, 2.5)
for x in (6.9, 10.6):
    for y in (-16.9, -14.6):
        cyl("negro_mate", x, y, 0.55, 0.55, 0.34, 16, axis="Y")
        cyl("metal", x, y, 0.55, 0.22, 0.38, 12, axis="Y")
solid(5.8, -16.9, 0, 12.0, -14.6, 0.55)
sign("TRANSPORTE DE PERSONAL", 8.5, -14.55, 1.5, "N", 0.26, "metal_oscuro", None)

# ================================================== palapas y vegetacion
for i, (x, y) in enumerate(((-21.5, -3.5), (-18.8, 1.8), (-21.5, 7.0), (-18.8, 12.4))):
    palapa(x, y, 2.0, hammock=i % 2 == 0)
for x, y, t in ((-23.3, 15.8, 5.2), (-15.8, 16.4, 4.0), (-23.4, 2.2, 0.6), (-16.4, -6.4, 3.4), (-3.0, 17.0, 4.4),
                (10.2, 16.4, 2.2), (23.4, 7.6, 3.6), (11.8, -6.4, 1.2), (-7.2, -12.4, 5.6), (-7.6, -16.4, 0.4),
                (11.6, -12.0, 2.8), (23.6, -16.8, 2.0)):
    palm(x, y, 3.9 + (x + y) % 1.3, 0.5, t)
for x, y, s in ((-23.9, -6.8, 1.1), (-23.9, 10.0, 1.0), (-15.0, 11.8, 0.8), (-15.0, 15.4, 1.0), (-2.4, 11.4, 0.7),
                (9.6, 11.2, 0.8), (24.0, 6.6, 0.8), (-6.6, -17.0, 0.9), (-1.6, -16.9, 0.7), (23.9, -12.2, 0.8)):
    bush(x, y, s)

for x, y in ((-18, -5.8), (-22.5, 4.2), (-17, 9.2), (-16.5, -1.5), (-12, -11.6), (-3.2, -11.6), (6, -12.4),
             (12.4, -1.5), (20, 1.8), (17, -6.4), (17.5, -16), (14, 9), (-1, 10.2), (0, -6.6), (12, 15), (-20, 16)):
    spawn(x, y)

# ============================================================ crear objetos
root = bpy.data.objects.new("Balneario", None)
scene.collection.objects.link(root)
for (_, mat), (verts, faces, uvs, smooth) in buckets.items():
    if not faces:
        continue
    me = bpy.data.meshes.new(f"Balneario_{mat}")
    me.from_pydata(verts, [], faces)
    me.materials.append(material(mat))
    if mat in textures:                      # UV por proyeccion: 1 textura = 2 m
        layer = me.uv_layers.new(name="UVMap")
        for p in me.polygons:
            n = p.normal
            axis = max(range(3), key=lambda a: abs(n[a]))
            u, v = [a for a in range(3) if a != axis]
            for li in p.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                layer.data[li].uv = (co[u] / 2, co[v] / 2)
    for p, s in zip(me.polygons, smooth):
        p.use_smooth = s
    me.update()
    o = bpy.data.objects.new(f"Balneario_{mat}", me)
    scene.collection.objects.link(o)
    o.parent = root


# ================================================================== objetos
exec(open(SRC + "balneario_props.py").read())
library, info = build_library()


def export(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=False,
                              export_yup=True, export_animations=False, export_image_format="WEBP", export_image_quality=88)


def to_game(box_):  # cajas [minX, minY, minZ, maxX, maxY, maxZ] con y hacia arriba, como en el edificio
    return [round(v, 3) for v in (box_[0], box_[2], -box_[4], box_[3], box_[5], -box_[1])]


base = [root, *root.children]
export(f"{EXP}/OWBalnearioPH.glb", base)                       # sin objetos: Prop Hunt los reparte en el juego
library_objects = []
for pid, mesh in library.items():
    o = bpy.data.objects.new(f"Prop_{pid}", mesh)
    scene.collection.objects.link(o)
    library_objects.append(o)
export(f"{EXP}/OWPropsBalneario.glb", library_objects)
for o in library_objects:
    o.name = "biblioteca_" + o.name
    o.hide_render = True

placed = layout(info, 2026)                                    # acomodo fijo para todos contra todos
furniture, prop_boxes = [], []
for n, (pid, x, y, z, turn, rect) in enumerate(placed):
    o = bpy.data.objects.new(f"Mueble_{n:03d}_{pid}", library[pid])
    o.location, o.rotation_euler = (x, y, z - (0.07 if z < 0 else 0)), (0, 0, math.radians(turn))
    scene.collection.objects.link(o)
    o.parent = root
    furniture.append(o)
    size = next(p for p in info if p["id"] == pid)
    low = z + size["base"]
    if z >= 0 and size["lugar"] != "colgado":                  # lo que flota no estorba
        prop_boxes.append([rect[0], rect[1], low, rect[2], rect[3], low + size["tam"][1]])
glb = f"{EXP}/OWBalneario.glb"
export(glb, [*base, *furniture])

shared = {"apariciones": spawns, "agua": water}
with open(f"{EXP}/balneario.json", "w") as f:
    json.dump({**shared, "colisiones": [to_game(c) for c in colliders + prop_boxes]}, f, separators=(",", ":"), ensure_ascii=False)
with open(f"{EXP}/balnearioPH.json", "w") as f:
    json.dump({**shared, "colisiones": [to_game(c) for c in colliders]}, f, separators=(",", ":"), ensure_ascii=False)
with open(f"{EXP}/propsBalneario.json", "w") as f:
    json.dump({"props": info, "zonas": [{"nombre": n, "caja": [r[0], -r[3], r[2], -r[1]], "y": z, "cantidad": c,
                                         "pesos": w if z < 0 else {**COMMON, **w}} for n, r, z, c, w in ZONES],
               "libres": [[x, -y, r] for x, y, r in KEEP_OUT]}, f, ensure_ascii=False, indent=1)

# ================================================================= vistas
world = bpy.data.worlds.new("Cielo")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.35, 0.6, 0.9, 1)
bg.inputs["Strength"].default_value = 0.8
sun = bpy.data.lights.new("Sol", "SUN")
sun.energy, sun.angle = 3.2, math.radians(3)
so = bpy.data.objects.new("Sol", sun)
so.rotation_euler = [math.radians(a) for a in (38, -24, 15)]
scene.collection.objects.link(so)
cam = bpy.data.objects.new("Camara", bpy.data.cameras.new("Camara"))
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE"
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x, scene.render.resolution_y = 1600, 1000
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWBalneario.blend")

VIEWS = {  # nombre: (desde, hacia, lente mm)
    "aerea": ((2, -43, 38), (0, -2, 0), 38),
    "alberca": ((-17, -9, 6.5), (3, 6, -0.5), 26),
    "toboganes": ((1, -2, 5.5), (18, 13, 2.5), 28),
    "entrada": ((-3, -2, 7), (6, -15, 0.5), 24),
    "bajo_el_agua": ((-0.8, 7.5, -0.6), (7, 1, -2.4), 18),
    "palapas": ((-11.5, -8, 6.5), (-21, 5, 0), 28),
    "asadores": ((10.2, -0.5, 2.4), (20, 0.5, 0.7), 22),
}
for name, (eye, target, lens) in VIEWS.items():
    cam.data.lens = lens
    cam.location = eye
    cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = f"{PREVIEW}/{name}.png"
    bpy.ops.render.render(write_still=True)

# catalogo: todos los objetos en cuadricula, aparte del mapa
for o in [*base, *furniture]:
    o.hide_render = True
for i, o in enumerate(library_objects):
    o.hide_render = False
    col, row = i % 9, i // 9
    o.location = (col * 2.2, -row * 3.6, 0)
    if o.name.endswith("pinata"):
        o.location.z = -1.4
plane = bpy.data.meshes.new("fondo")
plane.from_pydata([(-3, -21, -0.02), (21, -21, -0.02), (21, 3, -0.02), (-3, 3, -0.02)], [], [(0, 1, 2, 3)])
plane.materials.append(material("piedra"))
scene.collection.objects.link(bpy.data.objects.new("fondo", plane))
cam.data.type, cam.data.ortho_scale = "ORTHO", 21.5
cam.location = (8.8, -39, 30)
cam.rotation_euler = (Vector((8.8, -9, 0.6)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.render.resolution_x, scene.render.resolution_y = 1800, 1100
scene.render.filepath = f"{PREVIEW}/catalogo.png"
bpy.ops.render.render(write_still=True)

counts = {}
for p in placed:
    counts[p[0]] = counts.get(p[0], 0) + 1
print("RESULTADO", json.dumps({"kb": os.path.getsize(glb) // 1024, "tipos": len(info), "puestos": len(placed),
      "sin_poner": [p["id"] for p in info if p["id"] not in counts], "colisiones": len(colliders) + len(prop_boxes)}))
