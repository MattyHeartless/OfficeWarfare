"""Te Sientas: arma de golpe de broma (juguete de caricatura) de Office Warfare.

Mismos ejes que el teclado: largo = +Z, origen = mano derecha. Así usa sus poses de agarre.
Clips: Golpe_A, Golpe_B y Recargar (le cambia las pilas). El cuerpo tiene huesos y la flacidez
se calcula con un resorte según cómo se mueve el arma. Genera art/export/OWTeSientas.glb.
"""
import json
import math
import os
import shutil
import struct

import bmesh
import bpy
from mathutils import Vector

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEG = 32
FPS = 60
rad = math.radians

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes):
    bpy.data.meshes.remove(m)
for m in list(bpy.data.materials):
    bpy.data.materials.remove(m)
for bloque in (bpy.data.actions, bpy.data.armatures, bpy.data.cameras):
    for x in list(bloque):
        bloque.remove(x)
scene = bpy.context.scene
scene.render.fps = FPS


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def material(name, hexa, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*srgb(hexa), 1)
    b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*srgb(hexa), 1)
    m.roughness = rough
    return m


MORADO = material("te_sientas_morado", "9b4fdb", 0.28)
BASE = material("te_sientas_base", "7330b4", 0.32)
CINTA = material("te_sientas_cinta", "d8bd7c", 0.8)
PILA = material("te_sientas_pila", "2f9e5b", 0.4)
METAL = material("te_sientas_metal", "c9ccd2", 0.25)
GASTADA = material("te_sientas_gastada", "c8482f", 0.5)



def curva(z):
    """Ligera curvatura hacia el frente en la parte de arriba."""
    t = max(0.0, (z - 0.12) / 0.45)
    return -0.07 * t * t


def torno(bm, perfil, mat, curvar=True, seg=SEG, centro=(0.0, 0.0)):
    """Gira un perfil [(z, radio)] alrededor del eje Z."""
    anillos = []
    for z, r in perfil:
        x, y = centro[0], centro[1] + (curva(z) if curvar else 0.0)
        if r <= 1e-5:
            anillos.append([bm.verts.new((x, y, z))])
        else:
            anillos.append([bm.verts.new((x + r * math.cos(a), y + r * math.sin(a), z))
                            for a in (2 * math.pi * i / seg for i in range(seg))])
    for a, b in zip(anillos, anillos[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            v = list(dict.fromkeys([a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]))
            if len(v) >= 3:
                f = bm.faces.new(v)
                f.material_index = mat
                f.smooth = True


def objeto(nombre, data, parent=None):
    o = bpy.data.objects.new(nombre, data)
    scene.collection.objects.link(o)
    o.parent = parent
    return o


def malla(nombre, bm, mats, parent=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    return objeto(nombre, me, parent)


arma = objeto("TeSientas", None)

# ---- Cuerpo (una sola malla con huesos)
bm = bmesh.new()
torno(bm, [(-0.118, 0.0), (-0.118, 0.027), (0.062, 0.027)], 1, False)
for k in range(5):
    z = -0.108 + k * 0.032
    torno(bm, [(z, 0.0272), (z + 0.003, 0.0305), (z + 0.023, 0.0305), (z + 0.026, 0.0272)], 2, False)
perfil = [(0.055, 0.027), (0.075, 0.040)]
# Muchos anillos: así se dobla suave.
perfil += [(0.095 + i * 0.0175, 0.046 - 0.004 * math.sin(math.pi * i / 21)) for i in range(21)]
perfil += [(0.462, 0.043), (0.470, 0.052), (0.480, 0.061), (0.492, 0.062), (0.504, 0.062), (0.525, 0.057),
           (0.550, 0.047), (0.568, 0.034), (0.580, 0.018), (0.584, 0.0)]
torno(bm, perfil, 0)
bolas = {}
for lado, nombre in ((-1, "Bola_R"), (1, "Bola_L")):
    nuevos = bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.058)["verts"]
    for v in nuevos:
        v.co = Vector((v.co.x, v.co.y * 0.95, v.co.z * 1.05)) + Vector((lado * 0.046, 0.004, 0.104))
    for f in {f for v in nuevos for f in v.link_faces}:
        f.material_index = 0
        f.smooth = True
    bm.verts.index_update()
    bolas[nombre] = [v.index for v in nuevos]
cuerpo = malla("Cuerpo", bm, (MORADO, BASE, CINTA), arma)

# ---- Huesos: uno fijo para el mango, cinco para doblarse y uno por esfera
INICIO, FIN_Z, N = 0.12, 0.59, 5
PASO = (FIN_Z - INICIO) / N
esqueleto = bpy.data.armatures.new("Huesos")
rig = objeto("Huesos", esqueleto, arma)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def hueso(nombre, a, b, padre=None):
    h = esqueleto.edit_bones.new(nombre)
    h.head, h.tail = a, b
    h.roll = 0.0
    if padre:
        h.parent = esqueleto.edit_bones[padre]


hueso("Mango", (0, 0, -0.12), (0, 0, INICIO))
for i in range(N):
    hueso(f"Flex{i + 1}", (0, 0, INICIO + i * PASO), (0, 0, INICIO + (i + 1) * PASO), f"Flex{i}" if i else "Mango")
for lado, nombre in ((-1, "Bola_R"), (1, "Bola_L")):
    hueso(nombre, (lado * 0.025, 0, 0.12), (lado * 0.07, 0, 0.09), "Mango")
bpy.ops.object.mode_set(mode="OBJECT")

grupos = {h.name: cuerpo.vertex_groups.new(name=h.name) for h in esqueleto.bones}
de_bola = {i: nombre for nombre, r in bolas.items() for i in r}
centros = [INICIO - PASO * 0.5] + [INICIO + (i + 0.5) * PASO for i in range(N)]
nombres = ["Mango"] + [f"Flex{i + 1}" for i in range(N)]
for v in cuerpo.data.vertices:
    if v.index in de_bola:
        grupos[de_bola[v.index]].add([v.index], 1.0, "REPLACE")
        continue
    z = v.co.z
    if z <= centros[0]:
        grupos["Mango"].add([v.index], 1.0, "REPLACE")
    elif z >= centros[-1]:
        grupos[nombres[-1]].add([v.index], 1.0, "REPLACE")
    else:
        i = next(k for k in range(len(centros) - 1) if centros[k] <= z <= centros[k + 1])
        t = (z - centros[i]) / (centros[i + 1] - centros[i])
        grupos[nombres[i]].add([v.index], 1 - t, "REPLACE")
        grupos[nombres[i + 1]].add([v.index], t, "REPLACE")
mod = cuerpo.modifiers.new("Huesos", "ARMATURE")
mod.object = rig

# ---- Tapa (la ventosa) y pilas
bm = bmesh.new()
torno(bm, [(-0.150, 0.0), (-0.150, 0.052), (-0.145, 0.062), (-0.136, 0.060), (-0.126, 0.040), (-0.117, 0.028), (-0.117, 0.0)], 0, False)
tapa = malla("Tapa", bm, (BASE,), arma)

pilas = []
for i in range(4):          # 0 y 1: las gastadas; 2 y 3: las nuevas
    bm = bmesh.new()
    torno(bm, [(-0.045, 0.0), (-0.045, 0.015), (0.030, 0.015), (0.030, 0.0)], 0, False, 16)
    torno(bm, [(0.030, 0.015), (0.040, 0.015), (0.040, 0.0)], 1, False, 16)
    torno(bm, [(0.040, 0.006), (0.048, 0.006), (0.048, 0.0)], 1, False, 12)
    pilas.append(malla(f"Pila{i + 1}", bm, (PILA if i > 1 else GASTADA, METAL), arma))

# ---------------------------------------------------------------- animaciones
Z3, UNO, NADA = (0, 0, 0), (1, 1, 1), (0, 0, 0)


def pose(x, y, z, rx, ry, rz):
    return ((x, y, z), (rad(rx), rad(ry), rad(rz)), UNO)


def pieza(x, y, z, rx=0, ry=0, rz=0, s=1):
    return ((x, y, z), (rad(rx), rad(ry), rad(rz)), (s, s, s))


REPOSO = pose(0, 0, 0, -22, -8, 6)
# Tajos de espada. El golpe pega a los 0.25 s (cuadro 15), igual que el teclado.
# Cada clave: posición de la mano y hacia dónde apunta (rx: adelante/atrás, ry: derecha/izquierda).
# A: se levanta sobre el hombro derecho y corta en diagonal hasta abajo a la izquierda.
TAJO = {8: (0.20, -0.04, 0.12, 14, 40), 10: (0.21, -0.03, 0.13, 20, 48), 13: (0.12, 0.09, 0.10, -33, 41),
        15: (0.00, 0.15, 0.03, -65, 0), 18: (-0.13, 0.12, -0.07, -48, -96), 21: (-0.20, 0.05, -0.12, -22, -118),
        25: (-0.21, 0.02, -0.12, -16, -122)}
ARMA = {
    "Golpe_A": {0: REPOSO, **{f: pose(x, y, z, rx, ry, 0) for f, (x, y, z, rx, ry) in TAJO.items()}, 36: REPOSO},
    # B: el mismo tajo en espejo, del hombro izquierdo hacia abajo a la derecha.
    "Golpe_B": {0: REPOSO, **{f: pose(-x, y, z, rx, -ry, 0) for f, (x, y, z, rx, ry) in TAJO.items()}, 36: REPOSO},
}
# Recarga (1.8 s): la voltea, destapa, tira las pilas viejas, mete nuevas, tapa y vibra.
volteada = pose(0.0, 0.02, 0.20, -148, 12, 0)
recarga = {0: REPOSO, 16: volteada, 22: pose(0.0, 0.02, 0.215, -150, 12, 0), 28: pose(0.0, 0.02, 0.16, -150, 10, 0),
           33: pose(0.0, 0.02, 0.23, -146, 14, 0), 40: volteada, 70: volteada, 76: pose(0.0, 0.02, 0.18, -150, 12, 0), 80: volteada,
           84: pose(0.0, 0.0, 0.08, -35, -8, 6)}
for k, f in enumerate(range(86, 100, 2)):
    d = 0.008 * (1 if k % 2 else -1)
    recarga[f] = pose(d, 0, 0.07, -28, -8 + d * 500, 6)
recarga[108] = REPOSO
ARMA["Recargar"] = recarga

dentro = (-0.009, 0.0, -0.085)
TAPA = {0: pieza(0, 0, 0), 18: pieza(0, 0, 0), 24: pieza(0, 0, -0.07, rz=200), 30: pieza(-0.11, -0.03, -0.12, rx=40, rz=320),
        62: pieza(-0.11, -0.03, -0.12, rx=40, rz=320), 72: pieza(0, 0, -0.055, rz=360), 80: pieza(0, 0, 0, rz=720), 108: pieza(0, 0, 0, rz=720)}
PILAS = []
for i, x in ((0, -1), (1, 1)):      # gastadas: salen y se caen
    PILAS.append({0: pieza(x * 0.016, 0, -0.085, s=0), 22: pieza(x * 0.016, 0, -0.085, s=0), 23: pieza(x * 0.016, 0, -0.085),
                  30 + i * 3: pieza(x * 0.022, 0, -0.21), 38 + i * 3: pieza(x * 0.07, -0.04, -0.25, rx=70 * x, ry=40),
                  48 + i * 3: pieza(x * 0.16, -0.02, -0.04, rx=200 * x, ry=130), 49 + i * 3: pieza(x * 0.16, 0, -0.02, s=0), 108: pieza(0, 0, 0, s=0)})
for i, x in ((0, -1), (1, 1)):      # nuevas: llegan desde un lado y entran
    t = i * 7
    PILAS.append({0: pieza(-0.22, -0.05, -0.20, s=0), 44 + t: pieza(-0.22, -0.05, -0.20, rx=60, s=0), 45 + t: pieza(-0.20, -0.05, -0.21, rx=60),
                  53 + t: pieza(x * 0.016, 0, -0.205), 55 + t: pieza(x * 0.016, 0, -0.20), 61 + t: pieza(x * 0.016, 0, -0.085),
                  62 + t: pieza(x * 0.016, 0, -0.085, s=0), 108: pieza(x * 0.016, 0, -0.085, s=0)})
quietas = {0: pieza(0, 0, -0.085, s=0), 36: pieza(0, 0, -0.085, s=0)}


def pista(o, clip, accion):
    ad = o.animation_data
    slot = ad.action_slot
    t = ad.nla_tracks.new()
    t.name = clip
    tira = t.strips.new(clip, 0, accion)
    tira.action_slot = slot
    tira.extrapolation = "NOTHING"
    t.mute = True
    ad.action = None


def llaves(o, clip, keys):
    ad = o.animation_data_create()
    accion = bpy.data.actions.new(f"{clip}_{o.name}")
    ad.action = accion
    o.rotation_mode = "XYZ"
    for f, (loc, rot, esc) in sorted(keys.items()):
        o.location, o.rotation_euler, o.scale = loc, rot, esc
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_euler", frame=f)
        o.keyframe_insert("scale", frame=f)
    return accion


def flacidez(muestras, golpe):
    """Resorte amortiguado: la punta se queda atrás de lo que acelera el arma, y rebota."""
    ultimo = len(muestras) - 1
    puntas = [m @ Vector((0, 0, 0.42)) for m in muestras]
    objetivo = []
    caida0 = muestras[0].to_3x3().inverted() @ Vector((0, 0, -1))
    for f, m in enumerate(muestras):
        a = (puntas[min(f + 2, ultimo)] - 2 * puntas[f] + puntas[max(f - 2, 0)]) * (FPS / 2) ** 2
        R = m.to_3x3().normalized()
        local = R.inverted() @ a
        caida = R.inverted() @ Vector((0, 0, -1)) - caida0
        objetivo.append((local.y * 0.030 - caida.y * 0.35, -local.x * 0.030 + caida.x * 0.35))
    angulo, vel, salida = [0.0, 0.0], [0.0, 0.0], []
    w, z, dt = 2 * math.pi * 4.2, 0.16, 1 / FPS / 4
    for f in range(ultimo + 1):
        if golpe and f == golpe:             # el choque lo sacude de más
            vel[0] -= 9.0
            vel[1] *= -0.6
        for _ in range(4):
            for e in (0, 1):
                meta = max(-1.5, min(1.5, objetivo[f][e]))
                vel[e] += (w * w * (meta - angulo[e]) - 2 * z * w * vel[e]) * dt
                angulo[e] = max(-1.7, min(1.7, angulo[e] + vel[e] * dt))
        salida.append(tuple(angulo))
    return salida


REPARTO = (0.12, 0.18, 0.22, 0.24, 0.24)
for clip, keys in ARMA.items():
    largo = max(keys)
    accion = llaves(arma, clip, keys)
    muestras = []
    for f in range(largo + 1):
        scene.frame_set(f)
        muestras.append(arma.matrix_basis.copy())
    angulos = flacidez(muestras, 15 if clip.startswith("Golpe") else None)
    pista(arma, clip, accion)

    ad = rig.animation_data_create()
    huesos = bpy.data.actions.new(f"{clip}_Huesos")
    ad.action = huesos
    for f in range(largo + 1):
        fin = min(1.0, (largo - f) / 7)      # termina recto, igual que empieza
        for i in range(N):
            ax, ay = angulos[max(0, f - i)]   # cada tramo reacciona un poco después: efecto látigo
            h = rig.pose.bones[f"Flex{i + 1}"]
            h.rotation_mode = "XYZ"
            h.rotation_euler = (ax * REPARTO[i] * fin, 0, -ay * REPARTO[i] * fin)
            h.keyframe_insert("rotation_euler", frame=f)
        ax, ay = angulos[max(0, f - 2)]
        for nombre, lado in (("Bola_R", -1), ("Bola_L", 1)):
            h = rig.pose.bones[nombre]
            h.rotation_mode = "XYZ"
            h.rotation_euler = (ax * 0.25 * fin, 0, (ay * 0.2 + abs(ax) * 0.08 * lado) * fin)
            h.keyframe_insert("rotation_euler", frame=f)
    pista(rig, clip, huesos)

    recargando = clip == "Recargar"
    pista(tapa, clip, llaves(tapa, clip, TAPA if recargando else {0: pieza(0, 0, 0), largo: pieza(0, 0, 0)}))
    for i, p in enumerate(pilas):
        pista(p, clip, llaves(p, clip, PILAS[i] if recargando else quietas))

animados = [arma, rig, tapa, *pilas]


def reposo():
    arma.location, arma.rotation_euler, arma.scale = Z3, Z3, UNO
    tapa.location, tapa.rotation_euler, tapa.scale = Z3, Z3, UNO
    for p in pilas:
        p.location, p.rotation_euler, p.scale = dentro, Z3, NADA
    for h in rig.pose.bones:
        h.rotation_euler = Z3
        h.rotation_quaternion = (1, 0, 0, 0)


def solo(clip):
    for o in animados:
        for t in o.animation_data.nla_tracks:
            t.mute = t.name != clip


# ------------------------------------------------------------------ exportar
solo(None)
for o in animados:
    for t in o.animation_data.nla_tracks:
        t.mute = False
scene.frame_set(-10)
reposo()
bpy.ops.object.select_all(action="SELECT")
GLB = f"{ART}/export/OWTeSientas.glb"
bpy.ops.export_scene.gltf(
    filepath=GLB, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
    export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True)


def pose_de_reposo():
    """Pose por defecto del archivo: derecha (para colgarla de la mano) y pilas ocultas."""
    data = open(GLB, "rb").read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        nombre = node.get("name", "")
        if nombre in ("TeSientas", "Tapa") or nombre.startswith("Pila"):
            node.pop("rotation", None)
            node.pop("scale", None)
            node["translation"] = [0, 0, 0]
        if nombre.startswith("Pila"):
            node["translation"] = [dentro[0], dentro[2], -dentro[1]]
            node["scale"] = [0, 0, 0]
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    resto = data[20 + n:]
    with open(GLB, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(resto)))
        fh.write(struct.pack("<I4s", len(js), b"JSON") + js + resto)
    return [a["name"] for a in doc.get("animations", [])]


clips = pose_de_reposo()

# ------------------------------------------------------------------ video de revisión
scene.render.engine = "BLENDER_WORKBENCH"
sombra = scene.display.shading
sombra.light, sombra.color_type, sombra.show_cavity = "STUDIO", "MATERIAL", True
sombra.show_shadows = False
scene.world = scene.world or bpy.data.worlds.new("fondo")
scene.world.color = (0.55, 0.6, 0.68)
cam = bpy.data.cameras.new("cam")
cam.lens = 48
camara = objeto("cam", cam)
scene.camera = camara
centro = Vector((0, 0, 0.12))
camara.location = Vector((0.0, -1.7, 0.45))
camara.rotation_euler = (centro - camara.location).to_track_quat("-Z", "Y").to_euler()
scene.render.resolution_x, scene.render.resolution_y = 720, 720
os.makedirs(f"{ART}/preview/te-sientas", exist_ok=True)

# Una sola línea de tiempo con los tres clips para el video (las pistas del archivo quedan igual).
orden = [("Golpe_A", 36), ("Golpe_B", 36), ("Golpe_A", 36), ("Golpe_B", 36), ("Recargar", 108)]
cuadros, f = [], 0
for clip, largo in orden:
    cuadros += [(clip, i) for i in range(largo + 1)] + [(clip, largo)] * 18
carpeta = f"{ART}/preview/te-sientas/cuadros"
os.makedirs(carpeta, exist_ok=True)
scene.render.image_settings.file_format = "PNG"
actual = None
for n_cuadro, (clip, i) in enumerate(cuadros[::2]):      # 30 por segundo
    if clip != actual:
        reposo()
        solo(clip)
        actual = clip
    scene.frame_set(i)
    scene.render.filepath = f"{carpeta}/{n_cuadro:04d}.png"
    bpy.ops.render.render(write_still=True)

# Se arma el video con el editor de secuencias, en una escena aparte.
video = bpy.data.scenes.new("video")
video.render.fps = 30
secuencia = video.sequence_editor_create()
archivos = sorted(os.listdir(carpeta))
tira = secuencia.strips.new_image(name="c", filepath=f"{carpeta}/{archivos[0]}", channel=1, frame_start=1)
for a in archivos[1:]:
    tira.elements.append(a)
video.frame_start, video.frame_end = 1, len(archivos)
video.render.resolution_x, video.render.resolution_y = 720, 720
video.view_settings.view_transform = "Standard"
if hasattr(video.render.image_settings, "media_type"):
    video.render.image_settings.media_type = "VIDEO"
video.render.image_settings.file_format = "FFMPEG"
video.render.ffmpeg.format = "MPEG4"
video.render.ffmpeg.codec = "H264"
video.render.filepath = f"{ART}/preview/te-sientas/animaciones.mp4"
bpy.ops.render.render(animation=True, scene=video.name)
bpy.data.scenes.remove(video)
shutil.copytree(carpeta, os.environ["CUADROS"], dirs_exist_ok=True) if os.environ.get("CUADROS") else None
shutil.rmtree(carpeta)

# El archivo de Blender queda listo para ver el primer golpe con la barra de espacio.
reposo()
solo("Golpe_A")
scene.frame_start, scene.frame_end = 0, 36
scene.frame_set(0)
bpy.ops.wm.save_as_mainfile(filepath=f"{ART}/blender/OWTeSientas.blend")
RESULTADO = {"clips": clips, "cuadros": len(archivos), "kb": os.path.getsize(GLB) // 1024}
print("RESULTADO", RESULTADO)
