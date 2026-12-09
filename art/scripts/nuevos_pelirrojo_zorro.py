"""Dos personajes nuevos para el catalogo de Office Warfare (piezas separadas).

Se ejecuta DESPUES de char_modular.py (mismo namespace: usa Part, take, box, ball, cone, prism, loft,
toon_face, human_head, tube, weights_at, SRC_P, BASE_FACES, PARTS, CATALOG, rig).

Agrega estas piezas, cada una un nodo suelto con el mismo esqueleto de 30 huesos:
  Cabeza_pelirrojo   cabeza humana con pelo rojo, lentes de pasta y pecas
  Cabeza_zorro       cabeza de zorro (hocico, orejas, mejillas, cuello de pelo)
  Piernas_tanga      piernas desnudas con un calzon tipo tanga (color de tela elegible)
  Accesorio_cola_zorro  cola de zorro con punta blanca, pegada a la cadera
  Torso_desnudo      torso sin ropa (piel)           [apoyo para el furro]
  Zapatos_descalzo   pies descalzos (piel)           [apoyo para el furro]
Frente = -Y, izquierda = +X, metros, pies en z = 0.
"""
import math
import random

from mathutils.bvhtree import BVHTree

_bvh = BVHTree.FromPolygons(SRC_P, [tuple(ids) for ids, _, _, _ in BASE_FACES])


def surf(x, z, front=True, off=0.0, ray=0.7):
    """Punto de la piel del cuerpo base en (x, z), visto de frente o de espalda."""
    o = V((x, -ray if front else ray, z))
    d = V((0, 1 if front else -1, 0))
    loc, nor, _, _ = _bvh.ray_cast(o, d)
    if loc is None:
        return None
    if nor.dot(-d) < 0:
        nor = -nor
    return loc + nor * off


def ring_pt(t, z, off=0.0, scale=1.16):
    """Punto de la piel alrededor de la cadera (angulo t, 0 = frente)."""
    dirv = V((math.sin(t), -math.cos(t), 0))
    o = V((0, 0.006, z)) + V((dirv.x * 0.165 * scale, dirv.y * 0.11 * scale, 0))
    loc, nor, _, _ = _bvh.ray_cast(o, -dirv)
    if loc is None or abs(loc.x) > 0.22:
        return V((dirv.x * 0.165, 0.006 + dirv.y * 0.11, z)) + dirv * off
    if nor.dot(dirv) < 0:
        nor = -nor
    return loc + nor * off


# --------------------------------------------------------------- referencias del cuerpo base
_eyes = [c for ids, col, c, s in BASE_FACES if col == "ojo" and c.x > 0]
EYE = sum(_eyes, V()) / max(1, len(_eyes))          # centro del ojo izquierdo (x > 0)


# ================================================================ PELIRROJO
def head_pelirrojo(p):
    human_head(p, brows="#9a3f12", lips="#b8685a")
    take(p, "cabeza", lambda col, c, s: ("fijo", "#d6501a") if col == "pelo"
         and not (c.y < -0.098 and c.z < 1.70) else None)
    # pelo alborotado: copete y mechones sobre la coronilla (el craneo llega a z = 1.79)
    rng = random.Random(3)
    for x, y, z, r in [(0.0, -0.05, 1.80, 0.06), (0.055, -0.03, 1.795, 0.055), (-0.055, -0.03, 1.795, 0.055),
                       (0.088, 0.02, 1.765, 0.05), (-0.088, 0.02, 1.765, 0.05), (0.0, 0.06, 1.80, 0.065),
                       (0.045, 0.1, 1.77, 0.05), (-0.045, 0.1, 1.77, 0.05), (0.0, -0.09, 1.835, 0.045)]:
        ball(p, (x, y, z), r, rng.choice(("#d6501a", "#e2641f", "#c94716")), scale=(1, 1, 0.8), sub=1, flat=True)
    for x in (-1, 1):                                           # patillas
        box(p, (x * 0.1, -0.03, 1.665), (0.018, 0.05, 0.07), "#c94716")
    # flequillo
    for x, rot in [(-0.06, 14), (-0.02, 6), (0.025, -6), (0.065, -14)]:
        box(p, (x, -0.1, 1.762), (0.042, 0.03, 0.03), "#d6501a",
            rot=Matrix.Rotation(math.radians(rot), 3, "Y"))
    # lentes de pasta
    ex, ez = EYE.x, EYE.z
    yg = EYE.y - 0.014
    frame = "#1f1f2b"
    rad = 0.031
    cxs = ex + 0.014
    for sx in (-1, 1):
        cx = sx * cxs
        pts = [(cx + rad * math.cos(a), yg, ez + 0.004 + rad * 0.9 * math.sin(a))
               for a in [math.tau * i / 14 for i in range(14)]]
        for a_, b_ in zip(pts, pts[1:] + pts[:1]):
            cone(p, a_, b_, 0.0052, 0.0052, frame, seg=5)
        # patilla hacia la oreja
        cone(p, (cx + sx * rad, yg + 0.004, ez + 0.012), (sx * 0.099, yg + 0.1, ez + 0.014), 0.0045, 0.0045, frame, seg=5)
        # brillo del lente
        box(p, (cx - sx * 0.012, yg - 0.004, ez + 0.016), (0.012, 0.004, 0.005), "#ffffff")
    cone(p, (-cxs + rad, yg, ez + 0.014), (cxs - rad, yg, ez + 0.014), 0.005, 0.005, frame, seg=5)   # puente
    # pecas (mejillas y nariz)
    rng = random.Random(11)
    for sx in (-1, 1):
        for k in range(8):
            x = sx * rng.uniform(0.018, 0.082)
            z = ez - rng.uniform(0.018, 0.048)
            hit = surf(x, z, off=0.0005)
            if hit:
                ball(p, hit, rng.uniform(0.0035, 0.0052), rng.choice(("#a94d1b", "#b8592a", "#9a4218")),
                     scale=(1, 0.45, 1), sub=1, flat=True)
    for k in range(5):
        x, z = rng.uniform(-0.012, 0.012), rng.uniform(ez - 0.02, ez + 0.008)
        hit = surf(x, z, off=0.0005)
        if hit:
            ball(p, hit, 0.0035, "#a94d1b", scale=(1, 0.45, 1), sub=1, flat=True)


# ================================================================ ZORRO
FUR, FUR_D, CREAM, INK = "#e8782a", "#cf6119", "#fff1dc", "#2b1d17"


def head_zorro(p):
    # craneo
    loft(p, [(1.585, 0.05, 0.06, 0.012), (1.622, 0.105, 0.098, 0.012), (1.665, 0.148, 0.118, 0.012),
             (1.725, 0.15, 0.118, 0.012), (1.785, 0.122, 0.098, 0.01), (1.828, 0.055, 0.055, 0.008)],
         FUR, seg=12, flat=True)
    # cuello con collar de pelo blanco
    loft(p, [(1.50, 0.062, 0.064, 0.01), (1.55, 0.084, 0.08, 0.01), (1.60, 0.078, 0.078, 0.012)],
         CREAM, {"Neck": 1}, seg=10, flat=True)
    # hocico
    cone(p, (0, -0.075, 1.672), (0, -0.215, 1.655), 0.068, 0.028, CREAM, seg=8)
    cone(p, (0, -0.09, 1.708), (0, -0.2, 1.68), 0.046, 0.02, FUR, seg=8)
    ball(p, (0, -0.226, 1.662), 0.021, "#16100c", scale=(1.15, 0.85, 0.85), sub=1)
    # mejillas
    for sx in (-1, 1):
        for dz, ln in ((0.0, 0.07), (-0.03, 0.055)):
            cone(p, (sx * 0.13, -0.03, 1.655 + dz), (sx * (0.13 + ln), -0.075, 1.635 + dz), 0.034, 0.004, CREAM, seg=5)
    # ojos de caricatura
    toon_face(p, -0.108, 1.728, gap=0.058, r=0.027, mouth=None, brow="#7a3410")
    # orejas
    for sx in (-1, 1):
        prism(p, [(sx * 0.04, 1.79), (sx * 0.138, 1.782), (sx * 0.128, 1.985)], -0.028, 0.012, FUR)
        prism(p, [(sx * 0.062, 1.8), (sx * 0.112, 1.797), (sx * 0.108, 1.92)], -0.034, 0.0, CREAM)
        prism(p, [(sx * 0.118, 1.935), (sx * 0.14, 1.93), (sx * 0.129, 1.99)], -0.031, 0.015, INK)
    # mancha clara en la frente y copete
    ball(p, (0, -0.085, 1.79), 0.04, FUR_D, scale=(1, 0.6, 0.8), sub=1, flat=True)


# ================================================================ TANGA
def legs_tanga(p):
    take(p, "piernas", lambda col, c, s: SKIN)               # piel en cadera y piernas
    z0, z1 = 0.858, 0.985
    rows = 6
    # parche delantero (triangulo apuntando hacia abajo)
    grid = []
    for r in range(rows + 1):
        z = z0 + (z1 - z0) * r / rows
        hw = 0.013 + (z - z0) / (z1 - z0) * 0.092
        row = []
        for c in range(5):
            x = -hw + 2 * hw * c / 4
            hit = surf(x, z, off=0.006)
            row.append(hit or V((x, -0.1, z)))
        grid.append(row)
    pts, faces = [], []
    for row in grid:
        pts += row
    for r in range(rows):
        for c in range(4):
            a = r * 5 + c
            faces.append([a, a + 1, a + 6, a + 5])
    p.add(pts, faces, [weights_at(q) for q in pts], "tela", "#ffffff", flat=True)
    # tirantes que rodean la cadera (suben un poco hacia los costados)
    n = 22
    loop = []
    for i in range(n):
        t = math.tau * i / n
        loop.append(ring_pt(t, 0.985 + 0.02 * math.sin(t) ** 2, off=0.007))
    for a, b in zip(loop, loop[1:] + loop[:1]):
        cone(p, a, b, 0.0085, 0.0085, "#ffffff", weights_at(a), "tela", seg=5)
    # tira trasera que baja por el medio hacia la entrepierna
    back = []
    for r in range(5):
        z = 0.985 - r * 0.02
        hit = surf(0, z, front=False, off=0.006)
        if hit:
            back.append(hit)
    for a, b in zip(back, back[1:]):
        cone(p, a, b, 0.0085, 0.0075, "#ffffff", weights_at(a), "tela", seg=5)
    # moño decorativo en la parte de atras
    if back:
        ball(p, back[0] + V((0, 0.006, 0.004)), 0.012, "#ffffff", weights_at(back[0]), "tela", sub=1, flat=True)


# ================================================================ COLA
def acc_cola_zorro(p):
    pts = [(0, 0.098, 0.985), (0, 0.2, 0.955), (0.015, 0.325, 0.935), (0.03, 0.445, 0.965),
           (0.02, 0.545, 1.04), (0.0, 0.605, 1.14)]
    rad = [0.032, 0.058, 0.084, 0.094, 0.083, 0.06]
    tube(p, pts[:-1], rad[:-1], FUR, "Hips", seg=8)
    cone(p, pts[-2], pts[-1], rad[-2], rad[-1], FUR, "Hips", seg=8)
    ball(p, pts[-1], rad[-1], CREAM, "Hips", sub=1, flat=True)            # punta blanca
    cone(p, pts[-1], (0, 0.64, 1.225), 0.062, 0.006, CREAM, "Hips", seg=8)
    for q, rr in ((pts[3], 0.085), (pts[4], 0.073)):                       # franja oscura
        ball(p, V(q) + V((0, 0.02, 0.0)), rr * 0.6, FUR_D, "Hips", scale=(1, 1, 0.9), sub=1, flat=True)


# ================================================================ ESCUSADO
def acc_escusado(p):
    """Escusado de bano de mochila: tanque a la espalda, taza hacia atras con tapa y asiento."""
    white, seat, water = "#f4f4f0", "#c8905a", "#7ecbf0"
    straps(p)
    box(p, (0, 0.19, 1.30), (0.30, 0.12, 0.32), white, "Chest", taper=0.92)           # tanque
    box(p, (0, 0.19, 1.475), (0.335, 0.14, 0.03), "#e6eaee", "Chest")                    # tapa del tanque
    cone(p, (0, 0.19, 1.49), (0, 0.19, 1.51), 0.02, 0.02, "#b9bec6", "Chest", seg=8)      # boton
    cone(p, (0.15, 0.19, 1.42), (0.215, 0.19, 1.42), 0.008, 0.008, "#b9bec6", "Chest", seg=6)   # palanca
    ball(p, (0.22, 0.19, 1.42), 0.016, "#b9bec6", "Chest", sub=1)
    # taza
    loft(p, [(0.995, 0.05, 0.06, 0.34), (1.05, 0.095, 0.115, 0.335), (1.10, 0.135, 0.155, 0.335),
             (1.14, 0.14, 0.16, 0.335)], white, {"Spine": 1}, seg=12, flat=True)
    cone(p, (0, 0.22, 1.16), (0, 0.22, 1.01), 0.07, 0.085, white, {"Spine": 1}, seg=8)     # union con el tanque
    ring = [(0.152 * math.cos(a), 0.335 + 0.172 * math.sin(a)) for a in [math.tau * i / 16 for i in range(16)]]
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):                              # asiento
        cone(p, (x1, y1, 1.15), (x2, y2, 1.15), 0.02, 0.02, seat, {"Spine": 1}, seg=5)
    disc(p, (0, 0.335, 1.135), 0.1, water, normal=(0, 0, 1), thick=0.004, bone={"Spine": 1}, seg=12)
    # tapa levantada contra el tanque
    box(p, (0, 0.235, 1.28), (0.25, 0.018, 0.2), "#e6eaee", "Chest",
        rot=Matrix.Rotation(math.radians(-8), 3, "X"))
    # rollo de papel en el costado
    cone(p, (-0.215, 0.19, 1.25), (-0.15, 0.19, 1.25), 0.06, 0.06, "#fffdf5", "Chest", seg=10)
    cone(p, (-0.218, 0.19, 1.25), (-0.212, 0.19, 1.25), 0.02, 0.02, "#a9784a", "Chest", seg=6)


# ================================================================ CAJA DE HERRAMIENTAS
def acc_caja_herramientas(p):
    """Caja de herramientas roja de mochila, con asa, broches y herramientas asomando."""
    red, red_d, metal, dark = "#d62f2f", "#a82020", "#b9bec6", "#2b2b33"
    straps(p)
    box(p, (0, 0.19, 1.24), (0.36, 0.14, 0.22), red, "Chest", taper=0.95)               # cuerpo
    box(p, (0, 0.19, 1.365), (0.38, 0.155, 0.045), red_d, "Chest")                       # tapa
    box(p, (0, 0.19, 1.24), (0.375, 0.145, 0.012), dark, "Chest")                         # junta
    box(p, (0, 0.266, 1.24), (0.3, 0.008, 0.012), "#f2c200", "Chest")                    # franja amarilla
    for x in (-0.12, 0.12):                                                              # broches
        box(p, (x, 0.268, 1.285), (0.05, 0.012, 0.045), metal, "Chest")
        box(p, (x, 0.272, 1.285), (0.03, 0.006, 0.02), dark, "Chest")
    for x in (-0.18, 0.18):                                                              # esquineros
        for z in (1.135, 1.39):
            ball(p, (x, 0.19, z), 0.022, metal, "Chest", sub=1, flat=True)
    # asa arriba
    pts = [(-0.11, 0.19, 1.39), (-0.1, 0.19, 1.455), (0.0, 0.19, 1.485), (0.1, 0.19, 1.455), (0.11, 0.19, 1.39)]
    tube(p, pts, [0.014] * 5, dark, "Chest", seg=6)
    # herramientas que asoman por la tapa: martillo, llave inglesa y desarmador
    cone(p, (-0.13, 0.19, 1.37), (-0.17, 0.19, 1.62), 0.014, 0.014, "#c58a4a", "Chest", seg=6)       # mango martillo
    box(p, (-0.18, 0.19, 1.635), (0.09, 0.04, 0.035), "#8a8f96", "Chest", rot=Matrix.Rotation(math.radians(-9), 3, "Y"))
    cone(p, (0.14, 0.19, 1.37), (0.15, 0.19, 1.58), 0.012, 0.012, metal, "Chest", seg=6)              # llave
    cone(p, (0.15, 0.19, 1.58), (0.152, 0.19, 1.63), 0.026, 0.026, metal, "Chest", seg=8)
    cone(p, (0.04, 0.19, 1.37), (0.05, 0.19, 1.57), 0.011, 0.011, "#f2c200", "Chest", seg=6)         # desarmador
    cone(p, (0.05, 0.19, 1.57), (0.051, 0.19, 1.62), 0.006, 0.006, metal, "Chest", seg=5)
    # pegatina de advertencia y pata/asa lateral
    box(p, (0.0, 0.2635, 1.18), (0.09, 0.004, 0.05), "#f2c200", "Chest")
    box(p, (0.0, 0.266, 1.18), (0.05, 0.004, 0.012), dark, "Chest")


# ================================================================ GUITARRA ELECTRICA
def acc_guitarra(p):
    """Guitarra electrica colgada a la espalda con correa cruzada en el pecho; el mastil asoma sobre el hombro."""
    teal, wood, dark, metal, white = "#1fb5ad", "#c58a4a", "#2a1c14", "#c8ccd2", "#f7f7f2"
    a = math.radians(32)
    C = V((-0.03, 0, 1.0))                       # centro del cuerpo (x, -, z)
    R = Matrix.Rotation(a, 3, "Y")
    B = "Spine"

    def W(u, v, y):
        return V((C.x + u * math.cos(a) + v * math.sin(a), y, C.z - u * math.sin(a) + v * math.cos(a)))

    def O(pts):                                  # contorno local (u, v) -> (x, z)
        return [(W(u, v, 0).x, W(u, v, 0).z) for u, v in pts]

    body = [(-0.06, 0.21), (-0.115, 0.205), (-0.135, 0.15), (-0.115, 0.04), (-0.155, -0.04), (-0.15, -0.15),
            (-0.07, -0.205), (0.07, -0.205), (0.15, -0.15), (0.155, -0.04), (0.115, 0.03), (0.13, 0.19),
            (0.07, 0.215)]
    body.reverse()
    prism(p, O(body), 0.13, 0.178, teal, B)
    prism(p, O([(-0.1, 0.0), (-0.11, -0.12), (-0.04, -0.17), (0.05, -0.17), (0.11, -0.12), (0.1, 0.0)]),
          0.178, 0.1835, white, B)                                                    # golpeador
    for v in (-0.01, -0.075):                                                          # microfonos
        box(p, W(0, v, 0.19), (0.12, 0.012, 0.028), dark, B, rot=R)
        for u in (-0.04, 0, 0.04):
            ball(p, W(u, v, 0.197), 0.0045, metal, B, sub=1, flat=True)
    box(p, W(0, -0.145, 0.19), (0.1, 0.014, 0.03), metal, B, rot=R)                    # puente
    for u, v in ((0.09, -0.19), (0.06, -0.205)):                                       # perillas
        cone(p, W(u, v + 0.08, 0.185), W(u, v + 0.08, 0.205), 0.016, 0.014, dark, B, seg=8)
    cone(p, W(0.13, -0.13, 0.155), W(0.162, -0.13, 0.155), 0.01, 0.01, metal, B, seg=6)   # entrada de cable
    # mastil, diapason, trastes, cejuela y clavijero
    box(p, W(0, 0.55, 0.15), (0.05, 0.034, 0.7), wood, B, rot=R)
    box(p, W(0, 0.55, 0.1685), (0.044, 0.004, 0.68), dark, B, rot=R)
    for k in range(12):
        box(p, W(0, 0.23 + k * 0.047, 0.172), (0.046, 0.003, 0.004), metal, B, rot=R)
    for u in (-0.015, -0.005, 0.005, 0.015):
        box(p, W(u, 0.55, 0.174), (0.0015, 0.0015, 0.68), metal, B, rot=R)
    box(p, W(0, 0.935, 0.15), (0.058, 0.034, 0.13), teal, B, rot=R)                    # paleta
    for k in range(3):
        for sx in (-1, 1):
            cone(p, W(sx * 0.03, 0.89 + k * 0.04, 0.15), W(sx * 0.046, 0.89 + k * 0.04, 0.15), 0.007, 0.007,
                 metal, B, seg=6)
    # correa: sobre el hombro y cruzada en el pecho
    strap = "#2b2b33"
    box(p, (-0.135, 0.0, 1.495), (0.034, 0.22, 0.012), strap, {"Chest": 1})
    cone(p, (-0.135, 0.1, 1.49), W(-0.11, 0.2, 0.15), 0.015, 0.015, strap, B, seg=5)
    cone(p, (-0.135, -0.1, 1.49), (0.16, -0.11, 1.0), 0.016, 0.016, strap, B, seg=5)
    cone(p, (0.16, -0.11, 1.0), (0.16, 0.12, 0.96), 0.014, 0.014, strap, B, seg=5)
    cone(p, (0.16, 0.12, 0.96), W(0.13, -0.15, 0.15), 0.014, 0.014, strap, B, seg=5)


# ================================================================ RATON ELECTRICO
def acc_raton_electrico(p):
    """Voltio: ratoncito electrico amarillo (diseno original) sentado en el hombro izquierdo (+X),
    con cola de cable que termina en un enchufe y chispas flotando."""
    Y, YD, BELLY = "#ffd43b", "#e9b422", "#fff1a8"
    B = "Chest"
    cx, cy = 0.235, 0.0
    ball(p, (cx, cy, 1.545), 0.088, Y, B, scale=(1, 0.95, 1.05), sub=2, flat=True)                  # cuerpo
    ball(p, (cx, cy - 0.045, 1.54), 0.062, BELLY, B, scale=(1, 0.5, 1.1), sub=1, flat=True)           # panza
    ball(p, (cx, cy - 0.005, 1.665), 0.082, Y, B, scale=(1.12, 1.0, 0.95), sub=2, flat=True)          # cabeza
    for sx in (-1, 1):
        ball(p, (cx + sx * 0.072, cy + 0.0, 1.745), 0.056, Y, B, scale=(1, 0.32, 1.1), sub=1, flat=True)   # orejas redondas
        ball(p, (cx + sx * 0.072, cy - 0.012, 1.747), 0.036, "#ffb3c1", B, scale=(1, 0.2, 1.1), sub=1, flat=True)
        ball(p, (cx + sx * 0.032, cy - 0.074, 1.685), 0.0145, "#1b120d", B, scale=(1, 0.6, 1.15), sub=1)    # ojos
        ball(p, (cx + sx * 0.0345, cy - 0.083, 1.692), 0.0045, "#ffffff", B, sub=1)
        disc(p, (cx + sx * 0.06, cy - 0.072, 1.645), 0.02, "#ff7a3c", normal=(0, -1, 0), thick=0.006, bone=B, seg=10)  # cachetes
        ball(p, (cx + sx * 0.083, cy - 0.065, 1.74), 0.012, "#3a4ea8", B, sub=1, flat=True)               # arete de rayo (azul)
        ball(p, (cx + sx * 0.088, cy - 0.04, 1.4875), 0.028, YD, B, scale=(0.8, 1.2, 0.8), sub=1, flat=True)  # brazos
        ball(p, (cx + sx * 0.04, cy - 0.05, 1.468), 0.03, YD, B, scale=(1, 1.4, 0.8), sub=1, flat=True)       # pies
    ball(p, (cx, cy - 0.086, 1.656), 0.009, "#3a2414", B, sub=1)                                           # nariz
    box(p, (cx, cy - 0.084, 1.633), (0.012, 0.006, 0.01), "#ffffff", B)                                     # dientito
    for k in (-2, -1, 0, 1, 2):                                                                           # sonrisa
        box(p, (cx + k * 0.0075, cy - 0.083, 1.642 + k * k * 0.0012), (0.008, 0.006, 0.005), "#4a1410", B)
    for z in (1.585, 1.545):                                                                              # rayas de la espalda
        box(p, (cx, cy + 0.082, z), (0.1, 0.008, 0.012), "#8a5a1f", B)
    # cola de cable que cuelga por la espalda y termina en enchufe
    pts = [(cx - 0.01, cy + 0.075, 1.52), (cx - 0.03, cy + 0.14, 1.45), (0.17, 0.17, 1.33), (0.12, 0.172, 1.20),
           (0.11, 0.172, 1.13)]
    tube(p, pts, [0.012] * 5, "#2b2b33", B, seg=6)
    box(p, (0.11, 0.172, 1.105), (0.045, 0.02, 0.05), "#e8e8e8", B)
    for dx in (-0.012, 0.012):
        cone(p, (0.11 + dx, 0.172, 1.08), (0.11 + dx, 0.172, 1.045), 0.005, 0.005, "#c8ccd2", B, seg=5)
    # chispas flotando
    for x0, z0, sc in ((cx + 0.15, 1.72, 1.0), (cx + 0.17, 1.58, 0.7)):
        bolt = [(0.0, 0.07), (0.035, 0.07), (0.018, 0.035), (0.04, 0.035), (-0.005, -0.03), (0.0, 0.015), (-0.02, 0.015)]
        prism(p, [(x0 + u * sc, z0 + v * sc) for u, v in bolt], cy - 0.012, cy + 0.012, "#ffe94d", B)


# ================================================================ APOYO
def torso_desnudo(p):
    take(p, "torso", lambda col, c, s: SKIN)


def shoes_descalzo(p):
    take(p, "zapatos", lambda col, c, s: SKIN)


NEW_PIECES = [
    ("cabeza", "pelirrojo", "El Pelirrojo", head_pelirrojo, None),
    ("cabeza", "zorro", "Furro zorro", head_zorro, None),
    ("piernas", "tanga", "Tanga", legs_tanga, "#e83e8c"),
    ("accesorio", "cola_zorro", "Cola de zorro", acc_cola_zorro, None),
    ("accesorio", "escusado", "Escusado de baño", acc_escusado, None),
    ("accesorio", "caja_herramientas", "Caja de herramientas", acc_caja_herramientas, None),
    ("accesorio", "guitarra", "Guitarra eléctrica", acc_guitarra, None),
    ("accesorio", "raton_electrico", "Voltio, el ratón eléctrico", acc_raton_electrico, None),
    ("torso", "desnudo", "Sin camisa", torso_desnudo, None),
    ("zapatos", "descalzo", "Descalzo", shoes_descalzo, None),
]
for cat, pid, label, fn, color in NEW_PIECES:
    part = Part(f"{PREFIX[cat]}_{pid}")
    fn(part)
    PARTS[(cat, pid)] = part.build()
    CATALOG[cat].append((pid, label, fn, color))
NEW_TRIS = {f"{PREFIX[c]}_{i}": sum(len(q.vertices) - 2 for q in PARTS[(c, i)].data.polygons)
            for c, i, *_ in NEW_PIECES}
