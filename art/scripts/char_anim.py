"""Animaciones del godin. Se ejecuta en el mismo espacio que char_build.py.

Cada pose se calcula con rotaciones en espacio del esqueleto ("deltas" desde
el reposo) e IK de dos huesos, y se hornea a rotaciones locales.
Adelante = -Y. Rx(+) inclina hacia delante; Rz(+) gira a su izquierda.
"""
import math

import bpy
from mathutils import Matrix, Quaternion, Vector

FPS = 30
scene = bpy.context.scene
scene.render.fps = FPS
BONES = rig.data.bones
REST = {b.name: b.matrix_local.to_3x3() for b in BONES}
HEAD_AT = {b.name: b.head_local.copy() for b in BONES}
LEN = {b.name: b.length for b in BONES}


def Rx(a):
    return Matrix.Rotation(math.radians(a), 3, "X")


def Ry(a):
    return Matrix.Rotation(math.radians(a), 3, "Y")


def Rz(a):
    return Matrix.Rotation(math.radians(a), 3, "Z")


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def basis(d, pole):
    x = d.normalized()
    y = (pole - x * pole.dot(x)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()


def delta(d_rest, pole_rest, d_new, pole_new):
    return basis(d_new, pole_new) @ basis(d_rest, pole_rest).transposed()


def ik(a, target, l1, l2, pole):
    d = target - a
    dist = max(abs(l1 - l2) + 0.002, min(l1 + l2 - 0.0015, d.length))
    n = d.normalized()
    perp = (pole - n * pole.dot(n)).normalized()
    c = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    c = max(-1.0, min(1.0, c))
    mid = a + n * (l1 * c) + perp * (l1 * math.sqrt(1 - c * c))
    return mid, a + n * dist, perp


def half(d1, d2):
    return d1.to_quaternion().slerp(d2.to_quaternion(), 0.5).to_matrix()


def child_pos(pos, d, parent, child):
    return pos[parent] + d[parent] @ (HEAD_AT[child] - HEAD_AT[parent])


# ------------------------------------------------------------- parametros
BASE = {
    "hx": 0.0, "hy": 0.0, "hz": 0.935, "hp": 0.0, "hyaw": 0.0, "hroll": 0.0,
    "sp": 0.0, "syaw": 0.0, "cp": 0.0, "cyaw": 0.0,
    "gp": 0.0, "gyaw": 0.0, "groll": 0.0,          # mirada (mundo)
    "shrug": 0.0,
}
for s, x in (("L", 1), ("R", -1)):
    BASE.update({
        "fx" + s: 0.11 * x, "fy" + s: 0.0, "fz" + s: 0.09, "fp" + s: 0.0,
        "fyaw" + s: 6.0 * x, "toe" + s: 0.0, "knee" + s: 0.08 * x,
        "ab" + s: 3.0, "ao" + s: 0.13, "el" + s: 14.0,
        "curl" + s: 22.0, "thumb" + s: 8.0,
    })


def lerp(a, b, t):
    return {k: a[k] + (b[k] - a[k]) * t for k in a}


def with_(**kw):
    p = dict(BASE)
    p.update(kw)
    return p


def roll_ankle(y, pitch):
    """Tobillo cuando el pie rueda sobre el talon (pitch+) o la punta (-)."""
    pivot, rel = ((0.06, Vector((0, -0.06, 0.09))) if pitch > 0 else
                  (-0.10, Vector((0, 0.10, 0.09))))
    v = Rx(-pitch) @ rel
    return y + pivot + v.y, v.z


# ------------------------------------------------------------------- armas
def weapon_basis(fingers, up):
    return Matrix((fingers.cross(up).normalized(), fingers,
                   up)).transposed()


FWD, UP = Vector((0, -1, 0)), Vector((0, 0, 1))
GUN = weapon_basis(FWD, UP)                      # arma mirando al frente
WRIST = {s: HEAD_AT["Hand_" + s] for s in "LR"}
PALM = {"R": palm.copy(), "L": Vector((-palm.x, palm.y, palm.z))}
FINGERS = {"L": Vector((A_.x, 0, A_.z)), "R": Vector((-A_.x, 0, A_.z))}
REST_GRIP = {s: weapon_basis(FINGERS[s], Vector((0, -1, 0))) for s in "LR"}
PALM_N = {"L": Vector((-U_.x, 0, -U_.z)), "R": Vector((U_.x, 0, -U_.z))}


def aim_targets(kind):
    if kind == "pistol":
        origin = Vector((-0.042, -0.505, 1.545))
        right = origin - FWD * 0.025 - UP * 0.022
        left = right + Vector((0.030, -0.004, -0.018))
        return origin, {"R": (right, 0.0), "L": (left, -16.0)}
    origin = Vector((-0.082, -0.245, 1.468))
    right = origin - FWD * 0.025 - UP * 0.025
    left = origin + FWD * 0.305 - UP * 0.052 + Vector((0.012, 0, 0))
    return origin, {"R": (right, 0.0), "L": (left, -22.0)}


# ------------------------------------------------------------------- solver
def solve(p, aim=None, breathe=0.0):
    d, pos = {"Root": Matrix.Identity(3)}, {"Root": Vector()}
    d["Hips"] = Rz(p["hyaw"]) @ Ry(p["hroll"]) @ Rx(p["hp"])
    pos["Hips"] = Vector((p["hx"], p["hy"], p["hz"]))
    d["Spine"] = d["Hips"] @ Rz(p["syaw"]) @ Rx(p["sp"])
    pos["Spine"] = child_pos(pos, d, "Hips", "Spine")
    d["Chest"] = d["Spine"] @ Rz(p["cyaw"]) @ Rx(p["cp"] + breathe)
    pos["Chest"] = child_pos(pos, d, "Spine", "Chest")
    gaze = Rz(p["gyaw"]) @ Ry(p["groll"]) @ Rx(p["gp"])
    d["Neck"] = half(d["Chest"], gaze)
    d["Head"] = gaze
    pos["Neck"] = child_pos(pos, d, "Chest", "Neck")
    pos["Head"] = child_pos(pos, d, "Neck", "Head")

    for s, x in (("L", 1), ("R", -1)):
        sh, up, el, low, hand, fin, th = (n + s for n in (
            "Shoulder_", "UpperArm_", "Elbow_", "LowerArm_", "Hand_",
            "Fingers_", "Thumb_"))
        d[sh] = d["Chest"] @ Ry(-x * (p["shrug"] + breathe * 0.8))
        if aim:                                  # hombro adelantado
            d[sh] = d[sh] @ Rz(-x * 12)
        pos[sh] = child_pos(pos, d, "Chest", sh)
        pos[up] = child_pos(pos, d, sh, up)
        d_up_rest = HEAD_AT[low] - HEAD_AT[up]
        d_low_rest = HEAD_AT[hand] - HEAD_AT[low]
        back = Vector((0, 1, 0))
        if aim:
            origin, hands = aim_targets(aim)
            grip, yaw = hands[s]
            d[hand] = Rz(yaw if s == "L" else 0) @ GUN @ \
                REST_GRIP[s].transposed()
            wrist = grip - d[hand] @ (PALM[s] - WRIST[s])
            pole = Vector((x * 0.75, 0.15, -1.0))
            mid, end, perp = ik(pos[up], wrist, LEN[up], LEN[low], pole)
            d[up] = delta(d_up_rest, back, mid - pos[up], perp)
            d[low] = delta(d_low_rest, back, end - mid, perp)
            pos[low], pos[hand] = mid, end
        else:
            ud = Rx(p["ab" + s]) @ Vector((x * p["ao" + s], 0, -1)).normalized()
            ld = Rx(-p["el" + s]) @ ud
            ld.x -= x * 0.05
            ud, ld, bk = (d["Chest"] @ v for v in (ud, ld, back))
            d[up] = delta(d_up_rest, back, ud, bk)
            d[low] = delta(d_low_rest, back, ld, bk)
            pos[low] = child_pos(pos, d, up, low)
            pos[hand] = pos[low] + d[low] @ d_low_rest
            d[hand] = d[low]
        d[el] = half(d[up], d[low])
        pos[el] = pos[low]
        axis = FINGERS[s].cross(PALM_N[s]).normalized()
        d[fin] = d[hand] @ Matrix.Rotation(math.radians(p["curl" + s]), 3, axis)
        tdir = HEAD_AT[th]
        taxis = (BONES[th].tail_local - tdir).cross(PALM_N[s]).normalized()
        d[th] = d[hand] @ Matrix.Rotation(math.radians(p["thumb" + s]), 3,
                                          taxis)

        ul, kn, ll, ft, toe = (n + s for n in (
            "UpperLeg_", "Knee_", "LowerLeg_", "Foot_", "Toe_"))
        pos[ul] = child_pos(pos, d, "Hips", ul)
        ankle = Vector((p["fx" + s], p["fy" + s], p["fz" + s]))
        pole = Vector((p["knee" + s], -1, 0))
        mid, end, perp = ik(pos[ul], ankle, LEN[ul], LEN[ll], pole)
        fwd = Vector((0, -1, 0))
        d[ul] = delta(HEAD_AT[ll] - HEAD_AT[ul], fwd, mid - pos[ul], perp)
        d[ll] = delta(HEAD_AT[ft] - HEAD_AT[ll], fwd, end - mid, perp)
        d[kn] = half(d[ul], d[ll])
        d[ft] = Rz(p["fyaw" + s]) @ Rx(-p["fp" + s])
        d[toe] = d[ft] @ Rx(-p["toe" + s])
        pos[ll] = pos[kn] = mid
        pos[ft] = end
    return d


def apply(d, p, frame, last):
    for pb in rig.pose.bones:
        b = pb.bone
        if b.name == "Root":
            q = Quaternion()
        else:
            parent = d[b.parent.name]
            R = REST[b.name]
            q = (R.inverted() @ parent.inverted() @ d[b.name]
                 @ R).to_quaternion()
        if b.name in last:
            q.make_compatible(last[b.name])
        last[b.name] = q
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = q
        pb.keyframe_insert("rotation_quaternion", frame=frame, group=b.name)
        if b.name == "Hips":
            off = Vector((p["hx"], p["hy"], p["hz"])) - HEAD_AT["Hips"]
            pb.location = REST["Hips"].inverted() @ off
            pb.keyframe_insert("location", frame=frame, group=b.name)


# --------------------------------------------------------------- ciclos
def idle(t):
    w = math.sin(math.tau * t)
    p = with_(hz=0.932 + 0.003 * w, hx=0.006 * math.sin(math.tau * t),
              gyaw=3 * math.sin(math.tau * t), gp=1.0)
    p["elL"] = p["elR"] = 14 + 2 * w
    return p, None, 1.3 * w


def gait(t, stance, front, back, hit, toeoff, lift, p, swing=None):
    """Pone los dos pies en la fase t (0..1)."""
    for s, shift in (("L", 0.0), ("R", 0.5)):
        q = (t + shift) % 1.0
        if q < stance:
            u = q / stance
            y = front + (back - front) * u
            if u < 0.17:
                pitch = hit * (1 - u / 0.17)
            elif u < 0.62:
                pitch = 0.0
            else:
                pitch = -toeoff * smooth((u - 0.62) / 0.38)
            fy, fz = roll_ankle(y, pitch)
            toe = max(0.0, -pitch)
        else:
            u = (q - stance) / (1 - stance)
            a, b = roll_ankle(back, -toeoff), roll_ankle(front, hit)
            if swing:
                fy, fz, pitch = swing(u, a, b)
            else:
                k = smooth(u)
                fy = a[0] + (b[0] - a[0]) * k
                fz = a[1] + (b[1] - a[1]) * k + lift * math.sin(math.pi * u)
                pitch = -toeoff + (hit + toeoff) * k
            toe = toeoff * (1 - smooth(u * 3))
        p["fy" + s], p["fz" + s] = fy, fz
        p["fp" + s], p["toe" + s] = pitch, toe


def walk(t):
    c, s = math.cos(math.tau * t), math.sin(math.tau * t)
    p = with_(hz=0.907 - 0.022 * math.cos(2 * math.tau * t), hx=0.02 * s,
              hp=2.0, hyaw=-5 * c, cyaw=11 * c, sp=2.0, hroll=-2.5 * s,
              gp=2.0)
    p["fxL"], p["fxR"] = 0.095, -0.095
    p["fyawL"], p["fyawR"] = 4, -4
    gait(t, 0.6, -0.32, 0.40, 18, 38, 0.065, p)
    p["abL"], p["abR"] = 20 * c + 2, -20 * c + 2
    p["elL"], p["elR"] = 20 - 12 * c, 20 + 12 * c
    p["aoL"] = p["aoR"] = 0.11
    return p, None, 0.0


def catmull(points, u):
    for i in range(len(points) - 1):
        if u <= points[i + 1][0]:
            break
    p0, p1 = points[max(i - 1, 0)], points[i]
    p2, p3 = points[i + 1], points[min(i + 2, len(points) - 1)]
    t = (u - p1[0]) / (p2[0] - p1[0])
    return [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t
                   + (3 * b - a - 3 * c + e) * t ** 3)
            for a, b, c, e in zip(p0[1:], p1[1:], p2[1:], p3[1:])]


def run_swing(u, a, b):
    pts = [(0.0, a[0], a[1], -45), (0.22, 0.44, 0.40, -62),
           (0.50, 0.06, 0.43, -18), (0.78, -0.30, 0.24, 12),
           (1.0, b[0], b[1], 6)]
    return catmull(pts, u)


def run(t):
    c = math.cos(math.tau * t)
    p = with_(hz=0.875 - 0.042 * math.cos(2 * math.tau * (t - 0.16)),
              hx=0.012 * math.sin(math.tau * t), hp=8.0, sp=7.0, cp=2.0,
              hyaw=-8 * c, cyaw=20 * c, gp=3.0)
    p["fxL"], p["fxR"] = 0.085, -0.085
    p["fyawL"], p["fyawR"] = 2, -2
    gait(t, 0.32, -0.20, 0.40, 6, 45, 0.0, p, run_swing)
    p["abL"], p["abR"] = 46 * c + 4, -46 * c + 4
    p["elL"], p["elR"] = 88 - 16 * c, 88 + 16 * c
    p["aoL"] = p["aoR"] = 0.17
    p["curlL"] = p["curlR"] = 70
    return p, None, 0.0


def crouch_pose():
    p = with_(hz=0.52, hy=0.09, hp=12, sp=22, cp=12, gp=4,
              fxL=0.13, fyL=-0.17, fxR=-0.14, kneeL=0.28, kneeR=-0.28,
              abL=-24, abR=-18, elL=62, elR=70, aoL=0.18, aoR=0.18,
              curlL=40, curlR=40)
    p["fyR"], p["fzR"] = roll_ankle(0.17, -48)
    p["fpR"], p["toeR"], p["fyawR"] = -48, 48, -4
    return p


def crouch_idle(t):
    p = crouch_pose()
    w = math.sin(math.tau * t)
    p["hz"] += 0.006 * w
    p["gyaw"] = 8 * math.sin(math.tau * t)
    return p, None, 1.2 * w


def crouch_walk(t):
    c, s = math.cos(math.tau * t), math.sin(math.tau * t)
    p = crouch_pose()
    p.update(hz=0.555 - 0.015 * math.cos(2 * math.tau * t), hx=0.035 * s,
             hy=0.07, hyaw=-6 * c, cyaw=9 * c, fxL=0.13, fxR=-0.13,
             fyawL=6, fyawR=-6)
    gait(t, 0.64, -0.28, 0.32, 8, 32, 0.09, p)
    p["abL"], p["abR"] = -20 + 10 * c, -20 - 10 * c
    return p, None, 0.0


def aim_pose(kind):
    if kind == "pistol":
        p = with_(hz=0.912, hp=3, sp=5, syaw=-3, cp=3, cyaw=-4,
                  gp=7, groll=-4, curlR=78, curlL=72, thumbR=28, thumbL=18)
        p.update(fxL=0.14, fyL=-0.13, fxR=-0.14, fyR=0.12, fyawL=4,
                 fyawR=-18)
    else:
        p = with_(hz=0.905, hp=3, sp=5, syaw=-14, cp=4, cyaw=-22,
                  gp=9, groll=-11, curlR=80, curlL=82, thumbR=26, thumbL=30)
        p.update(fxL=0.13, fyL=-0.19, fxR=-0.15, fyR=0.16, fyawL=-4,
                 fyawR=-34, kneeR=-0.4)
    return p


def aim_loop(kind):
    def fn(t):
        w = math.sin(math.tau * t)
        p = aim_pose(kind)
        p["hz"] += 0.002 * w
        return p, kind, 0.35 * w
    return fn


# ---------------------------------------------------------------- salto
SQUAT = with_(hz=0.74, hy=0.05, hp=14, sp=14, cp=4, gp=2, abL=38, abR=38,
              elL=30, elR=30, kneeL=0.18, kneeR=-0.18)
PUSH = with_(hz=0.965, hp=3, sp=0, abL=-55, abR=-55, elL=45, elR=45,
             fzL=0.15, fzR=0.15, fyL=-0.02, fyR=-0.02, fpL=-38, fpR=-38,
             toeL=30, toeR=30, shrug=6)
AIR = with_(hz=0.945, hp=6, sp=9, cp=3, gp=4, fyL=-0.19, fzL=0.40,
            fyR=0.14, fzR=0.30, fpL=-12, fpR=-34, abL=-38, abR=-12,
            elL=55, elR=40, aoL=0.42, aoR=0.42, kneeL=0.15, kneeR=-0.15)
REACH = with_(hz=0.94, hp=4, sp=4, fyL=-0.08, fzL=0.11, fyR=0.04, fzR=0.12,
              fpL=-8, fpR=-14, abL=-22, abR=-14, elL=35, elR=35,
              aoL=0.38, aoR=0.38)
LAND = with_(hz=0.69, hy=0.07, hp=17, sp=17, cp=5, gp=3, abL=-30, abR=-24,
             elL=48, elR=48, aoL=0.30, aoR=0.30, fxL=0.13, fxR=-0.13,
             kneeL=0.22, kneeR=-0.22)


def keyed(keys):
    """keys = [(t 0..1, pose)], interpolacion suave entre poses."""
    def fn(t):
        for (t0, a), (t1, b) in zip(keys, keys[1:]):
            if t <= t1 + 1e-6:
                return lerp(a, b, smooth((t - t0) / (t1 - t0))), None, 0.0
        return dict(keys[-1][1]), None, 0.0
    return fn


def air(t):
    w = math.sin(math.tau * t)
    p = dict(AIR)
    p["fzL"] += 0.015 * w
    p["fzR"] -= 0.015 * w
    p["abL"] += 5 * w
    p["abR"] -= 5 * w
    return p, None, 0.0


IDLE0 = idle(0.0)[0]
CLIPS = {  # nombre: (funcion, cuadros, en bucle)
    "Idle": (idle, 90, True),
    "Caminar": (walk, 30, True),
    "Correr": (run, 20, True),
    "Agachado_Idle": (crouch_idle, 75, True),
    "Agachado_Caminar": (crouch_walk, 34, True),
    "Salto_Inicio": (keyed([(0, IDLE0), (0.55, SQUAT), (1.0, PUSH)]), 9,
                     False),
    "Salto_Aire": (air, 24, True),
    "Salto_Caer": (keyed([(0, REACH), (0.35, LAND), (1.0, IDLE0)]), 15,
                   False),
    "Apuntar_Pistola": (aim_loop("pistol"), 60, True),
    "Apuntar_Rifle": (aim_loop("rifle"), 60, True),
}
# metros por segundo a los que los pies no patinan
SPEEDS = {"Caminar": 0.72 / (0.6 * 1.0), "Correr": 0.60 / (0.32 * 20 / FPS),
          "Agachado_Caminar": 0.60 / (0.64 * 34 / FPS)}

rig.animation_data_create()
for name, (fn, frames, _) in CLIPS.items():
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data.action = act
    last = {}
    for f in range(frames + 1):
        p, aim, breathe = fn(f / frames)
        apply(solve(p, aim, breathe), p, f, last)

for pb in rig.pose.bones:
    pb.rotation_quaternion, pb.location = (1, 0, 0, 0), (0, 0, 0)
rig.animation_data.action = None
