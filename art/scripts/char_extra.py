"""Segunda tanda de piezas. char_modular.py la ejecuta antes del catalogo."""


def tube(p, pts, radii, color, bone="Head", seg=8):
    """Segmentos encadenados (antenas, mandibulas, asas)."""
    for (a, ra), (b, rb) in zip(zip(pts, radii), zip(pts[1:], radii[1:])):
        cone(p, a, b, ra, rb, color, bone, seg=seg)
    for q, r in zip(pts[1:-1], radii[1:-1]):
        ball(p, q, r, color, bone, sub=1)


def weights_at(pos):
    """Pesos del vertice del cuerpo base mas cercano."""
    q = V(pos)
    i = min(range(len(SRC_P)), key=lambda k: (SRC_P[k] - q).length_squared)
    return SRC_W[i]


def decals(p, count, where, colors_, r, seed, lift=0.004):
    """Manchas planas repartidas sobre la ropa (flores, lunares)."""
    rng = random.Random(seed)
    faces = []
    for ids, col, c, s in BASE_FACES:
        if where(col, c, s):
            n = (SRC_P[ids[1]] - SRC_P[ids[0]]).cross(
                SRC_P[ids[-1]] - SRC_P[ids[0]]).normalized()
            axis = V((0, 0, c.z))
            if s >= 0:
                side = math.copysign(1, c.x)
                o = V((S.x * side, S.y, S.z))
                a = V((A_.x * side, 0, A_.z))
                axis = o + a * (c - o).dot(a)
            elif c.z < 1.0:
                axis = V((math.copysign(0.095, c.x), 0, c.z))
            if n.dot(c - axis) < 0:
                n = -n
            faces.append((c, n))
    rng.shuffle(faces)
    for k, (c, n) in enumerate(faces[:count]):
        cone(p, c, c + n * lift, r, r * 0.9, colors_[k % len(colors_)],
             weights_at(c), seg=6)


# ================================================================ CABEZAS
def head_mantis(p):
    """Mantis religiosa: cabeza triangular, ojazos y mandibulas."""
    green, dark, pale = "#6fbf2a", "#3d7a14", "#b9e66a"
    # cabeza en triangulo invertido, mas honda arriba
    rings = [(1.585, 0.022, 0.03, -0.045), (1.625, 0.05, 0.055, -0.034),
             (1.675, 0.098, 0.068, -0.018), (1.725, 0.148, 0.072, -0.006),
             (1.765, 0.15, 0.066, 0.0), (1.795, 0.085, 0.05, 0.002),
             (1.812, 0.035, 0.028, 0.002)]
    loft(p, rings, green, seg=10, flat=True)
    loft(p, [(1.515, 0.062, 0.064, 0.008), (1.555, 0.055, 0.058, 0.004),
             (1.605, 0.042, 0.048, -0.022)], dark, {"Neck": 1}, seg=10,
         flat=True)                              # cuello de insecto
    # ojos compuestos en las esquinas
    for x in (-1, 1):
        ball(p, (x * 0.135, -0.028, 1.75), 0.066, "#d6e84a",
             scale=(0.85, 0.92, 1.12), sub=2, flat=True)
        ball(p, (x * 0.138, -0.088, 1.742), 0.017, "#1c2a06",
             scale=(0.8, 0.5, 1.3), sub=1)
        ball(p, (x * 0.15, -0.075, 1.775), 0.008, "#ffffff", sub=1)
    for x in (-0.018, 0.0, 0.018):              # ocelos en la frente
        ball(p, (x, -0.062, 1.792 - abs(x) * 0.4), 0.008, "#c0392b", sub=1)
    box(p, (0, -0.082, 1.70), (0.012, 0.012, 0.11), dark)     # quilla
    # mandibulas
    ball(p, (0, -0.095, 1.612), 0.026, pale, scale=(1.2, 0.8, 0.8), sub=1)
    for x in (-1, 1):
        tube(p, [(x * 0.026, -0.088, 1.622), (x * 0.036, -0.12, 1.592),
                 (x * 0.008, -0.13, 1.566)], [0.012, 0.009, 0.001], dark)
        tube(p, [(x * 0.045, -0.07, 1.628), (x * 0.078, -0.115, 1.608),
                 (x * 0.062, -0.14, 1.57)], [0.007, 0.006, 0.003], pale)
        # antenas largas
        tube(p, [(x * 0.032, -0.045, 1.80), (x * 0.075, -0.07, 1.90),
                 (x * 0.14, -0.05, 1.965), (x * 0.215, 0.0, 1.975)],
             [0.007, 0.005, 0.004, 0.002], dark, seg=6)


def head_taco(p):
    tortilla, edge = "#e8b45c", "#c8902f"
    half = [(math.cos(math.pi * i / 12) * 0.17,
             1.592 + math.sin(math.pi * i / 12) * 0.22) for i in range(13)]
    prism(p, half, -0.078, -0.052, tortilla)
    prism(p, half, 0.052, 0.078, tortilla)
    box(p, (0, 0, 1.592), (0.34, 0.15, 0.025), edge)
    rng = random.Random(31)
    for i in range(46):                          # relleno que se asoma
        a = math.pi * rng.uniform(0.06, 0.94)
        k = rng.uniform(0.82, 1.06)
        pos = (math.cos(a) * 0.16 * k, rng.uniform(-0.045, 0.045),
               1.592 + math.sin(a) * 0.215 * k)
        kind = rng.choice((("#6b3a1e", 0.03), ("#6b3a1e", 0.028),
                           ("#3fa32c", 0.026), ("#d62828", 0.019),
                           ("#f7d046", 0.016), ("#ffffff", 0.011)))
        ball(p, pos, kind[1], kind[0], sub=1, flat=True)
    for x, z in ((-0.1, 1.63), (0.11, 1.67), (-0.07, 1.76), (0.08, 1.75)):
        disc(p, (x, -0.078, z), 0.011, edge, thick=0.002)
    toon_face(p, -0.083, 1.70, gap=0.045, r=0.027, brow="#7a4a12")


def head_concha(p):
    bread, pink, line = "#d99a4e", "#f48fb1", "#d6557f"
    ball(p, (0, 0, 1.70), 0.15, bread, scale=(1.05, 0.88, 0.86))
    def hug(z):                                  # radios pegados al pan
        f = math.sqrt(max(0.04, 1 - ((z - 1.70) / 0.129) ** 2))
        return 0.1575 * f + 0.005, 0.132 * f + 0.005

    zs = (1.742, 1.772, 1.80, 1.82, 1.831)
    loft(p, [(z, *hug(z), 0) for z in zs], pink, seg=20)
    for k in range(-3, 4):                       # rayas de la costra
        pts = []
        for z in zs:
            rx, ry = hug(z)
            a = math.radians(k * 24 + (z - 1.742) * 380)
            pts.append((rx * math.sin(a), -ry * math.cos(a), z + 0.001))
        for side in (1, -1):
            tube(p, [(x, y * side, z) for x, y, z in pts], [0.005] * 5, line,
                 seg=6)
    toon_face(p, -0.131, 1.70, gap=0.046, r=0.027, brow="#8a4a1c")
    for x in (-0.09, 0.09):
        ball(p, (x, -0.108, 1.66), 0.016, "#f0707a", scale=(1.2, 0.4, 0.8))


def head_luchador(p):
    blue, gold, red = "#1747b5", "#f2c230", "#d4141c"
    human_head(p, brows=gold, lips="#a9645a", skin=("fijo", blue))
    for x in (-1, 1):
        ball(p, (x * 0.034, -0.1, 1.668), 0.027, gold, scale=(1.15, 0.25, 0.8))
        box(p, (x * 0.032, -0.1055, 1.668), (0.028, 0.004, 0.015), "#ffffff")
        box(p, (x * 0.032, -0.108, 1.668), (0.012, 0.003, 0.014), "#1b120d")
        for k in range(3):                       # llamas hacia las sienes
            cone(p, (x * (0.045 + k * 0.01), -0.097 + k * 0.012,
                     1.688 - k * 0.018),
                 (x * (0.095 + k * 0.002), -0.045 + k * 0.012,
                  1.74 - k * 0.032), 0.013, 0.001, red, seg=5)
    ball(p, (0, -0.096, 1.615), 0.03, "#d99f7c", mat="piel",
         scale=(1.15, 0.3, 0.7))
    box(p, (0, -0.107, 1.615), (0.036, 0.005, 0.007), "#7a2a22")
    cone(p, (0, -0.1, 1.70), (0, -0.075, 1.775), 0.02, 0.003, gold, seg=4)
    for z, y in ((1.775, -0.07), (1.795, -0.01), (1.785, 0.055),
                 (1.74, 0.1)):
        box(p, (0, y, z), (0.022, 0.06, 0.014), gold)


def head_taza(p):
    white, coffee = "#f4f1ea", "#3b1f0d"
    loft(p, [(1.575, 0.095, 0.095, 0), (1.595, 0.112, 0.112, 0),
             (1.825, 0.118, 0.118, 0), (1.84, 0.112, 0.112, 0)], white,
         seg=20)
    disc(p, (0, 0, 1.838), 0.1, coffee, normal=(0, 0, 1), thick=0.006,
         seg=20)
    disc(p, (-0.03, 0.01, 1.843), 0.03, "#a8713f", normal=(0, 0, 1),
         thick=0.003)
    tube(p, [(0.112, 0, 1.79), (0.175, 0, 1.775), (0.192, 0, 1.71),
             (0.172, 0, 1.65), (0.112, 0, 1.628)],
         [0.018] * 5, white)
    for i, (x, z) in enumerate(((-0.04, 1.885), (-0.015, 1.925),
                                (-0.038, 1.97), (0.045, 1.875),
                                (0.065, 1.915))):
        ball(p, (x, 0, z), 0.018 - i % 3 * 0.003, "#e9e6e0", sub=1, flat=True)
    toon_face(p, -0.121, 1.71, gap=0.042, r=0.025, brow="#5a3418")
    box(p, (0, -0.118, 1.79), (0.12, 0.004, 0.012), "#c62828")


def head_cactus(p):
    green, light, spine = "#2e8b3d", "#47a84f", "#f4f1d0"
    rings = [(1.57, 0.07, 0.07, 0), (1.62, 0.105, 0.1, 0),
             (1.75, 0.112, 0.108, 0), (1.84, 0.095, 0.092, 0),
             (1.885, 0.055, 0.055, 0), (1.90, 0.02, 0.02, 0)]
    loft(p, rings, green, seg=14, flat=True)
    for x in (-1, 1):
        h = 1.70 if x < 0 else 1.735
        tube(p, [(x * 0.1, 0, h), (x * 0.18, 0, h + 0.005),
                 (x * 0.185, 0, h + 0.11)], [0.034, 0.036, 0.028], light,
             seg=10)
        ball(p, (x * 0.185, 0, h + 0.11), 0.028, light, sub=1)
    rng = random.Random(47)
    for i in range(54):
        a = rng.uniform(0, math.tau)
        z = rng.uniform(1.61, 1.86)
        if abs(math.sin(a)) < 0.6 and math.cos(a) > 0 and 1.64 < z < 1.76:
            continue
        r = 0.108 - max(0.0, z - 1.78) * 0.4
        d = V((math.sin(a), -math.cos(a), 0))
        base_p = d * r + V((0, 0, z))
        cone(p, base_p, base_p + d * 0.028 + V((0, 0, 0.006)), 0.0035, 0.0,
             spine, seg=4)
    for k in range(7):
        a = math.tau * k / 7
        ball(p, (math.cos(a) * 0.03, math.sin(a) * 0.03, 1.905), 0.022,
             "#ec4899", scale=(1, 1, 0.55), sub=1)
    ball(p, (0, 0, 1.915), 0.015, "#ffd400", sub=1)
    toon_face(p, -0.112, 1.70, gap=0.04, r=0.025, brow="#1c5a26")


def head_tiburon(p):
    """El de Ventas."""
    skin, belly = "#5b7f99", "#e8eef2"
    ball(p, (0, -0.035, 1.715), 0.11, skin, scale=(1.05, 1.65, 0.82))
    ball(p, (0, -0.03, 1.665), 0.09, belly, scale=(1.05, 1.55, 0.6))
    ball(p, (0, -0.105, 1.668), 0.062, "#5a1218", scale=(1.2, 1.2, 0.35))
    for i in range(9):
        a = math.radians(-70 + i * 17.5)
        x, y = math.sin(a) * 0.072, -0.105 - math.cos(a) * 0.072
        cone(p, (x, y, 1.692), (x, y, 1.662), 0.009, 0.0, "#ffffff", seg=4)
        cone(p, (x * 0.93, y + 0.005, 1.643), (x * 0.93, y + 0.005, 1.668),
             0.008, 0.0, "#ffffff", seg=4)
    cone(p, (0, 0.02, 1.785), (0, 0.085, 1.915), 0.045, 0.002, skin, seg=4)
    for x in (-1, 1):
        ball(p, (x * 0.092, -0.1, 1.745), 0.026, "#ffffff",
             scale=(0.7, 1, 1))
        ball(p, (x * 0.108, -0.108, 1.745), 0.012, "#101418", sub=1)
        box(p, (x * 0.092, -0.108, 1.779), (0.02, 0.05, 0.01), "#2c4254",
            rot=Matrix.Rotation(math.radians(x * 14), 3, "Y"))
        cone(p, (x * 0.09, 0.03, 1.69), (x * 0.2, 0.09, 1.645), 0.03, 0.002,
             skin, seg=4)
        for k in range(3):
            box(p, (x * 0.112, 0.005 + k * 0.018, 1.70),
                (0.006, 0.005, 0.045), "#2c4254")


def head_alien(p):
    """El becario nuevo."""
    skin = "#9be0a8"
    loft(p, [(1.575, 0.036, 0.04, -0.03), (1.615, 0.058, 0.062, -0.025),
             (1.675, 0.105, 0.095, -0.012), (1.74, 0.145, 0.128, 0.004),
             (1.805, 0.138, 0.125, 0.012), (1.85, 0.095, 0.09, 0.014),
             (1.87, 0.04, 0.038, 0.014)], skin, seg=16)
    for x in (-1, 1):
        rot = Matrix.Rotation(math.radians(x * -24), 3, "Y")
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for v in bm.verts:
            v.co = V((x * 0.062, -0.11, 1.715)) + rot @ V(
                (v.co.x * 0.048, v.co.y * 0.018, v.co.z * 0.03))
        put(p, bm, "fijo", "#0b0f0c", "Head")
        ball(p, (x * 0.047, -0.128, 1.728), 0.008, "#ffffff", sub=1)
        tube(p, [(x * 0.06, 0.01, 1.85), (x * 0.11, 0.0, 1.94)],
             [0.006, 0.004], "#5aa86a", seg=6)
        ball(p, (x * 0.11, 0.0, 1.945), 0.018, "#ff5ecb", sub=1)
        ball(p, (x * 0.007, -0.11, 1.662), 0.004, "#2f6b3c", sub=1)
    box(p, (0, -0.103, 1.63), (0.032, 0.006, 0.006), "#2f6b3c")


def head_foco(p):
    """El de las ideas."""
    glass = "#ffe27a"
    ball(p, (0, 0, 1.765), 0.125, glass, scale=(1, 1, 1.02), sub=3)
    loft(p, [(1.625, 0.062, 0.062, 0), (1.665, 0.078, 0.078, 0)], glass,
         seg=16)
    for k, z in enumerate((1.575, 1.592, 1.609)):
        loft(p, [(z, 0.058, 0.058, 0), (z + 0.008, 0.07, 0.07, 0),
                 (z + 0.017, 0.058, 0.058, 0)], "#aab1ba", seg=16)
    tube(p, [(-0.035, -0.12, 1.80), (-0.018, -0.124, 1.84),
             (0, -0.126, 1.805), (0.018, -0.124, 1.84),
             (0.035, -0.12, 1.80)], [0.004] * 5, "#ff8a00", seg=5)
    toon_face(p, -0.12, 1.735, gap=0.042, r=0.025, brow="#a86a00")
    for a in range(-3, 4):
        an = math.radians(a * 27)
        cone(p, (math.sin(an) * 0.16, 0, 1.765 + math.cos(an) * 0.16),
             (math.sin(an) * 0.21, 0, 1.765 + math.cos(an) * 0.21),
             0.007, 0.004, "#ffd400", seg=5)


# ================================================================= TORSOS
def short_sleeves(p, extra=None):
    take(p, "torso", shirt_paint(sleeve=0.2, extra=extra))


def top_guayabera(p):
    short_sleeves(p)
    collar(p)
    line = "#b8bcc4"
    for x in (-0.07, -0.05, 0.05, 0.07):
        for z, y in ((1.43, -0.114), (1.37, -0.124), (1.31, -0.124),
                     (1.25, -0.12), (1.19, -0.113), (1.13, -0.106)):
            yy = y + 0.002 + abs(x) * 0.07
            box(p, (x, yy, z), (0.005, 0.004, 0.062), line, weights_at(
                (x, yy, z)))
    for z, w in ((1.33, 0.105), (1.145, 0.105)):
        for x in (-w, w):
            box(p, (x, -0.105 if z < 1.2 else -0.112, z),
                (0.05, 0.008, 0.006), line, weights_at((x, -0.11, z)))
    for z in (1.45, 1.38, 1.31, 1.24, 1.17, 1.11):
        ball(p, (0, -0.092 if z > 1.43 else -0.123 if z > 1.2 else -0.11, z),
             0.007, "#8a8f98", weights_at((0, -0.11, z)), sub=1)


def top_hawaiana(p):
    short_sleeves(p)
    collar(p)
    where = (lambda col, c, s: col == "camisa" and (s < 0 or s < 0.2))
    decals(p, 40, where, ("#ffd400", "#ffffff", "#ff7ab8", "#34c77b"), 0.024,
           5, 0.003)
    decals(p, 40, where, ("#ff8a00",), 0.007, 5, 0.006)


def top_mandil(p):
    take(p, "torso", shirt_paint())
    brown = "#7a4a26"
    vee(p, [(1.40, -0.128, 0.065, CH), (1.31, -0.1285, 0.08, CH),
            (1.24, -0.129, 0.1, SC), (1.15, -0.117, 0.12, {"Spine": 1}),
            (1.06, -0.114, 0.13, {"Hips": 0.6, "Spine": 0.4}),
            (0.96, -0.128, 0.14, {"Hips": 1}),
            (0.84, -0.13, 0.145, {"Hips": 0.5, "UpperLeg_L": 0.25,
                                  "UpperLeg_R": 0.25})], brown)
    for x in (-0.055, 0.055):
        box(p, (x, -0.112, 1.455), (0.018, 0.008, 0.11), brown, "Chest",
            rot=Matrix.Rotation(math.radians(-x * 260), 3, "Y"))
    box(p, (0, -0.134, 0.99), (0.15, 0.006, 0.075), "#5c3419", {"Hips": 1})
    for x, col in ((-0.04, "#ffd400"), (0.0, "#c62828"), (0.035, "#1b7fd1")):
        box(p, (x, -0.14, 1.04), (0.012, 0.006, 0.05), col, {"Hips": 1})


def top_supergodin(p):
    def extra(col, c, s):
        if col == "camisa" and s > 0.44:
            return ("fijo", "#c62828")
        return False
    take(p, "torso", shirt_paint(extra=extra))
    diamond = [(0, 1.255), (0.095, 1.375), (0.055, 1.43), (-0.055, 1.43),
               (-0.095, 1.375)]
    prism(p, diamond, -0.134, -0.118, "#ffd400", {"Chest": 1})
    red = "#c62828"
    for x, z, sx, sz in ((0.004, 1.395, 0.07, 0.016),
                         (-0.031, 1.355, 0.016, 0.075),
                         (0.004, 1.318, 0.058, 0.016),
                         (0.031, 1.334, 0.016, 0.034),
                         (0.017, 1.352, 0.034, 0.012)):
        box(p, (x, -0.137, z), (sx, 0.005, sz), red, "Chest")


# ================================================================ PIERNAS
def legs_cargo(p):
    take(p, "piernas", legs_paint(belt="#4a3a22"))
    for side, x in (("L", 1), ("R", -1)):
        w = {f"UpperLeg_{side}": 1}
        box(p, (x * 0.165, 0.0, 0.66), (0.022, 0.085, 0.11), "#ffffff", w,
            "tela")
        box(p, (x * 0.178, 0.0, 0.705), (0.008, 0.09, 0.028), "#2b2b22", w)


def legs_pijama(p):
    take(p, "piernas", legs_paint(belt=None))
    decals(p, 70, lambda col, c, s: col == "pantalon" and s < 0 and c.z < 1.0,
           ("#ffffff", "#ffe27a"), 0.016, 9, 0.003)


def legs_charro(p):
    take(p, "piernas", legs_paint(belt="#c9a227"))
    for side, x in (("L", 1), ("R", -1)):
        for i in range(15):
            z = 0.16 + i * 0.054
            r = 0.05 + max(0.0, z - 0.55) * 0.12
            pos = (x * (0.095 + r + 0.004), 0.0, z)
            ball(p, pos, 0.009, "#d9dde3", weights_at(pos), sub=1)


# ================================================================ ZAPATOS
def shoes_huaraches(p):
    leather = "#8a5a2b"
    shoe_base(p, lambda col, c, s: SKIN if c.z > 0.03 else ("tela", "#ffffff"))

    def deco(side, x):
        foot, toe = f"Foot_{side}", f"Toe_{side}"
        box(p, (x, -0.02, 0.012), (0.13, 0.14, 0.024), "#ffffff", foot, "tela")
        box(p, (x, -0.135, 0.012), (0.13, 0.09, 0.024), "#ffffff", toe, "tela")
        for y, z in ((-0.05, 0.07), (-0.085, 0.062), (-0.12, 0.052)):
            box(p, (x, y, z), (0.126, 0.018, 0.016), leather, foot)
        box(p, (x, 0.01, 0.092), (0.108, 0.02, 0.016), leather, foot)
    feet(deco)


def shoes_patines(p):
    shoe_base(p, lambda col, c, s: ("tela", "#ffffff"))

    def deco(side, x):
        foot, toe = f"Foot_{side}", f"Toe_{side}"
        loft_at(p, x, [(0.085, 0.058, 0.063), (0.16, 0.057, 0.06)],
                {f"LowerLeg_{side}": 0.7, foot: 0.3}, "tela")
        for y, bone in ((0.04, foot), (-0.03, foot), (-0.1, toe),
                        (-0.165, toe)):
            for sx in (-1, 1):
                cone(p, (x + sx * 0.058, y, 0.027),
                     (x + sx * 0.082, y, 0.027), 0.028, 0.028, "#ffd400",
                     bone, seg=10)
                cone(p, (x + sx * 0.082, y, 0.027),
                     (x + sx * 0.086, y, 0.027), 0.01, 0.01, "#333333",
                     bone, seg=8)
    feet(deco)


def shoes_payaso(p):
    shoe_base(p, lambda col, c, s: ("tela", "#ffffff"))

    def deco(side, x):
        toe, foot = f"Toe_{side}", f"Foot_{side}"
        ball(p, (x * 1.12, -0.2, 0.058), 0.1, "#ffffff", toe, "tela",
             scale=(0.85, 1.35, 0.58))
        box(p, (x * 1.12, -0.19, 0.008), (0.15, 0.27, 0.016), "#ffd400", toe)
        ball(p, (x, -0.075, 0.095), 0.025, "#ffd400", foot, sub=1)
    feet(deco)


# ============================================================= ACCESORIOS
def acc_ninguno(p):
    pass


def straps(p, color="#23272e"):
    for x in (-0.09, 0.09):
        for z, y, h in ((1.43, -0.116, 0.09), (1.34, -0.126, 0.1),
                        (1.25, -0.121, 0.1)):
            box(p, (x, y, z), (0.028, 0.01, h), color, weights_at((x, y, z)))
        box(p, (x, 0.0, 1.50), (0.03, 0.2, 0.012), color, {"Chest": 1})


def acc_mochila(p):
    straps(p)
    box(p, (0, 0.19, 1.27), (0.27, 0.13, 0.35), "#ffffff", "Chest", "tela",
        taper=0.85)
    box(p, (0, 0.262, 1.2), (0.2, 0.03, 0.15), "#23272e", "Chest")
    box(p, (0, 0.28, 1.255), (0.1, 0.008, 0.012), "#c8ccd2", "Chest")
    cone(p, (-0.05, 0.19, 1.445), (0.05, 0.19, 1.445), 0.012, 0.012,
         "#23272e", "Chest")


def acc_capa(p):
    """Capa de godin heroico (dos caras para verse por ambos lados)."""
    rows = [(1.485, 0.14, 0.108, {"Chest": 1}),
            (1.36, 0.175, 0.138, {"Chest": 1}),
            (1.18, 0.195, 0.145, {"Spine": 1}),
            (1.0, 0.215, 0.165, {"Hips": 1}),
            (0.8, 0.235, 0.19, {"Hips": 0.6, "UpperLeg_L": 0.2,
                                "UpperLeg_R": 0.2}),
            (0.58, 0.255, 0.215, {"Hips": 0.5, "UpperLeg_L": 0.25,
                                  "UpperLeg_R": 0.25})]
    cols = 5
    for layer, flip in ((0.0, False), (0.006, True)):
        verts, weights, faces = [], [], []
        for z, hw, y, w in rows:
            for i in range(cols):
                u = i / (cols - 1) * 2 - 1
                wave = 0.018 * (i % 2) * (1.485 - z)
                verts.append((u * hw, y + wave + layer - u * u * 0.025, z))
                weights.append(w)
        for k in range(len(rows) - 1):
            for i in range(cols - 1):
                a = k * cols + i
                f = (a, a + 1, a + cols + 1, a + cols)
                faces.append(f if flip else f[::-1])
        p.add(verts, faces, weights, "tela")
    for x in (-0.11, 0.11):
        ball(p, (x, -0.085, 1.48), 0.022, "#ffd400", "Chest", sub=1)


def acc_garrafon(p):
    straps(p, "#5c3419")
    water, cap = "#7cc4f0", "#f4f4f0"
    for z0, z1, r0, r1 in ((1.08, 1.11, 0.085, 0.105),
                           (1.11, 1.38, 0.105, 0.105),
                           (1.38, 1.43, 0.105, 0.04),
                           (1.43, 1.47, 0.035, 0.035)):
        cone(p, (0, 0.23, z0), (0, 0.23, z1), r0, r1, water, "Chest", seg=14)
    for z in (1.17, 1.25, 1.33):
        cone(p, (0, 0.23, z), (0, 0.23, z + 0.012), 0.11, 0.11, "#4aa6e0",
             "Chest", seg=14)
    cone(p, (0, 0.23, 1.47), (0, 0.23, 1.5), 0.042, 0.042, cap, "Chest")
    box(p, (0, 0.13, 1.16), (0.24, 0.03, 0.03), "#5c3419", "Chest")


def acc_cangurera(p):
    loft(p, [(1.035, 0.162, 0.115, 0.002), (1.07, 0.162, 0.115, 0.0)],
         "#23272e", {"Hips": 0.7, "Spine": 0.3}, seg=16, caps=False)
    box(p, (0.02, -0.14, 1.03), (0.19, 0.065, 0.095), "#ffffff",
        {"Hips": 1}, "tela", taper=0.85)
    box(p, (0.02, -0.176, 1.05), (0.15, 0.005, 0.008), "#c8ccd2", {"Hips": 1})


def acc_armadura(p):
    """Chaleco antibalas de carton."""
    card, tape = "#b9884f", "#d9b877"
    box(p, (0, -0.138, 1.29), (0.3, 0.022, 0.3), card, "Chest")
    box(p, (0, 0.14, 1.29), (0.3, 0.022, 0.3), card, "Chest")
    box(p, (0, -0.151, 1.3), (0.31, 0.004, 0.05), tape, "Chest")
    box(p, (0.0, -0.155, 1.375), (0.15, 0.004, 0.04), "#c62828", "Chest")
    for k in range(6):
        box(p, (-0.055 + k * 0.022, -0.158, 1.375), (0.012, 0.002, 0.022),
            "#ffffff", "Chest")
    for x in (-0.1, 0.1):
        box(p, (x, 0.0, 1.50), (0.045, 0.28, 0.016), tape, "Chest")
    for side, x in (("L", 1), ("R", -1)):
        box(p, (x * 0.235, 0.0, 1.455), (0.12, 0.14, 0.022), card,
            {f"Shoulder_{side}": 0.4, f"UpperArm_{side}": 0.6},
            rot=Matrix.Rotation(math.radians(x * 38), 3, "Y"))
    box(p, (0, -0.134, 1.1), (0.18, 0.02, 0.07), card, {"Spine": 1})


def acc_alas(p):
    """Alas de post-it."""
    colors_ = ("#ffe14d", "#ff8ac2", "#7de3a0", "#7cc4f0")
    rng = random.Random(61)
    for side in (-1, 1):
        for row, count in enumerate((3, 4, 4, 3, 2)):
            for i in range(count):
                x = side * (0.12 + i * 0.085 + row * 0.015)
                z = 1.55 - row * 0.095 + i * 0.045
                box(p, (x, 0.17 + i * 0.012, z), (0.082, 0.005, 0.082),
                    colors_[(i + row) % 4], "Chest",
                    rot=Matrix.Rotation(math.radians(rng.uniform(-16, 16)),
                                        3, "Y"))
    box(p, (0, 0.14, 1.36), (0.26, 0.025, 0.03), "#c8ccd2", "Chest")
