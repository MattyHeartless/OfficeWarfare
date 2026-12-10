"""Teclado arma melee de Office Warfare.

    Blender -b --factory-startup -P scripts/teclado_build.py

Genera OWTeclado.glb (clips Golpe_A, Golpe_B e Impacto), OWTeclado.blend y fotos.
Ejes en Blender: largo del teclado = +Z, teclas hacia -Y, origen = mano derecha.
"""
import json
import math
import os
import random
import struct

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB = f"{OUT}/OWTeclado.glb"
FPS = 60
U = 0.0232                       # una tecla
Z0 = -0.125                      # extremo del mango
rng = random.Random(104)
rad = math.radians

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
col = scene.collection


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def material(name, hexa, rough=0.55, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*srgb(hexa), 1)
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*srgb(hexa), 1)
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*srgb(hexa), 1)
    m.use_backface_culling = True
    return m


CARCASA = material("carcasa", "cfc4a4")
FONDO = material("fondo", "7d745f", 0.7)
TECLA = material("tecla", "f0e9d4", 0.45)
MOD = material("tecla_mod", "b6ab8f", 0.45)
ESC = material("tecla_esc", "c8372d", 0.4)
LETRA = material("letra", "262420", 0.6)
CABLE = material("cable", "2c2b29", 0.5)
METAL = material("metal", "b9bcc2", 0.25)
LED = material("led", "58e06a", 0.4, 1.5)


def objeto(name, me, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, me)
    col.objects.link(o)
    o.parent, o.location = parent, loc
    return o


def empty(name, parent=None, loc=(0, 0, 0)):
    o = objeto(name, None, parent, loc)
    o.empty_display_size = 0.02
    return o


def caja(bm, cx, cy, cz, sx, sy, sz, mat, top=1.0):
    """Caja; la cara -Y (la de arriba de la tecla) se encoge con 'top'."""
    vs = []
    for dy, k in ((sy / 2, 1.0), (-sy / 2, top)):
        for dx, dz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            vs.append(bm.verts.new((cx + dx * sx / 2 * k, cy + dy, cz + dz * sz / 2 * k)))
    for idx in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        f = bm.faces.new([vs[i] for i in idx])
        f.material_index = mat
    return vs


def malla(name, bm, mats, bisel=0.0):
    if bisel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bisel, segments=2, profile=0.7, affect="EDGES")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    return me


def texto_malla(body, size):
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.size, cu.align_x, cu.align_y = body, size, "CENTER", "CENTER"
    cu.resolution_u = 2
    cu.offset = size * 0.018                    # un poco mas gruesa
    tmp = bpy.data.objects.new("t", cu)
    col.objects.link(tmp)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    return me


# ------------------------------------------------------------------ teclado
teclado = empty("Teclado")

# distribucion: filas de (letrero, ancho) ; None = hueco
M = "mod"
F = [("Esc", 1, "esc"), (None, .5), ("F1", 1), ("F2", 1), ("F3", 1), ("F4", 1), (None, .5),
     ("F5", 1, M), ("F6", 1, M), ("F7", 1, M), ("F8", 1, M), (None, .5),
     ("F9", 1), ("F10", 1), ("F11", 1), ("F12", 1)]
f1 = [("`", 1, M), *[(c, 1) for c in "1234567890-="], ("←", 2, M)]
f2 = [("Tab", 1.5, M), *[(c, 1) for c in "QWERTYUIOP[]"], ("\\", 1.5, M)]
f3 = [("Mayús", 1.75, M), *[(c, 1) for c in "ASDFGHJKLÑ'"], ("Enter", 2.25, M)]
f4 = [("Shift", 2.25, M), *[(c, 1) for c in "ZXCVBNM,.-"], ("Shift", 2.75, M)]
f5 = [("Ctrl", 1.25, M), ("Win", 1.25, M), ("Alt", 1.25, M), ("", 6.25), ("AltGr", 1.25, M),
      ("Fn", 1.25, M), ("≡", 1.25, M), ("Ctrl", 1.25, M)]
nav = [["Impr", "Bloq", "Pausa"], ["Ins", "Inic", "RePg"], ["Supr", "Fin", "AvPg"],
       [], [None, "↑", None], ["←", "↓", "→"]]
num = [[], ["Num", "/", "*", "-"], ["7", "8", "9"], ["4", "5", "6"], ["1", "2", "3"], []]
ALTO_FILA = [0.0, 1.35, 2.35, 3.35, 4.35, 5.35]

teclas_def = []                  # (letrero, u, fila, ancho, alto, material)
for i, fila in enumerate((F, f1, f2, f3, f4, f5)):
    x = 0.0
    for item in fila:
        s, w = item[0], item[1]
        if s is not None:
            teclas_def.append((s, x + w / 2, ALTO_FILA[i], w, 1, item[2] if len(item) > 2 else None))
        x += w
    for k, s in enumerate(nav[i]):
        if s:
            teclas_def.append((s, 15.25 + k + 0.5, ALTO_FILA[i], 1, 1, M))
    for k, s in enumerate(num[i]):
        teclas_def.append((s, 18.5 + k + 0.5, ALTO_FILA[i], 1, 1, None))
teclas_def += [("+", 22.0, ALTO_FILA[2] + 0.5, 1, 2, M), ("↵", 22.0, ALTO_FILA[4] + 0.5, 1, 2, M),
               ("0", 19.5, ALTO_FILA[5], 2, 1, None), (".", 21.0, ALTO_FILA[5], 1, 1, None)]

ANCHO_U, FILAS = 22.5, 6.35
LARGO = (ANCHO_U + 0.7) * U
ANCHO = (FILAS + 0.8) * U


def a_modelo(u, fila):
    """u (a lo largo) y fila (0 arriba) a coordenadas del modelo."""
    return (fila + 0.5 - FILAS / 2) * U, Z0 + (u + 0.35) * U


zc = Z0 + LARGO / 2
bm = bmesh.new()
caja(bm, 0, 0.004, zc, ANCHO, 0.022, LARGO, 0)
base = objeto("Base", malla("Base", bm, [CARCASA], 0.006), teclado)
bm = bmesh.new()
caja(bm, 0, -0.0075, zc, FILAS * U + 0.004, 0.002, ANCHO_U * U + 0.004, 0)
objeto("Pozo", malla("Pozo", bm, [FONDO]), teclado)
bm = bmesh.new()
for k in (-1, 1):                # patitas traseras
    caja(bm, k * ANCHO * 0.32, 0.0185, Z0 + LARGO - 0.03, 0.022, 0.008, 0.016, 0)
objeto("Patas", malla("Patas", bm, [FONDO], 0.002), teclado)
for k in range(3):
    bm = bmesh.new()
    caja(bm, -ANCHO / 2 + 0.016, -0.0075, Z0 + (19.3 + k * 1.2) * U, 0.006, 0.002, 0.012, 0)
    objeto(f"Led{k}", malla(f"Led{k}", bm, [LED]), teclado)

teclas = []
for n, (s, u, fila, w, h, clase) in enumerate(teclas_def):
    bm = bmesh.new()
    caja(bm, 0, 0, 0, h * U - 0.0028, 0.0095, w * U - 0.0028, 0, top=0.84)
    me = malla(f"Tecla{n:03d}", bm, [{"mod": MOD, "esc": ESC, None: TECLA}[clase], LETRA], 0.0012)
    if s:
        size = 0.0125 if len(s) == 1 else min(0.0085, (w * U) / (len(s) * 0.62) * 0.95)
        t = texto_malla(s, size)
        if len(t.polygons):
            # texto: x -> largo (+Z), y -> hacia la fila de arriba (-X), normal -> -Y
            t.transform(Matrix(((0, -1, 0, 0), (0, 0, -1, -0.0051), (1, 0, 0, 0), (0, 0, 0, 1))))
            bm = bmesh.new()
            bm.from_mesh(me)
            antes = len(bm.faces)
            bm.from_mesh(t)
            bm.faces.ensure_lookup_table()
            for fc in bm.faces[antes:]:
                fc.material_index = 1
                fc.normal_update()
                if fc.normal.y > 0:
                    fc.normal_flip()
            bm.to_mesh(me)
            bm.free()
        bpy.data.meshes.remove(t)
    x, z = a_modelo(u, fila)
    teclas.append(objeto(f"Tecla{n:03d}", me, teclado, (x, -0.0125, z)))


def tubo(name, pts, r, mat, parent, n=8):
    pts = [Vector(p) for p in pts]
    bm = bmesh.new()
    anillos = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = t.orthogonal().normalized()
        b = t.cross(a)
        anillos.append([bm.verts.new(p + (a * math.cos(k / n * math.tau) + b * math.sin(k / n * math.tau)) * r) for k in range(n)])
    for i in range(len(anillos) - 1):
        # alinea el anillo siguiente para que el tubo no se retuerza
        s = min(range(n), key=lambda d: (anillos[i + 1][d].co - anillos[i][0].co).length)
        for k in range(n):
            bm.faces.new((anillos[i][k], anillos[i][(k + 1) % n],
                          anillos[i + 1][(k + 1 + s) % n], anillos[i + 1][(k + s) % n]))
        anillos[i + 1] = anillos[i + 1][s:] + anillos[i + 1][:s]
    return objeto(name, malla(name, bm, [mat]), parent)


def curva(p, pasos=6):
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for s in range(pasos):
            t = s / pasos
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-1]]


# cable colgando del extremo del mango, con su conector
cable = [Vector(p) for p in ((0.04, 0.004, Z0 + 0.003), (0.045, 0.006, Z0 - 0.045), (0.075, 0.012, Z0 - 0.095),
                             (0.062, 0.02, Z0 - 0.16), (0.035, 0.016, Z0 - 0.20))]
tubo("Cable", curva(cable), 0.0042, CABLE, teclado)
bm = bmesh.new()
caja(bm, 0.035, 0.016, Z0 - 0.213, 0.018, 0.011, 0.03, 0)
objeto("Conector", malla("Conector", bm, [CABLE], 0.002), teclado)
bm = bmesh.new()
caja(bm, 0.035, 0.016, Z0 - 0.236, 0.012, 0.005, 0.016, 0)
objeto("Usb", malla("Usb", bm, [METAL]), teclado)

# --------------------------------------------------- teclas que salen volando
CENTRO = Vector((0, -0.02, zc + 0.05))        # punto del golpe
impacto = empty("Impacto", loc=CENTRO)
sueltas = [o for o in teclas if o.location.z > 0.02]
volando = []
for n, o in enumerate(rng.sample(sueltas, 34)):
    v = objeto(f"Vuela{n:02d}", o.data, impacto, o.location - CENTRO)
    volando.append(v)
# resortes y chispas de plastico
bm = bmesh.new()
vueltas = [Vector((0.006 * math.cos(i / 6 * math.tau), 0.006 * math.sin(i / 6 * math.tau), i * 0.0007)) for i in range(31)]
bm.free()
resorte0 = tubo("Resorte00", vueltas, 0.0011, METAL, impacto, n=5)
resortes = [resorte0] + [objeto(f"Resorte{n:02d}", resorte0.data, impacto) for n in range(1, 9)]
for o in resortes:
    o.location = Vector((rng.uniform(-0.05, 0.05), -0.01, rng.uniform(-0.1, 0.1)))

# -------------------------------------------------------------- animaciones
anim = [teclado, impacto, *volando, *resortes]
rest = {o.name: o.location.copy() for o in col.objects}
Z3, ONE, NIL = (0, 0, 0), (1, 1, 1), (0, 0, 0)


def key_track(o, clip, keys):
    ad = o.animation_data_create()
    act = bpy.data.actions.new(f"{clip}_{o.name}")
    ad.action = act
    o.rotation_mode = "XYZ"
    for f, (loc, rot, scale) in sorted(keys.items()):
        o.location, o.rotation_euler, o.scale = loc, rot, scale
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_euler", frame=f)
        o.keyframe_insert("scale", frame=f)
    slot = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, act)
    strip.action_slot = slot
    strip.extrapolation = "NOTHING"
    ad.action = None


# golpes en primera persona (la camara mira a +Y, derecha = +X)
def pose(x, y, z, rx, ry, rz):
    return ((x, y, z), (rad(rx), rad(ry), rad(rz)), ONE)


REPOSO = pose(0, 0, 0, -22, -8, 6)
GOLPES = {
    # de derecha a izquierda
    "Golpe_A": {0: REPOSO, 7: pose(0.10, -0.06, 0.07, -25, 40, -25), 11: pose(0.14, -0.04, 0.09, -48, 55, -62),
                15: pose(0.02, 0.17, 0.05, -86, 80, 0), 20: pose(-0.20, 0.07, 0.01, -80, 85, 66),
                25: pose(-0.24, 0.0, -0.03, -68, 70, 82), 36: REPOSO},
    # de izquierda a derecha
    "Golpe_B": {0: REPOSO, 7: pose(-0.14, -0.03, 0.07, -30, -50, 35), 11: pose(-0.20, -0.02, 0.09, -52, -65, 68),
                15: pose(-0.06, 0.17, 0.05, -86, -85, 0), 20: pose(0.14, 0.07, 0.01, -80, -88, -62),
                25: pose(0.17, 0.0, -0.03, -66, -75, -80), 36: REPOSO},
}
# recargar (1.8 s): lo acuesta frente a la cara y rebota con cada tanda de teclas
RECARGA = {0: REPOSO, 8: pose(0.01, 0.0, 0.04, -6, -45, 3), 18: pose(0.0, 0.0, 0.09, 0, -86, 0)}
for i, f in enumerate(range(24, 90, 6)):
    RECARGA[f] = pose(0.0, 0.0, 0.082 if i % 2 == 0 else 0.092, 0, -86 + (1.5 if i % 2 == 0 else -1.0), 0)
RECARGA.update({92: pose(0.0, 0.0, 0.10, -4, -88, 0), 100: pose(0.0, 0.0, 0.05, -18, -40, 6), 108: REPOSO})
GOLPES["Recargar"] = RECARGA
for nombre, keys in GOLPES.items():
    key_track(teclado, nombre, keys)
    key_track(impacto, nombre, {0: (CENTRO, Z3, NIL), max(keys): (CENTRO, Z3, NIL)})

FIN = 96
SUELO = -1.2                     # el clip supone el golpe a 1.2 m del piso
key_track(teclado, "Impacto", {0: REPOSO, FIN: REPOSO})
key_track(impacto, "Impacto", {0: (CENTRO, Z3, ONE), FIN: (CENTRO, Z3, ONE)})
for o in volando + resortes:
    pos = rest[o.name].copy()
    vel = Vector((pos.x * 9 + rng.uniform(-1.1, 1.1), rng.uniform(-2.6, -0.6), pos.z * 5 + rng.uniform(0.4, 2.8)))
    giro = Vector([rng.uniform(-22, 22) for _ in range(3)])
    rot, quieto = Vector(), False
    keys = {0: (pos.copy(), Z3, ONE)}
    for f in range(1, FIN + 1):
        if not quieto:
            vel.z -= 9.8 / FPS
            pos += vel / FPS
            rot += giro / FPS
            if CENTRO.z + pos.z < SUELO and vel.z < 0:
                pos.z = SUELO - CENTRO.z
                vel = Vector((vel.x * 0.5, vel.y * 0.5, -vel.z * 0.35))
                giro *= 0.5
                quieto = abs(vel.z) < 0.4
        if f % 3 == 0 or f == FIN:
            keys[f] = (pos.copy(), tuple(rot), ONE)
    key_track(o, "Impacto", keys)


def mute(valor, solo=None):
    for o in anim:
        if o.animation_data:
            for tr in o.animation_data.nla_tracks:
                tr.mute = valor if solo is None else tr.name != solo


def reposo():
    for o in anim:
        o.location = rest[o.name]
        o.rotation_euler, o.scale = Z3, ONE


# ------------------------------------------------------------------ exportar
scene.frame_set(-10)
reposo()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=GLB, export_format="GLB", use_selection=True, export_apply=False,
    export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS",
    export_optimize_animation_size=True, export_optimize_animation_keep_anim_object=True)


def fix_rest_pose():
    """Pose por defecto: teclado derecho (para colgarlo de la mano) y teclas sueltas ocultas."""
    data = open(GLB, "rb").read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        v = rest.get(node.get("name"))
        if v is None:
            continue
        node["translation"] = [v.x, v.z, -v.y]
        node.pop("rotation", None)
        node.pop("scale", None)
        if node["name"] == "Impacto":
            node["scale"] = [0, 0, 0]
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail = data[20 + n:]
    with open(GLB, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail)))
        fh.write(struct.pack("<I4s", len(js), b"JSON") + js + tail)
    return [a["name"] for a in doc["animations"]]


clips = fix_rest_pose()

# ------------------------------------------------------------- fotos y blend
world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.2, 0.22, 0.26, 1)
sol = objeto("sol", bpy.data.lights.new("sol", "SUN"))
sol.data.energy, sol.rotation_euler = 2.6, (rad(50), 0, rad(-25))
cam = objeto("cam", bpy.data.cameras.new("cam"))
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE"
scene.view_settings.view_transform = "Standard"


def foto(nombre, pos, mira, lente, w=1100, h=700, arriba="Y", giro=0.0):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    cam.location = pos
    q = (Vector(mira) - Vector(pos)).to_track_quat("-Z", arriba)
    cam.rotation_euler = (q.to_matrix() @ Matrix.Rotation(giro, 3, "Z")).to_euler()
    cam.data.lens = lente
    scene.render.filepath = f"{OUT}/{nombre}.png"
    bpy.ops.render.render(write_still=True)


mute(True)
reposo()
impacto.scale = NIL
for o in impacto.children_recursive:
    o.hide_render = True
foto("vista_previa", (0.16, -0.86, zc + 0.02), (0, 0, zc - 0.04), 55, giro=rad(90))
for o in impacto.children_recursive:
    o.hide_render = False
mute(False, "Impacto")
scene.frame_set(14)
foto("vista_teclas", (1.15, -1.6, zc + 0.35), (0, -0.1, zc), 50, 900, 900)

mute(True)
scene.frame_set(0)
reposo()
impacto.scale = NIL
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/OWTeclado.blend")
tris = sum(len(p.vertices) - 2 for o in col.objects if o.type == "MESH" for p in o.data.polygons)
print("RESULTADO", clips, os.path.getsize(GLB) // 1024, "KB", tris, "tris", len(teclas), "teclas")
