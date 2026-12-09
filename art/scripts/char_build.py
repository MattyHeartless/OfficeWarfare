"""Godin base de Office Warfare: malla de una pieza, esqueleto y pesos.

Mira hacia -Y (en glTF: +Z). Su izquierda es +X. Metros, pies en z = 0.
La malla se modela como media figura izquierda y se refleja.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
TEX = f"{ROOT}/textures/personaje"
os.makedirs(TEX, exist_ok=True)
V = Vector

# ------------------------------------------------------------------ paleta
SLOTS = ["piel", "camisa", "pantalon", "cinturon", "zapato", "pelo",
         "corbata", "ojo", "blanco", "gafete", "labio", "metal"]
SKINS = {  # variantes: mismo modelo, otra textura
    "godin": ["#d99f7c", "#cfe3f5", "#3a3f4b", "#1d1a18", "#2a1c14",
              "#241812", "#a3202c", "#1b120d", "#f4f4f0", "#2f7dd1",
              "#a9645a", "#b9bec6"],
    "rh": ["#e8b796", "#e58aa4", "#2b2b33", "#2b2b33", "#5a1f2e", "#5b2e17",
           "#e58aa4", "#1b120d", "#f4f4f0", "#ffcc00", "#b8465a", "#d4af37"],
    "it": ["#c68a66", "#2e3338", "#3d5a7a", "#2e3338", "#e8e8e8", "#14100e",
           "#2e3338", "#14100e", "#f4f4f0", "#35c26b", "#96584b", "#8a8f96"],
    "mantenimiento": ["#a86f4c", "#3f6f9f", "#2c4a6b", "#e0a21a", "#4a3220",
                      "#16100c", "#3f6f9f", "#120c09", "#f4f4f0", "#e0a21a",
                      "#7e463c", "#9aa0a8"],
    "jefe": ["#dca585", "#f2f2ee", "#14161c", "#0d0d0f", "#0d0d0f",
             "#9a9a9e", "#d4af37", "#120c09", "#f4f4f0", "#d4af37",
             "#9c5a50", "#d4af37"],
}


def palette_image(name):
    cols = SKINS[name]
    px = np.ones((16, 16 * len(cols), 4), np.float32)
    for i, h in enumerate(cols):
        px[:, i * 16:(i + 1) * 16, :3] = [int(h[k:k + 2], 16) / 255
                                          for k in (1, 3, 5)]
    img = bpy.data.images.new(f"piel_{name}", px.shape[1], 16, alpha=True)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = f"{TEX}/piel_{name}.png"
    img.file_format = "PNG"
    img.save()
    img.pack()
    return img


# ------------------------------------------------------------------- malla
verts, weights, faces, colors = [], [], [], []


def vert(p, w):
    verts.append(V(p))
    weights.append(w)
    return len(verts) - 1


def face(ids, color):
    faces.append(list(ids))
    colors.append(color)


def bridge(a, b, color, skip=()):
    n = len(a)
    for i in range(n):
        if i not in skip:
            face((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]), color)


# --- torso, cuello y cabeza: medios anillos (i = 0 frente .. 6 espalda)
def half_ring(z, rx, ry, yo, w):
    ids = []
    for i in range(7):
        t = math.radians(i * 30)
        x = 0.0 if i in (0, 6) else rx * math.sin(t)
        ids.append(vert((x, yo - ry * math.cos(t), z), w(i)))
    return ids


def fixed(d):
    return lambda i: dict(d)


def side(center, flank):
    """Pesos distintos para los vertices del costado (i = 2, 3, 4)."""
    return lambda i: dict(flank if i in (2, 3, 4) else center)


TORSO = [  # z, rx, ry, yoff, pesos, color de la banda que sube desde aqui
    (0.895, 0.163, 0.106, 0.004,
     lambda i: {"Hips": 0.6, "UpperLeg": 0.4} if 1 <= i <= 5 else {"Hips": 1},
     "pantalon"),
    (0.965, 0.168, 0.112, 0.006,
     lambda i: {"Hips": 0.85, "UpperLeg": 0.15} if 1 <= i <= 5
     else {"Hips": 1}, "pantalon"),
    (1.030, 0.150, 0.100, 0.002, fixed({"Hips": 0.8, "Spine": 0.2}),
     "cinturon"),
    (1.070, 0.150, 0.100, 0.0, fixed({"Hips": 0.5, "Spine": 0.5}), "camisa"),
    (1.150, 0.155, 0.104, 0.0, fixed({"Spine": 1}), "camisa"),
    (1.240, 0.170, 0.116, -0.002, fixed({"Spine": 0.5, "Chest": 0.5}),
     "camisa"),
    (1.340, 0.183, 0.120, 0.0,
     side({"Chest": 1}, {"Chest": 0.7, "UpperArm": 0.3}), "camisa"),
    (1.415, 0.190, 0.112, 0.004,
     side({"Chest": 1}, {"Chest": 0.45, "Shoulder": 0.25, "UpperArm": 0.3}),
     "camisa"),
    (1.470, 0.168, 0.092, 0.008,
     side({"Chest": 1}, {"Chest": 0.2, "Shoulder": 0.5, "UpperArm": 0.3}),
     "camisa"),
    (1.508, 0.085, 0.068, 0.010,
     side({"Chest": 1}, {"Chest": 0.6, "Shoulder": 0.4}), "camisa"),
    (1.535, 0.054, 0.056, 0.008, fixed({"Chest": 0.4, "Neck": 0.6}), "piel"),
    (1.575, 0.052, 0.055, 0.004, fixed({"Neck": 0.8, "Head": 0.2}), "piel"),
    # cabeza
    (1.590, 0.060, 0.082, -0.012, fixed({"Head": 1}), "piel"),
    (1.615, 0.078, 0.095, -0.006, fixed({"Head": 1}), "piel"),
    (1.648, 0.087, 0.100, -0.002, fixed({"Head": 1}), "piel"),
    (1.690, 0.091, 0.104, 0.002, fixed({"Head": 1}), "piel"),
    (1.728, 0.088, 0.102, 0.004, fixed({"Head": 1}), "piel"),
    (1.757, 0.070, 0.084, 0.006, fixed({"Head": 1}), "piel"),
    (1.774, 0.038, 0.048, 0.006, fixed({"Head": 1}), "piel"),
]
ARM_BOTTOM = 6                       # el hueco del brazo ocupa anillos 6..8
rings = [half_ring(z, rx, ry, yo, w) for z, rx, ry, yo, w, _ in TORSO]
for k in range(len(rings) - 1):
    for i in range(6):
        if k in (ARM_BOTTOM, ARM_BOTTOM + 1) and i in (2, 3):
            continue                 # aqui nace el brazo
        face((rings[k][i], rings[k][i + 1], rings[k + 1][i + 1],
              rings[k + 1][i]), TORSO[k][5])
top = vert((0, 0.006, 1.780), {"Head": 1})
for i in range(6):
    face((rings[-1][i], rings[-1][i + 1], top), "piel")

# --- pierna: nace de la mitad de la cadera mas un vertice en la entrepierna
crotch = vert((0, 0.004, 0.845), {"Hips": 1})
hip_loop = rings[0] + [crotch]
ANG = [-45, 0, 45, 90, 135, 180, 225, 270]
LEG_X = 0.095


def leg_ring(z, rx, rf, rb, yo, w, cx=LEG_X):
    ids = []
    for a in ANG:
        s, c = math.sin(math.radians(a)), math.cos(math.radians(a))
        y = yo - (rf if c > 0 else rb) * c
        ids.append(vert((cx + rx * s, y, z), w(y) if callable(w) else dict(w)))
    return ids


def shoe_w(y):
    return {"Toe": 0.8, "Foot": 0.2} if y < -0.085 else {"Foot": 1}


LEG = [  # z, rx, ry_frente, ry_atras, yoff, pesos, color de la banda previa
    (0.820, 0.086, 0.092, 0.095, 0.004, {"Hips": 0.2, "UpperLeg": 0.8},
     "pantalon"),
    (0.730, 0.075, 0.080, 0.080, 0.0, {"UpperLeg": 1}, "pantalon"),
    (0.600, 0.063, 0.066, 0.064, -0.003, {"UpperLeg": 1}, "pantalon"),
    (0.545, 0.058, 0.062, 0.058, -0.006, {"UpperLeg": 0.5, "Knee": 0.5},
     "pantalon"),
    (0.500, 0.057, 0.064, 0.057, -0.006, {"Knee": 1}, "pantalon"),
    (0.455, 0.056, 0.059, 0.058, -0.004, {"Knee": 0.5, "LowerLeg": 0.5},
     "pantalon"),
    (0.370, 0.058, 0.056, 0.068, 0.004, {"LowerLeg": 1}, "pantalon"),
    (0.230, 0.047, 0.047, 0.050, 0.002, {"LowerLeg": 1}, "pantalon"),
    (0.115, 0.048, 0.050, 0.050, 0.0, {"LowerLeg": 0.85, "Foot": 0.15},
     "pantalon"),
    (0.090, 0.047, 0.052, 0.052, 0.0, {"LowerLeg": 0.4, "Foot": 0.6},
     "zapato"),
    (0.068, 0.056, 0.098, 0.060, 0.0, shoe_w, "zapato"),
    (0.040, 0.060, 0.168, 0.068, -0.004, shoe_w, "zapato"),
    (0.000, 0.058, 0.165, 0.066, -0.004, shoe_w, "zapato"),
]
prev = hip_loop
for z, rx, rf, rb, yo, w, col in LEG:
    cur = leg_ring(z, rx, rf, rb, yo, w)
    bridge(prev, cur, col)
    prev = cur
face(prev, "zapato")

# --- brazo en A (45 grados hacia abajo)
S = V((0.188, 0.004, 1.420))
A_ = V((math.cos(math.radians(45)), 0, -math.sin(math.radians(45))))
U_ = V((-A_.z, 0, A_.x))             # hacia fuera / arriba
F_ = V((0, -1, 0))                   # hacia el frente
PHI = [45, 90, 135, 180, 225, 270, 315, 0]
r6, r7, r8 = rings[6], rings[7], rings[8]
shoulder_loop = [r8[2], r8[3], r8[4], r7[4], r6[4], r6[3], r6[2], r7[2]]


def arm_ring(s, rf, ru, w):
    ids = []
    for a in PHI:
        f, u = math.cos(math.radians(a)), math.sin(math.radians(a))
        ids.append(vert(S + A_ * s + F_ * (rf * f) + U_ * (ru * u), dict(w)))
    return ids


UP_LEN, LOW_LEN = 0.275, 0.255
E_S, W_S = UP_LEN, UP_LEN + LOW_LEN
ARM = [  # s, r_frente, r_arriba, pesos, color de la banda previa
    (0.045, 0.062, 0.064, {"UpperArm": 0.8, "Shoulder": 0.2}, "camisa"),
    (0.105, 0.052, 0.054, {"UpperArm": 1}, "camisa"),
    (0.180, 0.046, 0.047, {"UpperArm": 1}, "camisa"),
    (E_S - 0.035, 0.042, 0.043, {"UpperArm": 0.5, "Elbow": 0.5}, "camisa"),
    (E_S, 0.042, 0.043, {"Elbow": 1}, "camisa"),
    (E_S + 0.035, 0.042, 0.042, {"Elbow": 0.5, "LowerArm": 0.5}, "camisa"),
    (E_S + 0.110, 0.039, 0.038, {"LowerArm": 1}, "camisa"),
    (W_S - 0.035, 0.032, 0.029, {"LowerArm": 1}, "camisa"),
    (W_S - 0.030, 0.027, 0.023, {"LowerArm": 0.9, "Hand": 0.1}, "blanco"),
    (W_S, 0.029, 0.021, {"LowerArm": 0.4, "Hand": 0.6}, "piel"),
    (W_S + 0.030, 0.043, 0.019, {"Hand": 1}, "piel"),
    (W_S + 0.068, 0.047, 0.019, {"Hand": 1}, "piel"),
    (W_S + 0.090, 0.046, 0.018, {"Hand": 0.5, "Fingers": 0.5}, "piel"),
    (W_S + 0.112, 0.044, 0.017, {"Fingers": 1}, "piel"),
    (W_S + 0.140, 0.042, 0.015, {"Fingers": 1}, "piel"),
    (W_S + 0.168, 0.036, 0.012, {"Fingers": 1}, "piel"),
]
prev = shoulder_loop
thumb_base = None
for n, (s, rf, ru, w, col) in enumerate(ARM):
    cur = arm_ring(s, rf, ru, w)
    if n == 11:                      # cara del pulgar: frente-abajo
        bridge(prev, cur, col, skip=(6,))
        thumb_base = [prev[6], prev[7], cur[7], cur[6]]
    else:
        bridge(prev, cur, col)
    prev = cur
face(prev, "piel")

THUMB_DIR = (A_ * 0.65 + F_ * 0.7 - U_ * 0.3).normalized()
base_c = sum((verts[i] for i in thumb_base), V()) / 4
prev = thumb_base
for dist, size, w in ((0.028, 0.80, {"Hand": 0.4, "Thumb": 0.6}),
                      (0.052, 0.68, {"Thumb": 1}),
                      (0.074, 0.50, {"Thumb": 1})):
    cur = [vert(base_c + THUMB_DIR * dist + (verts[i] - base_c) * size,
                dict(w)) for i in thumb_base]
    bridge(prev, cur, "piel")
    prev = cur
face(prev, "piel")
HALF_VERTS, HALF_FACES = len(verts), len(faces)


# --- piezas sueltas (cara, pelo, corbata, gafete): cajas y laminas
def block(center, size, color, w, taper=1.0, mirror=True):
    c = V(center)
    sx, sy, sz = (v / 2 for v in size)
    ids = []
    for dz, k in ((-sz, 1.0), (sz, taper)):
        for dx, dy in ((-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy)):
            ids.append(vert(c + V((dx * k, dy * k, dz)), dict(w)))
    for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
              (2, 3, 7, 6), (3, 0, 4, 7)):
        face([ids[i] for i in f], color)


HEAD = {"Head": 1}
# se hacen una vez en +X y se reflejan con el cuerpo
block((0.032, -0.1015, 1.668), (0.026, 0.008, 0.013), "blanco", HEAD)
block((0.032, -0.106, 1.668), (0.011, 0.004, 0.012), "ojo", HEAD)
block((0.033, -0.105, 1.688), (0.036, 0.009, 0.007), "pelo", HEAD)
block((0.0945, 0.006, 1.655), (0.014, 0.026, 0.045), "piel", HEAD, 1.2)

verts_before_single = len(verts)


def single(fn):
    """Marca piezas centrales que no se reflejan."""
    start_v, start_f = len(verts), len(faces)
    fn()
    return (start_v, len(verts), start_f, len(faces))


def center_pieces():
    # nariz y boca
    block((0, -0.110, 1.645), (0.022, 0.024, 0.040), "piel", HEAD, 0.45)
    block((0, -0.0990, 1.615), (0.040, 0.007, 0.007), "labio", HEAD)
    # pelo: casquete sobre el craneo
    hair = []
    for z, rx, ry, yo, front in ((1.658, 0.094, 0.108, 0.006, 4),
                                 (1.700, 0.097, 0.111, 0.004, 3),
                                 (1.735, 0.095, 0.111, 0.003, 0),
                                 (1.766, 0.076, 0.092, 0.006, 0),
                                 (1.784, 0.040, 0.052, 0.006, 0)):
        ring = []
        for i in range(12):
            t = math.radians(i * 30)
            ring.append(vert((rx * math.sin(t), yo - ry * math.cos(t), z),
                             HEAD))
        hair.append((ring, front))
    for (a, fa), (b, _) in zip(hair, hair[1:]):
        for i in range(12):
            if min(i, 11 - i) >= fa - 1 or fa == 0:
                face((a[i], a[(i + 1) % 12], b[(i + 1) % 12], b[i]), "pelo")
    cap = vert((0, 0.008, 1.793), HEAD)
    for i in range(12):
        face((hair[-1][0][i], hair[-1][0][(i + 1) % 12], cap), "pelo")
    # corbata: sigue el pecho y se dobla con la columna
    strip = [(1.505, -0.067, 0.020, {"Chest": 1}),
             (1.478, -0.092, 0.017, {"Chest": 1}),
             (1.415, -0.115, 0.022, {"Chest": 1}),
             (1.340, -0.126, 0.025, {"Chest": 1}),
             (1.240, -0.124, 0.029, {"Spine": 0.5, "Chest": 0.5}),
             (1.150, -0.110, 0.031, {"Spine": 1}),
             (1.095, -0.107, 0.001, {"Hips": 0.4, "Spine": 0.6})]
    pairs = [(vert((-hw, y, z), dict(w)), vert((hw, y, z), dict(w)))
             for z, y, hw, w in strip]
    for (a, b), (c, d) in zip(pairs, pairs[1:]):
        face((a, c, d, b), "corbata")
    # hebilla y gafete
    block((0, -0.104, 1.05), (0.045, 0.008, 0.032), "metal",
          {"Hips": 0.65, "Spine": 0.35})
    block((0.088, -0.114, 1.300), (0.055, 0.006, 0.075), "blanco",
          {"Chest": 0.75, "Spine": 0.25})
    block((0.088, -0.1175, 1.322), (0.047, 0.003, 0.022), "gafete",
          {"Chest": 0.75, "Spine": 0.25})


s0, s1, f0, f1 = single(center_pieces)

# ------------------------------------------------------------------ reflejo
mirror_of = {}
for i in range(len(verts)):
    if s0 <= i < s1:
        continue
    p = verts[i]
    if i < HALF_VERTS and abs(p.x) < 1e-6:
        mirror_of[i] = i
    else:
        mirror_of[i] = len(verts)
        verts.append(V((-p.x, p.y, p.z)))
        weights.append(dict(weights[i]))
        weights[mirror_of[i]]["_der"] = 1
for k in range(len(faces)):
    if f0 <= k < f1:
        continue
    faces.append([mirror_of[i] for i in reversed(faces[k])])
    colors.append(colors[k])


def full_name(bone, i):
    if bone in ("Hips", "Spine", "Chest", "Neck", "Head"):
        return bone
    right = "_der" in weights[i]
    return f"{bone}_{'R' if right else 'L'}"


# ------------------------------------------------------------------- objetos
scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
me = bpy.data.meshes.new("Godin")
me.from_pydata(verts, [], faces)
me.update()
skin_img = palette_image("godin")
for other in SKINS:
    if other != "godin":
        bpy.data.images.remove(palette_image(other))
mat = bpy.data.materials.new("Godin")
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes["Principled BSDF"]
bsdf.inputs["Roughness"].default_value = 0.75
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image, tex.interpolation = skin_img, "Closest"
nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
me.materials.append(mat)
uv = me.uv_layers.new(name="UVMap")
for poly, col in zip(me.polygons, colors):
    u = (SLOTS.index(col) + 0.5) / len(SLOTS)
    for li in poly.loop_indices:
        uv.data[li].uv = (u, 0.5)
    poly.use_smooth = True
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for e in bm.edges:                    # aristas vivas en pliegues fuertes
    if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(55):
        e.smooth = False
bm.to_mesh(me)
bm.free()
body = bpy.data.objects.new("Godin", me)
scene.collection.objects.link(body)

# ------------------------------------------------------------------ esqueleto
arm_data = bpy.data.armatures.new("Esqueleto")
rig = bpy.data.objects.new("Personaje", arm_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def bone(name, head, tail, parent=None):
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = V(head), V(tail)
    if parent:
        b.parent = arm_data.edit_bones[parent]
    return b


bone("Root", (0, 0, 0), (0, 0.15, 0))
bone("Hips", (0, 0, 0.945), (0, 0, 1.055), "Root")
bone("Spine", (0, 0, 1.055), (0, 0, 1.230), "Hips")
bone("Chest", (0, 0, 1.230), (0, 0, 1.500), "Spine")
bone("Neck", (0, 0.006, 1.500), (0, 0.004, 1.585), "Chest")
bone("Head", (0, 0.004, 1.585), (0, 0.004, 1.775), "Neck")
for side_, sx in (("L", 1), ("R", -1)):
    m = Vector((sx, 1, 1))

    def p(v):
        return Vector((v[0] * sx, v[1], v[2]))

    sh = p(S)
    elbow, wrist = p(S + A_ * E_S), p(S + A_ * W_S)
    bone(f"Shoulder_{side_}", p((0.025, 0.004, 1.445)), sh, "Chest")
    bone(f"UpperArm_{side_}", sh, elbow, f"Shoulder_{side_}")
    bone(f"Elbow_{side_}", elbow, elbow + p(A_) * 0.05, f"UpperArm_{side_}")
    bone(f"LowerArm_{side_}", elbow, wrist, f"UpperArm_{side_}")
    bone(f"Hand_{side_}", wrist, wrist + p(A_) * 0.09, f"LowerArm_{side_}")
    bone(f"Fingers_{side_}", wrist + p(A_) * 0.09, wrist + p(A_) * 0.17,
         f"Hand_{side_}")
    tb = p(base_c)
    bone(f"Thumb_{side_}", tb, tb + p(THUMB_DIR) * 0.075, f"Hand_{side_}")
    hip, knee = p((LEG_X, 0, 0.920)), p((LEG_X, -0.006, 0.500))
    ankle = p((LEG_X, 0, 0.090))
    bone(f"UpperLeg_{side_}", hip, knee, "Hips")
    bone(f"Knee_{side_}", knee, knee + Vector((0, 0, -0.05)),
         f"UpperLeg_{side_}")
    bone(f"LowerLeg_{side_}", knee, ankle, f"UpperLeg_{side_}")
    bone(f"Foot_{side_}", ankle, p((LEG_X, -0.085, 0.030)),
         f"LowerLeg_{side_}")
    bone(f"Toe_{side_}", p((LEG_X, -0.085, 0.030)),
         p((LEG_X, -0.168, 0.030)), f"Foot_{side_}")
bpy.ops.object.mode_set(mode="OBJECT")

groups = {}
for i, w in enumerate(weights):
    total = sum(v for k, v in w.items() if k != "_der")
    for k, v in w.items():
        if k == "_der":
            continue
        name = full_name(k, i)
        g = groups.get(name) or body.vertex_groups.new(name=name)
        groups[name] = g
        g.add([i], v / total, "REPLACE")
# quitar vertices sueltos DESPUES de pesar (bmesh conserva los pesos)
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces],
                 context="VERTS")
bm.to_mesh(me)
bm.free()
body.parent = rig
mod = body.modifiers.new("Esqueleto", "ARMATURE")
mod.object = rig

# ------------------------------------------------------ agarre de las armas
# El nodo "Arma" cuelga de la mano derecha. Un GLB de arma puesto como hijo
# (sin transformaciones) queda empunado y apuntando a donde apunta la mano.
a_r = V((-A_.x, 0, A_.z))                    # dedos de la mano derecha
up_r = V((0, -1, 0))                         # "arriba" del arma en reposo
fwd_r = a_r.normalized()
u_r = V((-U_.x, 0, U_.z))
palm = V((-S.x, S.y, S.z)) + fwd_r * (W_S + 0.075) - u_r * 0.024
SOCKET_POS = palm + fwd_r * 0.025 + up_r * 0.022
# base del arma importada en Blender: canon +Y, arriba +Z
xr = fwd_r.cross(up_r).normalized()
SOCKET_ROT = Matrix((xr, fwd_r, up_r)).transposed()
socket = bpy.data.objects.new("Arma", None)
socket.empty_display_size = 0.08
scene.collection.objects.link(socket)
socket.parent, socket.parent_type = rig, "BONE"
socket.parent_bone = "Hand_R"
bpy.context.view_layer.update()
socket.matrix_world = Matrix.Translation(SOCKET_POS) @ SOCKET_ROT.to_4x4()

bpy.context.view_layer.update()
CHECK = bmesh.new()
CHECK.from_mesh(me)
BUILD_INFO = {
    "tris": sum(len(p.vertices) - 2 for p in me.polygons),
    "verts": len(me.vertices),
    "huesos": len(arm_data.bones),
    "bordes_abiertos": sum(1 for e in CHECK.edges if len(e.link_faces) != 2),
}
CHECK.free()
