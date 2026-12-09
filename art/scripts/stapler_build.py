"""Engrapadora-pistola OW-STAPLER (Office Warfare): modelo, animaciones y GLB.

Se ejecuta dentro de Blender (o con -b -P). Medidas en cm de la foto de referencia:
vista lateral, boca hacia +X, arriba +Z, origen en el piso del mango.
Al construir se pasa a Blender (+Y = boca = -Z en three.js), igual que la OW-2000.
Piezas animadas (origen en su pivote): Arm (brazo superior con tapa y riel), Staples (tira de grapas).
Clips: Fire, FireLast, Reload, ReloadEmpty, Equip.
"""
import json
import math
import os
import struct

import bmesh
import bpy
from mathutils import Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
EXP = f"{ROOT}/export"
os.makedirs(EXP, exist_ok=True)
CM = 0.01
FPS = 60

bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
col = bpy.data.collections.new("OW_Stapler")
scene.collection.children.link(col)

# origen del arma: donde asienta la mano (cm, lateral: x boca, z arriba)
HAND = (1.9, 7.5)


def P(fx, z, s=0.0):
    """Punto lateral (cm) -> mundo Blender: boca a +Y, arriba +Z, ancho en X."""
    return Vector((s * CM, (fx - HAND[0]) * CM, (z - HAND[1]) * CM))


def material(name, color, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)
    return m


M_CHROME = material("M_Chrome", (0.62, 0.64, 0.67), 0.85, 0.27)
M_NAVY = material("M_Navy", (0.018, 0.045, 0.13), 0.0, 0.42)
M_STEEL = material("M_Steel", (0.42, 0.43, 0.46), 1.0, 0.3)
M_DARK = material("M_Dark", (0.012, 0.012, 0.014), 0.5, 0.5)
M_STAPLE = material("M_Staple", (0.72, 0.74, 0.77), 1.0, 0.26)
M_BRASS = material("M_Brass", (0.75, 0.55, 0.2), 1.0, 0.32)


# ---------------------------------------------------------------- geometria
def rounded(pts, r, n=4):
    """Redondea las esquinas de un contorno cerrado con arcos de radio r (cm)."""
    out = []
    k = len(pts)
    for i in range(k):
        a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % k])
        va, vc = (a - b), (c - b)
        la, lc = va.length, vc.length
        rr = min(r, la * 0.45, lc * 0.45)
        if rr <= 1e-6:
            out.append(tuple(b))
            continue
        p0, p1 = b + va.normalized() * rr, b + vc.normalized() * rr
        for t in range(n + 1):
            u = t / n
            q = (1 - u) ** 2 * p0 + 2 * u * (1 - u) * b + u * u * p1
            out.append((q.x, q.y))
    return out


def prism(pts, half, y0=0.0, round_r=0.35, rr_n=4):
    """Contorno lateral (fx, z) extruido a lo ancho (+-half cm) como bmesh."""
    bm = bmesh.new()
    pts = rounded(pts, round_r, rr_n) if round_r else pts
    vs = [bm.verts.new(P(x, z, y0 - half)) for x, z in pts]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(2 * half * CM, 0, 0),
                        verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def box(bm, c, size):
    """Caja alineada a ejes: c=(fx,z,s) en cm, size=(largo, alto, ancho) en cm."""
    fx, z, s = c
    lx, lz, ly = (v / 2 for v in size)
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = P(fx + v.co.y * 2 * lx, z + v.co.z * 2 * lz, s + v.co.x * 2 * ly)
    return r["verts"]


def cylinder_x(bm, c, radius, length, seg=20):
    """Cilindro con eje a lo ancho (X mundo): remaches, perno, resorte."""
    fx, z, s = c
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=radius * CM,
                              radius2=radius * CM, depth=length * CM)
    rot = __import__("mathutils").Matrix.Rotation(math.pi / 2, 4, "Y")
    bmesh.ops.rotate(bm, verts=r["verts"], cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, vec=P(fx, z, s), verts=r["verts"])
    return r["verts"]


def bevel(bm, off=0.05, seg=2):
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=off * CM, segments=seg, affect="EDGES")


def build(name, bms, mats, origin=(0, 0, 0)):
    """Une varios (bmesh, indice de material) en un objeto con origen en 'origin' (mundo)."""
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
        p.use_smooth = True
    col.objects.link(obj)
    if any(origin):
        mesh.transform(__import__("mathutils").Matrix.Translation(-Vector(origin)))
        obj.location = Vector(origin)
    return obj


# ------------------------------------------------------------ marco y mango
# contorno lateral del mango + plato (cm). El mango se inclina hacia atras.
FRAME = [(-1.4, 0), (3.9, 0), (5.2, 12.2), (18.7, 12.2), (19.8, 12.9), (19.9, 13.7),
         (19.0, 14.4), (0.5, 14.4), (-0.4, 13.7), (0.0, 12.6)]
frame_bm = prism(FRAME, 1.3, round_r=0.5)
bevel(frame_bm, 0.07, 2)

# oval grabado en el costado del mango (ambos lados) y remaches
groove = bmesh.new()
for sgn in (-1, 1):
    box(groove, (2.55, 6.4, sgn * 1.33), (1.0, 7.0, 0.1))
bevel(groove, 0.04, 1)

rivets = bmesh.new()
for sgn in (-1, 1):
    for fx, z in ((4.3, 10.6), (0.9, 1.9), (2.4, 13.3)):
        cylinder_x(rivets, (fx, z, sgn * 1.33), 0.32, 0.14, 16)

# tira azul trasera y del borde inferior del plato (sobresale un poco)
STRAP = [(-1.55, 0), (0.3, 0), (1.55, 12.15), (19.0, 11.9), (20.0, 12.85), (19.2, 13.6),
         (18.7, 13.25), (1.3, 13.2), (0.1, 12.6)]
strap_bm = prism(STRAP, 1.46, round_r=0.3)
bevel(strap_bm, 0.05, 2)
# huecos oscuros de la tira inferior del mango
holes = bmesh.new()
for sgn in (-1, 1):
    for z in (3.0, 6.0):
        cylinder_x(holes, (-0.5 + z * 0.19, z, sgn * 1.47), 0.34, 0.1, 14)

# plato de grapar (yunque) sobre la base
anvil = bmesh.new()
box(anvil, (15.7, 14.6, 0), (5.6, 0.35, 1.9))
bevel(anvil, 0.05, 1)
slots = bmesh.new()
for fx in (14.4, 16.2):
    box(slots, (fx, 14.8, 0), (0.9, 0.16, 0.5))

# resorte entre la base y el brazo (aros)
spring = bmesh.new()
for i in range(7):
    z = 14.6 + i * 0.2
    r = bmesh.ops.create_cone(spring, cap_ends=True, segments=14, radius1=0.7 * CM, radius2=0.7 * CM,
                              depth=0.09 * CM)
    bmesh.ops.translate(spring, vec=P(3.8, z, 0), verts=r["verts"])

# perno del pivote del brazo
PIVOT = (0.9, 16.6)
pin = bmesh.new()
cylinder_x(pin, (*PIVOT, 0), 0.5, 3.1, 22)
for sgn in (-1, 1):
    cylinder_x(pin, (*PIVOT, sgn * 1.62), 0.62, 0.16, 22)

body = build("Body", [(frame_bm, 0), (groove, 2), (rivets, 3), (strap_bm, 1), (holes, 4),
                      (anvil, 3), (slots, 4), (spring, 3), (pin, 3)],
             [M_CHROME, M_NAVY, M_STEEL, M_STEEL, M_DARK])

# ------------------------------------------------------------ brazo superior
ARM = [(-1.3, 16.5), (-0.8, 18.8), (1.0, 19.7), (9.9, 18.6), (9.9, 16.7), (3.0, 16.1),
       (1.9, 15.35), (-0.6, 15.5)]
arm_bm = prism(ARM, 1.3, round_r=0.5)
bevel(arm_bm, 0.07, 2)
# tapa azul del frente
CAP = [(9.4, 16.9), (9.6, 19.0), (11.4, 20.3), (15.6, 20.2), (17.6, 18.9), (17.7, 16.5), (10.0, 16.4)]
cap_bm = prism(CAP, 1.34, round_r=0.6)
bevel(cap_bm, 0.07, 2)
# riel del cargador (acero) bajo el brazo, con ranura lateral
rail_bm = bmesh.new()
box(rail_bm, (10.6, 15.7, 0), (14.4, 1.9, 2.2))
bevel(rail_bm, 0.06, 1)
rail_slot = bmesh.new()
for sgn in (-1, 1):
    box(rail_slot, (10.8, 15.7, sgn * 1.12), (9.0, 0.35, 0.08))
arm = build("Arm", [(arm_bm, 0), (cap_bm, 1), (rail_bm, 2), (rail_slot, 3)],
            [M_CHROME, M_NAVY, M_STEEL, M_DARK], origin=P(*PIVOT, 0))
arm.name = "Arm"

# ------------------------------------------------------------ tira de grapas
# 15 cm de grapas con costillas finas. Origen en su centro; sale por la boca.
SX0, SX1 = 8.0, 21.8
staples_bm = bmesh.new()
box(staples_bm, ((SX0 + SX1) / 2, 15.7, 0), (SX1 - SX0, 1.15, 1.05))
ribs = bmesh.new()
n_ribs = int((SX1 - SX0) / 0.16)
for i in range(n_ribs):
    fx = SX0 + 0.1 + i * 0.16
    box(ribs, (fx, 16.28, 0), (0.05, 0.05, 1.07))
    for sgn in (-1, 1):
        box(ribs, (fx, 15.7, sgn * 0.54), (0.05, 1.15, 0.05))
staples = build("Staples", [(staples_bm, 0), (ribs, 1)], [M_STAPLE, M_STEEL],
                origin=P((SX0 + SX1) / 2, 15.7, 0))

# ------------------------------------------------------------------ enlaces
root = bpy.data.objects.new("OWStapler", None)
col.objects.link(root)
for o in (body, arm, staples):
    o.parent = root
muzzle = bpy.data.objects.new("Muzzle", None)
muzzle.location = P(SX1 + 0.1, 15.7, 0)
eject = bpy.data.objects.new("EjectPort", None)
eject.location = P(14.0, 19.2, 0.4)
for e in (muzzle, eject):
    e.empty_display_size = 0.01
    col.objects.link(e)
    e.parent = root

rest = {o.name: (o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in (arm, staples)}
rad = math.radians


# ---------------------------------------------------------------- animacion
def pose(obj, name_rest, drot=0.0, dz=0.0, dy=0.0, scale=1.0):
    loc, rot, _ = rest[obj.name]
    obj.location = loc + Vector((0, dy * CM, dz * CM))
    obj.rotation_euler = (rot[0] + rad(drot), rot[1], rot[2])
    obj.scale = (scale, scale, scale)


def key_track(obj, clip, keys):
    """keys: {cuadro: dict(drot, dz, dy, scale)}"""
    ad = obj.animation_data_create()
    act = bpy.data.actions.new(f"{clip}_{obj.name}")
    ad.action = act
    obj.rotation_mode = "XYZ"
    for f, kw in sorted(keys.items()):
        pose(obj, obj.name, **kw)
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


def D(drot=0.0, dz=0.0, dy=0.0, scale=1.0):
    return dict(drot=drot, dz=dz, dy=dy, scale=scale)


# negativo = frente baja (se presiona), positivo = el brazo se abre
FIRE_ARM = {0: D(), 1: D(-1.0), 2: D(-9.5), 4: D(-9.5), 7: D(1.6), 9: D(-0.4), 11: D()}
FIRE_STP = {0: D(), 2: D(dy=-0.45), 4: D(dy=-0.45), 7: D(dy=0.12), 9: D(), 11: D()}
key_track(arm, "Fire", FIRE_ARM)
key_track(staples, "Fire", FIRE_STP)
# ultima grapa: el brazo queda un poco hundido y la tira se vacia
key_track(arm, "FireLast", {0: D(), 1: D(-1.0), 2: D(-9.5), 4: D(-9.5), 7: D(-2.5), 11: D(-2.5)})
key_track(staples, "FireLast", {0: D(), 2: D(dy=-0.45), 4: D(dy=-0.45), 6: D(), 8: D(dy=-1.2, scale=0.01),
                                11: D(dy=-1.2, scale=0.01)})

LIFT = 9.0                                  # cm que sube la tira al sacarla
OPEN = 38.0                                 # grados que abre el brazo
key_track(arm, "Reload", {0: D(), 6: D(8), 16: D(OPEN), 54: D(OPEN), 60: D(-4), 63: D(1.2), 66: D(-0.5), 70: D()})
key_track(staples, "Reload", {
    0: D(), 14: D(), 22: D(dz=LIFT, dy=0.5, drot=-6), 26: D(dz=LIFT + 3, dy=2.5, drot=-15, scale=0.01),
    27: D(dz=LIFT + 4, dy=0.0, scale=0.01), 30: D(dz=LIFT, dy=0.0, scale=1.0), 44: D(dz=0.4, dy=0), 48: D(), 70: D()})
key_track(arm, "ReloadEmpty", {0: D(), 8: D(OPEN), 62: D(OPEN), 68: D(-4.2), 71: D(1.3), 74: D(-0.5), 78: D()})
key_track(staples, "ReloadEmpty", {
    0: D(dz=LIFT, dy=0.0, scale=0.01), 20: D(dz=LIFT, dy=0.0, scale=0.01), 22: D(dz=LIFT, dy=0.0, scale=1.0),
    48: D(dz=0.4), 54: D(), 78: D()})
key_track(arm, "Equip", {0: D(), 10: D(14), 15: D(14), 19: D(-3), 22: D(0.8), 26: D()})
key_track(staples, "Equip", {0: D(), 26: D()})


def to_rest():
    for o in (arm, staples):
        o.location, o.rotation_euler, o.scale = rest[o.name][0], rest[o.name][1], rest[o.name][2]


# ------------------------------------------------------------------ exportar
scene.frame_set(-10)
to_rest()
bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT")
for o in col.objects:
    o.select_set(True)
path = f"{EXP}/OWStapler.glb"
for o in (arm, staples):
    for tr in o.animation_data.nla_tracks:
        tr.mute = False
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
            v = rest[name][0]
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
for o in (arm, staples):
    for tr in o.animation_data.nla_tracks:
        tr.mute = True
scene.frame_set(0)
to_rest()
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWStapler.blend")
tris = sum(len(p.vertices) - 2 for o in col.objects if o.type == "MESH" for p in o.data.polygons)
result = {"clips": clips, "nodes": nodes, "kb": os.path.getsize(path) // 1024, "tris": tris}
