"""Biblioteca de piezas intercambiables sobre el mismo esqueleto.

Se ejecuta despues de char_build.py y char_anim.py (mismo namespace).
Cada pieza es una malla con hasta tres materiales:
  tela = color que elige el jugador, piel = tono de piel,
  fijo = detalles con color por vertice.
Las piezas encajan porque salen de los mismos anillos del cuerpo base.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

V = Vector


def lin(h):
    def f(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1.0,)


# ------------------------------------------------------------- materiales
def new_mat(name, color=(1, 1, 1, 1), vertex=False, rough=0.75):
    old = bpy.data.materials.get(name)
    if old:
        bpy.data.materials.remove(old)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Base Color"].default_value = color
    if vertex:
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "col"
        nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    return m


MATS = {"tela": new_mat("tela", lin("#cfe3f5")),
        "piel": new_mat("piel", lin("#d99f7c")),
        "fijo": new_mat("fijo", vertex=True)}


class Part:
    def __init__(self, name):
        self.name = name
        self.v, self.w, self.f, self.m, self.c = [], [], [], [], []
        self.flat = []
        self.cache = {}

    def add(self, pts, faces, weights, mat, color="#ffffff", flat=False):
        base = len(self.v)
        self.v += [V(p) for p in pts]
        self.w += [dict(w) for w in weights]
        for face in faces:
            self.f.append([base + i for i in face])
            self.m.append(mat)
            self.c.append(lin(color))
            self.flat.append(flat)

    def shared(self, key, p, w):
        if key not in self.cache:
            self.cache[key] = len(self.v)
            self.v.append(V(p))
            self.w.append(dict(w))
        return self.cache[key]

    def face(self, ids, mat, color="#ffffff"):
        self.f.append(list(ids))
        self.m.append(mat)
        self.c.append(lin(color))
        self.flat.append(False)

    def build(self):
        used = sorted({i for f in self.f for i in f})
        remap = {old: new for new, old in enumerate(used)}
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([self.v[i] for i in used], [],
                       [[remap[i] for i in f] for f in self.f])
        names = [n for n in ("tela", "piel", "fijo") if n in self.m]
        for n in names:
            me.materials.append(MATS[n])
        attr = me.color_attributes.new("col", "FLOAT_COLOR", "CORNER")
        for poly, mat, col, flat in zip(me.polygons, self.m, self.c,
                                        self.flat):
            poly.material_index = names.index(mat)
            poly.use_smooth = not flat
            for li in poly.loop_indices:
                attr.data[li].color = col
        bm = bmesh.new()
        bm.from_mesh(me)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.95:
                e.smooth = False
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(self.name, me)
        scene.collection.objects.link(o)
        groups = {}
        for new, old in enumerate(used):
            total = sum(self.w[old].values())
            for bone, val in self.w[old].items():
                g = groups.get(bone) or o.vertex_groups.new(name=bone)
                groups[bone] = g
                g.add([new], val / total, "REPLACE")
        o.parent = rig
        o.modifiers.new("Esqueleto", "ARMATURE").object = rig
        return o


# ------------------------------------------------------------- cuerpo base
src = body.data
gnames = [g.name for g in body.vertex_groups]
SRC_P = [v.co.copy() for v in src.vertices]
SRC_W = [{gnames[g.group]: g.weight for g in v.groups} for v in src.vertices]
BASE_FACES = []            # (indices, color, centro, distancia por el brazo)
for poly, col in zip(src.polygons, colors):
    ids = list(poly.vertices)
    c = sum((SRC_P[i] for i in ids), V()) / len(ids)
    side = V((math.copysign(1, c.x), 1, 1))
    s = (c - V((S.x * side.x, S.y, S.z))).dot(V((A_.x * side.x, 0, A_.z)))
    arm = abs(c.x) > 0.2 and c.z > 0.85
    BASE_FACES.append((ids, col, c, s if arm else -1.0))


def region(col, c):
    if col == "zapato":
        return "zapatos"
    if col in ("pantalon", "cinturon") or (col == "metal" and c.z < 1.1):
        return "piernas"
    if c.z > 1.586 and abs(c.x) < 0.2:
        return "cabeza"
    return "torso"


def take(part, where, paint, grow=0.0, keep=None):
    """Copia caras del cuerpo base. paint(color, c, s) -> (mat, hex) o None."""
    for ids, col, c, s in BASE_FACES:
        if region(col, c) != where:
            continue
        got = paint(col, c, s)
        if not got:
            continue
        out = []
        for i in ids:
            p = SRC_P[i]
            if grow:                    # prenda holgada: separar del eje
                axis = V((0, 0.0, p.z))
                if s >= 0 or abs(p.x) > 0.2:
                    side = math.copysign(1, p.x)
                    o = V((S.x * side, S.y, S.z))
                    a = V((A_.x * side, 0, A_.z))
                    axis = o + a * (p - o).dot(a)
                fade = 1.0 if p.z > 1.09 or abs(p.x) > 0.2 else 0.4
                fade *= 0.0 if (p.z > 1.5 and abs(p.x) < 0.09) else 1.0
                p = p + (p - axis).normalized() * grow * fade
            out.append(part.shared((i, grow), p, SRC_W[i]))
        part.face(out, *got)


# ---------------------------------------------------------------- formas
def mesh_of(bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.index_update()
    pts = [v.co.copy() for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return pts, faces


def put(part, bm, mat, color, bone, flat=False):
    pts, faces = mesh_of(bm)
    w = bone if isinstance(bone, dict) else {bone: 1}
    part.add(pts, faces, [w] * len(pts), mat, color, flat)


def box(part, c, size, color, bone="Head", mat="fijo", rot=None, taper=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1.0
        p = V((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        v.co = V(c) + (rot @ p if rot else p)
    put(part, bm, mat, color, bone, flat=True)


def ball(part, c, r, color, bone="Head", mat="fijo", scale=(1, 1, 1),
         sub=2, flat=False):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        v.co = V(c) + V((v.co.x * scale[0], v.co.y * scale[1],
                         v.co.z * scale[2]))
    put(part, bm, mat, color, bone, flat)


def cone(part, a, b, r1, r2, color, bone="Head", mat="fijo", seg=10):
    a, b = V(a), V(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1,
                          radius2=r2, depth=d.length)
    rot = d.to_track_quat("Z", "Y").to_matrix()
    for v in bm.verts:
        v.co = (a + b) / 2 + rot @ v.co
    put(part, bm, mat, color, bone)


def loft(part, rings, color, bone="Head", mat="fijo", seg=12, flat=False,
         caps=True, open_front=None):
    """rings = [(z, rx, ry, yo)]; open_front(z) -> medio angulo abierto."""
    bm = bmesh.new()
    loops = []
    for z, rx, ry, yo in rings:
        loops.append([bm.verts.new((rx * math.sin(math.tau * i / seg),
                                    yo - ry * math.cos(math.tau * i / seg),
                                    z)) for i in range(seg)])
    for k, (a, b) in enumerate(zip(loops, loops[1:])):
        for i in range(seg):
            mid = (i + 0.5) * 360 / seg
            ang = min(mid, 360 - mid)
            if open_front and ang < open_front(rings[k][0]):
                continue
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if caps:
        bm.faces.new(loops[0])
        bm.faces.new(loops[-1])
    put(part, bm, mat, color, bone, flat)


def prism(part, outline, y0, y1, color, bone="Head", mat="fijo"):
    """Silueta (x, z) vista de frente, extruida entre y0 e y1."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for x, z in outline]
    back = [bm.verts.new((x, y1, z)) for x, z in outline]
    n = len(outline)
    bm.faces.new(front)
    bm.faces.new(back)
    for i in range(n):
        bm.faces.new((front[i], front[(i + 1) % n], back[(i + 1) % n],
                      back[i]))
    put(part, bm, mat, color, bone, flat=True)


def disc(part, c, r, color, normal=(0, -1, 0), thick=0.004, bone="Head",
         seg=12):
    c, n = V(c), V(normal).normalized()
    cone(part, c, c + n * thick, r, r, color, bone, seg=seg)


def toon_face(part, y, z, gap=0.045, r=0.027, mouth="sonrisa",
              mouth_z=None, brow="#3a2414"):
    """Ojos grandes y boca de caricatura sobre una superficie en y."""
    for x in (-gap, gap):
        ball(part, (x, y, z), r, "#ffffff", scale=(1, 0.45, 1.15))
        ball(part, (x * 0.92, y - r * 0.45, z - 0.004), r * 0.45, "#16100c",
             scale=(1, 0.5, 1.1), sub=1)
        ball(part, (x * 0.92 - 0.005, y - r * 0.68, z + 0.006), r * 0.13,
             "#ffffff", sub=1)
        if brow:
            box(part, (x, y - 0.004, z + r * 1.45), (r * 1.7, 0.008, 0.008),
                brow, rot=Matrix.Rotation(math.radians(9 if x > 0 else -9),
                                          3, "Y"))
    mz = mouth_z or z - 0.06
    if mouth == "sonrisa":
        for k in range(-3, 4):
            box(part, (k * 0.0125, y, mz + (k * k) * 0.0019),
                (0.015, 0.008, 0.009), "#4a1410")
        box(part, (0, y + 0.001, mz + 0.007), (0.03, 0.006, 0.01), "#ffffff")


# ================================================================ CABEZAS
SKIN = ("piel", "#ffffff")


def human_head(part, brows="#241812", lips="#a9645a", skin=SKIN, eyes=True):
    def paint(col, c, s):
        if col == "piel":
            return skin
        if col == "labio":
            return ("fijo", lips)
        if col == "pelo":                       # solo las cejas
            return ("fijo", brows) if c.y < -0.098 and c.z < 1.70 else None
        if col == "blanco":
            return ("fijo", "#f4f4f0") if eyes else None
        if col == "ojo":
            return ("fijo", "#1b120d") if eyes else None
        return None
    take(part, "cabeza", paint)


def head_godin(p):
    human_head(p)
    take(p, "cabeza", lambda col, c, s: ("fijo", "#241812") if col == "pelo"
         and not (c.y < -0.098 and c.z < 1.70) else None)


def head_chino(p):
    human_head(p, brows="#1d120a")
    rng = random.Random(7)
    center = V((0, 0.012, 1.715))
    n = 150
    for i in range(n):                          # rizos repartidos en esfera
        t = 1 - 2 * (i + 0.5) / n
        phi = i * 2.399963
        rr = math.sqrt(1 - t * t)
        d = V((rr * math.cos(phi), rr * math.sin(phi), t))
        pos = center + V((d.x * 0.135, d.y * 0.135, d.z * 0.13))
        face = pos.y < -0.045 and pos.z < 1.752
        low = pos.z < 1.655 - max(0.0, pos.y) * 0.5
        if face or low or (abs(pos.x) < 0.1 and pos.y < -0.09
                           and pos.z < 1.765):
            continue
        ball(p, pos, rng.uniform(0.028, 0.037),
             rng.choice(("#1d120a", "#291a0e", "#22150b")), sub=1, flat=True)


def head_queso(p):
    cheese, hole = "#f59e0b", "#c9730a"
    outline = [(-0.135, 1.572), (0.135, 1.572), (0.135, 1.845),
               (-0.135, 1.765)]
    prism(p, outline, -0.095, 0.095, cheese)
    prism(p, [(-0.137, 1.762), (0.137, 1.843), (0.137, 1.857),
              (-0.137, 1.776)], -0.097, 0.097, "#ffb92e")      # corteza
    for x, z, r in ((-0.1, 1.605, 0.019), (0.105, 1.79, 0.024),
                    (0.1, 1.61, 0.012), (-0.098, 1.73, 0.013),
                    (0.0, 1.775, 0.016)):
        disc(p, (x, -0.095, z), r, hole, thick=0.002)
    for y, z, r in ((0.02, 1.64, 0.028), (-0.04, 1.74, 0.018),
                    (0.05, 1.77, 0.014)):
        disc(p, (0.135, y, z), r, hole, normal=(1, 0, 0), thick=0.002)
        disc(p, (-0.135, -y, z - 0.03), r, hole, normal=(-1, 0, 0),
             thick=0.002)
    for x, z, r in ((-0.05, 1.7, 0.03), (0.06, 1.62, 0.02)):
        disc(p, (x, 0.095, z), r, hole, normal=(0, 1, 0), thick=0.002)
    toon_face(p, -0.1, 1.695, gap=0.048, r=0.029, brow="#7a3d05")


def head_galleta(p):
    n, c = 40, V((0, 0, 1.718))
    rng = random.Random(11)
    outline = []
    for i in range(n):
        a = math.tau * i / n
        r = 0.152 + rng.uniform(-0.004, 0.004)
        bite = math.hypot(math.cos(a) * r - 0.125, math.sin(a) * r - 0.115)
        if bite < 0.075:                        # mordida
            r -= (0.075 - bite) * 0.85 + 0.006 * (i % 2)
        outline.append((math.cos(a) * r, c.z + math.sin(a) * r))
    prism(p, outline, -0.045, 0.045, "#c98a45")
    inner = [(x * 0.9, c.z + (z - c.z) * 0.9) for x, z in outline]
    prism(p, inner, -0.058, 0.058, "#dca35c")
    for x, z in ((-0.095, 1.78), (-0.02, 1.825), (-0.11, 1.675),
                 (0.105, 1.69), (0.07, 1.61), (-0.065, 1.605),
                 (0.0, 1.765)):
        for y in (-0.06, 0.06):
            ball(p, (x, y, z), 0.017, "#4a2512", scale=(1.15, 0.55, 1),
                 sub=1, flat=True)
    toon_face(p, -0.064, 1.718, gap=0.044, r=0.026, brow="#5a3014")


def head_payaso(p):
    human_head(p, brows="#1b4fd1", lips="#d4141c", skin=("fijo", "#f5f2ee"))
    ball(p, (0, -0.125, 1.643), 0.027, "#e01b24")
    for k in range(-4, 5):
        box(p, (k * 0.0115, -0.103 + abs(k) * 0.002, 1.607 + k * k * 0.0016),
            (0.014, 0.01, 0.016), "#d4141c")
    for x in (-0.033, 0.033):
        for z, s in ((1.702, 1), (1.64, -1)):
            cone(p, (x, -0.101, z), (x, -0.101, z + s * 0.024), 0.008, 0.0,
                 "#1b4fd1", seg=4)
    rng = random.Random(23)
    for side in (-1, 1):
        for i in range(16):
            ball(p, (side * rng.uniform(0.095, 0.15),
                     rng.uniform(-0.02, 0.07), rng.uniform(1.65, 1.76)),
                 rng.uniform(0.028, 0.04),
                 ("#ff7a00", "#2fbf4a")[side > 0], sub=1, flat=True)
    cone(p, (0.03, 0.01, 1.775), (0.075, 0.01, 1.9), 0.055, 0.004, "#7b2fbf")
    ball(p, (0.076, 0.01, 1.903), 0.018, "#ffd400", sub=1)
    for k in range(3):
        ball(p, (0.047 + k * 0.007, -0.04 + 0.008 * k, 1.8 + k * 0.028),
             0.007, "#ffd400", sub=1)


def head_auditor(p):
    """Original de miedo: bolsa de papel con ojos cortados y grapas."""
    bag, dark = "#b98a55", "#16100a"
    loft(p, [(1.575, 0.12, 0.115, 0.0), (1.64, 0.14, 0.135, 0.0),
             (1.79, 0.135, 0.13, 0.0), (1.83, 0.125, 0.09, 0.0),
             (1.875, 0.12, 0.03, 0.0)], bag, seg=8, flat=True)
    for i in range(6):                           # borde arrugado
        box(p, (-0.1 + i * 0.04, 0, 1.884), (0.036, 0.02, 0.03 + 0.012
            * (i % 2)), "#a87a49")
    for x, r, z in ((-0.052, 0.03, 1.735), (0.055, 0.022, 1.742)):
        disc(p, (x, -0.125, z), r, dark, thick=0.006)
        disc(p, (x, -0.131, z), 0.007, "#ff3b30", thick=0.002)
    for i in range(6):                           # boca de grapas
        x, z = -0.075 + i * 0.03, 1.645 + 0.012 * (i % 2)
        box(p, (x, -0.134, z), (0.028, 0.006, 0.007), "#c8ccd2")
        for dx in (-0.012, 0.012):
            box(p, (x + dx, -0.133, z - 0.008), (0.005, 0.006, 0.018),
                "#c8ccd2")
    box(p, (0.06, -0.133, 1.8), (0.1, 0.004, 0.028), "#c0151c",
        rot=Matrix.Rotation(math.radians(-14), 3, "Y"))
    for i in range(6):
        box(p, (0.025 + i * 0.014, -0.1365, 1.791 + i * 0.0035),
            (0.007, 0.002, 0.014), "#ffffff")


def head_calaca(p):
    bone_c, dark = "#efe9da", "#17120e"
    loft(p, [(1.585, 0.045, 0.06, -0.02), (1.615, 0.07, 0.085, -0.012),
             (1.628, 0.06, 0.078, -0.008), (1.655, 0.092, 0.1, -0.004),
             (1.70, 0.11, 0.118, 0.004), (1.755, 0.106, 0.116, 0.008),
             (1.795, 0.075, 0.085, 0.008), (1.81, 0.035, 0.04, 0.008)],
         bone_c, seg=16)
    for x in (-0.044, 0.044):
        ball(p, (x, -0.1, 1.697), 0.031, dark, scale=(1.05, 0.55, 1))
        ball(p, (x, -0.118, 1.695), 0.008, "#ff7a00", sub=1)
        for k in range(8):                       # petalos de colores
            a = math.tau * k / 8
            ball(p, (x + math.cos(a) * 0.037, -0.103,
                     1.697 + math.sin(a) * 0.037), 0.008,
                 ("#e83e8c", "#ff9f1c", "#2ec4b6", "#8e44ad")[k % 4], sub=1)
    cone(p, (0, -0.108, 1.65), (0, -0.104, 1.668), 0.016, 0.002, dark, seg=3)
    box(p, (0, -0.092, 1.612), (0.095, 0.012, 0.004), dark)
    for i in range(7):
        box(p, (-0.042 + i * 0.014, -0.092, 1.612), (0.003, 0.014, 0.024),
            dark)
    for i, col in enumerate(("#e83e8c", "#ffd400", "#2ec4b6")):
        ball(p, (-0.02 + i * 0.02, -0.108, 1.758 - (i % 2) * 0.012), 0.009,
             col, sub=1)


def head_chongo(p):
    hair = "#4a2413"
    human_head(p, brows=hair, lips="#c62b4b")
    loft(p, [(1.58, 0.075, 0.05, 0.062), (1.63, 0.105, 0.085, 0.042),
             (1.70, 0.108, 0.115, 0.014), (1.745, 0.102, 0.118, 0.006),
             (1.78, 0.078, 0.095, 0.008), (1.797, 0.04, 0.05, 0.008)], hair,
         seg=16, caps=False,
         open_front=lambda z: 80 if z < 1.69 else 58 if z < 1.74 else 0)
    ball(p, (0, 0.01, 1.797), 0.042, hair, scale=(1, 1.2, 0.35))
    ball(p, (0, 0.075, 1.815), 0.062, hair, flat=True, sub=2)
    box(p, (0, 0.06, 1.795), (0.08, 0.02, 0.016), "#e83e8c")
    for x in (-0.1, 0.1):
        ball(p, (x, 0.0, 1.624), 0.012, "#ffd400", sub=1)
    for x in (-0.032, 0.032):
        box(p, (x, -0.108, 1.677), (0.03, 0.004, 0.004), "#16100c")


def head_aguacate(p):
    rings = [(1.57, 0.075, 0.06, 0), (1.60, 0.125, 0.082, 0),
             (1.655, 0.142, 0.09, 0), (1.72, 0.125, 0.084, 0),
             (1.785, 0.088, 0.068, 0), (1.845, 0.066, 0.052, 0),
             (1.885, 0.035, 0.03, 0)]
    loft(p, rings, "#2f4a17", seg=18, flat=False)
    front = [(rx * 0.87, z) for z, rx, _, _ in rings]
    outline = front + [(-x, z) for x, z in reversed(front)]
    outline = [(x, 1.728 + (z - 1.728) * 0.93) for x, z in outline]
    prism(p, outline, -0.096, -0.02, "#cfe06a")
    ball(p, (0, -0.096, 1.636), 0.055, "#7a4a1e", scale=(1, 0.45, 1))
    ball(p, (-0.018, -0.12, 1.652), 0.012, "#b98a55", scale=(1, 0.4, 1))
    toon_face(p, -0.1, 1.755, gap=0.038, r=0.024, mouth=None, brow="#2f4a17")
    for k in range(-2, 3):
        box(p, (k * 0.011, -0.1 - 0.022, 1.616 + k * k * 0.002),
            (0.013, 0.006, 0.007), "#2a1206")


def head_monitor(p):
    beige = "#d8d2c0"
    box(p, (0, -0.02, 1.725), (0.32, 0.14, 0.26), beige)
    box(p, (0, 0.085, 1.725), (0.24, 0.07, 0.2), "#c9c2ae", taper=0.8)
    box(p, (0, -0.093, 1.735), (0.27, 0.008, 0.2), "#0f2a7a")
    box(p, (0, 0, 1.588), (0.12, 0.1, 0.022), "#b8b19d")
    box(p, (0.11, -0.092, 1.612), (0.022, 0.006, 0.01), "#2fbf4a")
    px = "#4dff7c"
    for x in (-0.055, 0.055):                     # ojos pixelados
        box(p, (x, -0.098, 1.765), (0.034, 0.003, 0.046), px)
        box(p, (x + 0.007, -0.1, 1.755), (0.014, 0.002, 0.018), "#0f2a7a")
    for k in range(-3, 4):
        box(p, (k * 0.02, -0.098, 1.69 + (0.02 if abs(k) == 3 else 0)),
            (0.02, 0.003, 0.016), px)
    cone(p, (0.08, 0, 1.85), (0.12, 0, 1.93), 0.004, 0.004, "#555555", seg=6)
    ball(p, (0.121, 0, 1.934), 0.012, "#ff3b30", sub=1)


# ================================================================ TORSOS
def shirt_paint(sleeve=9.0, extra=None):
    """Camisa base: color del jugador; sleeve = hasta donde llega la manga."""
    def paint(col, c, s):
        if extra:
            got = extra(col, c, s)
            if got is not False:
                return got
        if col == "piel":
            return SKIN
        if col == "camisa" or (col == "blanco" and s >= 0):
            if s >= 0 and s > sleeve:
                return SKIN
            return ("tela", "#ffffff")
        return None
    return paint


def badge(p, z=1.3, x=0.088, y=-0.121, color="#2f7dd1"):
    w = {"Chest": 0.75, "Spine": 0.25}
    box(p, (x, y, z), (0.055, 0.006, 0.075), "#f4f4f0", w)
    box(p, (x, y - 0.0035, z + 0.022), (0.047, 0.003, 0.022), color, w)


def top_camisa(p):
    def extra(col, c, s):
        if col == "corbata":
            return ("fijo", "#a3202c")
        if col == "blanco" and (c.z > 1.28 or c.z < 1.34) and abs(c.x) < 0.12:
            return None
        return False
    take(p, "torso", shirt_paint(extra=extra))
    badge(p, y=-0.115)


def collar(p, color="#ffffff", mat="tela", spread=0.04):
    for x in (-spread, spread):
        box(p, (x, -0.062, 1.508), (0.052, 0.016, 0.026), color, "Chest",
            mat, rot=Matrix.Rotation(math.radians(30 if x > 0 else -30), 3,
                                     "Y"))


def top_polo(p):
    take(p, "torso", shirt_paint(sleeve=0.2))
    collar(p, "#f4f4f0", "fijo")
    for z in (1.47, 1.435, 1.4):
        ball(p, (0, -0.092 - (1.47 - z) * 0.45, z), 0.007, "#f4f4f0", "Chest",
             sub=1)
    badge(p, color="#2fbf4a", y=-0.116)


def top_sudadera(p):
    take(p, "torso", shirt_paint(), grow=0.014)
    loft(p, [(1.42, 0.07, 0.03, 0.115), (1.49, 0.105, 0.062, 0.1),
             (1.545, 0.085, 0.05, 0.072)], "#ffffff", "Chest", "tela", seg=10)
    box(p, (0, -0.125, 1.17), (0.2, 0.014, 0.1), "#ffffff", "Spine", "tela",
        taper=0.75)
    for x in (-0.03, 0.03):
        box(p, (x, -0.132, 1.39), (0.008, 0.006, 0.13), "#f4f4f0", "Chest")
        ball(p, (x, -0.133, 1.32), 0.01, "#f4f4f0", "Chest", sub=1)


def vee(p, pts, color, mat="fijo"):
    """Lamina sobre el pecho: [(z, y, medio_ancho, pesos)]."""
    verts, weights, faces = [], [], []
    for z, y, hw, w in pts:
        verts += [(-hw, y, z), (hw, y, z)]
        weights += [w, w]
    for i in range(len(pts) - 1):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    p.add(verts, faces, weights, mat, color, flat=True)


CH, SC = {"Chest": 1}, {"Spine": 0.5, "Chest": 0.5}


def top_saco(p):
    take(p, "torso", shirt_paint(), grow=0.008)
    vee(p, [(1.515, -0.07, 0.05, CH), (1.47, -0.106, 0.062, CH),
            (1.40, -0.127, 0.048, CH), (1.31, -0.1365, 0.022, CH),
            (1.25, -0.1355, 0.002, SC)], "#f4f4f0")
    vee(p, [(1.505, -0.083, 0.012, CH), (1.47, -0.11, 0.01, CH),
            (1.40, -0.1305, 0.018, CH), (1.33, -0.139, 0.019, CH),
            (1.27, -0.139, 0.002, SC)], "#a3202c")
    for x in (-1, 1):
        box(p, (x * 0.062, -0.121, 1.415), (0.03, 0.01, 0.15), "#ffffff",
            "Chest", "tela",
            rot=Matrix.Rotation(math.radians(x * 21), 3, "Y"))
    for z, w in ((1.2, {"Spine": 1}), (1.13, {"Spine": 1})):
        ball(p, (0.012, -0.12, z), 0.012, "#d4af37", w, sub=1)
    box(p, (0.095, -0.132, 1.33), (0.045, 0.008, 0.022), "#d4af37", "Chest")


def top_chaleco(p):
    hi, silver = "#ff8a00", "#d9dde3"

    def extra(col, c, s):
        if col == "camisa" and s < 0 and 1.07 < c.z < 1.5:
            band = 1.15 < c.z < 1.24
            return ("fijo", silver if band else hi)
        return False
    take(p, "torso", shirt_paint(sleeve=0.3, extra=extra), grow=0.0)
    box(p, (0, -0.118, 1.27), (0.008, 0.008, 0.36), "#4a4a4a", SC)
    badge(p, y=-0.128, color="#e0a21a")


def top_jersey(p):
    def extra(col, c, s):
        if col == "camisa" and s < 0 and abs(c.x) < 0.055:
            return ("fijo", "#f4f4f0")
        if col == "camisa" and 0.15 < s < 0.2:
            return ("fijo", "#f4f4f0")
        return False
    take(p, "torso", shirt_paint(sleeve=0.2, extra=extra))
    for side, y in ((1, -0.1225), (-1, 0.1225)):    # numero 10
        w = CH
        box(p, (-0.03, y, 1.33), (0.012, 0.004, 0.09), "#16100c", w)
        for dx in (0.008, 0.045):
            box(p, (dx, y, 1.33), (0.011, 0.004, 0.09), "#16100c", w)
        for z in (1.285, 1.375):
            box(p, (0.0265, y, z), (0.048, 0.004, 0.011), "#16100c", w)


# =============================================================== PIERNAS
def legs_paint(extra=None, belt="#1d1a18"):
    def paint(col, c, s):
        if extra:
            got = extra(col, c, s)
            if got is not False:
                return got
        if col == "cinturon":
            return ("fijo", belt) if belt else ("tela", "#ffffff")
        if col == "metal":
            return ("fijo", "#b9bec6") if belt else None
        return ("tela", "#ffffff")
    return paint


def legs_vestir(p):
    take(p, "piernas", legs_paint())


def legs_mezclilla(p):
    take(p, "piernas", legs_paint(belt="#7a4a1e"))
    for x in (-0.085, 0.085):
        box(p, (x, 0.1105, 0.945), (0.072, 0.005, 0.078), "#ffffff",
            {"Hips": 0.65, f"UpperLeg_{'L' if x > 0 else 'R'}": 0.35}, "tela")
        box(p, (x, 0.1135, 0.982), (0.072, 0.003, 0.006), "#e0a21a",
            {"Hips": 0.7, f"UpperLeg_{'L' if x > 0 else 'R'}": 0.3})


def legs_shorts(p):
    def extra(col, c, s):
        if col == "pantalon" and c.z < 0.545:
            return SKIN
        return False
    take(p, "piernas", legs_paint(extra))


def legs_deportivo(p):
    def extra(col, c, s):
        outer = abs(c.x) > 0.1 and abs(c.y) < 0.03
        if outer and c.z < 1.0:
            return ("fijo", "#f4f4f0")
        return False
    take(p, "piernas", legs_paint(extra, belt=None))


def legs_falda(p):
    def extra(col, c, s):
        if col == "pantalon" and c.z < 0.665:
            return SKIN
        return False
    take(p, "piernas", legs_paint(extra))
    seg = 16
    rings = [(1.035, 0.157, 0.108, 0.002, 1.0, 0.0),
             (0.93, 0.19, 0.14, 0.006, 0.65, 0.35),
             (0.80, 0.2, 0.142, 0.004, 0.2, 0.8),
             (0.65, 0.204, 0.138, 0.0, 0.05, 0.95)]
    verts, weights, faces = [], [], []
    for z, rx, ry, yo, hips, leg in rings:
        for i in range(seg):
            a = math.tau * i / seg
            x = rx * math.sin(a)
            verts.append((x, yo - ry * math.cos(a), z))
            left = max(0.0, min(1.0, 0.5 + x / 0.16))
            weights.append({"Hips": hips, "UpperLeg_L": leg * left,
                            "UpperLeg_R": leg * (1 - left)})
    for k in range(len(rings) - 1):
        for i in range(seg):
            a, b = k * seg + i, k * seg + (i + 1) % seg
            faces.append((a, a + seg, b + seg, b))
    p.add(verts, faces, weights, "tela")


# =============================================================== ZAPATOS
def shoe_base(p, paint):
    take(p, "zapatos", paint)


def feet(fn):
    for side, x in (("L", 0.095), ("R", -0.095)):
        fn(side, x)


def shoes_vestir(p):
    shoe_base(p, lambda col, c, s: ("tela", "#ffffff"))


def shoes_tenis(p):
    shoe_base(p, lambda col, c, s: ("fijo", "#f4f4f0") if c.z < 0.04
              else ("tela", "#ffffff"))

    def deco(side, x):
        foot = f"Foot_{side}"
        for k in range(3):
            box(p, (x, -0.052 - k * 0.022, 0.083 - k * 0.009),
                (0.05, 0.007, 0.006), "#f4f4f0", foot)
        for sx in (-1, 1):
            box(p, (x + sx * 0.061, -0.03, 0.05), (0.004, 0.09, 0.016),
                "#f4f4f0", foot)
    feet(deco)


def shoes_botas(p):
    shoe_base(p, lambda col, c, s: ("fijo", "#2a1c14") if c.z < 0.035
              else ("tela", "#ffffff"))

    def deco(side, x):
        w = {f"LowerLeg_{side}": 0.8, f"Foot_{side}": 0.2}
        loft_at(p, x, [(0.085, 0.057, 0.062), (0.13, 0.056, 0.059),
                       (0.215, 0.058, 0.061)], w, "tela")
        loft_at(p, x, [(0.205, 0.062, 0.065), (0.228, 0.062, 0.065)],
                {f"LowerLeg_{side}": 1}, "fijo", "#2a1c14")
    feet(deco)


def loft_at(p, x, rings, w, mat, color="#ffffff", seg=10):
    verts, faces = [], []
    for z, rx, ry in rings:
        for i in range(seg):
            a = math.tau * i / seg
            verts.append((x + rx * math.sin(a), -ry * math.cos(a), z))
    for k in range(len(rings) - 1):
        for i in range(seg):
            a, b = k * seg + i, k * seg + (i + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    p.add(verts, faces, [w] * len(verts), mat, color)


def shoes_chanclas(p):
    shoe_base(p, lambda col, c, s: SKIN if c.z > 0.03
              else ("tela", "#ffffff"))

    def deco(side, x):
        foot, toe = f"Foot_{side}", f"Toe_{side}"
        box(p, (x, -0.02, 0.012), (0.132, 0.14, 0.024), "#ffffff", foot,
            "tela")
        box(p, (x, -0.135, 0.012), (0.132, 0.09, 0.024), "#ffffff", toe,
            "tela")
        box(p, (x, -0.075, 0.068), (0.125, 0.036, 0.022), "#ffffff", foot,
            "tela")
    feet(deco)


def shoes_pantuflas(p):
    """Pantuflas de conejo."""
    shoe_base(p, lambda col, c, s: ("tela", "#ffffff"))

    def deco(side, x):
        toe = f"Toe_{side}"
        ball(p, (x, -0.135, 0.055), 0.062, "#ffffff", toe, "tela",
             scale=(1, 0.95, 0.72))
        for sx in (-1, 1):
            ball(p, (x + sx * 0.027, -0.13, 0.135), 0.02, "#ffffff", toe,
                 "tela", scale=(0.8, 0.6, 2.4), sub=1)
            ball(p, (x + sx * 0.027, -0.14, 0.138), 0.012, "#f48fb1", toe,
                 scale=(0.7, 0.5, 2.4), sub=1)
            ball(p, (x + sx * 0.022, -0.19, 0.072), 0.008, "#16100c", toe,
                 sub=1)
        ball(p, (x, -0.196, 0.056), 0.01, "#e83e8c", toe, sub=1)
    feet(deco)


exec(open(f"{ROOT}/scripts/char_extra.py").read())

# ============================================================== CATALOGO
CATALOG = {  # categoria: [(id, nombre, funcion, color inicial)]
    "cabeza": [
        ("godin", "Godín clásico", head_godin, None),
        ("chino", "El Chino", head_chino, None),
        ("queso", "Quesso Cheddar", head_queso, None),
        ("galleta", "Galletón", head_galleta, None),
        ("payaso", "El Payaso", head_payaso, None),
        ("auditor", "El Auditor", head_auditor, None),
        ("calaca", "Calaca godín", head_calaca, None),
        ("chongo", "La Licenciada", head_chongo, None),
        ("aguacate", "Aguacate", head_aguacate, None),
        ("monitor", "Soporte técnico", head_monitor, None),
        ("mantis", "La Mantis", head_mantis, None),
        ("taco", "Don Taco", head_taco, None),
        ("concha", "La Concha", head_concha, None),
        ("luchador", "El Enmascarado", head_luchador, None),
        ("taza", "Cafecito", head_taza, None),
        ("cactus", "El Cactus", head_cactus, None),
        ("tiburon", "El de Ventas", head_tiburon, None),
        ("alien", "Becario nuevo", head_alien, None),
        ("foco", "El de las Ideas", head_foco, None),
    ],
    "torso": [
        ("camisa", "Camisa y corbata", top_camisa, "#cfe3f5"),
        ("polo", "Polo", top_polo, "#2e7d4f"),
        ("sudadera", "Sudadera", top_sudadera, "#2e3338"),
        ("saco", "Saco de jefe", top_saco, "#1c2233"),
        ("chaleco", "Chaleco", top_chaleco, "#3f6f9f"),
        ("jersey", "Jersey del viernes", top_jersey, "#b3202c"),
        ("guayabera", "Guayabera", top_guayabera, "#f4f4f0"),
        ("hawaiana", "Hawaiana", top_hawaiana, "#1b7fd1"),
        ("mandil", "Mandil", top_mandil, "#e0b21a"),
        ("supergodin", "Súper Godín", top_supergodin, "#1d4fbf"),
    ],
    "piernas": [
        ("vestir", "De vestir", legs_vestir, "#3a3f4b"),
        ("mezclilla", "Mezclilla", legs_mezclilla, "#3d5a7a"),
        ("shorts", "Shorts", legs_shorts, "#8a7a55"),
        ("deportivo", "Pants", legs_deportivo, "#202329"),
        ("falda", "Falda", legs_falda, "#2b2b33"),
        ("cargo", "Cargo", legs_cargo, "#5c6b3a"),
        ("pijama", "Pijama", legs_pijama, "#6a3d9a"),
        ("charro", "De charro", legs_charro, "#14161c"),
    ],
    "zapatos": [
        ("vestir", "De vestir", shoes_vestir, "#2a1c14"),
        ("tenis", "Tenis", shoes_tenis, "#c62828"),
        ("botas", "Botas", shoes_botas, "#8a5a2b"),
        ("chanclas", "Chanclas", shoes_chanclas, "#1b7fd1"),
        ("pantuflas", "Pantuflas", shoes_pantuflas, "#f4f4f0"),
        ("huaraches", "Huaraches", shoes_huaraches, "#6b4423"),
        ("patines", "Patines", shoes_patines, "#e83e8c"),
        ("payaso", "De payaso", shoes_payaso, "#c62828"),
    ],
    "accesorio": [
        ("ninguno", "Nada", acc_ninguno, None),
        ("mochila", "Mochila", acc_mochila, "#2e7d4f"),
        ("capa", "Capa", acc_capa, "#c62828"),
        ("garrafon", "Garrafón", acc_garrafon, None),
        ("cangurera", "Cangurera", acc_cangurera, "#e0731a"),
        ("armadura", "Armadura de cartón", acc_armadura, None),
        ("alas", "Alas de post-it", acc_alas, None),
    ],
}
PREFIX = {"cabeza": "Cabeza", "torso": "Torso", "piernas": "Piernas",
          "zapatos": "Zapatos", "accesorio": "Accesorio"}

PARTS = {}
for cat, entries in CATALOG.items():
    for pid, label, fn, color in entries:
        part = Part(f"{PREFIX[cat]}_{pid}")
        fn(part)
        if part.f:                      # "ninguno" no tiene malla
            PARTS[(cat, pid)] = part.build()

old = body.data
bpy.data.objects.remove(body, do_unlink=True)
bpy.data.meshes.remove(old)
PART_INFO = {f"{c}_{i}": sum(len(p.vertices) - 2 for p in o.data.polygons)
             for (c, i), o in PARTS.items()}
