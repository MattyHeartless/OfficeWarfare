"""Vecindario: calles con alumbrado, 10 casas con muebles por dentro, jardines, parque y arboles.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P art/scripts/vecindario_build.py

Plano de 144 x 108 m, x al este, y al norte, z arriba. El piso esta en z = 0.
Sale art/export/OWVecindario.glb y vecindario.json (colisiones, apariciones y luces).
Las casas se arman en coordenadas propias (x a lo ancho, y de la puerta hacia el fondo) y se giran de 90 en 90 grados.
"""
import json
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SRC = os.path.dirname(os.path.abspath(__file__)) + "/"
ROOT = os.path.dirname(SRC.rstrip("/"))
TEX, EXP, PREVIEW = f"{ROOT}/textures/vecindario", f"{ROOT}/export", f"{ROOT}/preview/vecindario"
for d in (TEX, EXP, PREVIEW, f"{ROOT}/blender"):
    os.makedirs(d, exist_ok=True)
exec(open(SRC + "level_lib.py").read())

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene
set_floor(0)
spawns, lights = [], []
DOORS, DOOR_OBJS, PANES, PANE_OBJS, HOLES = [], [], [], [], []
SLIDERS, ELEV = [], {}
HOUSE = {"id": "X", "n": 0}
AX, AY = 72.0, 54.0          # medio ancho y medio largo del mapa

# ---------------------------------------------------------------- materiales
PALETTE = {  # color, rugosidad, metal, emision
    "blanco": ((0.85, 0.85, 0.83), 0.6), "negro": ((0.02, 0.02, 0.022), 0.5),
    "metal": ((0.45, 0.47, 0.5), 0.3, 0.8), "metal_oscuro": ((0.09, 0.095, 0.11), 0.45, 0.7),
    "rojo": ((0.62, 0.04, 0.03), 0.4), "azul": ((0.03, 0.2, 0.6), 0.4), "amarillo": ((0.9, 0.62, 0.02), 0.45),
    "verde": ((0.05, 0.4, 0.12), 0.5), "naranja": ((0.85, 0.3, 0.02), 0.45), "morado": ((0.4, 0.12, 0.55), 0.5),
    "tronco": ((0.22, 0.12, 0.055), 0.9), "hoja": ((0.04, 0.3, 0.05), 0.85), "hoja_clara": ((0.14, 0.46, 0.06), 0.85),
    "pino": ((0.02, 0.2, 0.08), 0.85), "seto": ((0.03, 0.24, 0.06), 0.9), "flor_roja": ((0.7, 0.04, 0.06), 0.6),
    "flor_amarilla": ((0.9, 0.7, 0.05), 0.6), "flor_rosa": ((0.85, 0.3, 0.55), 0.6),
    "pared_crema": ((0.86, 0.78, 0.58), 0.9), "pared_azul": ((0.4, 0.58, 0.72), 0.9), "pared_verde": ((0.5, 0.65, 0.45), 0.9),
    "pared_salmon": ((0.85, 0.52, 0.42), 0.9), "pared_blanca": ((0.88, 0.86, 0.8), 0.9), "pared_int": ((0.9, 0.86, 0.76), 0.95),
    "cielo_raso": ((0.93, 0.91, 0.86), 0.95), "pared_cuarto": ((0.62, 0.74, 0.82), 0.95), "marco": ((0.92, 0.92, 0.9), 0.5),
    "techo_rojo": ((0.5, 0.12, 0.06), 0.8), "techo_gris": ((0.22, 0.23, 0.26), 0.8), "techo_cafe": ((0.3, 0.17, 0.09), 0.8),
    "concreto": ((0.55, 0.55, 0.53), 0.9), "cimiento": ((0.4, 0.4, 0.38), 0.95), "banqueta": ((0.7, 0.69, 0.65), 0.9),
    "linea_amarilla": ((0.9, 0.65, 0.05), 0.7), "linea_blanca": ((0.9, 0.9, 0.88), 0.7), "ladrillo": ((0.45, 0.14, 0.07), 0.9),
    "tela_sofa": ((0.2, 0.32, 0.45), 0.9), "tela_roja": ((0.55, 0.15, 0.12), 0.9), "sabana": ((0.9, 0.9, 0.95), 0.9),
    "cobija": ((0.35, 0.18, 0.4), 0.9), "alfombra": ((0.6, 0.25, 0.2), 1.0), "alfombra_azul": ((0.2, 0.3, 0.5), 1.0),
    "madera_mueble": ((0.3, 0.16, 0.07), 0.55), "madera_clara": ((0.62, 0.42, 0.22), 0.6), "ceramica": ((0.92, 0.93, 0.95), 0.2),
    "pantalla": ((0.01, 0.012, 0.02), 0.1), "vidrio": ((0.45, 0.65, 0.78), 0.05), "cuadro": ((0.7, 0.55, 0.2), 0.7),
    "luz_int": ((1.0, 0.95, 0.8), 0.5, 0.0, (1.0, 0.85, 0.5)), "luz_calle": ((1.0, 0.9, 0.55), 0.5, 0.0, (1.0, 0.8, 0.35)),
    "agua": ((0.08, 0.45, 0.6), 0.04), "arena_juego": ((0.8, 0.68, 0.42), 1.0), "cancha": ((0.15, 0.3, 0.5), 0.8),
    "carro_rojo": ((0.6, 0.04, 0.04), 0.3, 0.5), "carro_azul": ((0.05, 0.12, 0.45), 0.3, 0.5), "carro_blanco": ((0.8, 0.8, 0.82), 0.3, 0.5),
    "llanta": ((0.02, 0.02, 0.02), 0.9), "cartel": ((0.05, 0.3, 0.12), 0.6), "pasto_lejano": ((0.22, 0.42, 0.15), 1.0), "montana": ((0.45, 0.55, 0.7), 1.0), "colina": ((0.25, 0.42, 0.28), 1.0), "ciudad_lejana": ((0.6, 0.68, 0.78), 1.0), "puerta": ((0.34, 0.19, 0.09), 0.6), "oro": ((0.8, 0.6, 0.15), 0.3, 0.9),
    "gris_oficina": ((0.55, 0.57, 0.6), 0.8), "cemento": ((0.5, 0.5, 0.48), 0.95), "alfombra_gris": ((0.35, 0.37, 0.4), 1.0),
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
    r = np.random.default_rng(11)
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
        "pasto": col((0.30, 0.52, 0.18), 0.16, 0.08),
        "asfalto": col((0.2, 0.2, 0.21), 0.1, 0.03),
        "banqueta": tiles((0.72, 0.71, 0.67), 128, (0.5, 0.5, 0.48), 0.05),
        "piso_madera": col((0.6, 0.4, 0.22), 0.07),
        "azulejo": tiles((0.82, 0.88, 0.9), 32, (0.6, 0.66, 0.7), 0.06),
        "ladrillo": tiles((0.5, 0.17, 0.09), 32, (0.72, 0.68, 0.6), 0.14),
    }
    for k in range(8):
        out["piso_madera"][k * 32:k * 32 + 2] *= 0.62
    out["piso_madera"] += (np.sin(xx * 0.3 + coarse * 8) * 0.03)[..., None]
    textures.update({k: save_image(k, v) for k, v in out.items()})


make_textures()
ALIAS = {"pasto": "pasto", "asfalto": "asfalto", "banqueta": "banqueta", "piso_madera": "piso_madera",
         "azulejo": "azulejo", "ladrillo": "ladrillo"}
PALETTE.update({"pasto": ((0.3, 0.52, 0.18), 0.9), "asfalto": ((0.2, 0.2, 0.21), 0.9), "piso_madera": ((0.6, 0.4, 0.22), 0.6),
                "azulejo": ((0.82, 0.88, 0.9), 0.3)})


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
    alpha = {"vidrio": 0.3, "agua": 0.55}.get(name)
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


# ------------------------------------------------------------------ ayudas generales
def slab(mat, x0, y0, x1, y1, z0, z1, col=False):
    box(mat, (x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0)
    if col:
        solid(x0, y0, z0, x1, y1, z1)


def spawn(x, y, z=0.0):
    spawns.append({"piso": 0, "pos": [round(x, 2), z, round(-y, 2)]})


def light(x, y, z, kind):
    lights.append({"pos": [round(x, 2), round(z, 2), round(-y, 2)], "tipo": kind})


def tree(x, y, kind=0, s=1.0):
    """Arbol de copa redonda (kind 0), de pino (1) o frutal bajo (2)."""
    if kind == 1:
        cyl("tronco", x, y, 0, 0.16 * s, 1.0 * s, 6)
        for i, (r, h) in enumerate(((1.5, 1.6), (1.15, 1.5), (0.8, 1.3))):
            cyl("pino", x, y, (0.8 + i * 1.05) * s, r * s, h * s, 9, r2=0.03)
        solid(x - 0.25, y - 0.25, 0, x + 0.25, y + 0.25, 3.5 * s)
        return
    h = (2.3 if kind == 0 else 1.5) * s
    cyl("tronco", x, y, 0, 0.19 * s, h, 7, r2=0.13 * s)
    r = (1.7 if kind == 0 else 1.25) * s
    for i, (dx, dy, dz, k) in enumerate(((0, 0, 0.9, 1.0), (0.8, 0.3, 0.45, 0.78), (-0.7, -0.4, 0.5, 0.8), (0.1, -0.8, 0.3, 0.7), (-0.2, 0.8, 0.35, 0.72))):
        ball("hoja" if i % 2 else "hoja_clara", x + dx * s, y + dy * s, h + dz * s, r * k * 0.8)
    if kind == 2:
        for i in range(5):
            a = i * 1.3
            ball("flor_roja", x + math.cos(a) * 0.9 * s, y + math.sin(a) * 0.9 * s, h + 0.6 * s, 0.08 * s)
    solid(x - 0.25, y - 0.25, 0, x + 0.25, y + 0.25, h + 0.5)


def bush(x, y, s=1.0, flower="flor_rosa"):
    for i in range(4):
        a = i / 4 * math.tau
        ball("hoja" if i % 2 else "hoja_clara", x + math.cos(a) * 0.3 * s, y + math.sin(a) * 0.3 * s, 0.3 * s, 0.34 * s)
    ball("hoja", x, y, 0.5 * s, 0.38 * s)
    for i in range(5):
        ball(flower, x + math.cos(i * 1.3) * 0.34 * s, y + math.sin(i * 1.3) * 0.34 * s, 0.6 * s, 0.07 * s)
    solid(x - 0.45 * s, y - 0.45 * s, 0, x + 0.45 * s, y + 0.45 * s, 0.8 * s)


def flowerbed(x0, y0, x1, y1):
    slab("tronco", x0, y0, x1, y1, 0, 0.1)
    n = max(2, int((x1 - x0) / 0.35))
    m = max(2, int((y1 - y0) / 0.35))
    for i in range(n):
        for j in range(m):
            if (i + j) % 2 == 0:
                x, y = x0 + (i + 0.5) * (x1 - x0) / n, y0 + (j + 0.5) * (y1 - y0) / m
                ball(("flor_roja", "flor_amarilla", "flor_rosa")[(i + 2 * j) % 3], x, y, 0.2, 0.09)
    solid(x0, y0, 0, x1, y1, 0.1)


def street_lamp(x, y, face):
    """Farola. face: hacia donde sale el brazo (angulo en grados)."""
    cyl("metal_oscuro", x, y, 0, 0.14, 0.35, 8)
    cyl("metal_oscuro", x, y, 0.2, 0.055, 4.4, 6)
    a = math.radians(face)
    ax, ay = x + math.cos(a) * 0.6, y + math.sin(a) * 0.6
    box("metal_oscuro", (x + ax) / 2, (y + ay) / 2, 4.5, 0.65, 0.09, 0.09, rz=face)
    box("luz_calle", ax, ay, 4.38, 0.5, 0.26, 0.12, rz=face)
    box("metal_oscuro", ax, ay, 4.5, 0.58, 0.32, 0.05, rz=face)
    solid(x - 0.18, y - 0.18, 0, x + 0.18, y + 0.18, 4.6)
    light(ax, ay, 4.2, "calle")


def bench(x, y, rz=0):
    part("madera_clara", x, y, rz, 0, 0, 0.42, 1.6, 0.45, 0.06)
    part("madera_clara", x, y, rz, 0, -0.2, 0.7, 1.6, 0.06, 0.38, rx=-8)
    for dx in (-0.7, 0.7):
        part("metal_oscuro", x, y, rz, dx, 0, 0, 0.07, 0.4, 0.45)
    footprint(x, y, rz, 1.7, 0.6, 0.9)


def picnic(x, y, rz=0):
    part("madera_clara", x, y, rz, 0, 0, 0.74, 2.0, 0.8, 0.07)
    for dy in (-0.7, 0.7):
        part("madera_clara", x, y, rz, 0, dy, 0.44, 2.0, 0.28, 0.06)
    for dx in (-0.8, 0.8):
        part("madera_mueble", x, y, rz, dx, 0, 0, 0.08, 1.6, 0.74)
    footprint(x, y, rz, 2.0, 1.9, 0.8)


def car(x, y, rz, color):
    """Auto de cajas. rz 0: mira al este; 90: al norte."""
    part(color, x, y, rz, 0, 0, 0.32, 4.3, 1.8, 0.62)
    part(color, x, y, rz, -0.2, 0, 0.92, 2.3, 1.65, 0.5)
    part("vidrio", x, y, rz, -0.2, 0, 0.98, 2.35, 1.5, 0.38)
    for dx in (-1.35, 1.35):
        for dy in (-0.9, 0.9):
            part("llanta", x, y, rz, dx, dy, 0, 0.7, 0.28, 0.7)
    part("luz_calle", x, y, rz, 2.16, -0.6, 0.62, 0.05, 0.3, 0.14)
    part("luz_calle", x, y, rz, 2.16, 0.6, 0.62, 0.05, 0.3, 0.14)
    part("rojo", x, y, rz, -2.16, -0.65, 0.62, 0.05, 0.3, 0.14)
    part("rojo", x, y, rz, -2.16, 0.65, 0.62, 0.05, 0.3, 0.14)
    footprint(x, y, rz, 4.3, 1.85, 1.4)


def sign_post(text, x, y, facing, rot=0):
    box("metal", x, y, 0, 0.08, 0.08, 2.6)
    wide = 0.9 + 0.11 * len(text)
    box("cartel", x, y, 2.35, wide if rot == 0 else 0.08, 0.08 if rot == 0 else wide, 0.4)
    solid(x - 0.1, y - 0.1, 0, x + 0.1, y + 0.1, 2.8)
    letters(text, x, y, 2.55, facing)


def letters(text, x, y, z, facing, size=0.26):
    curve = bpy.data.curves.new("letras", "FONT")
    curve.body, curve.size = text, size
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    temp = bpy.data.objects.new("letras", curve)
    scene.collection.objects.link(temp)
    mesh = bpy.data.meshes.new_from_object(temp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    angle = {"S": 0, "E": 90, "N": 180, "O": 270}[facing]
    turn = Matrix.Rotation(math.radians(angle), 3, "Z") @ Matrix.Rotation(math.radians(90), 3, "X")
    out = Matrix.Rotation(math.radians(angle), 3, "Z") @ Vector((0, -1, 0))
    center = Vector((x, y, z))
    push("blanco", [center + turn @ v.co + out * 0.05 for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons])
    bpy.data.objects.remove(temp)
    bpy.data.meshes.remove(mesh)


# ================================================================== casas
H = {"cx": 0.0, "cy": 0.0, "rot": 0, "W": 0.0, "D": 0.0, "z": 0.0}
FL = 0.12          # el piso de la casa queda 12 cm sobre la calle
WH = 2.8           # altura de cada piso


def W_(x, y):
    """Punto de la casa -> punto del mapa."""
    lx, ly = x - H["W"] / 2, y - H["D"] / 2
    a = math.radians(H["rot"])
    c, s = round(math.cos(a)), round(math.sin(a))
    return H["cx"] + lx * c - ly * s, H["cy"] + lx * s + ly * c


def hbox(mat, x0, y0, z0, x1, y1, z1, col=False):
    (ax, ay), (bx, by) = W_(x0, y0), W_(x1, y1)
    lo, hi = (min(ax, bx), min(ay, by)), (max(ax, bx), max(ay, by))
    if hi[0] - lo[0] < 1e-4 or hi[1] - lo[1] < 1e-4 or z1 - z0 < 1e-4:
        return
    box(mat, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, z0, hi[0] - lo[0], hi[1] - lo[1], z1 - z0)
    if col:
        solid(lo[0], lo[1], z0, hi[0], hi[1], z1)


def hsolid(x0, y0, z0, x1, y1, z1):
    (ax, ay), (bx, by) = W_(x0, y0), W_(x1, y1)
    solid(min(ax, bx), min(ay, by), z0, max(ax, bx), max(ay, by), z1)


def to_game(b):  # cajas [minX, minY, minZ, maxX, maxY, maxZ] con y hacia arriba, como en el edificio
    return [round(v, 3) for v in (b[0], b[2], -b[4], b[3], b[5], -b[1])]


def add_door(along_x, fixed, a, b, head, inward):
    """Hoja que abre: nodo con la bisagra en su origen, con clips Abrir y Cerrar (igual que las puertas del edificio)."""
    base = head - 2.2
    hx, hy = (a + 0.03, fixed) if along_x else (fixed, a + 0.03)
    ux, uy = (1, 0) if along_x else (0, 1)
    p0, p1 = W_(hx, hy), W_(hx + ux, hy + uy)
    dx, dy = round(p1[0] - p0[0]), round(p1[1] - p0[1])
    length = (b - a) - 0.06
    sgn = 1
    if inward:
        q = W_(hx + inward[0], hy + inward[1])
        sgn = 1 if (-dy * (q[0] - p0[0]) + dx * (q[1] - p0[1])) > 0 else -1
    HOUSE["n"] += 1
    name = f"Puerta_{HOUSE['id']}_{HOUSE['n']}"
    bm = bmesh.new()
    mats = []

    def cube(mat, cx_, cz_, sx_, st_, sz_, off=0.0):
        if mat not in mats:
            mats.append(mat)
        res = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(sx_ if dx else st_, sx_ if dy else st_, sz_), verts=res["verts"])
        bmesh.ops.translate(bm, vec=(dx * cx_ + (off if dy else 0), dy * cx_ + (off if dx else 0), cz_), verts=res["verts"])
        for f in {f for v in res["verts"] for f in v.link_faces}:
            f.material_index = mats.index(mat)

    cube("puerta", length / 2, 1.06, length, 0.05, 2.12)
    for off in (-0.045, 0.045):
        cube("oro", length - 0.14, 1.0, 0.1, 0.03, 0.04, off)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(material(m))
    o = bpy.data.objects.new(name, me)
    o.location = (p0[0] + dx * 0.0, p0[1] + dy * 0.0, base)
    scene.collection.objects.link(o)
    DOOR_OBJS.append((o, sgn * math.radians(95)))
    ex, ey = p0[0] + dx * length, p0[1] + dy * length
    pad = 0.07
    DOORS.append({"nombre": name, "piso": 0, "tipo": "abatible",
                  "caja": [round(v, 3) for v in (min(p0[0], ex) - pad * abs(dy), base, -(max(p0[1], ey) + pad * abs(dx)),
                                                 max(p0[0], ex) + pad * abs(dy), base + 2.2, -(min(p0[1], ey) - pad * abs(dx)))],
                  "centro": [round((p0[0] + ex) / 2, 3), round(base + 1.1, 3), round(-(p0[1] + ey) / 2, 3)]})


def pane(x0, y0, x1, y1, z0, z1, pid):
    """Cristal suelto (un nodo propio) para que el juego lo pueda romper."""
    (ax, ay), (bx, by) = W_(x0, y0), W_(x1, y1)
    lo, hi = (min(ax, bx), min(ay, by)), (max(ax, bx), max(ay, by))
    hx, hy, hz = (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (z1 - z0) / 2
    verts = [(sx * hx, sy * hy, sz * hz) for sx, sy, sz in ((-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1))]
    me = bpy.data.meshes.new(f"Cristal_{pid}")
    me.from_pydata(verts, [], BOX_FACES)
    me.materials.append(material("vidrio"))
    o = bpy.data.objects.new(f"Cristal_{pid}", me)
    o.location = ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (z0 + z1) / 2)
    scene.collection.objects.link(o)
    PANE_OBJS.append(o)
    PANES.append({"id": pid, "caja": to_game([lo[0], lo[1], z0, hi[0], hi[1], z1])})


def hwall(mat, x0, y0, x1, y1, z0, z1, ops=(), t=0.2, col=True, glass=True, frames=True, leaf=True, inward=None, panes=None):
    """Muro recto con vanos. ops: (desde, hasta, alto_del_antepecho o None si es puerta, alto_del_dintel).
    leaf: las puertas llevan hoja que abre. panes: prefijo; los cristales salen como piezas sueltas rompibles."""
    along_x = abs(x1 - x0) >= abs(y1 - y0)
    s, e = (x0, x1) if along_x else (y0, y1)
    fixed = y0 if along_x else x0

    def piece(a, b, za, zb, m=mat, tt=t, c=col):
        if b - a < 0.01 or zb - za < 0.01:
            return
        if along_x:
            hbox(m, a, fixed - tt / 2, za, b, fixed + tt / 2, zb, col=c)
        else:
            hbox(m, fixed - tt / 2, a, za, fixed + tt / 2, b, zb, col=c)

    pos = s
    for a, b, sill, head in sorted(ops):
        piece(pos, a, z0, z1)
        if sill is not None:
            piece(a, b, z0, sill)
        piece(a, b, head, z1)
        if frames and t > 0.1:
            lo = sill if sill is not None else z0
            piece(a, a + 0.06, lo, head, "marco", t + 0.04, False)
            piece(b - 0.06, b, lo, head, "marco", t + 0.04, False)
            piece(a, b, head - 0.06, head, "marco", t + 0.04, False)
            if sill is not None:
                piece(a, b, sill, sill + 0.05, "marco", t + 0.1, False)
        if sill is not None and t > 0.1:
            if panes:
                HOUSE["p"] = HOUSE.get("p", 0) + 1
                pid = f"{panes}_{HOUSE['p']}"
                if along_x:
                    pane(a + 0.06, fixed - 0.02, b - 0.06, fixed + 0.02, sill + 0.05, head - 0.06, pid)
                else:
                    pane(fixed - 0.02, a + 0.06, fixed + 0.02, b - 0.06, sill + 0.05, head - 0.06, pid)
            elif glass:
                piece(a, b, sill + 0.05, head - 0.06, "vidrio", 0.04, True)
        if sill is None and leaf:
            add_door(along_x, fixed, a, b, head, inward)
        pos = b
    piece(pos, e, z0, z1)


def shell(mat, z0, z1, front=(), back=(), west=(), east=()):
    """Los cuatro muros de afuera con su forro interior."""
    W, D = H["W"], H["D"]
    hwall(mat, -0.1, 0, W + 0.1, 0, z0, z1, front, inward=(0, 1))
    hwall(mat, -0.1, D, W + 0.1, D, z0, z1, back, inward=(0, -1))
    hwall(mat, 0, 0.1, 0, D - 0.1, z0, z1, west, inward=(1, 0))
    hwall(mat, W, 0.1, W, D - 0.1, z0, z1, east, inward=(-1, 0))
    k = 0.115
    zi = max(z0, FL)
    hwall("pared_int", 0.03, k, W - 0.03, k, zi, z1, front, 0.03, False, False, False, leaf=False)
    hwall("pared_int", 0.03, D - k, W - 0.03, D - k, zi, z1, back, 0.03, False, False, False, leaf=False)
    hwall("pared_int", k, 0.2, k, D - 0.2, zi, z1, west, 0.03, False, False, False, leaf=False)
    hwall("pared_int", W - k, 0.2, W - k, D - 0.2, zi, z1, east, 0.03, False, False, False, leaf=False)


def part_wall(x0, y0, x1, y1, z0, z1, doors=(), mat="pared_int"):
    hwall(mat, x0, y0, x1, y1, z0, z1, [(a, b, None, z0 + 2.15) for a, b in doors], t=0.15, frames=True)


def win(a, b, z0):
    return (a, b, z0 + 0.9, z0 + 2.1)


def door(a, b, z0):
    return (a, b, None, z0 + 2.2)


# ---- muebles (coordenadas de la casa; z relativa al piso de ese nivel)
def hb(mat, x0, y0, z0, x1, y1, z1, col=False):
    hbox(mat, x0, y0, H["z"] + z0, x1, y1, H["z"] + z1, col)


def hs(mat, rect, z0, z1):
    """Como hb, pero con el rectangulo (x0, y0, x1, y1) que dan `strip` y compania."""
    hb(mat, rect[0], rect[1], z0, rect[2], rect[3], z1)


def strip(x0, y0, x1, y1, side, t):
    return {"N": (x0, y1 - t, x1, y1), "S": (x0, y0, x1, y0 + t), "E": (x1 - t, y0, x1, y1), "O": (x0, y0, x0 + t, y1)}[side]


def side_pair(side):
    return ("E", "O") if side in "NS" else ("N", "S")


def sofa(x0, y0, x1, y1, back, mat="tela_sofa"):
    hb(mat, x0, y0, 0.08, x1, y1, 0.42)
    hs(mat, strip(x0, y0, x1, y1, back, 0.22), 0.42, 0.88)
    for s in side_pair(back):
        hs(mat, strip(x0, y0, x1, y1, s, 0.2), 0.42, 0.62)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 0.9)


def armchair(x0, y0, x1, y1, back):
    sofa(x0, y0, x1, y1, back, "tela_roja")


def bed(x0, y0, x1, y1, head, blanket="cobija"):
    hb("madera_mueble", x0, y0, 0.1, x1, y1, 0.4)
    hb("sabana", x0 + 0.04, y0 + 0.04, 0.4, x1 - 0.04, y1 - 0.04, 0.54)
    hs("madera_mueble", strip(x0, y0, x1, y1, head, 0.1), 0.1, 1.0)
    px0, py0, px1, py1 = strip(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1, head, 0.5)
    hb("blanco", px0 + 0.05, py0 + 0.05, 0.54, px1 - 0.05, py1 - 0.05, 0.66)
    bx0, by0, bx1, by1 = strip(x0, y0, x1, y1, {"N": "S", "S": "N", "E": "O", "O": "E"}[head], (y1 - y0 if head in "NS" else x1 - x0) * 0.55)
    hb(blanket, bx0 + 0.03, by0 + 0.03, 0.54, bx1 - 0.03, by1 - 0.03, 0.6)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 0.6)


def table(x0, y0, x1, y1, top="madera_clara", h=0.76):
    hb(top, x0, y0, h - 0.06, x1, y1, h)
    for lx in (x0 + 0.06, x1 - 0.12):
        for ly in (y0 + 0.06, y1 - 0.12):
            hb("madera_mueble", lx, ly, 0, lx + 0.06, ly + 0.06, h - 0.06)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + h)


def chair(cx, cy, face):
    hb("madera_clara", cx - 0.22, cy - 0.22, 0.42, cx + 0.22, cy + 0.22, 0.47)
    for dx in (-0.2, 0.16):
        for dy in (-0.2, 0.16):
            hb("madera_mueble", cx + dx, cy + dy, 0, cx + dx + 0.04, cy + dy + 0.04, 0.42)
    hs("madera_clara", strip(cx - 0.22, cy - 0.22, cx + 0.22, cy + 0.22, face, 0.05), 0.47, 0.95)


def counter(x0, y0, x1, y1, front, top="ceramica"):
    hb("madera_clara", x0, y0, 0, x1, y1, 0.86)
    hb(top, x0 - (0.02 if front in "NS" else 0), y0 - (0.02 if front in "EO" else 0), 0.86, x1 + (0.02 if front in "NS" else 0), y1 + (0.02 if front in "EO" else 0), 0.9)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 0.9)


def fridge(x0, y0, x1, y1, front):
    hb("blanco", x0, y0, 0, x1, y1, 1.85)
    hs("metal", strip(x0, y0, x1, y1, front, 0.04), 0.9, 1.5)
    hs("negro", strip(x0, y0, x1, y1, front, 0.03), 1.1, 1.3)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 1.85)


def stove(x0, y0, x1, y1, front):
    hb("blanco", x0, y0, 0, x1, y1, 0.88)
    hb("negro", x0 + 0.05, y0 + 0.05, 0.88, x1 - 0.05, y1 - 0.05, 0.92)
    for fx in (0.3, 0.7):
        for fy in (0.3, 0.7):
            hb("metal_oscuro", x0 + (x1 - x0) * fx - 0.07, y0 + (y1 - y0) * fy - 0.07, 0.92, x0 + (x1 - x0) * fx + 0.07, y0 + (y1 - y0) * fy + 0.07, 0.95)
    hs("negro", strip(x0, y0, x1, y1, front, 0.03), 0.3, 0.7)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 0.92)


def sink(x0, y0, x1, y1, front):
    counter(x0, y0, x1, y1, front)
    hb("metal", x0 + 0.12, y0 + 0.12, 0.89, x1 - 0.12, y1 - 0.12, 0.91)
    hb("metal", (x0 + x1) / 2 - 0.02, y1 - 0.14 if front == "S" else y0 + 0.08, 0.9, (x0 + x1) / 2 + 0.02, y1 - 0.1 if front == "S" else y0 + 0.12, 1.15)


def tv_unit(x0, y0, x1, y1, front):
    hb("madera_mueble", x0, y0, 0, x1, y1, 0.5)
    sx0, sy0, sx1, sy1 = strip(x0, y0, x1, y1, {"N": "S", "S": "N", "E": "O", "O": "E"}[front], 0.08)
    if front in "NS":
        hb("pantalla", x0 + 0.1, sy0, 0.6, x1 - 0.1, sy1 + 0.04, 1.2)
    else:
        hb("pantalla", sx0, y0 + 0.1, 0.6, sx1 + 0.04, y1 - 0.1, 1.2)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 1.2)


def wardrobe(x0, y0, x1, y1, front):
    hb("madera_mueble", x0, y0, 0, x1, y1, 2.1)
    hs("madera_clara", strip(x0, y0, x1, y1, front, 0.04), 0.1, 2.0)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 2.1)


def shelf(x0, y0, x1, y1, front):
    hb("madera_mueble", x0, y0, 0, x1, y1, 1.9)
    for i, z in enumerate((0.35, 0.8, 1.25, 1.7)):
        a = strip(x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, front, 0.2)
        hb(("rojo", "azul", "amarillo", "verde")[i], a[0], a[1], z, a[2], a[3], z + 0.26)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 1.9)


def nightstand(x0, y0, x1, y1):
    hb("madera_mueble", x0, y0, 0, x1, y1, 0.5)
    hb("luz_int", (x0 + x1) / 2 - 0.07, (y0 + y1) / 2 - 0.07, 0.5, (x0 + x1) / 2 + 0.07, (y0 + y1) / 2 + 0.07, 0.68)


def desk(x0, y0, x1, y1, front):
    table(x0, y0, x1, y1, "madera_mueble", 0.74)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    hb("pantalla", cx - 0.25, cy - 0.04, 0.76, cx + 0.25, cy + 0.04, 1.1)
    hb("negro", cx - 0.2, cy - 0.3, 0.76, cx + 0.2, cy - 0.12, 0.78)
    chair(cx, cy + (0.7 if front == "N" else -0.7), "N" if front == "N" else "S")


def toilet(x0, y0, x1, y1, back):
    hb("ceramica", x0, y0, 0, x1, y1, 0.4)
    hs("ceramica", strip(x0, y0, x1, y1, back, 0.2), 0.4, 0.85)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 0.85)


def bathsink(x0, y0, x1, y1, back):
    hb("ceramica", x0 + 0.08, y0 + 0.08, 0, x1 - 0.08, y1 - 0.08, 0.2)
    hb("ceramica", x0, y0, 0.7, x1, y1, 0.85)
    hs("metal", strip(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1, back, 0.04), 0.85, 1.05)
    s = strip(x0, y0, x1, y1, back, 0.02)
    hb("vidrio", s[0], s[1], 1.1, s[2], s[3], 1.8)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 0.85)


def tub(x0, y0, x1, y1):
    t = 0.1
    hb("ceramica", x0, y0, 0, x1, y0 + t, 0.55)
    hb("ceramica", x0, y1 - t, 0, x1, y1, 0.55)
    hb("ceramica", x0, y0, 0, x0 + t, y1, 0.55)
    hb("ceramica", x1 - t, y0, 0, x1, y1, 0.55)
    hb("ceramica", x0, y0, 0, x1, y1, 0.2)
    hb("agua", x0 + t, y0 + t, 0.3, x1 - t, y1 - t, 0.32)
    hsolid(x0, y0, H["z"], x1, y1, H["z"] + 0.55)


def rug(x0, y0, x1, y1, mat="alfombra"):
    hb(mat, x0, y0, 0.0, x1, y1, 0.02)


def floor_lamp(x, y):
    hb("metal_oscuro", x - 0.12, y - 0.12, 0, x + 0.12, y + 0.12, 0.05)
    hb("metal_oscuro", x - 0.025, y - 0.025, 0.05, x + 0.025, y + 0.025, 1.5)
    hb("luz_int", x - 0.18, y - 0.18, 1.5, x + 0.18, y + 0.18, 1.8)
    wx, wy = W_(x, y)
    light(wx, wy, H["z"] + 1.6, "interior")


def potted_plant(x, y):
    hb("ladrillo", x - 0.17, y - 0.17, 0, x + 0.17, y + 0.17, 0.35)
    wx, wy = W_(x, y)
    for i, (dx, dy, dz, r) in enumerate(((0, 0, 0.7, 0.28), (0.12, 0.05, 0.95, 0.2), (-0.1, -0.08, 1.1, 0.18))):
        ball("hoja" if i % 2 else "hoja_clara", wx + dx, wy + dy, H["z"] + dz, r)
    hsolid(x - 0.2, y - 0.2, H["z"], x + 0.2, y + 0.2, H["z"] + 0.5)


def picture(x, y, z, face, w=0.8, h=0.55, mat="cuadro"):
    """Cuadro en el muro. face: hacia donde mira (N, S, E, O) en la casa."""
    t = 0.03
    if face in "NS":
        hb("marco", x - w / 2 - 0.03, y, z - 0.03, x + w / 2 + 0.03, y + t * (1 if face == "S" else -1), z + h + 0.03)
        hb(mat, x - w / 2, y, z, x + w / 2, y + (t + 0.015) * (1 if face == "S" else -1), z + h)
    else:
        hb("marco", x, y - w / 2 - 0.03, z - 0.03, x + t * (1 if face == "E" else -1), y + w / 2 + 0.03, z + h + 0.03)
        hb(mat, x, y - w / 2, z, x + (t + 0.015) * (1 if face == "E" else -1), y + w / 2, z + h)


def ceiling_light(x, y, z):
    wx, wy = W_(x, y)
    hb("luz_int", x - 0.3, y - 0.3, z - 0.05 - H["z"], x + 0.3, y + 0.3, z - H["z"])
    light(wx, wy, z - 0.2, "interior")


def azotea(z0, cap):
    """Techo plano con barandal alto, escalera de fuera (lado oeste de la casa) y tinaco."""
    W, D = H["W"], H["D"]
    hbox(cap, -0.25, -0.25, z0, W + 0.25, D + 0.25, z0 + 0.04)
    n = math.ceil(z0 / 0.2)
    rise, run, y0 = z0 / n, 0.24, 0.3
    ye = y0 + n * run
    g1 = min(ye + 1.4, D - 0.1)
    top, wm = z0 + 1.1, H["wall_mat"]
    hbox(wm, -0.1, -0.1, z0, W + 0.1, 0.1, top, True)
    hbox(wm, -0.1, D - 0.1, z0, W + 0.1, D + 0.1, top, True)
    hbox(wm, W - 0.1, 0.1, z0, W + 0.1, D - 0.1, top, True)
    hbox(wm, -0.1, 0.1, z0, 0.1, ye, top, True)
    hbox(wm, -0.1, g1, z0, 0.1, D - 0.1, top, True)
    for i in range(n):
        hbox("concreto", -1.35, y0 + i * run, 0, -0.1, y0 + (i + 1) * run, rise * (i + 1))
        if i % 2 == 0:
            j = min(i + 2, n)
            hsolid(-1.35, y0 + i * run, 0, -0.1, y0 + j * run, rise * j)
    hbox("concreto", -1.35, ye, z0 - 0.15, 0.1, g1, z0, True)
    hsolid(-1.42, y0, 0, -1.3, g1, z0 + 1.0)
    hsolid(-1.42, g1 - 0.05, 0, 0.1, g1 + 0.05, z0 + 1.0)
    for i in range(0, n + 1, 3):
        hbox("metal", -1.35, y0 + i * run - 0.03, rise * i, -1.29, y0 + i * run + 0.03, rise * i + 1.0)
    wx, wy = W_(-1.32, (y0 + ye) / 2)
    ang = math.degrees(math.atan2(z0, ye - y0))
    box("metal", wx, wy, z0 / 2 + 1.0 - 0.03, 0.06, math.hypot(ye - y0, z0), 0.06, rz=H["rot"], rx=ang)
    hbox("metal", -1.37, ye, z0, -1.31, g1, z0 + 1.0)
    # tinaco, aire acondicionado y una caja para cubrirse
    tx, ty = W_(W - 1.6, D - 1.6)
    for dx_, dy_ in ((-0.45, -0.45), (0.45, -0.45), (-0.45, 0.45), (0.45, 0.45)):
        cyl("metal", tx + dx_, ty + dy_, z0 + 0.04, 0.05, 0.6, 6)
    cyl("blanco", tx, ty, z0 + 0.64, 0.75, 1.1, 12)
    cyl("blanco", tx, ty, z0 + 1.74, 0.75, 0.12, 12, r2=0.35)
    solid(tx - 0.8, ty - 0.8, z0, tx + 0.8, ty + 0.8, z0 + 1.9)
    hbox("gris_oficina", W * 0.45, D - 1.6, z0 + 0.04, W * 0.45 + 1.4, D - 0.7, z0 + 0.9, True)
    hbox("metal_oscuro", W * 0.45 + 0.2, D - 1.55, z0 + 0.9, W * 0.45 + 1.2, D - 0.75, z0 + 0.98)
    hbox("madera_clara", W * 0.5, 1.6, z0 + 0.04, W * 0.5 + 1.0, 2.6, z0 + 1.04, True)


def foundation(floor_mat="piso_madera"):
    W, D = H["W"], H["D"]
    hbox("cimiento", -0.2, -0.2, -0.1, W + 0.2, D + 0.2, FL - 0.005, True)
    hbox(floor_mat, 0, 0, FL - 0.005, W, D, FL)


def tile_floor(x0, y0, x1, y1, z=FL):
    hbox("azulejo", x0, y0, z, x1, y1, z + 0.012)


def house_A(wall_mat, roof_mat):
    """Casa de un piso, 12 x 10 m: sala, cocina, 2 recamaras y bano."""
    H.update(W=12.0, D=10.0, z=FL, wall_mat=wall_mat)
    foundation()
    tile_floor(7.1, 0.1, 11.9, 5.4)
    tile_floor(5.1, 5.6, 7.9, 9.9)
    shell(wall_mat, 0, WH, front=[door(3.0, 4.1, FL), win(0.8, 2.4, FL), win(5.0, 6.6, FL), win(8.6, 10.6, FL)],
          back=[win(1.2, 3.2, FL), win(6.2, 7.0, 1.0), win(9.0, 11.0, FL)],
          west=[win(1.4, 3.6, FL), win(6.6, 8.6, FL)], east=[door(2.0, 3.1, FL), win(6.6, 8.6, FL)])
    part_wall(0.1, 5.5, 11.9, 5.5, FL, WH, [(3.4, 4.5), (6.0, 7.1), (9.2, 10.3)])
    part_wall(5.0, 5.55, 5.0, 9.9, FL, WH)
    part_wall(8.0, 5.55, 8.0, 9.9, FL, WH)
    part_wall(7.0, 0.1, 7.0, 2.2, FL, WH)
    hbox("cielo_raso", 0.1, 0.1, WH, 11.9, 9.9, WH + 0.15, True)
    # sala: tele en el muro oeste, sillon de frente; el pasillo de la puerta a la recamara queda libre
    tv_unit(0.15, 1.7, 0.65, 3.3, "E")
    sofa(2.05, 1.3, 2.95, 3.7, "E")
    table(1.15, 2.0, 1.6, 3.0, "madera_mueble", 0.42)
    rug(0.75, 1.4, 2.0, 3.6)
    armchair(0.6, 4.45, 1.55, 5.38, "N")
    floor_lamp(0.35, 5.15)
    potted_plant(2.5, 5.15)
    armchair(5.0, 0.18, 5.95, 1.1, "S")
    floor_lamp(6.35, 0.4)
    shelf(6.62, 0.35, 6.92, 2.0, "O")
    shelf(4.7, 5.15, 5.85, 5.42, "S")
    picture(1.9, 5.42, 1.4, "S", 0.9, 0.6)
    ceiling_light(3.5, 2.7, WH)
    # cocina en linea contra el muro del frente y comedor al centro
    fridge(7.1, 0.13, 7.9, 0.85, "N")
    stove(7.95, 0.13, 8.65, 0.8, "N")
    sink(8.7, 0.13, 10.2, 0.8, "N")
    counter(10.25, 0.13, 11.85, 0.8, "N")
    table(8.6, 2.5, 10.4, 3.5)
    for cx, cy, f in ((9.0, 2.25, "S"), (10.0, 2.25, "S"), (9.0, 3.75, "N"), (10.0, 3.75, "N")):
        chair(cx, cy, f)
    shelf(10.7, 5.15, 11.85, 5.42, "S")
    ceiling_light(9.5, 2.7, WH)
    # recamara 1
    bed(1.3, 7.75, 2.9, 9.85, "N")
    nightstand(0.7, 9.3, 1.2, 9.8)
    nightstand(3.0, 9.3, 3.5, 9.8)
    wardrobe(4.3, 7.7, 4.9, 9.3, "O")
    wardrobe(0.15, 5.6, 0.75, 6.5, "E")
    desk(1.4, 5.6, 2.7, 6.2, "N")
    rug(3.1, 8.0, 4.1, 8.9, "alfombra_azul")
    ceiling_light(2.5, 7.7, WH)
    # bano
    toilet(5.1, 9.25, 5.7, 9.85, "N")
    tub(6.2, 9.0, 7.9, 9.85)
    bathsink(7.3, 6.4, 7.9, 7.2, "E")
    rug(6.1, 8.1, 7.3, 8.7, "alfombra_azul")
    ceiling_light(6.5, 7.7, WH)
    # recamara 2
    bed(9.65, 7.75, 11.25, 9.85, "N", "tela_roja")
    nightstand(9.0, 9.3, 9.5, 9.8)
    nightstand(11.35, 9.3, 11.85, 9.8)
    wardrobe(8.1, 6.0, 8.7, 7.6, "E")
    desk(10.45, 5.6, 11.75, 6.2, "N")
    ceiling_light(10.0, 7.7, WH)
    azotea(WH + 0.15, roof_mat)


def house_B(wall_mat, roof_mat):
    """Casa de dos pisos, 9 x 9 m: abajo sala-cocina; arriba 2 recamaras y bano; escalera de 15 escalones."""
    H.update(W=9.0, D=9.0, z=FL, wall_mat=wall_mat)
    foundation()
    tile_floor(3.0, 7.4, 8.9, 8.9)
    UP = 3.0
    shell(wall_mat, 0, WH, front=[door(3.6, 4.7, FL), win(6.0, 8.0, FL), win(1.8, 3.0, FL)], back=[win(1.5, 3.3, FL), win(5.5, 7.5, FL)],
          west=[win(6.0, 8.0, FL)], east=[win(2.0, 4.0, FL), win(5.8, 7.6, FL)])
    # losa del segundo piso, con el hueco de la escalera
    for a in ((0, 0, 9, 1.0), (1.6, 1.0, 9, 5.3), (0, 5.3, 9, 9)):
        hbox("cielo_raso", a[0], a[1], WH, a[2], a[3], UP - 0.02, True)
        hbox("piso_madera", a[0], a[1], UP - 0.02, a[2], a[3], UP, True)
    hbox("pared_int", 0.1, 1.0, WH, 0.2, 5.3, UP)           # tapa el costado de la escalera
    # escalera: 15 escalones que suben hacia el norte
    steps = 15
    rise = (UP - FL) / steps
    for i in range(steps):
        y0 = 1.0 + i * 0.28
        hbox("madera_clara", 0.15, y0, FL, 1.55, y0 + 0.28, FL + rise * (i + 1), True)
    hbox("madera_mueble", 1.55, 1.0, FL, 1.6, 5.3, FL + 1.0)
    # segundo piso
    shell(wall_mat, WH, WH + UP, front=[win(2.2, 4.0, UP), win(6.0, 8.0, UP)], back=[win(1.5, 3.3, UP), win(7.2, 8.4, UP + 0.2)],
          west=[win(6.2, 8.0, UP)], east=[win(1.5, 3.5, UP), win(6.0, 7.8, UP)])
    part_wall(1.7, 0.1, 1.7, 5.4, UP, UP + WH, [], "pared_int")
    part_wall(1.8, 5.4, 8.9, 5.4, UP, UP + WH, [(4.0, 5.1), (7.6, 8.7)])
    part_wall(5.3, 0.1, 5.3, 5.3, UP, UP + WH)
    part_wall(6.2, 5.5, 6.2, 8.9, UP, UP + WH, [(6.0, 7.1)])
    hbox("cielo_raso", 0.1, 0.1, UP + WH, 8.9, 8.9, UP + WH + 0.15, True)
    H["z"] = FL
    # planta baja: sala al este con la tele en su muro, comedor y cocina al fondo
    tv_unit(8.3, 1.4, 8.85, 3.4, "O")
    sofa(5.9, 1.2, 6.8, 3.8, "O")
    table(7.25, 1.9, 7.75, 3.1, "madera_mueble", 0.42)
    rug(6.85, 1.3, 8.2, 3.7, "alfombra_azul")
    armchair(7.1, 4.2, 8.1, 5.15, "N")
    floor_lamp(8.6, 4.7)
    potted_plant(2.0, 0.45)
    potted_plant(8.55, 0.5)
    picture(8.87, 6.5, 1.4, "O", 0.9, 0.6)
    ceiling_light(6.3, 3.0, WH)
    counter(2.0, 8.2, 3.35, 8.85, "S")
    sink(3.4, 8.2, 4.8, 8.85, "S")
    counter(4.85, 8.2, 5.55, 8.85, "S")
    stove(5.6, 8.2, 6.35, 8.85, "S")
    counter(6.4, 8.2, 8.05, 8.85, "S")
    fridge(8.1, 8.15, 8.85, 8.85, "S")
    table(2.7, 5.9, 4.5, 6.9)
    for cx, cy, f in ((3.15, 5.65, "S"), (4.05, 5.65, "S"), (3.15, 7.15, "N"), (4.05, 7.15, "N")):
        chair(cx, cy, f)
    ceiling_light(4.5, 6.5, WH)
    # planta alta: recamara 1
    H["z"] = UP
    bed(2.6, 0.15, 4.2, 2.25, "S")
    nightstand(2.0, 0.15, 2.5, 0.65)
    nightstand(4.3, 0.15, 4.8, 0.65)
    wardrobe(1.8, 2.7, 2.4, 4.1, "E")
    desk(2.1, 4.7, 3.4, 5.3, "S")
    rug(2.7, 2.6, 4.3, 3.8)
    ceiling_light(3.5, 2.8, UP + WH)
    # recamara 2
    bed(6.35, 0.15, 7.95, 2.25, "S", "tela_roja")
    nightstand(5.75, 0.15, 6.25, 0.65)
    nightstand(8.05, 0.15, 8.55, 0.65)
    wardrobe(5.4, 2.6, 6.0, 4.0, "E")
    desk(5.6, 4.7, 6.9, 5.3, "S")
    ceiling_light(7.0, 2.8, UP + WH)
    # bano
    toilet(6.3, 8.25, 6.9, 8.85, "N")
    tub(7.3, 8.0, 8.85, 8.85)
    bathsink(8.25, 6.9, 8.85, 7.7, "E")
    tile_floor(6.3, 5.55, 8.9, 8.9, UP)
    ceiling_light(7.5, 7.0, UP + WH)
    # estancia arriba de la escalera
    armchair(0.2, 7.9, 1.2, 8.85, "N")
    floor_lamp(1.55, 8.6)
    shelf(3.8, 8.6, 5.4, 8.87, "S")
    potted_plant(5.8, 8.55)
    rug(1.6, 6.3, 3.4, 7.6)
    ceiling_light(2.8, 7.2, UP + WH)
    H["z"] = FL
    azotea(UP + WH + 0.15, roof_mat)


def house_C(wall_mat, roof_mat):
    """Casita de un piso, 9 x 8 m: sala-cocina al frente, recamara y bano atras."""
    H.update(W=9.0, D=8.0, z=FL, wall_mat=wall_mat)
    foundation()
    tile_floor(5.55, 4.8, 8.9, 7.9)
    shell(wall_mat, 0, WH, front=[door(4.0, 5.1, FL), win(1.0, 2.8, FL), win(6.2, 8.0, FL)], back=[win(1.8, 3.8, FL), win(6.8, 7.6, 1.0)],
          west=[win(1.5, 3.5, FL), win(5.5, 7.0, FL)], east=[win(1.5, 3.5, FL)])
    part_wall(0.1, 4.6, 8.9, 4.6, FL, WH, [(1.5, 2.6), (6.0, 7.1)])
    part_wall(5.5, 4.7, 5.5, 7.9, FL, WH)
    hbox("cielo_raso", 0.1, 0.1, WH, 8.9, 7.9, WH + 0.15, True)
    # sala: tele en el muro oeste y sillon de frente
    tv_unit(0.15, 1.2, 0.65, 2.8, "E")
    sofa(2.6, 0.9, 3.5, 3.3, "E", "tela_roja")
    table(1.35, 1.55, 1.85, 2.55, "madera_mueble", 0.42)
    rug(0.8, 1.0, 2.5, 3.1)
    armchair(0.18, 3.5, 1.15, 4.45, "N")
    floor_lamp(0.4, 0.45)
    shelf(3.2, 4.25, 4.8, 4.52, "S")
    potted_plant(5.2, 4.2)
    ceiling_light(3.0, 2.2, WH)
    # cocina en linea contra el muro este y comedor
    fridge(8.15, 0.15, 8.85, 0.9, "O")
    counter(8.2, 0.95, 8.85, 1.7, "O")
    sink(8.2, 1.75, 8.85, 2.75, "O")
    stove(8.2, 2.8, 8.85, 3.55, "O")
    counter(8.2, 3.6, 8.85, 4.5, "O")
    table(6.2, 1.55, 7.2, 3.05)
    for cx, cy, f in ((5.95, 1.95, "O"), (5.95, 2.65, "O"), (7.45, 1.95, "E"), (7.45, 2.65, "E")):
        chair(cx, cy, f)
    ceiling_light(7.0, 2.0, WH)
    # recamara
    bed(2.7, 5.75, 4.3, 7.85, "N", "tela_roja")
    nightstand(2.1, 7.3, 2.6, 7.8)
    nightstand(4.4, 7.3, 4.9, 7.8)
    wardrobe(4.8, 4.75, 5.4, 6.3, "O")
    wardrobe(0.15, 7.1, 0.75, 7.85, "E")
    ceiling_light(2.8, 6.2, WH)
    # bano
    toilet(5.65, 7.25, 6.25, 7.85, "N")
    tub(7.2, 7.0, 8.85, 7.85)
    bathsink(8.25, 5.2, 8.85, 6.0, "E")
    ceiling_light(7.0, 6.0, WH)
    azotea(WH + 0.15, roof_mat)



def rect_world(x0, y0, x1, y1):
    (ax, ay), (bx, by) = W_(x0, y0), W_(x1, y1)
    return (min(ax, bx), min(ay, by), max(ax, bx), max(ay, by))


def rects_minus(r, holes):
    """Rectangulo menos huecos, en rectangulos (tiras)."""
    ys = sorted({r[1], r[3], *[min(max(h[i], r[1]), r[3]) for h in holes for i in (1, 3)]})
    out = []
    for y0, y1 in zip(ys, ys[1:]):
        if y1 - y0 < 1e-6:
            continue
        cuts = sorted((max(h[0], r[0]), min(h[2], r[2])) for h in holes if h[1] < y1 - 1e-6 and h[3] > y0 + 1e-6 and h[2] > r[0] and h[0] < r[2])
        x = r[0]
        for a, b in cuts:
            if a > x + 1e-6:
                out.append((x, y0, a, y1))
            x = max(x, b)
        if x < r[2] - 1e-6:
            out.append((x, y0, r[2], y1))
    return out


def slide_leaf(name, cx, cy, z0, sx, sy, sz, mat="metal"):
    """Hoja corrediza: caja con su origen en la base, para moverla de lado."""
    bm = bmesh.new()
    res = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=res["verts"])
    bmesh.ops.translate(bm, vec=(0, 0, sz / 2), verts=res["verts"])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material(mat))
    o = bpy.data.objects.new(name, me)
    o.location = (cx, cy, z0)
    scene.collection.objects.link(o)
    return o


def basement():
    """Sotano bajo toda la casa. Se entra por una escalera que baja en el patio de atras (foso con barandal)."""
    W, D = H["W"], H["D"]
    FZ = -2.9
    pit = (W - 2.7, D, W - 1.1, D + 4.4)
    HOLES.append(rect_world(0, 0, W, D))
    HOLES.append(rect_world(*pit))
    hsolid(0, 0, -3.5, W, D, FZ)
    hsolid(pit[0], pit[1], -3.5, pit[2], pit[3], FZ)
    hbox("cemento", 0, 0, FZ - 0.1, W, D, FZ)
    hbox("cemento", pit[0], pit[1], FZ - 0.1, pit[2], pit[3], FZ)
    # muros por dentro (el choque lo da la tierra que rodea el hueco)
    t = 0.12
    hbox("concreto", 0, 0, FZ, t, D, -0.1)
    hbox("concreto", W - t, 0, FZ, W, D, -0.1)
    hbox("concreto", t, 0, FZ, W - t, t, -0.1)
    hwall("concreto", t, D - t / 2, W - t, D - t / 2, FZ, -0.1, [(pit[0], pit[2], None, FZ + 2.2)], t=t, col=False, glass=False, inward=(0, -1))
    # muro divisorio con una puerta
    hwall("concreto", W - 4.2, t, W - 4.2, D - t, FZ, -0.1, [(D / 2 - 0.6, D / 2 + 0.6, None, FZ + 2.2)], t=0.2, glass=False, inward=(1, 0))
    # foso de la escalera
    hbox("concreto", pit[0], pit[1], FZ, pit[0] + 0.1, pit[3], 0.0)
    hbox("concreto", pit[2] - 0.1, pit[1], FZ, pit[2], pit[3], 0.0)
    n = 15
    rise, run = -FZ / n, 0.28
    for i in range(n):
        hbox("concreto", pit[0] + 0.1, pit[1] + 0.2 + i * run, FZ, pit[2] - 0.1, pit[1] + 0.2 + (i + 1) * run, FZ + rise * (i + 1))
        if i % 2 == 0:
            j = min(i + 2, n)
            hsolid(pit[0] + 0.1, pit[1] + 0.2 + i * run, FZ, pit[2] - 0.1, pit[1] + 0.2 + j * run, FZ + rise * j)
    for x in (pit[0] - 0.12, pit[2] + 0.12):
        hbox("metal", x - 0.03, pit[1] + 0.4, 0, x + 0.03, pit[3] - 0.1, 1.0)
        hsolid(x - 0.05, pit[1] + 0.4, 0, x + 0.05, pit[3] - 0.1, 1.0)
        for yy in (pit[1] + 0.5, pit[1] + 2.3, pit[3] - 0.2):
            hbox("metal", x - 0.04, yy - 0.04, 0, x + 0.04, yy + 0.04, 1.1)
    # ahi abajo
    H["z"] = FZ
    shelf(0.3, 0.15, W - 4.6, 0.45, "N")
    shelf(0.15, 1.0, 0.45, D - 1.6, "E")
    for cx, cy, sz in ((1.4, D - 1.1, 0.8), (2.3, D - 1.0, 0.6), (1.7, D - 1.8, 0.6)):
        hb("madera_clara", cx - sz / 2, cy - sz / 2, 0, cx + sz / 2, cy + sz / 2, sz, True)
    table(W / 2 - 1.6, D - 0.95, W / 2 + 0.2, D - 0.3, "madera_mueble", 0.9)
    hb("concreto", W / 2 - 2.4, D / 2 - 0.2, 0, W / 2 - 2.0, D / 2 + 0.2, 2.8, True)
    hb("blanco", W - 1.3, 0.3, 0, W - 0.3, 1.0, 0.95, True)
    hb("gris_oficina", W - 1.3, 1.15, 0, W - 0.3, 1.85, 0.95, True)
    bx, by = W_(W - 1.0, 2.9)
    cyl("metal", bx, by, FZ, 0.4, 1.5, 10)
    solid(bx - 0.42, by - 0.42, FZ, bx + 0.42, by + 0.42, FZ + 1.5)
    hb("madera_clara", W - 3.7, D - 1.2, 0, W - 3.1, D - 0.6, 0.6, True)
    hb("rojo", W - 3.8, 1.2, 0, W - 3.2, 1.8, 0.5, True)
    for lx, ly in ((W / 2 - 2.5, D / 2), (W - 2.0, D / 2)):
        wx, wy = W_(lx, ly)
        hb("luz_int", lx - 0.3, ly - 0.3, 2.75, lx + 0.3, ly + 0.3, 2.8)
        light(wx, wy, FZ + 2.6, "interior")
    H["z"] = FL


def ground_strips(holes):
    """Pasto y piso solido por tiras, dejando los huecos de los sotanos y los fosos."""
    ys = sorted({-AY, AY, *(h[1] for h in holes), *(h[3] for h in holes)})
    for y0, y1 in zip(ys, ys[1:]):
        cuts = sorted((h[0], h[2]) for h in holes if h[1] < y1 - 1e-6 and h[3] > y0 + 1e-6)
        x, segs = -AX, []
        for a, b in cuts:
            if a > x + 1e-6:
                segs.append((x, a))
            x = max(x, b)
        if x < AX - 1e-6:
            segs.append((x, AX))
        for a, b in segs:
            slab("pasto", a, y0, b, y1, -0.2, 0.0)
            solid(a, y0, -3.5, b, y1, 0.0)


def elevator(LV, SHAFT):
    """Cabina que sube y baja por todos los pisos y la azotea. Misma forma de datos que el ascensor del edificio de oficinas."""
    n_levels = len(LV)
    (dx0, dy0, dx1, dy1) = rect_world(SHAFT[2] - 0.1, 8.1, SHAFT[2] + 0.1, 9.6)   # abertura (mundo)
    plane = (dx0 + dx1) / 2
    ya, yb = dy0, dy1
    cab_in = rect_world(SHAFT[0] + 0.2, SHAFT[1] + 0.2, SHAFT[2] - 0.2, SHAFT[3] - 0.2)  # interior de la cabina (mundo)
    assert cab_in[0] > plane, "la cabina debe quedar del lado +x de la puerta"
    ymid = (ya + yb) / 2
    ccx, ccy = (cab_in[0] + cab_in[2]) / 2, (cab_in[1] + cab_in[3]) / 2
    zb = FL
    cab_w, cab_d = cab_in[2] - cab_in[0], cab_in[3] - cab_in[1]
    front = cab_in[0] - 0.02
    state["floor"] = "cab"
    box("metal_oscuro", ccx, ccy, zb, cab_w, cab_d, 0.05)
    box("alfombra_gris", ccx, ccy, zb + 0.05, cab_w - 0.1, cab_d - 0.1, 0.015)
    for yy in (cab_in[1], cab_in[3]):
        box("madera_mueble", ccx, yy, zb, cab_w, 0.04, 2.6)
        box("metal", ccx, yy + (0.03 if yy == cab_in[1] else -0.03), zb + 0.95, cab_w - 0.1, 0.04, 0.05)
    box("madera_mueble", cab_in[2], ccy, zb, 0.04, cab_d, 2.6)
    box("vidrio", cab_in[2] - 0.03, ccy, zb + 1.0, 0.01, cab_d * 0.8, 1.3)
    box("metal", cab_in[2] - 0.05, ccy, zb + 0.95, 0.04, cab_d - 0.1, 0.05)
    box("blanco", ccx, ccy, zb + 2.6, cab_w, cab_d, 0.05)
    box("luz_int", ccx, ccy, zb + 2.58, 1.0, 1.0, 0.02)
    for lo, hi in ((cab_in[1], ya), (yb, cab_in[3])):
        box("metal", front, (lo + hi) / 2, zb, 0.04, hi - lo, 2.6)
    box("metal", front, ymid, zb + 2.4, 0.04, yb - ya, 0.2)
    # botonera: dos columnas y cuatro filas en el tramo de frente de la derecha
    py = (yb + cab_in[3]) / 2
    box("negro", front + 0.015, py, zb + 0.82, 0.02, 0.42, 0.9)
    BW, BH = 0.16, 0.12
    cab_buttons = []
    for k in range(n_levels):
        yy = py + (-0.1 if k % 2 == 0 else 0.1)
        zz = zb + 0.93 + (k // 2) * 0.2
        box("luz_int", front + 0.028, yy, zz - 0.04, 0.012, 0.15, 0.1)
        letters("PB" if k == 0 else ("A" if k == n_levels - 1 else str(k)), front + 0.036, yy, zz, "E", 0.07)
        cab_buttons.append({"tipo": "cabina", "piso": k, "pos": [round(front + 0.03, 3), round(zz, 3), round(-yy, 3)], "normal": [1, 0, 0]})
    state["floor"] = 0
    box_ = lambda *a: None
    # hojas de cabina
    cab_doors = []
    for label, lo, hi, d in (("A", ya, ymid, -1), ("B", ymid, yb, 1)):
        o = slide_leaf(f"Cabina_Puerta_{label}", front - 0.0, (lo + hi) / 2, zb, 0.04, hi - lo - 0.02, 2.4)
        cab_doors.append(o)
    ELEV["cab_doors"] = cab_doors
    # hojas de cada piso, botones de llamar e indicadores
    call_buttons, indicators = [], []
    for k, z in enumerate(LV):
        name = f"Ascensor_P{k + 1}"
        objs = []
        for label, lo, hi, d in (("A", ya, ymid, -1), ("B", ymid, yb, 1)):
            o = slide_leaf(f"{name}_{label}", plane - 0.07, (lo + hi) / 2, z, 0.05, hi - lo - 0.02, 2.4)
            objs.append((o, d * (hi - lo) * 0.93))
        SLIDERS.append((name, objs))
        DOORS.append({"nombre": name, "piso": k, "tipo": "corrediza",
                      "caja": [round(plane - 0.1, 3), round(z, 3), round(-yb, 3), round(plane - 0.03, 3), round(z + 2.4, 3), round(-ya, 3)],
                      "centro": [round(plane - 0.07, 3), round(z + 1.2, 3), round(-ymid, 3)]})
        by = yb + 0.3
        box("metal", plane - 0.1, by, z + 0.98, 0.05, 0.24, 0.4)
        call_buttons.append({"tipo": "llamar", "piso": k, "pos": [round(plane - 0.13, 3), round(z + 1.18, 3), round(-by, 3)], "normal": [-1, 0, 0]})
        box("negro", plane - 0.11, ymid, z + 2.52, 0.03, 0.6, 0.28)
        indicators.append([round(plane - 0.13, 3), round(z + 2.62, 3), round(-ymid, 3)])
    ELEV.update({"nodo": "Cabina", "interior": [round(cab_in[0], 3), round(-cab_in[3], 3), round(cab_in[2], 3), round(-cab_in[1], 3)],
                 "botones": cab_buttons + call_buttons, "tamanoBoton": [BW, BH],
                 "indicadorCabina": [round(front + 0.03, 3), round(zb + 2.3, 3), round(-ymid, 3)], "indicadores": indicators,
                 "pisos": [{"numero": k + 1, "y": round(z, 3)} for k, z in enumerate(LV)]})


HELI = {}


def heliport(zr):
    """Plataforma de 20 x 20 m sobre la azotea (coordenadas de la casa de la torre) con el Mi-24 posado."""
    zd = zr + 3.6                                   # piso de la plataforma
    x0, x1, y0, y1 = -2.0, 18.0, -4.0, 16.0
    hueco = (9.2, 0.3, 14.32, 1.8)                  # por donde sube la escalera (deja 2.3 m libres sobre los escalones)
    for a in rects_minus((x0, y0, x1, y1), [hueco]):
        hbox("metal_oscuro", a[0], a[1], zd - 0.3, a[2], a[3], zd - 0.04, True)
        hbox("concreto", a[0], a[1], zd - 0.04, a[2], a[3], zd, True)
    for px, py in ((0.3, 0.3), (15.7, 0.3), (0.3, 11.7), (15.7, 11.7), (8.0, 11.7)):
        hbox("metal", px - 0.2, py - 0.2, zr, px + 0.2, py + 0.2, zd - 0.3, True)
    # escalera desde la azotea: 19 escalones delgados hacia +x
    n, run = 19, 0.28
    rise = (zd - zr) / n
    for i in range(n):
        xa = 9.0 + i * run
        top = zr + rise * (i + 1)
        hbox("metal", xa, 0.4, top - 0.12, xa + run, 1.7, top)
        hsolid(xa, 0.4, max(zr, top - 0.35), xa + run, 1.7, top)
    # orilla amarilla, circulo y la H
    for a in ((x0, y0, x1, y0 + 0.25), (x0, y1 - 0.25, x1, y1), (x0, y0 + 0.25, x0 + 0.25, y1 - 0.25), (x1 - 0.25, y0 + 0.25, x1, y1 - 0.25)):
        hbox("oro", a[0], a[1], zd, a[2], a[3], zd + 0.14, True)
    cx, cy = 8.0, 6.0
    for k in range(64):
        t = math.tau * k / 64
        px, py = cx + 7.6 * math.cos(t), cy + 7.6 * math.sin(t)
        hbox("oro", px - 0.3, py - 0.3, zd, px + 0.3, py + 0.3, zd + 0.008)
    for a in ((cx - 3.0, cy - 2.6, cx - 2.2, cy + 2.6), (cx + 2.2, cy - 2.6, cx + 3.0, cy + 2.6), (cx - 2.2, cy - 0.4, cx + 2.2, cy + 0.4)):
        hbox("blanco", a[0], a[1], zd, a[2], a[3], zd + 0.012)
    for px, py in ((x0 + 0.5, y0 + 0.5), (x1 - 0.5, y0 + 0.5), (x0 + 0.5, y1 - 0.5), (x1 - 0.5, y1 - 0.5)):
        hbox("metal", px - 0.08, py - 0.08, zd, px + 0.08, py + 0.08, zd + 0.3)
        wx, wy = W_(px, py)
        ball("rojo", wx, wy, zd + 0.4, 0.14)
        light(wx, wy, zd + 0.5, "calle")
    wx, wy = W_(cx, cy)
    HELI.update(pos=(wx, wy, zd))


def tower(cx, cy):
    """Edificio de 7 pisos con azotea para francotiradores. Cristales rompibles; escalera de dos tramos."""
    H.update(W=16.0, D=12.0, rot=180, cx=cx, cy=cy, z=FL, wall_mat="pared_azul")
    HOUSE.update(id="Torre", n=0, p=0)
    W, D, ST, N = 16.0, 12.0, 3.4, 7
    LV = [FL + ST * k for k in range(N + 1)]
    foundation("azulejo")
    hole = (0.15, 1.6, 3.2, 5.1)
    SHAFT = (6.4, 7.4, 9.3, 10.3)                  # hueco del elevador (muros por el centro)
    SHAFT_HOLE = (6.3, 7.3, 9.4, 10.4)
    run = 0.28
    rise = ST / 18
    for k in range(N):
        z0, z1 = LV[k], LV[k + 1] - 0.3
        wm = "pared_azul"
        win = lambda a, b: (a, b, z0 + 0.9, z0 + 2.4)
        dr = lambda a, b: (a, b, None, z0 + 2.2)
        if k == 0:
            front = [win(1.0, 3.4), dr(6.9, 8.0), dr(8.0, 9.1), win(12.6, 15.0)]
            back = [win(1.0, 3.4), win(4.6, 7.0), win(9.0, 11.4), dr(12.8, 13.9)]
        else:
            front = [win(1.0, 3.4), win(4.6, 7.0), win(9.0, 11.4), win(12.6, 15.0)]
            back = list(front)
        west = [win(2.2, 4.4), win(6.5, 9.5)]
        east = [win(1.2, 4.2), win(5.2, 8.2), win(9.2, 11.4)]
        pre = f"Torre_P{k + 1}"
        hwall(wm, -0.15, 0, W + 0.15, 0, z0, z1, front, 0.3, True, False, True, True, (0, 1), pre + "_N")
        hwall(wm, -0.15, D, W + 0.15, D, z0, z1, back, 0.3, True, False, True, True, (0, -1), pre + "_S")
        hwall(wm, 0, 0.15, 0, D - 0.15, z0, z1, west, 0.3, True, False, True, True, (1, 0), pre + "_O")
        hwall(wm, W, 0.15, W, D - 0.15, z0, z1, east, 0.3, True, False, True, True, (-1, 0), pre + "_E")
        # rodapie decorativo en cada piso
        hbox("marco", -0.25, -0.25, LV[k + 1] - 0.45, W + 0.25, D + 0.25, LV[k + 1] - 0.25)
        # nucleo de la escalera y cuartos
        hwall("pared_int", 0.15, 5.2, 3.3, 5.2, z0, z1, [], 0.2, True, False, False, False)
        hwall("pared_int", 3.3, 0.15, 3.3, 5.3, z0, z1, [(0.3, 1.5, None, z0 + 2.2)], 0.2, True, False, True, False)
        hwall("pared_int", 3.4, 6.0, W - 0.15, 6.0, z0, z1, [(5.0, 6.2, None, z0 + 2.2), (11.0, 12.2, None, z0 + 2.2)], 0.2, True, False, True, False)
        hwall("pared_int", 9.6, 0.15, 9.6, 5.9, z0, z1, [(2.0, 3.2, None, z0 + 2.2)], 0.2, True, False, True, False)
        # escalera: dos tramos de 9 escalones y descanso
        LOSA = 0.3
        for i in range(9):
            a, b = LV[k] + rise * (i + 1), LV[k] + rise * (9 + i + 1)
            hbox("concreto", 0.15, 1.6 + i * run, max(LV[k], a - LOSA), 1.55, 1.6 + (i + 1) * run, a)
            hbox("concreto", 1.75, 4.12 - (i + 1) * run, b - LOSA, 3.2, 4.12 - i * run, b)
            if i % 2 == 0:       # el choque junta dos escalones (0.38 m, menos que lo que se sube sin saltar)
                j = min(i + 2, 9)
                hsolid(0.15, 1.6 + i * run, max(LV[k], LV[k] + rise * j - LOSA - rise), 1.55, 1.6 + j * run, LV[k] + rise * j)
                hsolid(1.75, 4.12 - j * run, LV[k] + rise * (9 + j) - LOSA - rise, 3.2, 4.12 - i * run, LV[k] + rise * (9 + j))
        hbox("concreto", 0.15, 4.12, LV[k] + rise * 9 - 0.2, 3.2, 5.1, LV[k] + rise * 9, True)
        hbox("pared_int", 1.55, 1.6, LV[k], 1.75, 4.12, z1, True)
        # muebles de oficina
        H["z"] = LV[k]
        if k == 0:
            counter(10.5, 8.6, 14.5, 9.4, "S")
            sofa(4.0, 10.6, 6.5, 11.7, "N")
            sofa(7.2, 10.6, 9.7, 11.7, "N", "tela_roja")
            potted_plant(4.0, 7.0)
            potted_plant(15.2, 7.0)
            table(4.2, 7.4, 5.4, 8.4, "madera_mueble", 0.42)
            for x in (6.0, 12.0):
                ceiling_light(x, 3.0, z1)
            ceiling_light(11.5, 9.0, z1)
        else:
            desk(4.8, 0.4, 6.2, 1.1, "N")
            desk(6.9, 0.4, 8.3, 1.1, "N")
            desk(10.5, 0.4, 11.9, 1.1, "N")
            desk(13.2, 0.4, 14.6, 1.1, "N")
            desk(3.8, 8.4, 5.2, 9.1, "N")
            desk(10.4, 8.4, 11.8, 9.1, "N")
            shelf(14.0, 6.2, 15.7, 6.45, "N") if k % 2 else wardrobe(14.4, 6.2, 15.6, 6.8, "S")
            hb("gris_oficina", 12.6, 10.9, 0, 13.8, 11.8, 1.05, True)
            potted_plant(15.3, 11.3)
            for x, y in ((6.5, 3.0), (12.5, 3.0), (4.8, 9.0), (12.5, 9.0)):
                ceiling_light(x, y, z1)
        H["z"] = FL
    # muros del hueco del elevador (de abajo hasta arriba de la caseta de la azotea)
    for k in range(N + 1):
        za, zb = LV[k], (LV[k + 1] if k < N else LV[N] + 3.0)
        wm_ = "concreto" if k < N else "pared_azul"
        hwall(wm_, SHAFT[0], SHAFT[1], SHAFT[0], SHAFT[3], za, zb, [], 0.2, True, False, False, False)
        hwall(wm_, SHAFT[0] + 0.1, SHAFT[1], SHAFT[2] - 0.1, SHAFT[1], za, zb, [], 0.2, True, False, False, False)
        hwall(wm_, SHAFT[0] + 0.1, SHAFT[3], SHAFT[2] - 0.1, SHAFT[3], za, zb, [], 0.2, True, False, False, False)
        hwall(wm_, SHAFT[2], SHAFT[1], SHAFT[2], SHAFT[3], za, zb, [(8.1, 9.6, None, LV[k] + 2.4)], 0.2, True, False, True, False)
    hbox("cemento", SHAFT[0] - 0.1, SHAFT[1] - 0.1, LV[N] + 3.0, SHAFT[2] + 0.1, SHAFT[3] + 0.1, LV[N] + 3.2, True)
    elevator(LV, SHAFT)
    # losas de cada piso con el hueco de la escalera, y la azotea
    for k in range(1, N + 1):
        zt = LV[k]
        for a in rects_minus((0, 0, W, D), [hole, SHAFT_HOLE]):
            hbox("cielo_raso" if k < N else "cemento", a[0], a[1], zt - 0.3, a[2], a[3], zt - 0.04, True)
            hbox("alfombra_gris" if k < N else "concreto", a[0], a[1], zt - 0.04, a[2], a[3], zt)
    zr = LV[N]
    hbox("pared_azul", -0.15, -0.15, zr, W + 0.15, 0.15, zr + 1.15, True)
    hbox("pared_azul", -0.15, D - 0.15, zr, W + 0.15, D + 0.15, zr + 1.15, True)
    hbox("pared_azul", -0.15, 0.15, zr, 0.15, D - 0.15, zr + 1.15, True)
    hbox("pared_azul", W - 0.15, 0.15, zr, W + 0.15, D - 0.15, zr + 1.15, True)
    hbox("marco", -0.2, -0.2, zr + 1.15, W + 0.2, 0.2, zr + 1.25)
    hbox("marco", -0.2, D - 0.2, zr + 1.15, W + 0.2, D + 0.2, zr + 1.25)
    hbox("marco", -0.2, 0.2, zr + 1.15, 0.2, D - 0.2, zr + 1.25)
    hbox("marco", W - 0.2, 0.2, zr + 1.15, W + 0.2, D - 0.2, zr + 1.25)
    for a in ((hole[0], hole[3], hole[2] + 0.1, hole[3] + 0.06), (hole[2], hole[1], hole[2] + 0.06, hole[3])):
        hbox("metal", a[0], a[1], zr, a[2], a[3], zr + 1.05, True)
    # cosas de la azotea
    hbox("pared_int", 6.0, 3.0, zr, 9.0, 3.3, zr + 1.0, True)
    hbox("pared_int", 11.0, 8.0, zr, 14.0, 8.3, zr + 1.0, True)
    hbox("madera_clara", 5.0, 9.0, zr, 6.2, 10.2, zr + 1.1, True)
    hbox("madera_clara", 12.8, 2.0, zr, 14.0, 3.2, zr + 1.1, True)
    hbox("gris_oficina", 9.5, 10.0, zr, 11.5, 11.2, zr + 1.2, True)
    hbox("gris_oficina", 5.0, 4.6, zr, 6.4, 5.6, zr + 0.9, True)
    tx, ty = W_(14.2, 10.4)
    for dx_, dy_ in ((-0.6, -0.6), (0.6, -0.6), (-0.6, 0.6), (0.6, 0.6)):
        cyl("metal", tx + dx_, ty + dy_, zr, 0.07, 1.0, 6)
    cyl("blanco", tx, ty, zr + 1.0, 1.0, 1.6, 14)
    cyl("blanco", tx, ty, zr + 2.6, 1.0, 0.2, 14, r2=0.4)
    solid(tx - 1.1, ty - 1.1, zr, tx + 1.1, ty + 1.1, zr + 2.8)
    heliport(zr)
    # letrero
    lx, ly = W_(W / 2, -0.22)
    box("metal_oscuro", lx, ly, LV[N - 1] + 0.35, 9.2, 0.1, 1.0)
    letters("EDIFICIO LOS GODINES", lx, ly + 0.08, LV[N - 1] + 0.85, "N", 0.62)
    HOUSES.append({"tipo": "Torre", "centro": [cx, cy], "giro": 180, "pisos": N, "azotea": round(zr, 2)})


def sky_objects():
    """Cielo, nubes, colinas y ciudad lejana, aparte del mapa (OWVecindarioCielo.glb)."""
    objs = []
    rnd = np.random.default_rng(5)
    img = bpy.data.images.new("cielo_degradado", 4, 256, alpha=False)
    buf = np.ones((256, 4, 4), np.float32)
    for j in range(256):
        v = j / 255
        c = np.array((0.80, 0.90, 0.98)) if v <= 0.5 else np.array((0.80, 0.90, 0.98)) * (1 - (v - 0.5) * 2 / 1.0) + np.array((0.16, 0.42, 0.82)) * ((v - 0.5) * 2)
        buf[j, :, :3] = c
    img.pixels.foreach_set(buf.ravel())
    img.pack()

    def emissive(name, color=None, image=None, strength=1.0, alpha=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = (0, 0, 0, 1)
        if image:
            t = m.node_tree.nodes.new("ShaderNodeTexImage")
            t.image = image
            m.node_tree.links.new(t.outputs["Color"], b.inputs["Emission Color"])
        else:
            b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = strength
        if alpha:
            b.inputs["Alpha"].default_value = alpha
            m.surface_render_method = "BLENDED"
        return m

    def put(name, me, mat, loc=(0, 0, 0)):
        me.materials.append(mat)
        o = bpy.data.objects.new(name, me)
        o.location = loc
        scene.collection.objects.link(o)
        objs.append(o)
        return o

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=700)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = (0.5, (l.vert.co.z / 700 + 1) / 2)
    me = bpy.data.meshes.new("Cielo_domo")
    bm.to_mesh(me)
    bm.free()
    put("Cielo_domo", me, emissive("cielo", image=img))
    # sol
    sd = Vector((0, 0, -1))
    sd.rotate(__import__("mathutils").Euler([math.radians(a) for a in (42, -20, 25)]))
    sp = -sd * 520
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, radius=38, segments=24)
    me = bpy.data.meshes.new("Cielo_sol")
    bm.to_mesh(me)
    bm.free()
    o = put("Cielo_sol", me, emissive("sol", (1.0, 0.95, 0.75), strength=2.0), tuple(sp))
    o.rotation_euler = (-sd).to_track_quat("Z", "Y").to_euler()
    # nubes
    cm = emissive("nube", (1, 1, 1), strength=0.55)
    for i in range(16):
        ang = rnd.uniform(0, math.tau)
        r = rnd.uniform(260, 460)
        h = rnd.uniform(110, 210)
        bm = bmesh.new()
        for j in range(int(rnd.integers(4, 8))):
            bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=rnd.uniform(14, 30),
                                      matrix=Matrix.Translation((j * 18 + rnd.uniform(-6, 6), rnd.uniform(-8, 8), rnd.uniform(-3, 5))) @ Matrix.Diagonal((1, 0.8, 0.38, 1)))
        me = bpy.data.meshes.new(f"Cielo_nube_{i}")
        bm.to_mesh(me)
        bm.free()
        put(f"Cielo_nube_{i}", me, cm, (math.cos(ang) * r, math.sin(ang) * r, h)).rotation_euler = (0, 0, ang + 1.57)
    # suelo hasta el horizonte, colinas, ciudad lejana
    def ring(name, radius, top, base, mat, count=72, jitter=0.5):
        bm = bmesh.new()
        lo, hi = [], []
        for i in range(count):
            a = i / count * math.tau
            hgt = top * (1 - jitter + jitter * rnd.random() * 2)
            lo.append(bm.verts.new((math.cos(a) * radius, math.sin(a) * radius, base)))
            hi.append(bm.verts.new((math.cos(a) * radius, math.sin(a) * radius, hgt)))
        for i in range(count):
            j = (i + 1) % count
            bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        return me
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=900)
    me = bpy.data.meshes.new("Cielo_suelo")
    bm.to_mesh(me)
    bm.free()
    put("Cielo_suelo", me, material("pasto_lejano"), (0, 0, -0.05))
    put("Cielo_montanas", ring("Cielo_montanas", 600, 75, -5, material("montana"), 40, 0.6), material("montana"))
    put("Cielo_colinas", ring("Cielo_colinas", 330, 20, -3, material("colina"), 60, 0.7), material("colina"))
    bm = bmesh.new()
    for i in range(60):
        a = i / 60 * math.tau + rnd.uniform(-0.04, 0.04)
        r = rnd.uniform(255, 290)
        w, hgt = rnd.uniform(8, 18), rnd.uniform(14, 55)
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((math.cos(a) * r, math.sin(a) * r, hgt / 2)) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Diagonal((w, w, hgt, 1)))
    me = bpy.data.meshes.new("Cielo_ciudad")
    bm.to_mesh(me)
    bm.free()
    put("Cielo_ciudad", me, material("ciudad_lejana"))
    # arboles de afuera del seto
    bm = bmesh.new()
    for i in range(110):
        a = rnd.uniform(0, math.tau)
        r = rnd.uniform(86, 140)
        if abs(math.cos(a) * r) < AX + 6 and abs(math.sin(a) * r) < AY + 6:
            continue
        hgt = rnd.uniform(6, 11)
        bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=hgt * 0.22, radius2=0.1, depth=hgt,
                              matrix=Matrix.Translation((math.cos(a) * r, math.sin(a) * r, hgt / 2 + 0.8)))
    me = bpy.data.meshes.new("Cielo_arboles")
    bm.to_mesh(me)
    bm.free()
    put("Cielo_arboles", me, material("pino"))
    return objs


# ================================================================== terreno
def ground_and_roads():
    R = 0.012
    # calles: avenida este-oeste y dos calles norte-sur
    slab("asfalto", -AX, -4, AX, 4, 0, R)
    for x in (-36, 36):
        slab("asfalto", x - 4, -AY, x + 4, -4, 0, R)
        slab("asfalto", x - 4, 4, x + 4, AY, 0, R)
    # banquetas (suben 12 cm)
    for y0, y1 in ((4, 6), (-6, -4)):
        for xa, xb in ((-AX, -42), (-30, 30), (42, AX)):
            slab("banqueta", xa, y0, xb, y1, 0, 0.12, True)
    for x0, x1 in ((-42, -40), (-32, -30), (30, 32), (40, 42)):
        slab("banqueta", x0, 6, x1, AY, 0, 0.12, True)
        slab("banqueta", x0, -AY, x1, -6, 0, 0.12, True)
    # lineas del centro
    for x in np.arange(-AX + 2, AX, 6.0):
        if abs(abs(x) - 36) > 6:
            slab("linea_amarilla", x, -0.1, x + 3, 0.1, R, R + 0.006)
    for xc in (-36, 36):
        for y in np.arange(8.0, AY - 2, 6.0):
            slab("linea_amarilla", xc - 0.1, y, xc + 0.1, y + 3, R, R + 0.006)
            slab("linea_amarilla", xc - 0.1, -y - 3, xc + 0.1, -y, R, R + 0.006)

    for xc in (-36, 36):
        for k in range(8):
            xx = xc - 3.5 + k * 1.0
            slab("linea_blanca", xx, 4.4, xx + 0.5, 5.9, R, R + 0.006)    # solo marca visual al norte
            slab("linea_blanca", xx, -5.9, xx + 0.5, -4.4, R, R + 0.006)
    for xc in (-36, 36):
        for k in range(8):
            yy = -3.5 + k * 1.0
            slab("linea_blanca", xc - 5.9, yy, xc - 4.4, yy + 0.5, R, R + 0.006)
            slab("linea_blanca", xc + 4.4, yy, xc + 5.9, yy + 0.5, R, R + 0.006)


def perimeter():
    t = 1.2
    for a in ((-AX - t, -AY - t, AX + t, -AY), (-AX - t, AY, AX + t, AY + t), (-AX - t, -AY, -AX, AY), (AX, -AY, AX + t, AY)):
        slab("seto", a[0], a[1], a[2], a[3], 0, 2.6, True)
        slab("hoja", a[0] - 0.05, a[1] - 0.05, a[2] + 0.05, a[3] + 0.05, 2.5, 2.7)


def fence(x0, y0, x1, y1, gap=None):
    """Cerca blanca de estacas. gap: (desde, hasta) a lo largo del eje, queda abierta."""
    along_x = abs(x1 - x0) >= abs(y1 - y0)
    a0, a1 = (x0, x1) if along_x else (y0, y1)
    pieces = [(a0, a1)] if not gap else [(a0, gap[0]), (gap[1], a1)]
    for a, b in pieces:
        if b - a < 0.2:
            continue
        n = int((b - a) / 0.35)
        for i in range(n + 1):
            p = a + (b - a) * i / n
            if along_x:
                box("blanco", p, y0, 0, 0.07, 0.04, 0.95)
            else:
                box("blanco", x0, p, 0, 0.04, 0.07, 0.95)
        for z in (0.3, 0.7):
            if along_x:
                slab("blanco", a, y0 - 0.025, b, y0 + 0.025, z, z + 0.05)
            else:
                slab("blanco", x0 - 0.025, a, x0 + 0.025, b, z, z + 0.05)
        if along_x:
            solid(a, y0 - 0.06, 0, b, y0 + 0.06, 1.0)
        else:
            solid(x0 - 0.06, a, 0, x0 + 0.06, b, 1.0)


def yard(kind, W, D, doorx, side):
    """Arbustos junto al frente, jardinera, patio con mesa y asador, y una bodega al fondo."""
    for x in (0.7, 2.0, W - 2.0, W - 0.7):
        if abs(x - doorx) > 1.6:
            wx, wy = W_(x, -0.8)
            bush(wx, wy, 0.9, ("flor_roja", "flor_amarilla", "flor_rosa")[int(x * 3) % 3])
    ax, ay = W_(doorx + 2.6, -1.6)
    bx, by = W_(doorx + 4.2, -0.7)
    flowerbed(min(ax, bx), min(ay, by), max(ax, bx), max(ay, by))
    # patio de atras
    x0, y0 = W_(1.0, D + 0.2)
    x1, y1 = W_(W - 1.0, D + 3.2)
    slab("concreto", min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1), 0, 0.03)
    px, py = W_(W * 0.35, D + 1.7)
    picnic(px, py, H["rot"] % 180)
    gx, gy = W_(W * 0.8, D + 1.2)
    box("metal_oscuro", gx, gy, 0.0, 0.9, 0.55, 0.9, col=True)
    box("negro", gx, gy, 0.9, 1.0, 0.65, 0.12)
    # bodega
    sx, sy = W_(-3.2, D + 2.6)
    box("madera_clara", sx, sy, 0, 2.4, 2.4, 2.1, col=True)
    box("techo_gris", sx, sy, 2.1, 2.9, 2.9, 0.15)

# ================================================================== lotes
HOUSES = []


def lot(side, y_or_x0, y_or_x1, kind, wall_mat, roof_mat, trees):
    """Un lote con su casa, jardin, cerca, camino y arboles. side: 'O' (calle al este), 'E' (calle al oeste), 'S' (calle al norte)."""
    build = {"A": house_A, "B": house_B, "C": house_C}[kind]
    D = {"A": 10.0, "B": 9.0, "C": 8.0}[kind]
    W = {"A": 12.0, "B": 9.0, "C": 9.0}[kind]
    m = (y_or_x0 + y_or_x1) / 2
    if side == "O":
        rot, cx, cy, street, door_x = 90, -50 - D / 2, m, -42, None
        lo, hi = y_or_x0, y_or_x1
        front_line = -42
    elif side == "E":
        rot, cx, cy = 270, 50 + D / 2, m
        lo, hi = y_or_x0, y_or_x1
        front_line = 42
    else:
        rot, cx, cy = 180, m, -18 - D / 2
        lo, hi = y_or_x0, y_or_x1
        front_line = -6
    H.update(rot=rot, cx=cx, cy=cy)
    HOUSE.update(id=f"C{len(HOUSES) + 1}", n=0, p=0)
    build(wall_mat, roof_mat)
    basement()
    HOUSES.append({"tipo": kind, "centro": [round(cx, 2), round(cy, 2)], "giro": rot})
    doorx = {"A": 3.55, "B": 4.15, "C": 4.55}[kind]
    # camino de la puerta a la banqueta
    px, py = W_(doorx, -0.1)
    if side == "S":
        slab("concreto", px - 0.7, front_line + 0.12, px + 0.7, py, 0, 0.02)
    elif side == "O":
        slab("concreto", front_line, py - 0.7, px, py + 0.7, 0, 0.02)
    else:
        slab("concreto", px, py - 0.7, front_line, py + 0.7, 0, 0.02)
    # cercas laterales y de fondo con una puerta junto a la banqueta
    if side in "OE":
        x_front = front_line
        x_back = -AX + 1.5 if side == "O" else AX - 1.5
        gate = (py - 0.9, py + 0.9)
        fence(x_front, lo + 0.3, x_front, hi - 0.3, gate)
        fence(x_front, lo + 0.3, x_back, lo + 0.3)
        fence(x_front, hi - 0.3, x_back, hi - 0.3)
        fence(x_back, lo + 0.3, x_back, hi - 0.3)
    else:
        fence(lo + 0.3, front_line, hi - 0.3, front_line, (px - 0.9, px + 0.9))
        fence(lo + 0.3, front_line, lo + 0.3, -AY + 1.5)
        fence(hi - 0.3, front_line, hi - 0.3, -AY + 1.5)
        fence(lo + 0.3, -AY + 1.5, hi - 0.3, -AY + 1.5)
    yard(kind, W, D, doorx, side)
    for x, y, k, s in trees:
        tree(x, y, k, s)


def neighborhood():
    ground_and_roads()
    perimeter()
    # --- casas del oeste (calle en x = -42) y del este (x = 42)
    lot("O", 6, 30, "A", "pared_crema", "techo_rojo", [(-66, 10, 0, 1.0), (-66, 27, 1, 1.0), (-47, 8.5, 2, 1.0), (-55, 27.5, 0, 0.9)])
    lot("O", 30, 54, "C", "pared_azul", "techo_gris", [(-66, 34, 0, 1.1), (-66, 51, 1, 1.0), (-47, 52, 2, 0.9), (-58, 32, 1, 0.9)])
    lot("O", -30, -6, "B", "pared_salmon", "techo_cafe", [(-66, -10, 1, 1.1), (-66, -27, 0, 1.1), (-47, -8, 2, 0.9)])
    lot("O", -54, -30, "A", "pared_verde", "techo_gris", [(-66, -34, 0, 1.0), (-66, -51, 0, 1.2), (-47, -52, 2, 1.0), (-60, -33, 1, 0.9)])
    lot("E", 6, 30, "C", "pared_blanca", "techo_rojo", [(66, 10, 0, 1.2), (66, 27, 1, 1.0), (47, 8.5, 2, 1.0)])
    lot("E", 30, 54, "B", "pared_crema", "techo_gris", [(66, 34, 1, 1.0), (66, 51, 0, 1.2), (47, 52, 2, 1.0), (59, 32, 0, 0.9)])
    lot("E", -30, -6, "A", "pared_azul", "techo_cafe", [(66, -10, 0, 1.1), (66, -27, 1, 1.0), (47, -8, 2, 1.0), (59, -28, 0, 0.9)])
    lot("E", -54, -30, "C", "pared_salmon", "techo_rojo", [(66, -34, 1, 1.1), (66, -51, 0, 1.1), (47, -52, 2, 1.0)])
    # --- casas del sur (calle en y = -6; se llega por el norte)
    lot("S", -30, 0, "B", "pared_verde", "techo_rojo", [(-27, -50, 0, 1.2), (-4, -50, 1, 1.0), (-27, -35, 2, 1.0), (-4, -40, 0, 1.1)])
    tower(15.0, -24.0)
    slab("concreto", 13.8, -17.8, 16.2, -6.12, 0, 0.02)
    fence(0.3, -6, 29.7, -6, (13.5, 16.5))
    fence(0.3, -6, 0.3, -AY + 1.5)
    fence(29.7, -6, 29.7, -AY + 1.5)
    fence(0.3, -AY + 1.5, 29.7, -AY + 1.5)
    for x, y, k, sz in ((27, -50, 0, 1.2), (4, -50, 1, 1.0), (27, -35, 2, 1.0), (4, -38, 0, 1.1), (6, -12, 0, 1.0), (24, -12, 1, 1.0)):
        tree(x, y, k, sz)
    ground_strips(HOLES)


# ================================================================== parque
def park():
    # caminos
    slab("banqueta", -1.6, 6, 1.6, AY, 0, 0.02)
    slab("banqueta", -30, 28.4, 30, 31.6, 0, 0.02)
    slab("banqueta", -30, 6, -28.6, AY, 0, 0.02)
    slab("banqueta", 28.6, 6, 30, AY, 0, 0.02)
    # plaza con fuente en el centro
    cyl("banqueta", 0, 30, 0, 6.2, 0.025, 28)
    cyl("concreto", 0, 30, 0, 2.6, 0.55, 20)
    cyl("agua", 0, 30, 0.5, 2.35, 0.06, 20)
    cyl("concreto", 0, 30, 0.5, 0.35, 1.6, 10, r2=0.2)
    cyl("agua", 0, 30, 2.0, 0.9, 0.08, 14, r2=0.3)
    solid(-2.7, 27.3, 0, 2.7, 32.7, 0.6)
    solid(-0.4, 29.6, 0, 0.4, 30.4, 2.1)
    for a in range(0, 360, 90):
        bench(math.cos(math.radians(a)) * 4.6, 30 + math.sin(math.radians(a)) * 4.6, a + 90)
    # estanque (se ve, no se entra: borde de piedras)
    cyl("agua", -15, 42, 0, 6.5, 0.03, 26)
    for i in range(22):
        a = i / 22 * math.tau
        ball("concreto", -15 + math.cos(a) * 6.7, 42 + math.sin(a) * 6.7, 0.18, 0.45, 0.7)
    for i in range(22):
        a = i / 22 * math.tau
        solid(-15 + math.cos(a) * 6.7 - 0.4, 42 + math.sin(a) * 6.7 - 0.4, 0, -15 + math.cos(a) * 6.7 + 0.4, 42 + math.sin(a) * 6.7 + 0.4, 0.6)
    for dx, dy in ((-3, 1), (2.5, -1.5), (1, 3.2)):
        cyl("hoja_clara", -15 + dx, 42 + dy, 0.03, 0.55, 0.03, 9)
    bench(-15, 33.5, 0)
    bench(-24, 42, 90)
    # cancha de basquet
    slab("cancha", 7, 8.5, 25, 26.5, 0, 0.03)
    slab("banqueta", 6.5, 8.0, 25.5, 8.5, 0, 0.05)
    slab("banqueta", 6.5, 26.5, 25.5, 27.0, 0, 0.05)
    for a in ((6.5, 8.0, 7, 27.0), (25, 8.0, 25.5, 27.0)):
        slab("banqueta", a[0], a[1], a[2], a[3], 0, 0.05)
    for x0, y0, x1, y1 in ((7, 17.4, 25, 17.6), (7, 8.5, 25, 8.62), (7, 26.38, 25, 26.5), (7, 8.5, 7.12, 26.5), (24.88, 8.5, 25, 26.5)):
        slab("linea_blanca", x0, y0, x1, y1, 0.03, 0.036)
    cyl("linea_blanca", 16, 17.5, 0.03, 2.0, 0.006, 24)
    for yb, dy in ((9.6, 1), (25.4, -1)):
        box("metal_oscuro", 16, yb - 0.5 * dy, 0, 0.14, 0.14, 3.05)
        box("blanco", 16, yb, 2.9, 1.8, 0.06, 1.05)
        box("naranja", 16, yb + 0.35 * dy, 2.85, 0.5, 0.5, 0.05)
        solid(15.9, yb - 0.6 * dy - 0.1, 0, 16.1, yb - 0.4 * dy + 0.1, 3.6)
        solid(15.1, yb - 0.2, 2.8, 16.9, yb + 0.2, 3.9)
    # juegos infantiles
    slab("arena_juego", 6, 36, 27, 52, 0, 0.06)
    for x0, y0, x1, y1 in ((6, 36, 27, 36.25), (6, 51.75, 27, 52), (6, 36, 6.25, 52), (26.75, 36, 27, 52)):
        slab("madera_mueble", x0, y0, x1, y1, 0, 0.3, True)
    # columpios
    for dx in (-1.7, 1.7):
        for dz in (-0.8, 0.8):
            box("metal", 11 + dx, 44 + dz, 0, 0.1, 0.1, 2.4)
        box("metal", 11 + dx, 44, 2.35, 0.1, 1.8, 0.1)
        solid(11 + dx - 0.1, 43.1, 0, 11 + dx + 0.1, 44.9, 2.5)
    box("metal", 11, 44, 2.3, 3.7, 0.12, 0.12)
    for i, dx in enumerate((-0.8, 0.8)):
        for ch in (-0.2, 0.2):
            box("metal", 11 + dx + ch, 44, 0.55, 0.02, 0.02, 1.8)
        box(("rojo", "azul")[i], 11 + dx, 44, 0.5, 0.5, 0.2, 0.06)
    # resbaladilla
    for dx in (-0.5, 0.5):
        for dy in (-0.5, 0.5):
            box("amarillo", 19 + dx, 46 + dy, 0, 0.08, 0.08, 1.5)
    box("rojo", 19, 46, 1.45, 1.3, 1.3, 0.1)
    box("azul", 19, 48.6, 0.77, 0.9, 2.6, 0.08, rx=-31)
    solid(18.4, 45.4, 0, 19.6, 46.6, 1.55)
    solid(18.4, 46.6, 0, 19.6, 49.8, 0.6)
    for k in range(6):
        box("madera_clara", 19, 44.9, 0.1 + k * 0.24, 0.9, 0.2, 0.06)
    # sube-y-baja
    box("metal_oscuro", 24, 41, 0, 0.18, 0.18, 0.4)
    box("naranja", 24, 41, 0.4, 0.3, 3.0, 0.1, rx=8)
    solid(23.3, 39.4, 0, 24.7, 42.6, 0.6)
    # kiosco
    for a in range(8):
        r = a / 8 * math.tau
        box("blanco", -15 + math.cos(r) * 2.6, 17 + math.sin(r) * 2.6, 0, 0.14, 0.14, 2.6)
        solid(-15 + math.cos(r) * 2.6 - 0.1, 17 + math.sin(r) * 2.6 - 0.1, 0, -15 + math.cos(r) * 2.6 + 0.1, 17 + math.sin(r) * 2.6 + 0.1, 2.6)
    cyl("concreto", -15, 17, 0, 3.0, 0.12, 8)
    cyl("techo_rojo", -15, 17, 2.6, 3.3, 1.3, 8, r2=0.1)
    cyl("blanco", -15, 17, 2.6, 3.05, 0.14, 8)
    bench(-15, 19.4, 0)
    bench(-15, 14.6, 180)
    light(-15, 17, 2.5, "calle")
    # mesas de picnic y flores
    picnic(-24, 12, 0)
    picnic(-24, 22, 0)
    picnic(-5, 14, 90)
    flowerbed(-9, 22, -6, 25)
    flowerbed(-29, 36, -26, 39)
    flowerbed(4, 33, 7, 34.5)
    # arboles del parque
    for x, y, k, s in ((-26, 8, 0, 1.2), (-26, 26, 1, 1.0), (-8, 8, 0, 1.1), (-5, 26, 2, 1.0), (-27, 50, 0, 1.2), (-6, 50, 0, 1.1),
                       (-3, 40, 1, 1.2), (-27, 32, 1, 1.0), (3, 8, 0, 1.0), (28, 8, 1, 1.0), (28, 28, 0, 1.2), (3, 50, 2, 1.0),
                       (3, 36, 0, 1.0), (29, 52, 1, 1.0), (-22, 49, 2, 1.0), (-9, 35, 1, 0.9), (2.9, 18, 0, 1.1), (-28, 18, 2, 1.0)):
        tree(x, y, k, s)
    # farolas del parque
    for x, y, f in ((-2.5, 14, 0), (2.5, 14, 180), (-2.5, 44, 0), (2.5, 44, 180), (-20, 29.5, 90), (20, 29.5, 90), (8, 29.2, 270), (-8, 29.2, 270)):
        street_lamp(x, y, f)


def streets_decor():
    # farolas: cada 12 m por las banquetas
    for x in np.arange(-AX + 6, AX, 12.0):
        if abs(abs(x) - 36) < 7:
            continue
        street_lamp(float(x), 5.0, -90)
        street_lamp(float(x) + 6, -5.0, 90)
    for xc in (-36, 36):
        for y in np.arange(12.0, AY, 12.0):
            street_lamp(xc - 5.0, float(y), 0)
            street_lamp(xc + 5.0, float(y) + 6 if y + 6 < AY else float(y) - 6, 180)
            street_lamp(xc - 5.0, -float(y), 0)
            street_lamp(xc + 5.0, -float(y) - 6 if y + 6 < AY else -float(y) + 6, 180)
    # letreros en las esquinas
    sign_post("CALLE GRAPA", -42.5, 6.6, "S")
    sign_post("CALLE FOLDER", 42.5, 6.6, "S")
    sign_post("AV. CLIP", -30.5, -6.6, "S")
    sign_post("AV. CLIP", 30.5, 6.6, "N")
    # buzones y botes de basura en las banquetas
    for x, y in ((-42.0, 20), (-42.0, -20), (42.0, 20), (42.0, -20), (-18, -5.9), (18, -5.9), (-18, 5.9), (18, 5.9)):
        box("azul", x, y, 0.1, 0.45, 0.35, 0.9, col=True)
    # autos estacionados
    for x, y, rz, c in ((-52, -3.0, 0, "carro_rojo"), (-20, 3.0, 180, "carro_azul"), (14, -3.0, 0, "carro_blanco"), (58, 3.0, 180, "carro_rojo"),
                        (-37.4, 28, 90, "carro_blanco"), (35.0, -28, 90, "carro_azul"), (-8, -3.0, 0, "carro_azul"), (40.0, 33, 270, "carro_rojo")):
        car(x, y, rz, c)


def south_gardens():
    for x0, x1 in ((-29, -1), (1, 29)):
        flowerbed(x0 + 2, -46, x0 + 6, -44)
        flowerbed(x1 - 6, -46, x1 - 2, -44)
        flowerbed(x0 + 2, -14, x0 + 5, -12.5)
        flowerbed(x1 - 5, -14, x1 - 2, -12.5)
        for dx in (6, 12, 18, 24):
            tree(x0 + dx, -9.5, 2, 0.9)
    bench(-15, -12, 180)
    bench(15, -12, 180)


def finish_spawns():
    pts = [(-36, 0), (36, 0), (0, 0), (-60, 0), (60, 0), (-36, 30), (36, 30), (-36, -30), (36, -30),
           (-50, 15), (-50, -15), (-52, 42), (-52, -42), (50, 15), (50, -15), (52, 42), (52, -42),
           (0, 12), (0, 45), (-15, 30), (18, 30), (15, 37), (-15, -12), (15, -12), (-22, -45), (22, -45)]
    for x, y in pts:
        spawn(x, y)


# ================================================================== armar y exportar
neighborhood()
park()
streets_decor()
south_gardens()
finish_spawns()

root = bpy.data.objects.new("Vecindario", None)
scene.collection.objects.link(root)
cab_root = bpy.data.objects.new("Cabina", None)
scene.collection.objects.link(cab_root)
cab_root.parent = root
for (fl_, mat), (verts, faces, uvs, smooth) in buckets.items():
    if not faces:
        continue
    me = bpy.data.meshes.new(f"{'Cabina' if fl_ == 'cab' else 'Vecindario'}_{mat}")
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
    for p, s_ in zip(me.polygons, smooth):
        p.use_smooth = s_
    me.update()
    o = bpy.data.objects.new(f"{'Cabina' if fl_ == 'cab' else 'Vecindario'}_{mat}", me)
    scene.collection.objects.link(o)
    o.parent = cab_root if fl_ == "cab" else root
for o in ELEV["cab_doors"]:
    o.parent = cab_root
for _, objs in SLIDERS:
    for o, _d in objs:
        o.parent = root
for o in PANE_OBJS:
    o.parent = root
for o, _ in DOOR_OBJS:
    o.parent = root

# ---- el Mi-24 posado en el helipuerto
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "models", "OWMi24.glb"))
heli_objs = [o for o in bpy.data.objects if o not in before]
for o in list(heli_objs):
    o.animation_data_clear()
    if o.name.startswith("Fogonazo"):
        heli_objs.remove(o)
        bpy.data.objects.remove(o, do_unlink=True)
for a in list(bpy.data.actions):
    if a.users == 0:
        bpy.data.actions.remove(a)
heli_root = bpy.data.objects.new("Helicoptero", None)
scene.collection.objects.link(heli_root)
heli_root.parent = root
hx, hy, hz = HELI["pos"]
heli_root.location = (hx, hy, hz)
heli_root.rotation_euler = (0, 0, -math.pi / 2)            # nariz hacia +x (este)
for o in heli_objs:
    if o.parent not in heli_objs:
        o.parent = heli_root
# choques del aparato posado: cabina, cuerpo, cola, alas y ruedas (x = largo, y = ancho)
for bx0, by0, bz0, bx1, by1, bz1 in ((3.0, -0.8, 0.8, 6.6, 0.8, 2.9), (-4.8, -1.05, 0.8, 3.0, 1.05, 3.6), (-9.4, -0.35, 2.0, -4.8, 0.35, 2.9),
                                     (-1.0, -3.6, 0.9, 0.9, -1.05, 1.7), (-1.0, 1.05, 0.9, 0.9, 3.6, 1.7)):
    solid(hx + bx0, hy + by0, hz + bz0, hx + bx1, hy + by1, hz + bz1)

# ---- animaciones de las puertas (clips Abrir y Cerrar, como en el edificio)
scene.render.fps = 30
rest = {}


def nla(o, clip, keys):
    ad = o.animation_data_create()
    act = bpy.data.actions.new(f"{clip}__{o.name}")
    ad.action = act
    o.rotation_mode = "XYZ"
    for frame, value in keys:
        o.rotation_euler = value
        o.keyframe_insert("rotation_euler", frame=frame)
    slot = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, act)
    strip.action_slot = slot
    strip.extrapolation = "NOTHING"
    ad.action = None


for o, amount in DOOR_OBJS:
    rest[o.name] = o.location.copy()
    a, b = (0, 0, 0), (0, 0, amount)
    nla(o, f"{o.name}_Abrir", [(0, a), (20, b)])
    nla(o, f"{o.name}_Cerrar", [(0, b), (20, a)])
def nla_slide(o, clip, a, b):
    ad = o.animation_data_create()
    act = bpy.data.actions.new(f"{clip}__{o.name}")
    ad.action = act
    for frame, value in ((0, a), (24, b)):
        o.location = value
        o.keyframe_insert("location", frame=frame)
    slot = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, act)
    strip.action_slot = slot
    strip.extrapolation = "NOTHING"
    ad.action = None


slide_objs = []
for name_, objs in SLIDERS:
    for o, amount in objs:
        home = o.location.copy()
        rest[o.name] = home
        away = home + Vector((0, amount, 0))
        nla_slide(o, f"{name_}_Abrir", tuple(home), tuple(away))
        nla_slide(o, f"{name_}_Cerrar", tuple(away), tuple(home))
        o.location = home
        slide_objs.append(o)
scene.frame_set(-10)
for o, _ in DOOR_OBJS:
    o.rotation_euler = (0, 0, 0)
bpy.context.view_layer.update()

sky = sky_objects()
sky_root = bpy.data.objects.new("Cielo", None)
scene.collection.objects.link(sky_root)
for o in sky:
    o.parent = sky_root


def export(path, objects, animations=False):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    kw = dict(export_animation_mode="NLA_TRACKS", export_optimize_animation_size=True, export_optimize_animation_keep_anim_object=True) if animations else {}
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=False,
                              export_yup=True, export_animations=animations, export_image_format="WEBP", export_image_quality=85, **kw)


def fix_rest_pose(path):
    """Deja las puertas cerradas en la pose por defecto."""
    import struct
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        v = rest.get(node.get("name"))
        if v is not None:
            node["translation"] = [v.x, v.z, -v.y]
            node.pop("rotation", None)
            node.pop("scale", None)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail_ = data[20 + n:]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail_)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js + tail_)
    return len(doc.get("animations", []))


def drop_contained(boxes):
    """Quita las cajas que quedan por completo dentro de otra (menos cajas que revisar en el juego)."""
    order = sorted(boxes, key=lambda b: -(b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]))
    kept = []
    for b in order:
        if not any(k[0] <= b[0] + 1e-3 and k[1] <= b[1] + 1e-3 and k[2] <= b[2] + 1e-3 and k[3] >= b[3] - 1e-3 and k[4] >= b[4] - 1e-3 and k[5] >= b[5] - 1e-3 for k in kept):
            kept.append(b)
    return kept


total_before = len(colliders)
colliders[:] = drop_contained(colliders)
glb = f"{EXP}/OWVecindario.glb"
export(glb, [root, *root.children_recursive], True)
clips = fix_rest_pose(glb)
export(f"{EXP}/OWVecindarioCielo.glb", [sky_root, *sky_root.children])
for name_ in ("cielo", "sol", "nube"):          # el cielo se ve pero no alumbra el mapa
    m_ = bpy.data.materials[name_]
    b_ = m_.node_tree.nodes["Principled BSDF"]
    lp = m_.node_tree.nodes.new("ShaderNodeLightPath")
    mul = m_.node_tree.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = b_.inputs["Emission Strength"].default_value
    m_.node_tree.links.new(lp.outputs["Is Camera Ray"], mul.inputs[0])
    m_.node_tree.links.new(mul.outputs[0], b_.inputs["Emission Strength"])
for o in [d[0] for d in DOOR_OBJS] + slide_objs:
    for tr in o.animation_data.nla_tracks:
        tr.mute = True
scene.frame_set(0)
with open(f"{EXP}/vecindario.json", "w") as f:
    json.dump({"apariciones": spawns, "colisiones": [to_game(c) for c in colliders], "luces": lights, "casas": HOUSES,
               "puertas": DOORS, "cristales": PANES, "ascensor": {k: v for k, v in ELEV.items() if k != "cab_doors"}, "huecos": [[round(v, 2) for v in h] for h in HOLES],
               "tamano": [AX * 2, AY * 2]}, f, separators=(",", ":"), ensure_ascii=False)

# ================================================================= vistas
world = bpy.data.worlds.new("Cielo")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.38, 0.62, 0.92, 1)
bg.inputs["Strength"].default_value = 0.5
sun = bpy.data.lights.new("Sol", "SUN")
sun.energy, sun.angle = 4.6, math.radians(3)
so = bpy.data.objects.new("Sol", sun)
so.rotation_euler = [math.radians(a) for a in (42, -20, 25)]
scene.collection.objects.link(so)
cam = bpy.data.objects.new("Camara", bpy.data.cameras.new("Camara"))
cam.data.clip_end = 2000
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE"
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x, scene.render.resolution_y = 1600, 1000
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWVecindario.blend")

VIEWS = {  # nombre: (desde, hacia, lente mm)
    "aerea": ((0, -150, 105), (0, 0, 0), 32),
    "torre": ((42, -4, 14), (15, -24, 11), 28),
    "torre_azotea": ((29, -37, 30.5), (14, -25, 24.2), 26),
    "helipuerto": ((44, -52, 46), (15, -24, 27), 30),
    "torre_piso": ((15, -19.5, 5.2), (15, -26, 4.5), 20),
    "torre_escalera": ((16.0, -22.0, 9.0), (12.5, -20.0, 7.6), 20),
    "elevador_piso": ((6.5, -23.5, 1.7), (13.0, -26.8, 1.3), 20),
    "elevador_cabina": ((16.0, -25.8, 1.5), (14.2, -27.2, 1.2), 22),
    "azotea_casa_A": ((-45, 6, 6), (-54, 12, 2), 30),
    "foso_sotano_A": ((-67, 19.5, 3.2), (-62, 22, -1.8), 26),
    "sotano_A": ((-53, 15, -1.3), (-55, 20.5, -2.0), 20),
    "casas_oeste": ((-30.5, 14, 6), (-52, 18, 2), 30),
    "parque": ((-26, 10, 5), (4, 38, 1), 24),
    "cielo": ((0, -20, 1.7), (30, 120, 40), 24),
}
for name, (eye, target, lens) in ({} if os.environ.get("OW_SIN_VISTAS") else VIEWS).items():
    cam.data.lens = lens
    cam.location = eye
    cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = f"{PREVIEW}/{name}.png"
    bpy.ops.render.render(write_still=True)

print("RESULTADO", json.dumps({"kb": os.path.getsize(glb) // 1024, "clips": clips, "colisiones": len(colliders), "antes": total_before, "apariciones": len(spawns),
                              "luces": len(lights), "casas": len(HOUSES), "puertas": len(DOORS), "cristales": len(PANES)}))
