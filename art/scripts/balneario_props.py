"""Objetos sueltos del balneario (disfraces de Prop Hunt) y donde puede ir cada uno.

Lo ejecuta balneario_build.py en su mismo espacio de nombres. El frente de cada objeto mira a -Y.
"""
PALETTE.update({
    "plastico_blanco": ((0.78, 0.8, 0.82), 0.35), "plastico_negro": ((0.025, 0.027, 0.03), 0.35),
    "papel": ((0.88, 0.87, 0.82), 0.9), "carton": ((0.4, 0.25, 0.11), 0.85), "cinta": ((0.55, 0.4, 0.2), 0.3),
    "tela_azul": ((0.03, 0.09, 0.24), 0.95), "tela_roja": ((0.35, 0.018, 0.025), 0.9),
    "barro": ((0.38, 0.12, 0.05), 0.8), "verde_planta": ((0.03, 0.2, 0.035), 0.7),
    "oro": ((0.85, 0.55, 0.12), 0.25, 1.0), "morado": ((0.22, 0.05, 0.5), 0.45),
    "arena_mojada": ((0.5, 0.34, 0.16), 0.95), "sandia": ((0.01, 0.16, 0.02), 0.45),
    "costal": ((0.48, 0.34, 0.16), 0.95), "llama": ((1.0, 0.35, 0.02), 0.5, 0.0, (1.0, 0.3, 0.02)),
})


def torus(mat, x, y, z, R, r, seg=18, sides=8, mat2=None):
    """Dona acostada con base en z. mat2 alterna gajos (salvavidas)."""
    c = Vector((x, y, state["z"] + z + r))
    ring = lambda i, j: c + Vector((math.cos(i / seg * math.tau) * (R + math.cos(j / sides * math.tau) * r),
                                    math.sin(i / seg * math.tau) * (R + math.cos(j / sides * math.tau) * r),
                                    math.sin(j / sides * math.tau) * r))
    for i in range(seg):
        verts = [ring(i, j) for j in range(sides)] + [ring(i + 1, j) for j in range(sides)]
        faces = [(j, sides + j, sides + (j + 1) % sides, (j + 1) % sides) for j in range(sides)]
        push(mat2 if mat2 and (i * 6 // seg) % 2 else mat, verts, faces, smooth=True)


def rod(mat, a, b, r=0.025):
    """Barra entre dos puntos."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    seg = 6
    verts = [p + (u * math.cos(i / seg * math.tau) + v * math.sin(i / seg * math.tau)) * r for p in (a, b) for i in range(seg)]
    push(mat, verts, [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)], smooth=True)


# ------------------------------------------------------------------ flotadores
def donut(color, mat2=None):
    def build():
        torus(color, 0, 0, 0, 0.45, 0.17, mat2=mat2)
    return build


def flamingo():
    torus("rosa", 0, 0, 0, 0.42, 0.17)
    for i in range(7):
        k = i / 6
        ball("rosa", 0, 0.45 - 0.2 * math.sin(k * math.pi), 0.3 + k * 0.75, 0.12 - 0.015 * k)
    ball("rosa", 0, 0.34, 1.12, 0.15)
    box("amarillo", 0, 0.16, 1.07, 0.09, 0.16, 0.08)
    box("negro_mate", 0, 0.08, 1.04, 0.08, 0.07, 0.07)
    ball("negro_mate", 0.1, 0.26, 1.17, 0.03)
    ball("negro_mate", -0.1, 0.26, 1.17, 0.03)


def crocodile():
    box("verde", 0, 0, 0, 0.6, 1.5, 0.28)
    box("verde", 0, -1.0, 0.02, 0.46, 0.55, 0.22)
    box("blanco", 0, -1.2, 0.0, 0.4, 0.16, 0.03)
    for s in (-1, 1):
        ball("blanco", 0.15 * s, -0.86, 0.3, 0.09)
        ball("negro_mate", 0.15 * s, -0.93, 0.32, 0.04)
        for y in (-0.45, 0.45):
            box("verde", 0.4 * s, y, 0, 0.22, 0.2, 0.14)
    for i in range(6):
        box("amarillo", 0, -0.55 + i * 0.26, 0.28, 0.1, 0.12, 0.09)
    cyl("verde", 0, 1.0, 0.14, 0.18, 0.6, 8, axis="Y")


def air_mattress():
    for i in range(5):
        cyl("turquesa" if i % 2 else "amarillo", -0.36 + i * 0.18, 0, 0.1, 0.1, 1.7, 10, axis="Y")
    cyl("turquesa", 0, 0.9, 0.17, 0.13, 0.8, 10, axis="X")


def beach_ball():
    ball("blanco", 0, 0, 0.3, 0.3)
    for i, color in enumerate(("rojo", "azul", "amarillo")):
        a = i * math.tau / 3
        ball(color, math.cos(a) * 0.06, math.sin(a) * 0.06, 0.3, 0.27)


def lifebuoy_stand():
    for x in (-0.4, 0.4):
        box("blanco", x, 0, 0, 0.08, 0.08, 1.35)
    box("blanco", 0, 0, 1.28, 0.9, 0.08, 0.08)
    c = Vector((0, -0.08, state["z"] + 0.85))
    for i in range(16):
        a, b = i / 16 * math.tau, (i + 1) / 16 * math.tau
        rod("rojo" if (i // 2) % 2 else "blanco", c + Vector((math.cos(a) * 0.3, 0, math.sin(a) * 0.3)), c + Vector((math.cos(b) * 0.3, 0, math.sin(b) * 0.3)), 0.07)


# ------------------------------------------------------------------- descanso
def lounger(color):
    def build():
        box(color, 0, -0.2, 0.32, 0.7, 1.25, 0.08)
        box(color, 0, 0.62, 0.53, 0.7, 0.62, 0.08, rx=38)
        for x in (-0.32, 0.32):
            for y in (-0.72, 0.4):
                box("plastico_blanco", x, y, 0, 0.07, 0.07, 0.32)
            box("plastico_blanco", x, 0, 0.26, 0.06, 1.75, 0.06)
    return build


def plastic_chair(color):
    def build():
        for x in (-0.22, 0.22):
            for y in (-0.22, 0.22):
                box(color, x, y, 0, 0.06, 0.06, 0.44)
        box(color, 0, 0, 0.44, 0.52, 0.52, 0.05)
        box(color, 0, 0.25, 0.49, 0.52, 0.05, 0.44, rx=-8)
        for x in (-0.27, 0.27):
            box(color, x, 0, 0.66, 0.05, 0.46, 0.05)
    return build


def plastic_table():
    cyl("plastico_blanco", 0, 0, 0.7, 0.55, 0.05, 20)
    cyl("plastico_blanco", 0, 0, 0.04, 0.05, 0.66, 8)
    cyl("plastico_blanco", 0, 0, 0, 0.32, 0.04, 14)
    cyl("naranja", 0.2, 0.1, 0.75, 0.05, 0.16, 8)
    cyl("amarillo", -0.18, -0.12, 0.75, 0.05, 0.14, 8)


def umbrella(color):
    def build():
        cyl("plastico_blanco", 0, 0, 0, 0.3, 0.08, 14)
        cyl("metal", 0, 0, 0.08, 0.035, 2.05, 8)
        n = 10
        for i in range(n):
            a, b = i / n * math.tau, (i + 1) / n * math.tau
            tri_prism(color if i % 2 else "blanco", [(0, 0, 2.3), (math.cos(a) * 1.05, math.sin(a) * 1.05, 1.92), (math.cos(b) * 1.05, math.sin(b) * 1.05, 1.92)], 0.02)
    return build


def towel_rack():
    for x in (-0.6, 0.6):
        rod("metal", (x, -0.25, 0), (x, 0, 1.15))
        rod("metal", (x, 0.25, 0), (x, 0, 1.15))
    rod("metal", (-0.65, 0, 1.15), (0.65, 0, 1.15), 0.03)
    for x, color in ((-0.34, "rojo"), (0.08, "turquesa"), (0.44, "amarillo")):
        box(color, x, -0.05, 0.5, 0.32, 0.03, 0.68, rx=-4)
        box(color, x, 0.05, 0.72, 0.32, 0.03, 0.46, rx=4)


def towel_pile():
    for i, color in enumerate(("blanco", "turquesa", "blanco", "rosa", "blanco", "amarillo")):
        box(color, rng.uniform(-.02, .02), rng.uniform(-.02, .02), i * 0.09, 0.62, 0.44, 0.085, rz=rng.uniform(-5, 5))


def backpack_pile():
    for x, y, z, color in ((-0.25, 0, 0, "azul"), (0.25, 0.05, 0, "rojo"), (0.0, -0.02, 0.4, "negro_mate")):
        box(color, x, y, z, 0.44, 0.3, 0.42, rz=rng.uniform(-15, 15))
        box("metal_oscuro", x, y - 0.17, z + 0.06, 0.28, 0.06, 0.18)


def suitcase():
    box("morado", 0, 0, 0.08, 0.55, 0.32, 0.75)
    for x in (-0.2, 0.2):
        cyl("negro_mate", x, 0, 0.05, 0.05, 0.06, 8, axis="X")
        box("metal", x * 0.5, 0, 0.83, 0.03, 0.03, 0.22)
    box("metal_oscuro", 0, 0, 1.04, 0.24, 0.05, 0.04)


# --------------------------------------------------------------------- comida
def cooler(color):
    def build():
        box(color, 0, 0, 0, 0.75, 0.45, 0.42)
        box("plastico_blanco", 0, 0, 0.42, 0.79, 0.49, 0.1)
        for x in (-0.41, 0.41):
            box("metal_oscuro", x, 0, 0.3, 0.05, 0.22, 0.05)
    return build


def portable_grill():
    for x in (-0.3, 0.3):
        rod("metal_oscuro", (x, -0.22, 0), (x * 0.7, -0.1, 0.72))
        rod("metal_oscuro", (x, 0.22, 0), (x * 0.7, 0.1, 0.72))
    cyl("negro_mate", 0, 0, 0.84, 0.28, 0.8, 14, axis="X")
    box("metal", 0, 0, 1.09, 0.7, 0.42, 0.02)
    for i in range(4):
        cyl("barro", -0.22 + i * 0.15, 0, 1.14, 0.032, 0.3, 8, axis="Y")


def paleta_cart():
    box("rosa", 0, 0, 0.35, 1.1, 0.65, 0.62)
    box("plastico_blanco", 0, 0, 0.97, 1.14, 0.69, 0.08)
    for x in (-0.38, 0.38):
        cyl("negro_mate", x, -0.36, 0.26, 0.26, 0.08, 14, axis="Y")
        cyl("negro_mate", x, 0.36, 0.26, 0.26, 0.08, 14, axis="Y")
    rod("metal", (0.55, -0.25, 0.9), (0.82, -0.25, 1.05))
    rod("metal", (0.55, 0.25, 0.9), (0.82, 0.25, 1.05))
    rod("metal", (0.82, -0.25, 1.05), (0.82, 0.25, 1.05))
    cyl("metal", -0.2, 0, 1.05, 0.03, 1.0, 8)
    cyl("amarillo", -0.2, 0, 2.0, 0.75, 0.22, 12, r2=0.05)
    sign("PALETAS", 0, -0.35, 0.68, "S", 0.2, "blanco", None)


def corn_cart():
    box("verde", 0, 0, 0.5, 1.0, 0.6, 0.38)
    for x in (-0.4, 0.4):
        box("metal", x, 0, 0, 0.06, 0.06, 0.5)
        cyl("negro_mate", x, -0.34, 0.22, 0.22, 0.07, 12, axis="Y")
    cyl("metal", -0.22, 0, 0.88, 0.22, 0.3, 14)
    for i in range(5):
        cyl("amarillo", 0.14 + (i % 3) * 0.13, -0.1 + (i % 2) * 0.2, 0.92, 0.05, 0.28, 8, axis="Y")
    sign("ELOTES", 0, -0.32, 0.69, "S", 0.18, "amarillo", None)


def soda_crates():
    for k in range(3):
        z = k * 0.28
        box("rojo", 0, 0, z, 0.56, 0.38, 0.2)
        for i in range(4):
            for j in range(3):
                cyl("cafe" if (i + j + k) % 3 else "naranja", -0.19 + i * 0.125, -0.11 + j * 0.11, z + 0.1, 0.035, 0.18, 6)
    PALETTE.setdefault("cafe", ((0.05, 0.018, 0.006), 0.15))


def fruit_table():
    box("madera", 0, 0, 0.7, 1.2, 0.7, 0.06)
    for x in (-0.52, 0.52):
        for y in (-0.28, 0.28):
            box("metal_oscuro", x, y, 0, 0.06, 0.06, 0.7)
    box("rojo", 0, 0, 0.62, 1.22, 0.72, 0.08)
    ball("sandia", -0.3, 0, 0.96, 0.2, 0.85)
    for i in range(3):
        tri_prism("rojo", [(0.05 + i * 0.18, -0.15, 0.77), (0.2 + i * 0.18, -0.15, 0.77), (0.125 + i * 0.18, -0.12, 0.98)], 0.1)
    for i in range(6):
        ball("naranja" if i % 2 else "amarillo", 0.05 + (i % 3) * 0.15, 0.14 + (i // 3) * 0.1, 0.82, 0.065)


def gas_tank():
    cyl("metal", 0, 0, 0.06, 0.2, 0.62, 14)
    ball("metal", 0, 0, 0.68, 0.2, 0.55)
    cyl("metal_oscuro", 0, 0, 0, 0.16, 0.07, 12)
    cyl("rojo", 0, 0, 0.76, 0.05, 0.1, 8)


def jug_dispenser():
    water_cooler(0, 0)


# --------------------------------------------------------- limpieza y servicio
def trash_barrel(color):
    def build():
        cyl(color, 0, 0, 0, 0.28, 0.82, 16, r2=0.32)
        cyl("metal_oscuro", 0, 0, 0.82, 0.34, 0.07, 16)
        ball("metal_oscuro", 0, 0, 0.88, 0.28, 0.35)
        box("negro_mate", 0, -0.27, 0.9, 0.2, 0.05, 0.07)
    return build


def wet_sign():
    for s in (-1, 1):
        box("amarillo", 0, 0.1 * s, 0, 0.36, 0.03, 0.66, rx=15 * s)
    sign("CUIDADO\nPISO\nMOJADO", 0, -0.14, 0.35, "S", 0.065, "negro_mate", None)


def mop_bucket():
    cyl("amarillo", 0, 0, 0, 0.2, 0.32, 14, r2=0.24)
    cyl("agua", 0, 0, 0.28, 0.21, 0.02, 14)
    rod("madera", (0.02, 0, 0.1), (0.32, 0.05, 1.45))
    for i in range(7):
        rod("blanco", (0.02, 0, 0.18), (-0.08 + i * 0.03, -0.06 + (i % 3) * 0.06, 0.05), 0.016)


def hose():
    for k in range(4):
        torus("verde", 0, 0, k * 0.07, 0.34 - k * 0.025, 0.04, 20, 6)
    rod("verde", (0.3, 0, 0.1), (0.55, -0.2, 0.06), 0.04)
    cyl("metal", 0.58, -0.22, 0.02, 0.05, 0.12, 8)


def ladder():
    for x in (-0.28, 0.28):
        rod("metal", (x, -0.35, 0), (x, 0, 1.55), 0.035)
        rod("metal", (x, 0.35, 0), (x, 0, 1.55), 0.035)
    for k in range(4):
        z = 0.3 + k * 0.32
        box("metal", 0, -0.35 + z * 0.226, z, 0.56, 0.12, 0.04)


# -------------------------------------------------------- juegos y team building
def ball_basket():
    cyl("metal_oscuro", 0, 0, 0, 0.36, 0.55, 14, r2=0.42)
    for i, (x, y, z) in enumerate(((-0.17, -0.1, 0.66), (0.18, -0.06, 0.66), (0.0, 0.18, 0.66), (0.02, 0.0, 0.9))):
        ball(("blanco", "amarillo", "azul", "blanco")[i], x, y, z, 0.16)


def sand_castle():
    box("arena_mojada", 0, 0, 0, 0.8, 0.8, 0.22)
    for x in (-0.3, 0.3):
        for y in (-0.3, 0.3):
            cyl("arena_mojada", x, y, 0.22, 0.13, 0.28, 10)
            cyl("arena_mojada", x, y, 0.5, 0.14, 0.16, 10, r2=0.01)
    cyl("arena_mojada", 0, 0, 0.22, 0.18, 0.44, 12)
    rod("madera", (0, 0, 0.6), (0, 0, 0.98), 0.012)
    tri_prism("rojo", [(0, 0, 0.98), (0.24, 0, 0.9), (0, 0, 0.82)], 0.012)


def bucket_shovel():
    cyl("azul", 0, 0, 0, 0.17, 0.32, 14, r2=0.22)
    rod("amarillo", (-0.22, 0, 0.3), (0, 0, 0.52), 0.015)
    rod("amarillo", (0.22, 0, 0.3), (0, 0, 0.52), 0.015)
    rod("rojo", (0.32, -0.05, 0.02), (0.1, -0.02, 0.5), 0.022)
    box("rojo", 0.35, -0.06, 0, 0.16, 0.13, 0.05)


def race_sacks():
    for x, y in ((-0.28, 0), (0.25, 0.08), (0.02, -0.28)):
        cyl("costal", x, y, 0, 0.2, 0.5, 10, r2=0.24)
        torus("costal", x, y, 0.47, 0.2, 0.05, 12, 6)


def sport_cones():
    for x, y in ((-0.35, -0.1), (0.05, 0.2), (0.36, -0.15)):
        box("negro_mate", x, y, 0, 0.28, 0.28, 0.03)
        cyl("naranja", x, y, 0.03, 0.11, 0.42, 12, r2=0.025)
        cyl("blanco", x, y, 0.18, 0.075, 0.07, 12, r2=0.062)


def tires():
    for k in range(3):
        torus("negro_mate", rng.uniform(-.04, .04), rng.uniform(-.04, .04), k * 0.2, 0.33, 0.11, 18, 8)


def podium():
    for x, h, number, color in ((0, 0.75, "1", "oro"), (-0.55, 0.52, "2", "metal"), (0.55, 0.36, "3", "barro")):
        box("plastico_blanco", x, 0, 0, 0.52, 0.55, h)
        box(color, x, 0, h, 0.54, 0.57, 0.05)
        sign(number, x, -0.28, h * 0.55, "S", 0.24, "azul", None)


def trophy():
    box("madera_oscura", 0, 0, 0, 0.5, 0.5, 0.55)
    box("oro", 0, 0, 0.55, 0.24, 0.24, 0.06)
    cyl("oro", 0, 0, 0.61, 0.04, 0.16, 8)
    cyl("oro", 0, 0, 0.77, 0.08, 0.32, 14, r2=0.2)
    for s in (-1, 1):
        rod("oro", (0.12 * s, 0, 0.84), (0.28 * s, 0, 0.96), 0.022)
        rod("oro", (0.28 * s, 0, 0.96), (0.19 * s, 0, 1.05), 0.022)
    sign("EMPLEADO\nDEL MES", 0, -0.26, 0.3, "S", 0.07, "oro", None)


def flipchart():
    for x in (-0.38, 0.38):
        rod("metal", (x, -0.18, 0), (x * 0.9, 0, 1.75))
    rod("metal", (0, 0.45, 0), (0, 0, 1.7))
    box("papel", 0, -0.06, 0.82, 0.8, 0.04, 0.92)
    sign("DINÁMICA 4:\nconfía en\ntu compañero", 0, -0.08, 1.36, "S", 0.085, "azul", None)
    rod("rojo", (-0.26, -0.095, 0.95), (0.26, -0.095, 1.15), 0.01)


def speaker():
    box("negro_mate", 0, 0, 0.06, 0.52, 0.4, 0.85)
    cyl("metal_oscuro", 0, -0.21, 0.34, 0.18, 0.04, 14, axis="Y")
    cyl("metal_oscuro", 0, -0.21, 0.7, 0.09, 0.04, 12, axis="Y")
    box("metal", 0, 0, 0.91, 0.28, 0.07, 0.07)
    for x in (-0.2, 0.2):
        box("metal_oscuro", x, 0, 0, 0.07, 0.36, 0.06)


def gift_boxes():
    for x, y, z, s, color, ribbon in ((-0.22, 0, 0, 0.48, "rojo", "oro"), (0.28, 0.06, 0, 0.36, "azul", "blanco"), (-0.18, 0, 0.48, 0.3, "verde", "rojo")):
        box(color, x, y, z, s, s, s)
        box(ribbon, x, y, z, s * 0.16, s * 1.02, s * 1.01)
        box(ribbon, x, y, z, s * 1.02, s * 0.16, s * 1.01)


def pinata():
    z = 2.15
    rod("papel", (0, 0, z + 0.2), (0, 0, z + 0.75), 0.008)
    ball("rosa", 0, 0, z, 0.24)
    for i, color in enumerate(("amarillo", "turquesa", "naranja", "morado", "verde", "rojo", "azul")):
        a = i / 6 * math.tau
        d = Vector((math.cos(a), 0, math.sin(a))) if i < 6 else Vector((0, -1, 0))
        base, tip = Vector((0, 0, z)) + d * 0.2, Vector((0, 0, z)) + d * 0.55
        for k in range(6):
            p = base.lerp(tip, k / 6)
            ball(color, p.x, p.y, p.z, 0.095 * (1 - k / 7))


# --------------------------------------------------------------------- jardin
def pot_palm():
    cyl("barro", 0, 0, 0, 0.2, 0.42, 12, r2=0.28)
    cyl("tronco", 0, 0, 0.4, 0.05, 0.6, 8)
    for i in range(7):
        a = i / 7 * math.tau
        side = Vector((-math.sin(a), math.cos(a), 0)) * 0.1
        mid = Vector((math.cos(a) * 0.3, math.sin(a) * 0.3, 1.18))
        for s in (side, -side):
            tri_prism("hoja" if i % 2 else "hoja_clara", [(0, 0, 1.0), tuple(mid + s), (math.cos(a) * 0.6, math.sin(a) * 0.6, 0.88)], 0.015)


def cactus():
    cyl("barro", 0, 0, 0, 0.2, 0.32, 12, r2=0.26)
    cyl("verde_planta", 0, 0, 0.3, 0.12, 0.75, 10)
    ball("verde_planta", 0, 0, 1.05, 0.12)
    for s, z in ((-1, 0.62), (1, 0.75)):
        rod("verde_planta", (0, 0, z), (0.24 * s, 0, z), 0.065)
        rod("verde_planta", (0.24 * s, 0, z), (0.24 * s, 0, z + 0.3), 0.065)
        ball("verde_planta", 0.24 * s, 0, z + 0.3, 0.065)


def garden_flamingo():
    cyl("metal_oscuro", 0, 0, 0, 0.18, 0.03, 12)
    rod("rosa", (0.05, 0, 0.02), (0.05, 0, 0.62), 0.016)
    rod("rosa", (-0.07, 0, 0.62), (0.06, 0, 0.35), 0.016)
    ball("rosa", 0, 0.02, 0.76, 0.2, 0.75)
    for i in range(6):
        k = i / 5
        ball("rosa", 0, -0.14 - 0.12 * math.sin(k * math.pi), 0.82 + 0.4 * k, 0.055)
    ball("rosa", 0, -0.18, 1.26, 0.08)
    box("negro_mate", 0, -0.29, 1.19, 0.05, 0.12, 0.05)


def tiki_torch():
    cyl("negro_mate", 0, 0, 0, 0.2, 0.05, 12)
    cyl("madera_oscura", 0, 0, 0.05, 0.045, 1.35, 8)
    cyl("costal", 0, 0, 1.35, 0.08, 0.22, 10, r2=0.13)
    cyl("llama", 0, 0, 1.57, 0.09, 0.24, 8, r2=0.01)


def ice_boxes():
    crate(0, 0, 0, 0.65, col=False)
    crate(0.05, 0.02, 0.52, 0.5, rz=18, col=False)


# id: (nombre, constructor, lugar)   lugar: libre, flota (sobre el agua) o colgado
CATALOG = {
    "dona_rosa": ("Dona inflable rosa", donut("rosa"), "flota"),
    "dona_amarilla": ("Dona inflable amarilla", donut("amarillo"), "flota"),
    "salvavidas": ("Salvavidas", donut("blanco", "rojo"), "flota"),
    "flamingo": ("Flamingo inflable", flamingo, "flota"),
    "cocodrilo": ("Cocodrilo inflable", crocodile, "flota"),
    "colchoneta": ("Colchoneta", air_mattress, "flota"),
    "pelota": ("Pelota de playa", beach_ball, "libre"),
    "poste_salvavidas": ("Poste salvavidas", lifebuoy_stand, "libre"),
    "camastro_azul": ("Camastro azul", lounger("azul"), "libre"),
    "camastro_naranja": ("Camastro naranja", lounger("naranja"), "libre"),
    "silla_blanca": ("Silla de plástico blanca", plastic_chair("plastico_blanco"), "libre"),
    "silla_roja": ("Silla de plástico roja", plastic_chair("rojo"), "libre"),
    "mesa_plastico": ("Mesa de plástico", plastic_table, "libre"),
    "sombrilla_roja": ("Sombrilla roja", umbrella("rojo"), "libre"),
    "sombrilla_azul": ("Sombrilla azul", umbrella("azul"), "libre"),
    "tendedero": ("Tendedero con toallas", towel_rack, "libre"),
    "toallas": ("Torre de toallas", towel_pile, "libre"),
    "mochilas": ("Montón de mochilas", backpack_pile, "libre"),
    "maleta": ("Maleta", suitcase, "libre"),
    "hielera_azul": ("Hielera azul", cooler("azul"), "libre"),
    "hielera_roja": ("Hielera roja", cooler("rojo"), "libre"),
    "asador": ("Asador portátil", portable_grill, "libre"),
    "carrito_paletas": ("Carrito de paletas", paleta_cart, "libre"),
    "carrito_elotes": ("Carrito de elotes", corn_cart, "libre"),
    "refrescos": ("Rejas de refresco", soda_crates, "libre"),
    "mesa_fruta": ("Mesa de fruta", fruit_table, "libre"),
    "tanque_gas": ("Tanque de gas", gas_tank, "libre"),
    "garrafon": ("Garrafón", jug_dispenser, "libre"),
    "bote_verde": ("Bote verde", trash_barrel("verde"), "libre"),
    "bote_azul": ("Bote azul", trash_barrel("azul"), "libre"),
    "piso_mojado": ("Piso mojado", wet_sign, "libre"),
    "trapeador": ("Cubeta y trapeador", mop_bucket, "libre"),
    "manguera": ("Manguera", hose, "libre"),
    "escalera": ("Escalera de mano", ladder, "libre"),
    "canasta_balones": ("Canasta de balones", ball_basket, "libre"),
    "castillo": ("Castillo de arena", sand_castle, "libre"),
    "cubeta_pala": ("Cubeta y pala", bucket_shovel, "libre"),
    "costales": ("Costales de carrera", race_sacks, "libre"),
    "conos": ("Conos", sport_cones, "libre"),
    "llantas": ("Llantas", tires, "libre"),
    "podio": ("Podio", podium, "libre"),
    "trofeo": ("Trofeo del mes", trophy, "libre"),
    "rotafolio": ("Rotafolio", flipchart, "libre"),
    "bocina": ("Bocina", speaker, "libre"),
    "regalos": ("Regalos de la rifa", gift_boxes, "libre"),
    "pinata": ("Piñata", pinata, "colgado"),
    "maceta_palma": ("Maceta con palmita", pot_palm, "libre"),
    "cactus": ("Cactus", cactus, "libre"),
    "flamingo_jardin": ("Flamingo de jardín", garden_flamingo, "libre"),
    "antorcha": ("Antorcha tiki", tiki_torch, "libre"),
    "cajas": ("Cajas", ice_boxes, "libre"),
}

# Zonas (x0, y0, x1, y1), altura del piso, cuantos objetos y que tanto sale cada uno.
COMMON = {"bote_verde": 2, "silla_blanca": 2, "hielera_azul": 1, "mochilas": 1, "maceta_palma": 1, "pelota": 1}
LOUNGE = {"camastro_azul": 5, "camastro_naranja": 5, "sombrilla_roja": 3, "sombrilla_azul": 3, "toallas": 2, "tendedero": 2,
          "hielera_roja": 2, "mesa_plastico": 2, "silla_roja": 2, "bocina": 1, "cactus": 1, "flamingo_jardin": 2, "antorcha": 2, "maleta": 1}
FOOD = {"asador": 3, "hielera_azul": 3, "hielera_roja": 3, "silla_roja": 4, "silla_blanca": 4, "mesa_plastico": 3, "refrescos": 3,
        "mesa_fruta": 2, "tanque_gas": 2, "garrafon": 2, "bote_azul": 2, "carrito_elotes": 1, "cajas": 2}
GAMES = {"canasta_balones": 3, "costales": 4, "conos": 4, "llantas": 3, "pelota": 3, "podio": 1, "castillo": 1, "poste_salvavidas": 1}
SHOW = {"pinata": 2, "rotafolio": 3, "bocina": 4, "regalos": 4, "trofeo": 2, "podio": 2, "silla_blanca": 4, "cajas": 2, "maceta_palma": 2}
SERVICE = {"piso_mojado": 4, "trapeador": 4, "manguera": 2, "escalera": 2, "toallas": 4, "mochilas": 4, "maleta": 3, "bote_azul": 2, "tendedero": 2, "silla_blanca": 2}
POOLSIDE = {"camastro_azul": 3, "camastro_naranja": 3, "poste_salvavidas": 2, "toallas": 3, "piso_mojado": 2, "pelota": 3,
            "sombrilla_azul": 2, "cubeta_pala": 2, "silla_blanca": 2}
FLOATS = {"dona_rosa": 3, "dona_amarilla": 3, "salvavidas": 2, "flamingo": 2, "cocodrilo": 1, "colchoneta": 2}
SAND = {"castillo": 3, "cubeta_pala": 3, "canasta_balones": 2, "sombrilla_roja": 2, "camastro_naranja": 2, "hielera_azul": 1, "pelota": 3}
ENTRY = {"maleta": 4, "mochilas": 3, "cajas": 3, "carrito_paletas": 2, "carrito_elotes": 1, "refrescos": 2, "bote_verde": 2, "llantas": 1, "cactus": 2}

# nombre, caja, altura, cuantos, pesos
ZONES = [
    ("palapas_sur", (-24.3, -6.6, -15.9, 4.0), 0.0, 17, LOUNGE),
    ("palapas_norte", (-24.3, 4.0, -15.9, 17.3), 0.0, 19, LOUNGE),
    ("orilla_oeste", (-15.5, -6.0, -14.4, 9.4), 0.0, 6, POOLSIDE),
    ("orilla_este", (10.5, -5.0, 12.4, 4.0), 0.0, 5, POOLSIDE),
    ("orilla_sur", (-15.4, -11.8, -7.6, -6.6), 0.0, 9, POOLSIDE),
    ("junto_escenario", (-3.2, 10.7, 1.1, 17.4), 0.0, 5, SHOW),
    ("escenario", (-1.0, 13.3, 8.2, 16.2), 0.8, 10, SHOW),
    ("pasto_toboganes", (11.6, 7.4, 21.6, 12.2), 0.0, 12, GAMES),
    ("bajo_la_torre", (12.5, 12.4, 21.6, 17.4), 0.0, 7, GAMES),
    ("asadores", (12.4, -5.4, 20.8, 6.0), 0.0, 22, FOOD),
    ("fuente_de_sodas", (13.4, -10.4, 22.9, -8.5), 0.0, 6, FOOD),
    ("frente_sodas", (12.4, -12.4, 24.3, -11.9), 0.0, 3, FOOD),
    ("voleibol_norte", (12.4, -14.2, 23.8, -12.6), 0.0, 6, SAND),
    ("voleibol_sur", (12.4, -17.5, 23.8, -15.2), 0.0, 8, SAND),
    ("vestidor_caballeros", (-22.6, -13.8, -16.6, -8.7), 0.0, 8, SERVICE),
    ("vestidor_damas", (-16.0, -13.8, -12.2, -8.7), 0.0, 6, SERVICE),
    ("entrada", (-8.0, -17.4, -1.4, -15.7), 0.0, 5, ENTRY),
    ("explanada", (-2.0, -14.4, 5.4, -12.2), 0.0, 7, ENTRY),
    ("estacionamiento", (-8.3, -12.8, -7.3, -10.4), 0.0, 2, ENTRY),
    ("alberca", (-11.5, -2.8, 8.4, 7.6), -0.15, 12, FLOATS),
    ("rio_oeste", (-5.4, -10.4, 0.4, -7.5), -0.15, 3, FLOATS),
    ("rio_este", (3.8, -10.4, 8.4, -7.5), -0.15, 2, FLOATS),
    ("chapoteadero", (-13.4, 11.4, -10.4, 16.0), -0.08, 3, FLOATS),
]
# Frente a puertas y escaleras no se pone nada: (x, y, radio).
KEEP_OUT = [(-20.6, -8.4, 1.3), (-12.4, -8.4, 1.3), (-8.4, -12.8, 1.3), (-16.3, -9.9, 1.1), (-4.7, -12.8, 1.2), (22.3, -7.4, 1.3),
            (23.0, 8.4, 1.4), (3.5, 10.6, 1.4), (-14.7, -4.5, 1.3), (10.8, -5.0, 1.3), (-7.8, -9.0, 1.3), (10.8, -9.0, 1.3), (2.1, -6.8, 1.4), (2.1, -11.4, 1.4), (-13.4, -6.4, 1.2), (8.5, -6.4, 1.2)]


def build_library():
    """Cada objeto como una malla propia centrada en sus pies. Devuelve objetos y sus medidas."""
    saved_buckets, saved_colliders = dict(buckets), list(colliders)
    library, info = {}, []
    for index, (pid, (label, build, place)) in enumerate(CATALOG.items()):
        buckets.clear()
        colliders.clear()
        rng.seed(index + 100)
        build()
        verts, faces, mats, smooth = [], [], [], []
        for (_, mat), (v, fs, _uv, sm) in buckets.items():
            base = len(verts)
            verts += [Vector(p) for p in v]
            faces += [[base + i for i in face] for face in fs]
            mats += [mat] * len(fs)
            smooth += sm
        lo = [min(v[i] for v in verts) for i in range(3)]
        hi = [max(v[i] for v in verts) for i in range(3)]
        shift = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0 if place == "colgado" else lo[2]))
        me = bpy.data.meshes.new(f"Prop_{pid}")
        me.from_pydata([v - shift for v in verts], [], faces)
        names = sorted(set(mats))
        for n in names:
            me.materials.append(material(n))
        layer = me.uv_layers.new(name="UVMap")
        for poly, mat, s in zip(me.polygons, mats, smooth):
            poly.material_index = names.index(mat)
            poly.use_smooth = s
            axis = max(range(3), key=lambda a: abs(poly.normal[a]))
            u, v = [a for a in range(3) if a != axis]
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                layer.data[li].uv = (co[u] / 2, co[v] / 2)
        me.update()
        library[pid] = me
        info.append({"id": pid, "nombre": label, "nodo": f"Prop_{pid}", "lugar": place,
                     "tam": [round(hi[0] - lo[0], 3), round(hi[2] - lo[2], 3), round(hi[1] - lo[1], 3)],
                     "base": round(lo[2] - shift.z, 3)})
    buckets.clear()
    buckets.update(saved_buckets)
    colliders[:] = saved_colliders
    return library, info


def layout(info, seed):
    """Reparte los objetos por zonas sin encimarlos ni tapar puertas o apariciones."""
    random_ = random.Random(seed)
    sizes = {p["id"]: p for p in info}
    placed = []                                   # (id, x, y, z, giro, caja)
    hits = lambda a, b, gap: a[0] - gap < b[2] and a[2] + gap > b[0] and a[1] - gap < b[3] and a[3] + gap > b[1]
    def try_place(zone, pid, tries=30):
        _name, (x0, y0, x1, y1), z, _goal, _weights = zone
        floating = z < 0
        walls = [] if floating else [(c[0], c[1], c[3], c[4]) for c in colliders if c[5] > z + 0.05 and c[2] < z + 1.9]
        width, _h, depth = sizes[pid]["tam"]
        for _try in range(tries):
            turn = random_.randrange(4) * 90 + (random_.uniform(-25, 25) if floating else 0)
            c, s = abs(math.cos(math.radians(turn))), abs(math.sin(math.radians(turn)))
            hx, hy = (width * c + depth * s) / 2, (width * s + depth * c) / 2
            if x1 - x0 < hx * 2 or y1 - y0 < hy * 2:
                continue
            x, y = random_.uniform(x0 + hx, x1 - hx), random_.uniform(y0 + hy, y1 - hy)
            rect = (x - hx, y - hy, x + hx, y + hy)
            if any(hits(rect, o, 0.08) for o in walls):
                continue
            if any(abs(p[3] - z) < 0.5 and hits(rect, p[5], 0.35) for p in placed):
                continue
            if not floating and any(hits(rect, (kx, ky, kx, ky), r) for kx, ky, r in KEEP_OUT):
                continue
            if any(abs(sp["pos"][1] - z) < 0.5 and hits(rect, (sp["pos"][0], -sp["pos"][2], sp["pos"][0], -sp["pos"][2]), 0.8) for sp in spawns):
                continue
            placed.append((pid, round(x, 2), round(y, 2), z, round(turn, 1), rect))
            return True
        return False

    weights_of = lambda zone: dict(zone[4]) if zone[2] < 0 else {**COMMON, **zone[4]}
    # Primero, al menos uno de cada tipo en alguna zona donde le toque.
    for pid in sizes:
        homes = [zone for zone in ZONES if pid in weights_of(zone)]
        random_.shuffle(homes)
        any(try_place(zone, pid, 80) for zone in homes)
    for zone in ZONES:
        pool = weights_of(zone)
        ids, w = list(pool), list(pool.values())
        count = sum(1 for p in placed if zone[1][0] <= p[1] <= zone[1][2] and zone[1][1] <= p[2] <= zone[1][3] and abs(p[3] - zone[2]) < 0.01)
        for _ in range(zone[3] * 3):
            if count >= zone[3]:
                break
            count += try_place(zone, random_.choices(ids, w)[0])
    return placed
