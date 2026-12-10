"""Animaciones del godín con el teclado y el nodo GripTeclado. Se ejecuta dentro del pipeline del personaje
(después de char_modular y antes de exportar). Sale de teclado_personaje.py."""
import math

import bpy
from mathutils import Matrix, Vector

G = globals()
_CLIPS_BASE = G["CLIPS"]
rig, scene, PARTS = G["rig"], G["scene"], G["PARTS"]
solve, apply, with_, catmull, child_pos, ik, delta, half, weapon_basis = (
    G[k] for k in ("solve", "apply", "with_", "catmull", "child_pos", "ik", "delta", "half", "weapon_basis"))
HEAD_AT, LEN, REST_GRIP, PALM, WRIST, PALM_N, FINGERS, BONES, Rz = (
    G[k] for k in ("HEAD_AT", "LEN", "REST_GRIP", "PALM", "WRIST", "PALM_N", "FINGERS", "BONES", "Rz"))

falta = []


def pose_teclado(P, u, f, syaw, cyaw, hyaw, hz, resp=0.0, izq=None, mirar=5):
    """Cuerpo + los dos brazos agarrando el mango. P = mano derecha, u = punta, f = nudillos."""
    p = with_(hz=hz, hp=3, sp=5, cp=3, gp=mirar, syaw=syaw, cyaw=cyaw, hyaw=hyaw,
              curlR=82, curlL=82, thumbR=28, thumbL=28)
    p.update(fxL=0.15, fyL=-0.16, fxR=-0.16, fyR=0.14, fyawL=2, fyawR=-24, kneeR=-0.3)
    d = solve(p, None, resp)
    pos = {"Root": Vector(), "Hips": Vector((p["hx"], p["hy"], p["hz"]))}
    pos["Spine"] = child_pos(pos, d, "Hips", "Spine")
    pos["Chest"] = child_pos(pos, d, "Spine", "Chest")
    u = u.normalized()
    f = (f - u * f.dot(u)).normalized()
    mano = weapon_basis(f, u)
    for s, x in (("L", 1), ("R", -1)):
        sh, up, el, low, hand, fin, th = (n + s for n in (
            "Shoulder_", "UpperArm_", "Elbow_", "LowerArm_", "Hand_", "Fingers_", "Thumb_"))
        d[sh] = d[sh] @ Rz(-x * 12)
        pos[sh] = child_pos(pos, d, "Chest", sh)
        pos[up] = child_pos(pos, d, sh, up)
        grip = P if s == "R" else P - u * 0.082
        d[hand] = mano @ REST_GRIP[s].transposed()
        if s == "L" and izq:                     # mano izquierda libre (recarga)
            w, punto, dedos, pulgar = izq
            dedos = dedos.normalized()
            pulgar = (pulgar - dedos * pulgar.dot(dedos)).normalized()
            libre = weapon_basis(dedos, pulgar) @ REST_GRIP[s].transposed()
            d[hand] = d[hand].to_quaternion().slerp(libre.to_quaternion(), w).to_matrix()
            grip = grip.lerp(punto, w)
            p["curlL"], p["thumbL"] = 82 - 52 * w, 28 - 8 * w
        wrist = grip - d[hand] @ (PALM[s] - WRIST[s])
        codo = Rz(cyaw + syaw) @ Vector((x * 0.8, 0.2, -1.0))
        mid, end, perp = ik(pos[up], wrist, LEN[up], LEN[low], codo)
        falta.append((end - wrist).length)
        atras = Vector((0, 1, 0))
        d[up] = delta(HEAD_AT[low] - HEAD_AT[up], atras, mid - pos[up], perp)
        d[low] = delta(HEAD_AT[hand] - HEAD_AT[low], atras, end - mid, perp)
        d[el] = half(d[up], d[low])
        eje = FINGERS[s].cross(PALM_N[s]).normalized()
        d[fin] = d[hand] @ Matrix.Rotation(math.radians(p["curl" + s]), 3, eje)
        eje = (BONES[th].tail_local - HEAD_AT[th]).cross(PALM_N[s]).normalized()
        d[th] = d[hand] @ Matrix.Rotation(math.radians(p["thumb" + s]), 3, eje)
    return d, p


#          P (mano derecha)       punta del teclado      nudillos          columna pecho cadera altura
GUARDIA = (-0.13, -0.30, 1.19, -0.18, -0.38, 0.90, 0.0, -1.0, -0.3, -4, -6, 0, 0.910)
CENTRO = (-0.05, -0.42, 1.27, -0.05, -1.0, 0.08, 1.0, 0.0, 0.0, 3, 6, 4, 0.885)
CLIPS_TECLADO = {
    # t, pose  (de derecha a izquierda)
    "Golpe_Teclado_A": [
        (0.0, *GUARDIA),
        (0.27, -0.27, -0.15, 1.37, -0.75, 0.45, 0.50, -0.5, -0.85, 0.0, -18, -30, -10, 0.900),
        (0.42, *CENTRO),
        (0.60, 0.11, -0.42, 1.28, 0.78, -0.62, 0.10, 0.45, 0.50, 0.75, 18, 30, 12, 0.890),
        (0.75, 0.20, -0.32, 1.29, 0.98, -0.12, 0.18, 0.1, 0.35, 0.93, 22, 34, 14, 0.895),
        (1.0, *GUARDIA)],
    # de izquierda a derecha
    "Golpe_Teclado_B": [
        (0.0, *GUARDIA),
        (0.27, 0.15, -0.24, 1.36, 0.85, 0.05, 0.52, 0.0, 1.0, 0.0, 14, 22, 8, 0.900),
        (0.42, *CENTRO),
        (0.60, -0.24, -0.31, 1.27, -0.85, -0.50, 0.14, 0.5, -0.85, 0.0, -14, -24, -8, 0.890),
        (0.75, -0.30, -0.18, 1.26, -0.88, 0.30, 0.22, -0.3, -0.9, 0.0, -17, -28, -10, 0.895),
        (1.0, *GUARDIA)],
}


def desde(v):
    return Vector(v[0:3]), Vector(v[3:6]), Vector(v[6:9]), v[9], v[10], v[11], v[12]


def hornear(nombre, cuadros, fn):
    act = bpy.data.actions.new(nombre)
    act.use_fake_user = True
    rig.animation_data.action = act
    last = {}
    for fr in range(cuadros + 1):
        d, p = fn(fr / cuadros)
        apply(d, p, fr, last)
    return act


def guardia(t):
    w = math.sin(math.tau * t)
    P, u, f, sy, cy, hy, hz = desde(GUARDIA)
    return pose_teclado(P + Vector((0, 0, 0.006 * w)), u, f, sy, cy, hy, hz + 0.003 * w, 1.0 * w)


hornear("Sostener_Teclado", 60, guardia)
for nombre, claves in CLIPS_TECLADO.items():
    hornear(nombre, 18, lambda t, c=claves: pose_teclado(*desde(catmull(c, t))))

# recarga: acuesta el teclado y la izquierda va de la bolsa a las teclas, rapido
ACOSTADO = (-0.23, -0.31, 1.14, 1.0, -0.12, 0.14, 0.0, 0.35, 0.94, -3, -5, 0, 0.905)
BOLSA = Vector((0.25, -0.07, 0.98))


def suave(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def recarga(t):
    w = suave(t / 0.17) if t < 0.5 else suave((1 - t) / 0.17)
    v = [a + (b - a) * w for a, b in zip(GUARDIA, ACOSTADO)]
    P, u, f, sy, cy, hy, hz = desde(v)
    u = u.normalized()
    cara = (f - u * f.dot(u)).normalized()
    fase = max(0.0, min(1.0, (t - 0.17) / 0.66)) * 7          # 7 tandas de teclas
    k = 0.5 - 0.5 * math.cos(math.tau * fase)                 # 0 en la bolsa, 1 en el teclado
    sobre = P + u * (0.15 + 0.03 * int(fase)) + cara * 0.045
    punto = BOLSA.lerp(sobre, 1.0 - k) + Vector((0, -0.05, 0.03)) * math.sin(math.pi * k)
    dedos = Vector((-0.55, -0.75, -0.35))
    return pose_teclado(P, u, f, sy, cy, hy, hz - 0.003 * (1 - k) * w, 0.0,
                        izq=(w, punto, dedos, Vector((-0.7, 0.7, 0.0))), mirar=5 + 17 * w)


hornear("Recargar_Teclado", 54, recarga)

# nodo GripTeclado colgado de la mano derecha
rig.animation_data.action = bpy.data.actions["Sostener_Teclado"]
rig.animation_data.action_slot = rig.animation_data.action.slots[0]
scene.frame_set(0)
bpy.context.view_layer.update()
P, u, f = desde(GUARDIA)[:3]
u = u.normalized()
f = (f - u * f.dot(u)).normalized()
K = Matrix.Translation(P) @ Matrix(((-f).cross(u), -f, u)).transposed().to_4x4()
grip = bpy.data.objects.new("GripTeclado", None)
grip.empty_display_size = 0.05
scene.collection.objects.link(grip)
grip.parent, grip.parent_type, grip.parent_bone = rig, "BONE", "Hand_R"
bpy.context.view_layer.update()
grip.matrix_world = rig.matrix_world @ K
bpy.context.view_layer.update()


# Sumar los clips nuevos a la lista que exporta char_export.py
_nuevos = ["Sostener_Teclado", *CLIPS_TECLADO, "Recargar_Teclado"]
if isinstance(_CLIPS_BASE, dict):
    CLIPS = {**_CLIPS_BASE, **{n: None for n in _nuevos}}
else:
    CLIPS = [*_CLIPS_BASE, *_nuevos]
