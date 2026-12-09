"""Impresora laser OW-IMPRESORA (Office Warfare): modelo, animaciones y GLB.

Arma de oficina: una impresora que escupe hojas por la ranura del frente.
Se ejecuta dentro de Blender. Medidas en cm, vista lateral (adelante, arriba); la boca (ranura de
salida) mira a +Y en Blender (= -Z en three.js). Origen en la mano (empunadura).
Piezas animadas (origen en su pivote): Lid (tapa con el panel), Toner, Sheet (hoja que sale), Trigger.
Clips: Fire, FireLast (la hoja se atora), Reload (cambia el toner), ReloadEmpty (saca la hoja atorada
y cambia el toner), Equip.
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

bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
col = bpy.data.collections.new("OW_Impresora")
scene.collection.children.link(col)

HAND = (12.5, -6.0)      # (adelante, arriba) en cm: donde asienta la mano
HW = 7.0                 # medio ancho del cuerpo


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


M_BODY = material("M_Cuerpo", (0.86, 0.85, 0.80), 0.0, 0.45)
M_LID = material("M_Tapa", (0.52, 0.54, 0.57), 0.0, 0.4)
M_DARK = material("M_Negro", (0.045, 0.045, 0.05), 0.0, 0.55)
M_GRIP = material("M_Empunadura", (0.07, 0.07, 0.08), 0.0, 0.7)
M_PAPER = material("M_Papel", (0.97, 0.97, 0.94), 0.0, 0.85)
M_INK = material("M_Tinta", (0.06, 0.06, 0.07), 0.0, 0.9)
M_LCD = material("M_Pantalla", (0.35, 0.95, 0.5), 0.0, 0.3, 1.2)
M_RED = material("M_LedRojo", (1.0, 0.05, 0.03), 0.0, 0.3, 4.0)
M_GREEN = material("M_LedVerde", (0.1, 1.0, 0.25), 0.0, 0.3, 3.0)
M_BTN = material("M_Boton", (0.92, 0.92, 0.9), 0.0, 0.4)
M_CYAN = material("M_Cian", (0.0, 0.62, 0.9), 0.0, 0.4)
M_MAG = material("M_Magenta", (0.9, 0.05, 0.5), 0.0, 0.4)
M_YEL = material("M_Amarillo", (0.98, 0.85, 0.05), 0.0, 0.4)


# ---------------------------------------------------------------- geometria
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


def prism(pts, half, round_r=0.4):
    """Contorno lateral (adelante, arriba) extruido a lo ancho (+-half cm)."""
    bm = bmesh.new()
    vs = [bm.verts.new(P(x, z, -half)) for x, z in (rounded(pts, round_r) if round_r else pts)]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(2 * half * CM, 0, 0),
                        verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def box(bm, c, size):
    fx, z, s = c
    lx, lz, ly = (v / 2 for v in size)
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = P(fx + v.co.y * 2 * lx, z + v.co.z * 2 * lz, s + v.co.x * 2 * ly)
    return r["verts"]


def cylinder_z(bm, c, radius, height, seg=14):
    """Cilindro vertical (LEDs y botones redondos)."""
    fx, z, s = c
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=radius * CM, radius2=radius * CM,
                              depth=height * CM)
    bmesh.ops.translate(bm, vec=P(fx, z, s), verts=r["verts"])
    return r["verts"]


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


# ------------------------------------------------------------ cuerpo inferior
Z_BODY, Z_TONER, Z_LID = 8.5, 11.6, 15.4        # techo del cuerpo, del toner y de la tapa
body_bm = prism([(0, 0), (32, 0), (32, Z_BODY), (0, Z_BODY)], HW, 0.9)
bevel(body_bm, 0.06, 2)
# ranura de salida en el frente (la boca) y bandeja de salida
slot = bmesh.new()
box(slot, (32.0, 5.3, 0), (0.5, 0.8, 11.4))
tray_out = prism([(31.0, 3.6), (40.5, 2.4), (40.5, 3.0), (31.0, 4.3)], 5.9, 0.2)
# bandeja de entrada trasera con la pila de hojas (el "cargador")
ramp = prism([(2.4, 9.0), (-9.2, 19.4), (-8.4, 20.1), (2.4, 10.0)], 5.5, 0.15)
ax, az = -9.2 - 2.4, 19.4 - 9.0
ln = math.hypot(ax, az)
tx, tz = ax / ln, az / ln                          # direccion de la rampa
nx, nz = -tz, tx                                    # normal hacia arriba
if nz < 0:
    nx, nz = -nx, -nz


def ramp_pt(u, h):
    return (2.4 + tx * ln * u + nx * h, 10.0 + tz * ln * u + nz * h)


stack_dark = prism([ramp_pt(0.04, 0.0), ramp_pt(0.94, 0.0), ramp_pt(0.94, 2.6), ramp_pt(0.04, 2.6)], 4.85, 0.0)
stack = bmesh.new()
for k in range(6):
    h0 = 0.05 + k * 0.42
    s_bm = prism([ramp_pt(0.04, h0), ramp_pt(0.94, h0), ramp_pt(0.94, h0 + 0.36), ramp_pt(0.04, h0 + 0.36)],
                 4.95, 0.0)
    me = bpy.data.meshes.new("s")
    s_bm.to_mesh(me)
    s_bm.free()
    stack.from_mesh(me)
    bpy.data.meshes.remove(me)
# empunadura bajo el cuerpo (inclinada hacia atras) y guardamonte
grip_bm = prism([(10.2, 0.3), (17.2, 0.3), (15.2, -12.2), (8.8, -12.2)], 2.7, 0.7)
bevel(grip_bm, 0.06, 1)
guard = prism([(17.2, 0.3), (23.0, 0.3), (23.0, -1.0), (21.5, -4.9), (19.8, -6.0), (18.3, -6.0),
               (17.9, -4.0)], 2.2, 0.35)
bevel(guard, 0.05, 1)
# luces de estado en los costados del cuerpo (la roja = "papel atorado")
led_red, led_green, ports = bmesh.new(), bmesh.new(), bmesh.new()
for sgn in (-1, 1):
    r = bmesh.ops.create_cone(led_red, cap_ends=True, segments=14, radius1=0.4 * CM, radius2=0.4 * CM, depth=0.3 * CM)
    bmesh.ops.rotate(led_red, verts=r["verts"], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 4, "Y"))
    bmesh.ops.translate(led_red, vec=P(29.0, 6.0, sgn * HW), verts=r["verts"])
    g = bmesh.ops.create_cone(led_green, cap_ends=True, segments=14, radius1=0.4 * CM, radius2=0.4 * CM, depth=0.3 * CM)
    bmesh.ops.rotate(led_green, verts=g["verts"], cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 4, "Y"))
    bmesh.ops.translate(led_green, vec=P(27.4, 6.0, sgn * HW), verts=g["verts"])
box(ports, (1.0, 4.5, 3.0), (0.4, 1.0, 1.8))          # puerto USB trasero
box(ports, (1.0, 4.5, -2.0), (0.4, 1.4, 2.4))

body = build("Body", [(body_bm, 0), (slot, 2), (tray_out, 0), (ramp, 1), (stack_dark, 2), (stack, 3),
                      (grip_bm, 4), (guard, 4), (led_red, 5), (led_green, 6), (ports, 2)],
             [M_BODY, M_LID, M_DARK, M_PAPER, M_GRIP, M_RED, M_GREEN])

# ------------------------------------------------------------------- toner
TON_C = (16.0, (Z_BODY + Z_TONER) / 2, 0.0)
ton_bm = bmesh.new()
box(ton_bm, (16.0, TON_C[1], 0), (19.0, Z_TONER - Z_BODY, 2 * (HW - 0.6)))
bevel(ton_bm, 0.05, 1)
stripes = [bmesh.new() for _ in range(3)]
for k, sb in enumerate(stripes):
    for sgn in (-1, 1):
        box(sb, (10.5 + k * 2.4, TON_C[1], sgn * (HW - 0.55)), (1.6, 1.8, 0.14))
toner = build("Toner", [(ton_bm, 2), (stripes[0], 7), (stripes[1], 8), (stripes[2], 9)],
              [M_BODY, M_LID, M_DARK, M_BODY, M_BODY, M_BODY, M_BODY, M_CYAN, M_MAG, M_YEL],
              origin=P(*TON_C))

# --------------------------------------------------------------------- tapa
PIV = (3.0, Z_TONER)
lid_bm = prism([(2.6, Z_TONER), (31.4, Z_TONER), (31.4, 13.2), (28.4, Z_LID), (9.0, Z_LID), (2.6, 13.6)],
               HW - 0.1, 0.9)
bevel(lid_bm, 0.06, 2)
panel = bmesh.new()
box(panel, (23.2, Z_LID, 0), (7.4, 0.3, 8.4))                # marco negro del panel
lcd = bmesh.new()
box(lcd, (24.0, Z_LID + 0.18, 0), (4.8, 0.12, 5.6))
btn = bmesh.new()
for i in range(4):
    box(btn, (20.4, Z_LID + 0.2, -2.7 + i * 1.8), (1.3, 0.22, 1.3))
vents = bmesh.new()
for k in range(5):
    for sgn in (-1, 1):
        box(vents, (11.0 + k * 3.2, 13.5, sgn * (HW - 0.1)), (1.6, 0.35, 0.16))
lid = build("Lid", [(lid_bm, 1), (panel, 2), (lcd, 4), (btn, 3), (vents, 2)],
            [M_BODY, M_LID, M_DARK, M_BTN, M_LCD], origin=P(*PIV, 0))

# ------------------------------------------------------------------- hoja
# hoja que asoma por la ranura (reposo: unos 5 cm afuera). Origen en la ranura.
SH_W, SH_X0, SH_X1, SH_Z = 11.0, 26.0, 37.0, 5.3
sheet_bm = bmesh.new()
box(sheet_bm, ((SH_X0 + SH_X1) / 2, SH_Z, 0), (SH_X1 - SH_X0, 0.05, SH_W))
lines = bmesh.new()
for i in range(3):
    box(lines, (33.0 + i * 1.4 - 1.0, SH_Z + 0.04, 0), (0.35, 0.03, 8.0 - i * 1.6))
sheet = build("Sheet", [(sheet_bm, 0), (lines, 1)], [M_PAPER, M_INK], origin=P(32.0, SH_Z, 0), smooth=False)

# ---------------------------------------------------------------- gatillo
trig_bm = prism([(18.0, -1.2), (19.4, -1.2), (20.5, -4.0), (19.8, -5.2), (18.9, -4.8), (18.5, -3.2)], 0.7, 0.3)
bevel(trig_bm, 0.04, 1)
trigger = build("Trigger", [(trig_bm, 0)], [M_DARK], origin=P(18.7, -1.4, 0))

# ------------------------------------------------------------------ enlaces
root = bpy.data.objects.new("OWImpresora", None)
col.objects.link(root)
animated = [lid, toner, sheet, trigger]
for o in (body, *animated):
    o.parent = root
muzzle = bpy.data.objects.new("Muzzle", None)
muzzle.location = P(33.0, SH_Z, 0)
eject = bpy.data.objects.new("EjectPort", None)
eject.location = P(14.0, Z_LID + 0.5, 0.0)
for e in (muzzle, eject):
    e.empty_display_size = 0.01
    col.objects.link(e)
    e.parent = root

rest = {o.name: o.location.copy() for o in animated}
rad = math.radians


# ---------------------------------------------------------------- animacion
def key_track(obj, clip, keys):
    """keys: {cuadro: dict(rx, dx, dy, dz, scale)}; rx en grados, desplazamientos en cm."""
    ad = obj.animation_data_create()
    act = bpy.data.actions.new(f"{clip}_{obj.name}")
    ad.action = act
    obj.rotation_mode = "XYZ"
    for f, k in sorted(keys.items()):
        obj.location = rest[obj.name] + Vector((k.get("dx", 0) * CM, k.get("dy", 0) * CM, k.get("dz", 0) * CM))
        obj.rotation_euler = (rad(k.get("rx", 0)), 0, 0)
        s = k.get("scale", 1.0)
        obj.scale = (s, s, s)
        obj.keyframe_insert("location", frame=f)
        obj.keyframe_insert("rotation_euler", frame=f)
        obj.keyframe_insert("scale", frame=f)
    slot_ = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, act)
    strip.action_slot = slot_
    strip.extrapolation = "NOTHING"
    ad.action = None
    track.mute = True


def shift(keys, off):
    return {f + off: v for f, v in keys.items()}


def clip(name, length, lid_k=None, toner_k=None, sheet_k=None, trig_k=None):
    rest_k = {0: {}, length: {}}
    key_track(lid, name, lid_k or rest_k)
    key_track(toner, name, toner_k or rest_k)
    key_track(sheet, name, sheet_k or rest_k)
    key_track(trigger, name, trig_k or rest_k)


TRIG = {0: {}, 1: {"rx": -22}, 6: {"rx": -22}, 11: {}, 12: {}}
SHEET_FIRE = {0: {}, 1: {"dy": -2.0}, 3: {"dy": 9.0}, 6: {"dy": 16.0, "scale": 0.01},
              8: {"dy": -4.0, "scale": 0.01}, 9: {"dy": -4.0}, 12: {}}
LID_FIRE = {0: {}, 2: {"rx": -1.2}, 5: {"rx": 0.6}, 8: {}, 12: {}}
clip("Fire", 12, LID_FIRE, None, SHEET_FIRE, TRIG)
# ultimo disparo: la hoja se atora a medio salir (papel atorado)
JAM = {"dy": 2.5, "rx": 8}
clip("FireLast", 12, LID_FIRE, None,
     {0: {}, 1: {"dy": -2.0}, 3: {"dy": 9.0}, 5: {"dy": 4.0, "rx": 6}, 7: JAM, 12: JAM}, TRIG)

# cambio de toner: la tapa se abre, el toner sale, entra uno nuevo y la tapa se cierra de golpe
LID_RELOAD = {0: {}, 10: {"rx": 60}, 14: {"rx": 66}, 56: {"rx": 66}, 62: {"rx": -2}, 65: {"rx": 3},
              68: {"rx": -1}, 72: {}, 80: {}}
TONER_RELOAD = {0: {}, 14: {}, 26: {"dz": 12}, 32: {"dz": 14, "dy": -8, "scale": 0.01},
                33: {"dz": 14, "scale": 0.01}, 36: {"dz": 14}, 48: {"dz": 0.6}, 52: {}, 80: {}}
clip("Reload", 80, LID_RELOAD, TONER_RELOAD, None, None)
# recarga vacia: primero sacan la hoja atorada, luego cambian el toner
PULL = {0: JAM, 6: JAM, 12: {"dy": 14.0, "rx": 14}, 16: {"dy": 22.0, "rx": 20, "scale": 0.01},
        20: {"dy": -4.0, "scale": 0.01}, 21: {"dy": -4.0}, 30: {}, 92: {}}
clip("ReloadEmpty", 92, shift(LID_RELOAD, 12) | {0: {}}, shift(TONER_RELOAD, 12) | {0: {}}, PULL, None)
# sacar el arma: la tapa da un brinquito y la hoja se asoma
clip("Equip", 30, {0: {}, 8: {"rx": 22}, 13: {"rx": 22}, 17: {"rx": -3}, 20: {"rx": 1}, 24: {}, 30: {}}, None,
     {0: {"dy": -4.0}, 10: {"dy": 3.0}, 20: {}, 30: {}}, {0: {}, 12: {"rx": -12}, 18: {}, 30: {}})


def to_rest():
    for o in animated:
        o.location, o.rotation_euler, o.scale = rest[o.name], (0, 0, 0), (1, 1, 1)


# ------------------------------------------------------------------ exportar
scene.frame_set(-10)
to_rest()
bpy.context.view_layer.update()
path = f"{EXP}/OWImpresora.glb"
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
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWImpresora.blend")
tris = sum(len(p.vertices) - 2 for o in col.objects if o.type == "MESH" for p in o.data.polygons)
result = {"clips": clips, "nodes": nodes, "kb": os.path.getsize(path) // 1024, "tris": tris}
