"""Muertes del godin con fisica real (3 variantes). Se ejecuta tras char_anim.py (mismo namespace).

En vez de poses a mano, se SIMULA la caida: un muneco de particulas (cadera, columna, cabeza, hombros, codos, munecas,
rodillas, tobillos, puntas) con gravedad, restricciones de longitud, limites de articulacion, rebote y friccion con el
suelo. Los musculos sostienen la pose de pie y se van apagando despues del golpe (cada parte a su ritmo), asi que el
cuerpo se dobla, cae, rebota, se arrastra y se asienta solo. Luego cada cuadro se convierte en rotaciones de los
mismos huesos de siempre: sirve para todos los personajes.

Muerte_1  tiro de frente: cae de espaldas
Muerte_2  tiro por la espalda: las piernas ceden y cae de rodillas y de cara
Muerte_3  tiro de costado con giro: se desploma de lado
Sin bucle; el ultimo cuadro es el cuerpo quieto en el suelo. Frente = -Y, izquierda = +X.
"""
import math
import random

from mathutils import Matrix, Vector

FRAMES_MUERTE = 72
SUB = 8                         # pasos de simulacion por cuadro
DT = 1.0 / (FPS * SUB)
G = Vector((0, 0, -9.8))
UPV, BACKV, FWDV = Vector((0, 0, 1)), Vector((0, 1, 0)), Vector((0, -1, 0))

NAMES = ["P", "HL", "HR", "C", "N", "HC", "SL", "SR", "EL", "ER", "WL", "WR",
         "KL", "KR", "AL", "AR", "TL", "TR"]
MASS = dict(P=3.0, HL=1.5, HR=1.5, C=3.0, N=0.7, HC=1.6, SL=1.0, SR=1.0, EL=0.5, ER=0.5, WL=0.4, WR=0.4,
            KL=1.0, KR=1.0, AL=0.8, AR=0.8, TL=0.3, TR=0.3)
RADIUS = dict(P=0.12, HL=0.09, HR=0.09, C=0.13, N=0.08, HC=0.13, SL=0.09, SR=0.09, EL=0.05, ER=0.05, WL=0.045,
              WR=0.045, KL=0.075, KR=0.075, AL=0.06, AR=0.06, TL=0.035, TR=0.035)


# ------------------------------------------------------------- marco de huesos
def frame(zdir, xhint):
    z = zdir.normalized()
    x = xhint - z * xhint.dot(z)
    if x.length < 1e-5:
        x = Vector((1, 0, 0)) if abs(z.x) < 0.9 else Vector((0, 1, 0))
        x = x - z * x.dot(z)
    x.normalize()
    return Matrix((x, z.cross(x), z)).transposed()


def sdelta(rd, rp, nd, npole):
    """delta() de char_anim, pero sin romperse cuando el eje y el polo quedan paralelos."""
    n = nd.normalized()
    if (npole - n * npole.dot(n)).length < 1e-4:
        npole = Vector((1, 0, 0)) if abs(n.x) < 0.9 else Vector((0, 1, 0))
    return delta(rd, rp, nd, npole)


def forward_kinematics(d, hips):
    pos = {"Root": Vector(), "Hips": Vector(hips)}
    for b in BONES:
        if b.name in ("Root", "Hips"):
            continue
        par = b.parent.name
        pos[b.name] = pos[par] + d[par] @ (HEAD_AT[b.name] - HEAD_AT[par])
    return pos


def particles_from_pose(d, hips):
    pos = forward_kinematics(d, hips)
    q = {"P": pos["Hips"], "C": pos["Chest"], "N": pos["Neck"]}
    head_len = BONES["Head"].tail_local - BONES["Head"].head_local
    q["HC"] = pos["Head"] + d["Head"] @ (head_len * 0.5)
    for s in "LR":
        q["S" + s], q["E" + s], q["W" + s] = pos["UpperArm_" + s], pos["LowerArm_" + s], pos["Hand_" + s]
        q["H" + s], q["K" + s], q["A" + s] = pos["UpperLeg_" + s], pos["LowerLeg_" + s], pos["Foot_" + s]
        q["T" + s] = pos["Toe_" + s]
    return {k: Vector(v) for k, v in q.items()}


def pose_from_particles(q):
    """Particulas -> rotaciones de mundo por hueso (mismo formato que solve())."""
    d = {"Root": Matrix.Identity(3)}
    d["Hips"] = frame(q["C"] - q["P"], q["HL"] - q["HR"])
    chest = frame(q["N"] - q["C"], q["SL"] - q["SR"])
    d["Chest"] = chest
    d["Spine"] = half(d["Hips"], chest)
    d["Head"] = frame(q["HC"] - q["N"], Vector(chest.col[0]))
    d["Neck"] = half(chest, d["Head"])
    pole_arm = chest @ BACKV
    pole_leg = d["Hips"] @ FWDV
    for s in "LR":
        sh, up, el, low, hand, fin, th = (n + s for n in (
            "Shoulder_", "UpperArm_", "Elbow_", "LowerArm_", "Hand_", "Fingers_", "Thumb_"))
        d[sh] = chest
        d[up] = sdelta(HEAD_AT[low] - HEAD_AT[up], BACKV, q["E" + s] - q["S" + s], pole_arm)
        d[low] = sdelta(HEAD_AT[hand] - HEAD_AT[low], BACKV, q["W" + s] - q["E" + s], pole_arm)
        d[el] = half(d[up], d[low])
        d[hand] = d[low]
        axis = FINGERS[s].cross(PALM_N[s]).normalized()
        d[fin] = d[hand] @ Matrix.Rotation(math.radians(30), 3, axis)
        taxis = (BONES[th].tail_local - HEAD_AT[th]).cross(PALM_N[s]).normalized()
        d[th] = d[hand] @ Matrix.Rotation(math.radians(8), 3, taxis)
        ul, kn, ll, ft, toe = (n + s for n in ("UpperLeg_", "Knee_", "LowerLeg_", "Foot_", "Toe_"))
        d[ul] = sdelta(HEAD_AT[ll] - HEAD_AT[ul], FWDV, q["K" + s] - q["H" + s], pole_leg)
        d[ll] = sdelta(HEAD_AT[ft] - HEAD_AT[ll], FWDV, q["A" + s] - q["K" + s], pole_leg)
        d[kn] = half(d[ul], d[ll])
        d[ft] = sdelta(HEAD_AT[toe] - HEAD_AT[ft], UPV, q["T" + s] - q["A" + s], d[ll] @ UPV)
        d[toe] = d[ft]
    return d


# ---------------------------------------------------------------- simulacion
STAND_D = solve(idle(0.0)[0], None, 0.0)
STAND = particles_from_pose(STAND_D, Vector((0.0, 0.0, 0.932)))
REL = {n: STAND[n] - STAND["P"] for n in NAMES}


def rest(a, b):
    return (STAND[a] - STAND[b]).length


RIGID = [("P", "HL"), ("P", "HR"), ("HL", "HR"), ("C", "SL"), ("C", "SR"), ("SL", "SR"), ("C", "N"), ("N", "SL"),
         ("N", "SR"), ("P", "C"), ("N", "HC"), ("SL", "EL"), ("SR", "ER"), ("EL", "WL"), ("ER", "WR"),
         ("HL", "KL"), ("HR", "KR"), ("KL", "AL"), ("KR", "AR"), ("AL", "TL"), ("AR", "TR"), ("KL", "TL"),
         ("KR", "TR"), ("HL", "C"), ("HR", "C"), ("P", "SL"), ("P", "SR")]
# (a, b, minimo, maximo) como fraccion de la distancia de pie: limites de flexion de la columna, el cuello y los brazos
RANGE = [("P", "N", 0.86, 1.01), ("HL", "SL", 0.90, 1.05), ("HR", "SR", 0.90, 1.05), ("HL", "SR", 0.92, 1.05),
         ("HR", "SL", 0.92, 1.05), ("HC", "C", 0.80, 1.02), ("HC", "SL", 0.80, 1.15), ("HC", "SR", 0.80, 1.15),
         ("SL", "WL", 0.25, 1.0), ("SR", "WR", 0.25, 1.0), ("HL", "AL", 0.18, 1.0), ("HR", "AR", 0.18, 1.0)]
# distancias minimas absolutas (que brazos y piernas no atraviesen el cuerpo)
MINDIST = [("WL", "C", 0.17), ("WR", "C", 0.17), ("EL", "C", 0.14), ("ER", "C", 0.14), ("WL", "P", 0.15),
           ("WR", "P", 0.15), ("KL", "KR", 0.13), ("AL", "AR", 0.11), ("WL", "WR", 0.08), ("HC", "WL", 0.16),
           ("HC", "WR", 0.16), ("TL", "TR", 0.08)]
RIGID_L = {(a, b): rest(a, b) for a, b in RIGID}
GROUPS = {"legs": ["P", "HL", "HR", "KL", "KR", "AL", "AR", "TL", "TR"], "torso": ["C", "SL", "SR", "N"],
          "head": ["HC"], "arms": ["EL", "ER", "WL", "WR"]}
GROUP_OF = {n: g for g, ns in GROUPS.items() for n in ns}
INV = {n: 1.0 / MASS[n] for n in NAMES}


def pull(pos, a, b, length):
    dv = pos[b] - pos[a]
    dist = dv.length or 1e-6
    corr = dv * ((dist - length) / dist)
    wa, wb = INV[a], INV[b]
    pos[a] += corr * (wa / (wa + wb))
    pos[b] -= corr * (wb / (wa + wb))


def simulate(kick, hold, frames=FRAMES_MUERTE):
    """kick = {"t": duracion, "acc": {particula: aceleracion}}; hold = {grupo: (t_ini, t_fin)} cuando ceden los musculos."""
    pos = {n: STAND[n].copy() for n in NAMES}
    prev = {n: STAND[n].copy() for n in NAMES}
    out = []
    for step in range(frames * SUB + 1):
        t = step * DT
        if step % SUB == 0:
            out.append({n: pos[n].copy() for n in NAMES})
            if step == frames * SUB:
                break
        calm = min(1.0, max(0.0, (t - 1.15) / 0.6))              # al final todo se aquieta
        damp = 0.9965 - 0.03 * calm
        for n in NAMES:
            v = (pos[n] - prev[n]) * damp
            if v.length > 9.0 * DT:                  # tope de velocidad: nada sale disparado
                v *= 9.0 * DT / v.length
            prev[n] = pos[n].copy()
            a = G.copy()
            if t < kick["t"] and n in kick["acc"]:
                a += kick["acc"][n]
            pos[n] = pos[n] + v + a * DT * DT
        for n in NAMES:                  # musculos: hacia la pose de pie, se apagan con el tiempo
            t0, t1 = hold[GROUP_OF[n]]
            k = 1.0 - smooth((t - t0) / (t1 - t0))
            if k <= 0:
                continue
            if n in ("P", "AL", "AR", "TL", "TR"):
                target = STAND[n]
            else:
                target = pos["P"] + REL[n]
            pos[n] = pos[n] + (target - pos[n]) * (0.22 * k)
        for _ in range(7):
            for (a, b), L in RIGID_L.items():
                pull(pos, a, b, L)
            for a, b, lo, hi in RANGE:
                L0 = rest(a, b)
                dist = (pos[b] - pos[a]).length
                target = min(max(dist, lo * L0), hi * L0)
                if target != dist:
                    pull(pos, a, b, target)
            for a, b, m in MINDIST:
                if (pos[b] - pos[a]).length < m:
                    pull(pos, a, b, m)
            hipsf = (pos["HL"] - pos["HR"]).cross(pos["C"] - pos["P"]).normalized()     # hacia el frente
            chf = (pos["SL"] - pos["SR"]).cross(pos["N"] - pos["C"]).normalized()
            for s in "LR":               # rodilla solo dobla hacia delante, codo hacia atras
                mid = (pos["H" + s] + pos["A" + s]) * 0.5
                off = (pos["K" + s] - mid).dot(hipsf)
                if off < 0.004:
                    pos["K" + s] += hipsf * (0.004 - off) * 0.6
                mid = (pos["S" + s] + pos["W" + s]) * 0.5
                off = (pos["E" + s] - mid).dot(chf)
                if off > -0.004:
                    pos["E" + s] += chf * (-0.004 - off) * 0.6
            thigh_up = (pos["HL"] + pos["HR"] - pos["KL"] - pos["KR"]).normalized()
            thigh_f = (pos["HL"] - pos["HR"]).cross(thigh_up).normalized()      # frente respecto a los muslos
            for top in ("N", "C"):       # la columna casi no se dobla hacia atras respecto a los muslos (sin "puente")
                v = pos[top] - pos["P"]
                back = -v.dot(thigh_f)
                lim = 0.18 * v.length
                if back > lim:
                    pos[top] += thigh_f * ((back - lim) * 0.6)
            for n in NAMES:              # suelo: rebote corto y friccion
                r = RADIUS[n]
                if pos[n].z < r:
                    vz = pos[n].z - prev[n].z
                    pos[n].z = r
                    prev[n].z = r + 0.18 * min(vz, 0.0)
                    prev[n].x = pos[n].x - (pos[n].x - prev[n].x) * 0.55
                    prev[n].y = pos[n].y - (pos[n].y - prev[n].y) * 0.55
    return out


def bake(name, samples):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data.action = act
    last = {}
    for f, q in enumerate(samples):
        hp = q["P"]
        apply(pose_from_particles(q), {"hx": hp.x, "hy": hp.y, "hz": hp.z}, f, last)


def kick(vecs, T):
    return {"t": T, "acc": {n: v / T for n, v in vecs.items()}}


# 1) tiro de frente: el pecho sale disparado hacia atras, las piernas ceden despues
K1 = kick({"C": Vector((0, 4.6, 0.9)), "N": Vector((0, 5.2, 1.1)), "HC": Vector((0, 4.4, 1.4)),
           "SL": Vector((0, 4.8, 0.7)), "SR": Vector((0, 4.8, 0.7)), "P": Vector((0, 1.0, 0))}, 0.22)
H1 = {"legs": (0.22, 0.55), "torso": (0.02, 0.16), "head": (0.0, 0.10), "arms": (0.0, 0.10)}
# 2) tiro por la espalda: el torso se va hacia delante mientras las piernas ceden pronto
K2 = kick({"C": Vector((0, -5.2, -0.6)), "N": Vector((0, -6.2, -1.0)), "HC": Vector((0, -5.8, -0.6)),
           "SL": Vector((0, -5.2, 0)), "SR": Vector((0, -5.2, 0))}, 0.5)
H2 = {"legs": (0.05, 0.26), "torso": (0.02, 0.14), "head": (0.02, 0.18), "arms": (0.0, 0.08)}
# 3) tiro de costado con giro
K3 = kick({"C": Vector((5.0, 0.5, 0.2)), "N": Vector((5.6, 0.5, 0.2)), "HC": Vector((5.4, -0.8, 0.5)),
           "SL": Vector((5.0, 3.5, 0.2)), "SR": Vector((5.0, -3.0, 0.2)), "P": Vector((1.0, 0, 0))}, 0.4)
H3 = {"legs": (0.12, 0.42), "torso": (0.02, 0.16), "head": (0.0, 0.12), "arms": (0.0, 0.10)}

SIMS = {"Muerte_1": (K1, H1), "Muerte_2": (K2, H2), "Muerte_3": (K3, H3)}
SAMPLES = {}
for name, (k, h) in SIMS.items():
    CLIPS[name] = (None, FRAMES_MUERTE, False)
    SAMPLES[name] = simulate(k, h)
    bake(name, SAMPLES[name])

for pb in rig.pose.bones:
    pb.rotation_quaternion, pb.location = (1, 0, 0, 0), (0, 0, 0)
rig.animation_data.action = None
