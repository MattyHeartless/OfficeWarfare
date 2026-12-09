"""Pistola de rayos OW-RAYO (Office Warfare): modelo, animaciones y GLB.

Se ejecuta dentro de Blender. Medidas en cm de la foto de referencia: cuerpo de cohete rojo
con aleta, tres CDs en una regla con bola roja, bateria amarilla y mango forrado con ligas.
Boca (bola roja) hacia +Y en Blender (= -Z en three.js), arriba +Z. Origen en la mano.
Piezas animadas (origen en su pivote): Trigger, Disc1..3, Ball, Battery.
Clips: Fire, FireLast, Reload, ReloadEmpty, Equip.
"""
import json
import math
import os
import struct

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
EXP = f"{ROOT}/export"
os.makedirs(EXP, exist_ok=True)
CM = 0.01
FPS = 60
SEG = 40

bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
col = bpy.data.collections.new("OW_Rayo")
scene.collection.children.link(col)

HAND = (10.5, -8.0)      # (adelante, arriba) en cm: donde asienta la mano


def P(fx, z, s=0.0):
    """Punto lateral (cm) -> mundo Blender: boca a +Y, arriba +Z, ancho en X."""
    return Vector((s * CM, (fx - HAND[0]) * CM, (z - HAND[1]) * CM))


def material(name, color, metal, rough, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*color, 1)
    return m


M_RED = material("M_Rojo", (0.62, 0.025, 0.02), 0.0, 0.2)
M_TAPE = material("M_Cinta", (0.85, 0.07, 0.06), 0.0, 0.1)
M_YEL = material("M_Amarillo", (0.95, 0.78, 0.04), 0.0, 0.32)
M_STEEL = material("M_Regla", (0.62, 0.64, 0.68), 1.0, 0.28)
M_DARK = material("M_Negro", (0.012, 0.012, 0.014), 0.3, 0.5)
M_BAND = material("M_Liga", (0.8, 0.26, 0.1), 0.0, 0.6)
M_CD = material("M_CD", (0.42, 0.68, 1.0), 0.12, 0.15)
M_HUB = material("M_CDcentro", (0.88, 0.9, 0.95), 0.4, 0.25)
M_BALL = material("M_Bola", (0.8, 0.02, 0.02), 0.0, 0.1)


# ---------------------------------------------------------------- geometria
def _stitch(bm, rings, close):
    for k in range(len(rings) - (0 if close else 1)):
        a, b = rings[k], rings[(k + 1) % len(rings)]
        n = max(len(a), len(b))
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if not close:
        for ring in (rings[0], rings[-1]):
            if len(ring) > 2:
                bm.faces.new(ring)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def lathe_x(profile, seg=SEG, close=False):
    """Revoluciona [(adelante, radio)] alrededor del eje de la boca."""
    bm = bmesh.new()
    rings = []
    for fx, r in profile:
        if r < 1e-9:
            rings.append([bm.verts.new(P(fx, 0, 0))])
        else:
            rings.append([bm.verts.new(P(fx, r * math.sin(a), r * math.cos(a)))
                          for a in (math.tau * i / seg for i in range(seg))])
    _stitch(bm, rings, close)
    return bm


GRIP_CX, GRIP_TOP, RAKE = 9.9, -2.2, 0.12
RF, RS = 1.15, 0.95          # el mango es ovalado: mas largo que ancho


def grip_cx(z):
    return GRIP_CX + RAKE * (z - GRIP_TOP)


def lathe_z(profile, seg=SEG, close=False, extra=0.0):
    """Revoluciona [(z, radio)] alrededor del eje del mango (inclinado hacia atras)."""
    bm = bmesh.new()
    rings = []
    for z, r in profile:
        if r < 1e-9:
            rings.append([bm.verts.new(P(grip_cx(z), z, 0))])
        else:
            rr = r + extra
            rings.append([bm.verts.new(P(grip_cx(z) + rr * RF * math.cos(a), z, rr * RS * math.sin(a)))
                          for a in (math.tau * i / seg for i in range(seg))])
    _stitch(bm, rings, close)
    return bm


def tube(path, radius, seg=8):
    """Tubo cerrado de seccion circular siguiendo una trayectoria de puntos 3D (cm)."""
    bm = bmesh.new()
    rings = []
    n = len(path)
    for i, (fx, z, s) in enumerate(path):
        nx, nz, ns = path[(i + 1) % n]
        px, pz, ps = path[i - 1]
        t = Vector((nx - px, 0, ns - ps)).normalized()
        out = Vector((t.z, 0, -t.x))             # hacia afuera del lazo, en el plano horizontal
        ring = []
        for k in range(seg):
            a = math.tau * k / seg
            fx2 = fx + out.x * radius * math.cos(a)
            s2 = s + out.z * radius * math.cos(a)
            z2 = z + radius * math.sin(a)
            ring.append(bm.verts.new(P(fx2, z2, s2)))
        rings.append(ring)
    _stitch(bm, rings, True)
    return bm


def box(bm, c, size):
    fx, z, s = c
    lx, lz, ly = (v / 2 for v in size)
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = P(fx + v.co.y * 2 * lx, z + v.co.z * 2 * lz, s + v.co.x * 2 * ly)
    return r["verts"]


def cylinder_x(bm, c, radius, length, seg=20):
    """Cilindro con eje a lo ancho (botones)."""
    fx, z, s = c
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=radius * CM, radius2=radius * CM,
                              depth=length * CM)
    bmesh.ops.rotate(bm, verts=r["verts"], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 4, "Y"))
    bmesh.ops.translate(bm, vec=P(fx, z, s), verts=r["verts"])
    return r["verts"]


def rounded(pts, r, n=4):
    out = []
    k = len(pts)
    for i in range(k):
        a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % k])
        va, vc = (a - b), (c - b)
        rr = min(r, va.length * 0.45, vc.length * 0.45)
        p0, p1 = b + va.normalized() * rr, b + vc.normalized() * rr
        for t in range(n + 1):
            u = t / n
            q = (1 - u) ** 2 * p0 + 2 * u * (1 - u) * b + u * u * p1
            out.append((q.x, q.y))
    return out


def prism(pts, half, round_r=0.3):
    """Contorno lateral (adelante, arriba) extruido a lo ancho."""
    bm = bmesh.new()
    vs = [bm.verts.new(P(x, z, -half)) for x, z in rounded(pts, round_r)]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(2 * half * CM, 0, 0),
                        verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bevel(bm, off=0.05, seg=1):
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=off * CM, segments=seg, affect="EDGES")


def build(name, bms, mats, origin=None, smooth=True):
    """Une (bmesh, indice de material) en un objeto; origin en mundo (pivote de la pieza)."""
    out = bmesh.new()
    for bm, mi in bms:
        for f in bm.faces:
            f.material_index = mi
        me = bpy.data.meshes.new("tmp")
        bm.to_mesh(me)
        bm.free()
        out.from_mesh(me)
        bpy.data.meshes.remove(me)
    mesh = bpy.data.meshes.new(name)
    out.to_mesh(mesh)
    out.free()
    obj = bpy.data.objects.new(name, mesh)
    for m in mats:
        mesh.materials.append(m)
    for p in mesh.polygons:
        p.use_smooth = smooth
    col.objects.link(obj)
    if origin is not None:
        mesh.transform(Matrix.Translation(-origin))
        obj.location = Vector(origin)
    return obj


# ------------------------------------------------------------------- cuerpo
BODY = [(0.0, 0.0), (0.12, 0.55), (0.6, 1.3), (1.6, 2.15), (3.2, 2.95), (5.5, 3.75), (8.5, 4.35),
        (12.0, 4.75), (16.0, 4.9), (20.6, 4.9), (20.6, 0.0)]


def body_r(fx):
    for (x0, r0), (x1, r1) in zip(BODY, BODY[1:]):
        if x0 <= fx <= x1 and x1 > x0:
            return r0 + (r1 - r0) * (fx - x0) / (x1 - x0)
    return 4.9


shell = lathe_x(BODY)
# tapa delantera con collar hacia la regla
cap = lathe_x([(20.5, 0), (20.5, 4.5), (20.75, 5.15), (21.9, 5.15), (22.15, 4.7), (22.15, 1.7),
               (25.4, 1.25), (25.4, 0)])
# aleta de cola
fin = prism([(0.2, 7.6), (6.8, 4.7), (6.8, 3.6), (2.0, 2.2)], 0.28, 0.35)
bevel(fin, 0.05)
# cintas transparentes rojas alrededor del cuerpo
tapes = bmesh.new()
for x0, x1 in ((4.3, 6.4), (15.7, 17.5)):
    t = lathe_x([(x0, body_r(x0) + 0.02), (x0, body_r(x0) + 0.1), (x1, body_r(x1) + 0.1), (x1, body_r(x1) + 0.02)],
                close=True)
    me = bpy.data.meshes.new("t")
    t.to_mesh(me)
    t.free()
    tapes.from_mesh(me)
    bpy.data.meshes.remove(me)

# mango forrado: botella roja con ligas y cinta en la base
grip = lathe_z([(-2.2, 2.5), (-4.0, 2.5), (-9.0, 2.2), (-12.2, 2.3), (-13.6, 2.95), (-14.3, 2.8),
                (-14.6, 2.1), (-14.6, 0.0)])


def grip_r(z):
    pts = [(-2.2, 2.5), (-4.0, 2.5), (-9.0, 2.2), (-12.2, 2.3), (-13.6, 2.95)]
    for (z0, r0), (z1, r1) in zip(pts, pts[1:]):
        if z1 <= z <= z0:
            return r0 + (r1 - r0) * (z0 - z) / (z0 - z1)
    return 2.3


grip_tape = lathe_z([(-12.0, 2.3), (-12.0, 2.38), (-14.1, 2.95), (-14.1, 2.88)], close=True)
bands = bmesh.new()
for z, tilt in ((-5.2, 0.12), (-6.7, -0.10), (-8.3, 0.12), (-9.9, -0.12)):
    path = []
    for i in range(36):
        a = math.tau * i / 36
        r = grip_r(z) + 0.14
        fx = grip_cx(z) + r * RF * math.cos(a)
        s = r * RS * math.sin(a)
        path.append((fx, z + tilt * s * 0.9, s))
    t = tube(path, 0.13, 8)
    me = bpy.data.meshes.new("b")
    t.to_mesh(me)
    t.free()
    bands.from_mesh(me)
    bpy.data.meshes.remove(me)

# botones amarillos y ranuras de bateria fija (lado izquierdo)
yellow = bmesh.new()
for sgn in (-1, 1):
    cylinder_x(yellow, (12.2, -0.2, sgn * 4.8), 0.55, 0.5, 18)
    cylinder_x(yellow, (13.9, 0.45, sgn * 4.8), 0.55, 0.5, 18)
for i in range(5):
    box(yellow, (15.4 + i * 1.05, 0.0, -4.85), (0.55, 3.0, 0.5))
dark = bmesh.new()
box(dark, (17.5, 0.0, -4.65), (5.9, 3.4, 0.3))

# regla de acero con marcas
rod = lathe_x([(25.0, 0.0), (25.0, 0.85), (37.5, 0.85), (37.5, 0.0)])
ticks = bmesh.new()
for i in range(18):
    fx = 26.2 + i * 0.6
    t = lathe_x([(fx, 0.87), (fx, 0.9), (fx + 0.07, 0.9), (fx + 0.07, 0.87)], seg=14, close=True)
    me = bpy.data.meshes.new("k")
    t.to_mesh(me)
    t.free()
    ticks.from_mesh(me)
    bpy.data.meshes.remove(me)

body = build("Body", [(shell, 0), (cap, 0), (fin, 0), (tapes, 1), (grip, 0), (grip_tape, 1), (bands, 5),
                      (yellow, 2), (dark, 4), (rod, 3), (ticks, 4)],
             [M_RED, M_TAPE, M_YEL, M_STEEL, M_DARK, M_BAND])

# ------------------------------------------------------------------ gatillo
TRIG_PIVOT = P(12.6, -3.2, 0)
trig = prism([(12.0, -3.0), (13.3, -3.0), (14.6, -5.8), (14.4, -7.0), (13.3, -6.6), (13.1, -5.2)], 0.3, 0.3)
bevel(trig, 0.04)
trigger = build("Trigger", [(trig, 0)], [M_RED], origin=TRIG_PIVOT)

# ------------------------------------------------------------------- CDs
discs = []
for i, (x0, rad_) in enumerate(((27.0, 6.0), (30.0, 5.7), (33.0, 5.4))):
    d = lathe_x([(x0, 0.9), (x0, rad_), (x0 + 0.12, rad_), (x0 + 0.12, 0.9)], seg=48, close=True)
    h = lathe_x([(x0 - 0.04, 0.9), (x0 - 0.04, 2.5), (x0 + 0.16, 2.5), (x0 + 0.16, 0.9)], seg=32, close=True)
    discs.append(build(f"Disc{i + 1}", [(d, 0), (h, 1)], [M_CD, M_HUB], origin=P(x0 + 0.06, 0, 0), smooth=False))

# ------------------------------------------------------------------- bola
BALL_C, BALL_R = 39.4, 2.35
ball_bm = lathe_x([(BALL_C - BALL_R * math.cos(t), BALL_R * math.sin(t))
                   for t in [math.pi * k / 16 for k in range(17)]], seg=32)
ball = build("Ball", [(ball_bm, 0)], [M_BALL], origin=P(BALL_C, 0, 0))

# ---------------------------------------------------------------- bateria
bat_bms = bmesh.new()
for i in range(5):
    box(bat_bms, (15.4 + i * 1.05, 0.0, 4.85), (0.55, 3.0, 0.5))
plate = bmesh.new()
box(plate, (17.5, 0.0, 4.65), (5.9, 3.4, 0.3))
battery = build("Battery", [(bat_bms, 0), (plate, 1)], [M_YEL, M_DARK], origin=P(17.5, 0, 4.85))

# ------------------------------------------------------------------ enlaces
root = bpy.data.objects.new("OWRayo", None)
col.objects.link(root)
animated = [trigger, *discs, ball, battery]
for o in (body, *animated):
    o.parent = root
muzzle = bpy.data.objects.new("Muzzle", None)
muzzle.location = P(BALL_C + BALL_R + 0.3, 0, 0)
eject = bpy.data.objects.new("EjectPort", None)
eject.location = P(12.0, 5.0, 0.2)
for e in (muzzle, eject):
    e.empty_display_size = 0.01
    col.objects.link(e)
    e.parent = root

rest = {o.name: o.location.copy() for o in animated}
rad = math.radians


# ---------------------------------------------------------------- animacion
def key_track(obj, clip, keys):
    """keys: {cuadro: dict(rx, ry, dx, dy, dz, scale)}; rx/ry en grados, desplazamientos en cm."""
    ad = obj.animation_data_create()
    act = bpy.data.actions.new(f"{clip}_{obj.name}")
    ad.action = act
    obj.rotation_mode = "XYZ"
    for f, k in sorted(keys.items()):
        obj.location = rest[obj.name] + Vector((k.get("dx", 0) * CM, k.get("dy", 0) * CM, k.get("dz", 0) * CM))
        obj.rotation_euler = (rad(k.get("rx", 0)), rad(k.get("ry", 0)), 0)
        s = k.get("scale", 1.0)
        obj.scale = (s, s, s)
        obj.keyframe_insert("location", frame=f)
        obj.keyframe_insert("rotation_euler", frame=f)
        obj.keyframe_insert("scale", frame=f)
    slot = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, act)
    strip.action_slot = slot
    strip.extrapolation = "NOTHING"
    ad.action = None
    track.mute = True


def spin(total, frames, step=3):
    """Giro uniforme con llaves cada 'step' cuadros (nunca mas de 180 grados entre llaves)."""
    return {f: {"ry": total * f / frames} for f in range(0, frames + 1, step)}


def fire_clip(name, length, spins):
    key_track(trigger, name, {0: {}, 1: {"rx": -24}, 6: {"rx": -24}, length - 1: {}, length: {}})
    for d, total in zip(discs, spins):
        key_track(d, name, spin(total, length))
    key_track(ball, name, {0: {}, 2: {"scale": 1.35}, length - 2: {}, length: {}})


fire_clip("Fire", 12, (720, -720, 1080))
fire_clip("FireLast", 12, (720, -720, 1080))

OUT = 9.0           # cm que sale la bateria hacia el costado
# Recargar: la bateria sale, cae, entra una nueva y se encaja con un golpe
key_track(battery, "Reload", {
    0: {}, 10: {"dx": 3}, 18: {"dx": OUT}, 24: {"dx": OUT, "dz": 0}, 30: {"dx": OUT, "dz": -8, "scale": 0.01},
    31: {"dx": OUT, "dz": 5, "scale": 0.01}, 40: {"dx": OUT, "scale": 1.0}, 56: {"dx": 0.5}, 60: {"dx": -0.2},
    64: {}, 80: {}})
for d, total in zip(discs, (1080, -1080, 1080)):
    key_track(d, "Reload", spin(total, 80, 5))
key_track(trigger, "Reload", {0: {}, 80: {}})
key_track(ball, "Reload", {0: {}, 60: {}, 62: {"scale": 1.3}, 70: {}, 80: {}})
key_track(battery, "ReloadEmpty", {
    0: {"dx": OUT, "dz": 5, "scale": 0.01}, 14: {"dx": OUT, "dz": 5, "scale": 0.01}, 22: {"dx": OUT, "scale": 1.0},
    42: {"dx": 0.5}, 46: {"dx": -0.2}, 50: {}, 70: {}})
for d, total in zip(discs, (360, -360, 360)):
    key_track(d, "ReloadEmpty", spin(total, 70, 5))
key_track(trigger, "ReloadEmpty", {0: {}, 70: {}})
key_track(ball, "ReloadEmpty", {0: {}, 46: {}, 48: {"scale": 1.3}, 56: {}, 70: {}})
# Sacar el arma: los discos arrancan girando y la bola se infla
for d, total in zip(discs, (720, -720, 720)):
    key_track(d, "Equip", spin(total, 30))
key_track(ball, "Equip", {0: {"scale": 0.6}, 10: {"scale": 1.4}, 18: {}, 30: {}})
key_track(trigger, "Equip", {0: {}, 14: {"rx": -14}, 20: {}, 30: {}})
key_track(battery, "Equip", {0: {}, 30: {}})


def to_rest():
    for o in animated:
        o.location, o.rotation_euler, o.scale = rest[o.name], (0, 0, 0), (1, 1, 1)


# ------------------------------------------------------------------ exportar
scene.frame_set(-10)
to_rest()
bpy.context.view_layer.update()
path = f"{EXP}/OWRayo.glb"
for o in animated:
    for tr in o.animation_data.nla_tracks:
        tr.mute = False
for o in bpy.data.objects:
    o.select_set(False)
for o in col.objects:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
with bpy.context.temp_override(window=bpy.context.window_manager.windows[0], active_object=body,
                               selected_objects=list(col.objects), view_layer=bpy.context.view_layer):
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_image_format="WEBP",
        export_image_quality=92, export_extras=False, export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_object=True)


def fix_rest_pose():
    """El exportador deja la pose del ultimo clip como pose por defecto: se restituye el reposo."""
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        name = node.get("name")
        if name in rest:
            v = rest[name]
            node["translation"] = [v.x, v.z, -v.y]
            node.pop("rotation", None)
            node.pop("scale", None)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail = data[20 + n:]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js + tail)
    return [a["name"] for a in doc["animations"]], [nd.get("name") for nd in doc["nodes"]]


clips, nodes = fix_rest_pose()
for o in animated:
    for tr in o.animation_data.nla_tracks:
        tr.mute = True
scene.frame_set(0)
to_rest()
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWRayo.blend")
tris = sum(len(p.vertices) - 2 for o in col.objects if o.type == "MESH" for p in o.data.polygons)
result = {"clips": clips, "nodes": nodes, "kb": os.path.getsize(path) // 1024, "tris": tris}
