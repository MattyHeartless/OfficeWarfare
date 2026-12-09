"""Decoracion de cada piso: oficina + chistes de guerra.

Se ejecuta dentro de level_build.py (usa sus funciones: sign, spawn, item).
Zona libre principal: x -15..9, y -10..10 (oficina privada en x<-9, y>3).
"""


# ------------------------------------------------------------ 1 mantenimiento
def tp_barricade(x, y, n=7, rows=3, rz=0):
    """Trinchera de rollos de papel de bano."""
    for j in range(rows):
        for i in range(n - j):
            px, py = turned(x, y, rz, (i - (n - j - 1) / 2) * 0.34, 0)
            cyl("blanco", px, py, j * 0.24, 0.17, 0.24, 12)
            cyl("carton", px, py, j * 0.24 + 0.241, 0.055, 0.003, 8)
    footprint(x, y, rz, n * 0.34, 0.36, rows * 0.24)


def broom(x, y, z=0, lean=12, rz=0):
    px, py = turned(x, y, rz, 0, math.sin(math.radians(lean)) * 0.75)
    box("madera", px, py, z + 0.12, 0.035, 0.035, 1.45, rz=rz, rx=-lean)
    part("amarillo", x, y, rz, 0, 0, z, 0.38, 0.1, 0.2)
    part("rojo", x, y, rz, 0, 0, z + 0.2, 0.3, 0.12, 0.05)


def wet_floor(x, y, rz=0):
    for s in (-1, 1):
        px, py = turned(x, y, rz, 0, s * 0.11)
        box("amarillo", px, py, 0, 0.32, 0.025, 0.62, rz=rz, rx=s * 18)
    sign("mojado", x, turned(x, y, 0, 0, -0.17)[1], 0.34, "-y", 0.24)


def cleaning_tank(x, y):
    """Carrito de limpieza convertido en tanque."""
    box("amarillo", x, y, 0.28, 1.9, 1.1, 0.5, col=True)
    box("metal_oscuro", x, y, 0.2, 2.0, 0.9, 0.1)
    for dx in (-0.75, 0, 0.75):
        for dy in (-0.6, 0.6):
            cyl("negro_mate", x + dx, y + dy, 0.24, 0.24, 0.14, 12, axis="Y")
    cyl("azul", x - 0.15, y, 0.78, 0.42, 0.42, 14, r2=0.36)
    cyl("madera", x + 1.0, y, 1.0, 0.05, 1.8, 8, axis="X")
    box("amarillo", x + 2.0, y, 0.86, 0.18, 0.5, 0.3)
    cyl("metal", x - 0.15, y, 1.2, 0.26, 0.3, 12, r2=0.18)   # cubeta-casco
    broom(x - 0.85, y + 0.3, 0.78, lean=3)
    box("rojo", x - 0.85, y - 0.3, 1.9, 0.5, 0.02, 0.28)
    cyl("metal", x - 1.1, y - 0.3, 0.78, 0.02, 1.4, 6)


def pegboard(x, y, rz=0):
    part("madera", x, y, rz, 0, 0, 1.0, 2.4, 0.05, 1.2)
    for i, kind in enumerate(("martillo", "llave", "sierra", "desarmador",
                              "martillo", "llave")):
        dx = -0.95 + i * 0.38
        if kind == "martillo":
            part("madera_oscura", x, y, rz, dx, -0.05, 1.35, 0.05, 0.04, 0.45)
            part("metal_oscuro", x, y, rz, dx, -0.05, 1.8, 0.2, 0.07, 0.1)
        elif kind == "llave":
            part("metal", x, y, rz, dx, -0.05, 1.3, 0.06, 0.03, 0.5)
            for s in (-0.05, 0.05):
                part("metal", x, y, rz, dx + s, -0.05, 1.8, 0.04, 0.03, 0.12)
        elif kind == "sierra":
            part("metal", x, y, rz, dx, -0.05, 1.25, 0.16, 0.012, 0.5)
            part("naranja", x, y, rz, dx, -0.05, 1.75, 0.18, 0.05, 0.16)
        else:
            part("metal", x, y, rz, dx, -0.05, 1.3, 0.025, 0.025, 0.3)
            part("rojo", x, y, rz, dx, -0.05, 1.6, 0.07, 0.07, 0.2)


def workbench(x, y, rz=0):
    part("madera", x, y, rz, 0, 0, 0.82, 2.2, 0.8, 0.09)
    for dx in (-1.0, 1.0):
        part("metal_oscuro", x, y, rz, dx, 0, 0, 0.1, 0.7, 0.82)
    part("metal_oscuro", x, y, rz, 0, 0, 0.25, 2.0, 0.6, 0.04)
    part("rojo", x, y, rz, -0.6, 0.05, 0.91, 0.55, 0.28, 0.24)   # caja
    part("metal", x, y, rz, -0.6, 0.05, 1.15, 0.3, 0.05, 0.07)
    part("metal_oscuro", x, y, rz, 0.85, -0.2, 0.91, 0.22, 0.2, 0.2)  # tornillo
    part("naranja", x, y, rz, 0.2, -0.1, 0.91, 0.28, 0.1, 0.12)  # taladro
    part("negro_mate", x, y, rz, 0.15, -0.1, 0.86, 0.07, 0.08, 0.1)
    for k in range(5):
        px, py = turned(x, y, rz, rng.uniform(-0.2, 0.7), 0.2)
        cyl("metal", px, py, 0.91, 0.025, rng.uniform(0.04, 0.12), 6)
    footprint(x, y, rz, 2.2, 0.8, 0.91)


def catapult(x, y):
    for dy in (-0.45, 0.45):
        box("madera_oscura", x, y + dy, 0.1, 1.6, 0.12, 0.16)
        box("madera_oscura", x + 0.3, y + dy, 0.2, 0.12, 0.12, 0.85)
        cyl("negro_mate", x - 0.6, y + dy * 1.2, 0.18, 0.18, 0.1, 10, axis="Y")
        cyl("negro_mate", x + 0.6, y + dy * 1.2, 0.18, 0.18, 0.1, 10, axis="Y")
    box("madera", x - 0.1, y, 0.82, 1.9, 0.12, 0.1, ry=28)
    cyl("blanco", x - 0.95, y, 1.3, 0.2, 0.3, 12)           # taza gigante
    cyl("cafe", x - 0.95, y, 1.58, 0.17, 0.03, 12)
    solid(x - 0.9, y - 0.6, 0, x + 0.9, y + 0.6, 1.0)


def mop_bucket(x, y):
    box("amarillo", x, y, 0.08, 0.5, 0.34, 0.32, col=True)
    box("madera", x + 0.12, y, 0.3, 0.035, 0.035, 1.2, ry=14)
    ball("blanco", x - 0.04, y, 0.4, 0.14, 0.6)


def ladder(x, y, rz=0):
    for dx in (-0.25, 0.25):
        px, py = turned(x, y, rz, dx, 0)
        box("metal", px, py, 0, 0.05, 0.08, 2.4, rz=rz, rx=10)
    for k in range(7):
        px, py = turned(x, y, rz, 0, 0.2 - k * 0.058)
        box("metal", px, py, 0.25 + k * 0.32, 0.5, 0.1, 0.03, rz=rz)


def barrel(x, y, c):
    cyl(c, x, y, 0, 0.35, 0.95, 14)
    cyl("metal", x, y, 0.3, 0.36, 0.05, 14)
    cyl("metal", x, y, 0.65, 0.36, 0.05, 14)
    solid(x - 0.35, y - 0.35, 0, x + 0.35, y + 0.35, 0.95)


def floor_maintenance():
    for x in (-13.4, -10.6):
        workbench(x, -9.3, 180)
        pegboard(x, -9.83, 180)
    workbench(-5.5, -9.3, 180)
    pegboard(-5.5, -9.83, 180)
    cleaning_tank(-4.0, -3.0)
    tp_barricade(0.5, -4.5, 9, 4, 90)
    tp_barricade(-7.5, 0.5, 8, 3)
    tp_barricade(3.5, 3.0, 7, 4, 90)
    catapult(5.5, -6.5)
    for i, (x, y) in enumerate(((-1, 1), (1.2, -1.2), (2.4, 1.6), (6, -2),
                                (-3, 5), (7, 6))):
        wet_floor(x, y, i * 35)
    for i in range(9):
        broom(-1.5 + i * 0.42, 9.55, lean=11, rz=0)
    for x, y in ((6.5, 8.6), (7.2, 8.9), (-6, 8.8)):
        mop_bucket(x, y)
    ladder(8.9, 8.6, -90)
    for x, y, s in ((-13, -3, 0.9), (-13.9, -2.4, 0.7), (-13, -1.9, 0.6),
                    (8.4, -9.0, 0.9), (7.4, -9.2, 0.7), (-1, 7.5, 0.8),
                    (-1.8, 7.9, 0.6)):
        crate(x, y, 0, s, rng.uniform(-8, 8))
    crate(-13.05, -2.95, 0.72, 0.55)
    for x, y, c in ((2.0, 8.8, "azul"), (2.9, 8.9, "rojo"),
                    (2.45, 8.2, "verde")):
        barrel(x, y, c)
    for i in range(3):
        shelf(-14.7, -7.0 + i * 1.6, 90, 1.4, books=True, wood="metal_oscuro")
    sign("mant_1", -2.5, -9.86, 1.9, "+y", 2.0)
    sign("mant_2", 9.86, 6.0, 1.9, "-x", 1.8)
    sign("peligro", -9.0 + 0.14, 6.5, 1.8, "+x", 1.4)
    # cuarto privado: bodega
    for x in (-14.3, -13.2, -12.1):
        shelf(x, 9.6, 0, 1.0, wood="metal_oscuro")
    crate(-10, 9, 0, 0.8)
    crate(-10.1, 9, 0.64, 0.6)
    mop_bucket(-14.2, 4)
    item("municion", -12, 7)


# -------------------------------------------------------------- 2 contabilidad
def binder_wall(x, y, n=6, rows=5, rz=0):
    colors = ("rojo", "azul", "verde", "negro_mate", "amarillo")
    for j in range(rows):
        shift = 0.16 if j % 2 else 0
        for i in range(n):
            px, py = turned(x, y, rz, (i - (n - 1) / 2) * 0.33 + shift, 0)
            m = colors[(i * 3 + j) % 5]
            box(m, px, py, j * 0.22, 0.31, 0.28, 0.21, rz=rz)
            qx, qy = turned(px, py, rz, 0, -0.143)
            box("papel", qx, qy, j * 0.22 + 0.05, 0.18, 0.006, 0.09, rz=rz)
    footprint(x, y, rz, n * 0.33 + 0.2, 0.3, rows * 0.22)


def giant_calculator(x, y):
    box("negro_mate", x, y, 0, 2.2, 0.45, 2.5, col=True)
    box("pantalla_verde", x, y - 0.235, 1.9, 1.8, 0.02, 0.42)
    sign("calc", x, y - 0.25, 2.11, "-y", 1.6)
    for j in range(4):
        for i in range(4):
            m = "naranja" if i == 3 else "blanco"
            box(m, x - 0.69 + i * 0.46, y - 0.25, 0.18 + j * 0.4, 0.36, 0.08,
                0.3)


def coin_stack(x, y, z=0, n=8):
    for i in range(n):
        cyl("oro", x + rng.uniform(-.008, .008), y, z + i * 0.035, 0.11,
            0.03, 10)


def coin_cannon(x, y, rz=0):
    px, py = turned(x, y, rz, 0.15, 0)
    cyl("oro", px, py, 0.75, 0.2, 1.7, 14, axis="X", rz=rz)
    mx, my = turned(x, y, rz, 1.05, 0)
    cyl("negro_mate", mx, my, 0.75, 0.15, 0.12, 14, axis="X", rz=rz)
    for s in (-1, 1):
        wx, wy = turned(x, y, rz, -0.2, s * 0.36)
        cyl("madera_oscura", wx, wy, 0.42, 0.42, 0.1, 14, axis="Y", rz=rz)
        cyl("oro", wx, wy, 0.42, 0.09, 0.14, 8, axis="Y", rz=rz)
    for k in range(5):
        cx, cy = turned(x, y, rz, -0.9 - rng.random() * 0.3,
                        rng.uniform(-0.5, 0.5))
        coin_stack(cx, cy, 0, rng.randint(2, 8))
    footprint(x, y, rz, 1.8, 0.85, 0.95)


def paper_plane(x, y, z, rz):
    def p(dx, dy, dz):
        px, py = turned(x, y, rz, dx, dy)
        return (px, py, z + dz)

    for s in (-1, 1):
        tri_prism("papel", (p(0.28, 0, 0), p(-0.2, 0, 0),
                            p(-0.2, s * 0.2, 0.05)), 0.006)
    tri_prism("papel", (p(0.28, 0, 0), p(-0.2, 0, 0), p(-0.2, 0, -0.09)),
              0.006)
    box("metal", x, y, z + 0.02, 0.006, 0.006, 3.38 - z - 0.02)


def paper_pile(x, y):
    for k in range(rng.randint(8, 22)):
        box("papel", x + rng.uniform(-.03, .03), y, k * 0.045, 0.4, 0.55,
            0.04, rz=rng.uniform(-12, 12))
    solid(x - 0.22, y - 0.3, 0, x + 0.22, y + 0.3, 0.8)


def floor_accounting():
    for i, x in enumerate((-12.5, -9.8, -7.1)):
        for y in (-6.8, -3.6):
            desk(x, y, 0 if y < -5 else 180, partition="mampara_verde",
                 screen="pantalla_verde", seat="tela_verde")
            if i % 2 == 0:
                coin_stack(x + 0.3, y + 0.1, 0.76, 6)
    giant_calculator(-3.0, 8.8)
    binder_wall(-3.5, -1.0, 8, 5)
    binder_wall(1.5, 3.5, 7, 4, 90)
    binder_wall(4.5, -3.5, 6, 6)
    binder_wall(-8.5, 1.6, 5, 4)
    coin_cannon(-0.5, -5.5, 0)
    coin_cannon(6.0, 5.5, 180)
    for i in range(6):
        cabinet(-6.5 + i * 0.52, -9.6, 180)
    for i in range(14):
        paper_plane(rng.uniform(-8, 7), rng.uniform(-7, 7),
                    rng.uniform(2.35, 2.95), rng.uniform(-30, 30))
    for x, y in ((3, -8.8), (3.6, -8.4), (8, 8.5), (-1, 1.5)):
        paper_pile(x, y)
    printer(8.9, -8.6, -90)
    water_cooler(8.9, 8.8)
    plant(-14.4, 1.8)
    plant(-14.4, -9.4)
    for x, y in ((-5, -5), (2, -1), (5, 1)):
        trash(x, y)
    sign("conta_1", 1.5, -9.86, 1.9, "+y", 2.0)
    sign("conta_2", 9.86, 6.0, 1.9, "-x", 1.8)
    sign("conta_3", -9.0 + 0.14, 6.5, 1.8, "+x", 1.5)
    # cuarto privado: contador mayor
    desk(-12, 7.0, 180, wood="madera_oscura", screen="pantalla_verde")
    cabinet(-14.6, 9.5, 90)
    cabinet(-14.6, 8.9, 90)
    shelf(-11.5, 9.65)
    item("taza", -12, 4.2)
    # cuarto lateral: boveda
    box("metal_oscuro", 13.9, -8.9, 0, 1.6, 1.4, 1.9, col=True)
    cyl("oro", 13.05, -8.9, 1.0, 0.36, 0.07, 14, axis="X")
    cyl("metal", 12.98, -8.9, 1.0, 0.1, 0.1, 8, axis="X")
    for i in range(5):
        for j in range(3):
            coin_stack(10.8 + i * 0.28, -9.3 + j * 0.28, 0, 5 + (i * j) % 7)
    sign("boveda", 14.86, -5.0, 1.8, "-x", 1.5)


# ------------------------------------------------------------ 3 administracion
def war_table(x, y):
    table(x, y, 3.2, 2.0, "madera_oscura", 0.85)
    box("azul", x, y, 0.851, 2.9, 1.7, 0.012)
    for dx, dy, sx, sy in ((-0.8, 0.2, 0.9, 0.7), (0.5, -0.3, 1.0, 0.6),
                           (0.9, 0.45, 0.5, 0.4), (-0.4, -0.55, 0.45, 0.35)):
        box("verde", x + dx, y + dy, 0.862, sx, sy, 0.012,
            rz=rng.uniform(-20, 20))
    for i in range(14):
        px, py = x + rng.uniform(-1.3, 1.3), y + rng.uniform(-0.75, 0.75)
        m = "rojo" if px > x else "amarillo"
        cyl("metal", px, py, 0.87, 0.008, 0.17, 6)
        box(m, px + 0.05, py, 0.97, 0.1, 0.006, 0.065)
    for k, dx in enumerate((-1.1, 0, 1.1)):
        chair(x + dx, y - 1.4, 0, "tela_roja")
        chair(x + dx, y + 1.4, 180, "tela_roja")


def giant_stamp(x, y):
    box("rojo", x, y, 0, 1.2, 1.2, 0.18, col=True)
    box("madera_oscura", x, y, 0.18, 1.1, 1.1, 0.3, col=True)
    cyl("madera", x, y, 0.48, 0.22, 0.8, 14, r2=0.14)
    ball("madera", x, y, 1.42, 0.3, 0.85)
    sign("denegado", x, y - 0.56, 0.33, "-y", 0.95)


def counter(x, y, w=4.0):
    """Ventanilla de tramites."""
    box("madera", x, y, 0, w, 0.7, 1.05, col=True)
    box("madera_oscura", x, y - 0.03, 1.05, w + 0.1, 0.82, 0.07)
    n = int(w / 1.3)
    for i in range(n + 1):
        box("metal", x - w / 2 + i * w / n, y, 1.12, 0.07, 0.07, 1.2)
    box("vidrio", x, y, 1.45, w, 0.03, 0.85)
    box("metal", x, y, 2.3, w + 0.1, 0.12, 0.1)
    sign("ventanilla", x, y - 0.08, 2.62, "-y", 2.0)


def stanchion(x, y, x2, y2):
    for px, py in ((x, y), (x2, y2)):
        cyl("metal", px, py, 0, 0.16, 0.04, 10)
        cyl("metal", px, py, 0.04, 0.03, 0.95, 8)
        ball("oro", px, py, 1.02, 0.055)
    box("rojo", (x + x2) / 2, (y + y2) / 2, 0.88,
        math.hypot(x2 - x, y2 - y), 0.03, 0.07,
        rz=math.degrees(math.atan2(y2 - y, x2 - x)))


def floor_admin():
    war_table(-3.5, -2.0)
    counter(-3.5, 7.2, 5.0)
    for i in range(4):
        stanchion(-5.5 + i * 1.5, 5.6, -4.3 + i * 1.5, 5.6)
        stanchion(-5.5 + i * 1.5, 4.0, -4.3 + i * 1.5, 4.0)
    giant_stamp(3.0, -6.0)
    giant_stamp(5.5, 4.5)
    # fortaleza de archiveros
    for i in range(7):
        cabinet(2.0, -2.0 + i * 0.52, 90, 1.35 if i % 3 else 1.7)
        cabinet(6.6, -2.4 + i * 0.52, -90)
    for x in (-13, -10.4, -7.8):
        desk(x, -7.5, 0, partition="mampara_gris")
        desk(x, -1.0, 180, partition="mampara_gris")
    printer(-14.4, -4.2, 90)
    printer(8.9, -8.8, -90)
    water_cooler(8.9, 8.8)
    box("rojo", 1.0, 5.2, 0, 0.45, 0.35, 1.2, col=True)      # turnos
    sign("turno", 1.0, 5.0, 0.95, "-y", 0.4)
    for x, y in ((-14.4, 1.8), (-14.4, -9.4), (8.8, -3), (0.8, 9.4)):
        plant(x, y)
    sofa(5.0, 9.4, 0, "tela_azul", 2.6)
    for x, y in ((-6, -6), (0, 0), (-11, 1)):
        trash(x, y)
    sign("admin_1", -3.0, -9.86, 1.9, "+y", 2.0)
    sign("admin_2", 9.86, 6.0, 1.9, "-x", 1.8)
    sign("admin_3", -9.0 + 0.14, 6.5, 1.8, "+x", 1.5)
    desk(-12, 7.0, 180, wood="madera_oscura")
    shelf(-13.5, 9.65)
    shelf(-11.5, 9.65)
    item("municion", -12, 4.2)
    table(12.5, -6.5, 1.6, 3.2)
    for k in range(3):
        chair(11.3, -7.6 + k * 1.1, -90)
        chair(13.7, -7.6 + k * 1.1, 90)
    sign("junta", 14.86, -6.5, 1.8, "-x", 1.8)


# ------------------------------------------------------------------------ 4 RH
def red_cross_tent(x, y):
    for s in (-1, 1):
        box("blanco", x + s * 0.62, y, 0, 0.06, 2.2, 1.85, ry=-s * 36)
    box("blanco", x, y + 1.12, 0, 1.0, 0.06, 1.1)
    box("rojo", x, y - 1.05, 1.5, 0.5, 0.05, 0.15)
    box("rojo", x, y - 1.05, 1.32, 0.15, 0.05, 0.5)
    solid(x - 1.2, y - 1.0, 0, x - 0.8, y + 1.1, 0.8)
    solid(x + 0.8, y - 1.0, 0, x + 1.2, y + 1.1, 0.8)
    sign("enfermeria", x, y - 1.1, 2.05, "-y", 1.5)
    box("blanco", x, y + 0.3, 0.35, 0.8, 1.6, 0.14)
    box("azul", x, y + 0.9, 0.49, 0.6, 0.4, 0.08)


def cake_table(x, y):
    table(x, y, 1.6, 1.0, "blanco")
    for k, (r, m) in enumerate(((0.36, "rosa"), (0.27, "blanco"),
                                (0.18, "rosa"))):
        cyl(m, x, y, 0.76 + k * 0.17, r, 0.17, 16)
    for i in range(5):
        a = i / 5 * math.tau
        px, py = x + math.cos(a) * 0.1, y + math.sin(a) * 0.1
        cyl("azul", px, py, 1.27, 0.012, 0.13, 6)
        ball("luz_calida", px, py, 1.44, 0.025, 1.6)
    for i in range(6):
        cyl("rojo", x + 0.55 + (i % 2) * 0.12, y - 0.3 + i * 0.1, 0.76, 0.035,
            0.1, 8, r2=0.05)


def pinata(x, y, z=2.3):
    ball("rosa", x, y, z, 0.28)
    for d, m in (((1, 0, 0), "amarillo"), ((-1, 0, 0), "azul"),
                 ((0, 1, 0), "verde"), ((0, -1, 0), "naranja"),
                 ((0, 0, -1), "rojo")):
        for k in range(4):
            s = 0.17 * (1 - k / 4.3)
            off = 0.28 + k * 0.09
            box(m, x + d[0] * off, y + d[1] * off, z + d[2] * off - s / 2, s,
                s, s)
    box("metal", x, y, z + 0.28, 0.008, 0.008, 3.1 - z)


def white_flag(x, y):
    cyl("madera", x, y, 0, 0.03, 2.1, 8)
    box("blanco", x + 0.35, y, 1.55, 0.66, 0.02, 0.45, rz=4)
    cyl("metal_oscuro", x, y, 0, 0.2, 0.06, 10)


def punching_bag(x, y):
    box("metal", x, y, 2.5, 0.02, 0.02, 0.9)
    cyl("rojo", x, y, 1.0, 0.27, 1.5, 14)
    sign("evaluacion", x, y - 0.285, 1.75, "-y", 0.42)
    solid(x - 0.27, y - 0.27, 1.0, x + 0.27, y + 0.27, 2.5)


def floor_hr():
    red_cross_tent(-3.5, 6.5)
    # coberturas: "dinamica de integracion" convertida en trincheras
    binder_wall(-3.0, 0.5, 7, 5, 90)
    tp_barricade(3.5, 4.5, 7, 4)
    tp_barricade(-1.0, -4.5, 6, 3)
    for i in range(5):
        cabinet(4.5 + i * 0.52, -3.5, 180, 1.35)
    table(1.0, 6.5, 2.4, 1.1, "madera")
    for k in range(3):
        chair(0.2 + k * 0.8, 5.6, rng.uniform(-60, 60), "tela_roja")
    sofa(7.0, 0.0, 90, "tela_verde", 2.2)
    cake_table(1.5, -1.0)
    pinata(1.5, -1.0, 2.35)
    pinata(-6.5, -3.0, 2.3)
    punching_bag(5.5, 3.0)
    white_flag(-7.5, 1.5)
    white_flag(7.8, -7.5)
    sofa(-3.5, -9.3, 180, "tela_roja", 2.4)
    sofa(-6.0, -7.6, 90, "tela_roja", 1.8)
    table(-3.7, -7.8, 1.2, 0.6, "madera", 0.45)
    for x in (-13, -10.4):
        desk(x, -7.0, 0, partition="mampara_rosa", seat="tela_roja")
        desk(x, -2.0, 180, partition="mampara_rosa", seat="tela_roja")
    for i, (x, y) in enumerate(() if PH else (
            (3.5, -8.8), (4.3, -9.1), (5.1, -8.7), (4.0, -7.9),
            (-13.8, 1.0))):
        crate(x, y, 0, 0.65, i * 11)
        cyl("verde_planta", x + 0.12, y, 0.52, 0.06, 0.25, 8, r2=0.1)
        box("blanco", x - 0.12, y, 0.52, 0.18, 0.04, 0.16, rz=20, rx=-12)
    sign("exempleados", 4.3, -9.86, 1.5, "+y", 1.6)
    # cola de entrevistas
    for i in range(6):
        chair(2.0 + i * 0.75, 9.3, 180, "tela_azul")
    if not PH:
        solid(1.7, 9.05, 0, 6.1, 9.55, 0.55)
    shelf(8.0, 9.65, 0, 1.4, books=False)
    for i in range(6):
        x = 7.45 + (i % 3) * 0.55
        z = 0.54 if i < 3 else 1.02
        cyl("oro", x, 9.6, z, 0.06, 0.04, 8)
        cyl("oro", x, 9.6, z + 0.04, 0.025, 0.09, 8)
        cyl("oro", x, 9.6, z + 0.13, 0.05, 0.12, 10, r2=0.09)
    water_cooler(8.9, -3.0)
    for x, y in ((-14.4, 1.8), (-14.4, -9.4), (8.9, 8.8), (-0.5, -9.4),
                 (0, 9.4)):
        plant(x, y, 1.15)
    sign("rh_1", 1.0, -9.86, 1.9, "+y", 2.0)
    sign("rh_2", 9.86, 6.0, 1.9, "-x", 1.8)
    sign("rh_3", -9.0 + 0.14, 6.5, 1.8, "+x", 1.5)
    sign("empleado", -9.0 + 0.14, 9.0, 1.7, "+x", 0.9)
    desk(-12, 7.0, 180, wood="madera_oscura", seat="tela_roja")
    sofa(-13.8, 4.6, 90, "tela_verde", 1.6)
    plant(-9.7, 9.4)
    item("taza", -12, 9.0)
    chair(12.5, -7.5, 0, "tela_roja")
    table(12.5, -6.4, 1.8, 0.9)
    chair(12.5, -5.4, 180)
    box("luz_calida", 12.5, -6.4, 2.4, 0.25, 0.25, 0.1)
    sign("entrevista", 14.86, -6.5, 1.8, "-x", 1.8)


# ------------------------------------------------------------------------ 5 IT
def rack(x, y, rz=0):
    part("negro_mate", x, y, rz, 0, 0, 0, 0.7, 0.9, 2.2)
    for k in range(11):
        part("metal_oscuro", x, y, rz, 0, -0.455, 0.15 + k * 0.18, 0.6, 0.01,
             0.14)
        for i in range(4):
            if rng.random() < 0.75:
                part(rng.choice(("led_verde", "led_verde", "led_azul",
                                 "led_rojo")), x, y, rz, -0.2 + i * 0.08,
                     -0.465, 0.2 + k * 0.18, 0.025, 0.008, 0.025)
    footprint(x, y, rz, 0.7, 0.9, 2.2)


def cable_wire(x, y, length, rz=0):
    """Alambre de puas hecho de cables enredados."""
    steps = int(length / 0.05)
    prev = None
    for i in range(steps + 1):
        t = i / steps
        a = t * length / 0.45 * math.tau
        px, py = turned(x, y, rz, -length / 2 + t * length + math.sin(a) * 0.1,
                        math.cos(a) * 0.26)
        cur = Vector((px, py, 0.3 + math.sin(a) * 0.26))
        if prev is not None:
            d = cur - prev
            box("cable_azul" if (i // 40) % 2 else "negro_mate",
                (cur.x + prev.x) / 2, (cur.y + prev.y) / 2,
                (cur.z + prev.z) / 2 - 0.012, d.length + 0.01, 0.024, 0.024,
                rz=math.degrees(math.atan2(d.y, d.x)),
                ry=-math.degrees(math.atan2(d.z, math.hypot(d.x, d.y))))
        prev = cur
    footprint(x, y, rz, length, 0.55, 0.55)


def radar(x, y):
    cyl("metal_oscuro", x, y, 0, 0.5, 0.15, 12)
    cyl("metal", x, y, 0.15, 0.07, 1.5, 8)
    cyl("blanco", x, y, 1.65, 0.12, 0.35, 18, r2=0.85)
    cyl("metal", x, y, 1.9, 0.02, 0.5, 6)
    ball("led_rojo", x, y, 2.43, 0.06)
    solid(x - 0.5, y - 0.5, 0, x + 0.5, y + 0.5, 1.7)


def pizza_tower(x, y, n):
    for i in range(n):
        rz = rng.uniform(-18, 18)
        box("carton", x, y, i * 0.075, 0.55, 0.55, 0.065, rz=rz)
        box("rojo", x, y, i * 0.075 + 0.065, 0.2, 0.2, 0.004, rz=rz)
    solid(x - 0.3, y - 0.3, 0, x + 0.3, y + 0.3, n * 0.075)


def crate_monitor(x, y):
    crate(x, y, 0, 0.6)
    monitor(x, y, rng.uniform(-30, 30), 0.48, "pantalla_error")


def floor_it():
    for i in range(6):
        rack(-7.0 + i * 0.75, -3.0)
        rack(-1.0 + i * 0.75, 3.5, 180)
    for i in range(4):
        rack(5.0, -7.5 + i * 0.75, 90)
    cable_wire(-3.0, 0.2, 5.0)
    cable_wire(3.0, -4.0, 4.0, 90)
    cable_wire(-8.0, 6.0, 4.0, 90)
    radar(6.5, 7.0)
    for x in (-13, -10.6, -8.2):
        desk(x, -7.5, 0, screen="pantalla_error", seat="tela_negra",
             partition="mampara_gris")
        desk(x, -1.2, 180, seat="tela_negra")
    for x in (-4.4, -2.8, -1.2):
        desk(x, 8.8, 0, screen="pantalla_verde", seat="tela_negra")
    for k, x in enumerate((-4.8, -3.0, -1.2)):
        sign("pantalla_%d" % (k % 2), x, 9.86, 2.25, "-y", 1.4)
    pizza_tower(-6.3, -8.8, 14)
    pizza_tower(-5.6, -9.1, 8)
    pizza_tower(1.5, 9.2, 11)
    for i in range(22):
        x, y = rng.uniform(-6, 8), rng.uniform(-9, 9)
        cyl(rng.choice(("rojo", "verde", "azul")), x, y, 0, 0.033, 0.12, 8)
    for x, y in ((0, -8.5), (0.8, -9.0), (7.0, -9.2)):
        if not PH:
            crate_monitor(x, y)
    water_cooler(8.9, -8.8)
    plant(-14.4, -9.4)
    sign("it_1", -1.0, -9.86, 1.9, "+y", 2.0)
    sign("it_2", 9.86, 6.0, 1.9, "-x", 1.8)
    sign("it_3", -9.0 + 0.14, 6.5, 1.8, "+x", 1.5)
    desk(-12, 7.0, 180, screen="pantalla_error", seat="tela_negra")
    shelf(-13.5, 9.65, books=False)
    for k in range(10):
        part("plastico_negro", -13.5, 9.6, 0, -0.5 + (k % 5) * 0.25, 0,
             0.56 + (k // 5) * 0.48, 0.2, 0.28, 0.16)
    item("municion", -12, 4.2)
    for i in range(4):
        rack(11.0 + i * 0.9, -9.2, 180)
    sign("servidor", 14.86, -5.0, 1.8, "-x", 1.5)


# ---------------------------------------------------------------------- 6 jefe
def throne(x, y, rz=0):
    cyl("oro", x, y, 0, 0.45, 0.07, 12)
    cyl("oro", x, y, 0.07, 0.09, 0.4, 8)
    part("tela_roja", x, y, rz, 0, 0, 0.47, 0.85, 0.8, 0.16)
    part("tela_roja", x, y, rz, 0, -0.37, 0.6, 0.85, 0.16, 1.35)
    part("oro", x, y, rz, 0, -0.45, 0.55, 0.98, 0.07, 1.5)
    for dx in (-0.48, 0.48):
        part("oro", x, y, rz, dx, 0, 0.6, 0.12, 0.8, 0.2)
        bx, by = turned(x, y, rz, dx, -0.45)
        ball("oro", bx, by, 2.12, 0.1)


def money(x, y, n=3):
    for i in range(n):
        for j in range(n):
            for k in range(rng.randint(1, 5)):
                box("billete", x + i * 0.2, y + j * 0.12, k * 0.045, 0.17,
                    0.085, 0.04, rz=rng.uniform(-6, 6))
                box("papel", x + i * 0.2, y + j * 0.12, k * 0.045 + 0.04,
                    0.03, 0.087, 0.003)


def golf(x, y):
    box("pasto", x, y, 0, 4.0, 1.8, 0.04)
    cyl("negro_mate", x + 1.5, y, 0.04, 0.08, 0.005, 12)
    cyl("metal", x + 1.5, y, 0.04, 0.012, 1.1, 6)
    box("rojo", x + 1.68, y, 0.95, 0.34, 0.008, 0.18)
    ball("blanco", x - 1.2, y + 0.2, 0.08, 0.04)
    box("metal", x - 1.6, y - 0.2, 0.05, 0.03, 0.03, 0.95, ry=20)
    box("metal_oscuro", x - 1.62, y - 0.2, 0.04, 0.16, 0.06, 0.07)


def aquarium(x, y):
    box("madera_oscura", x, y, 0, 2.2, 0.6, 0.7, col=True)
    box("agua", x, y, 0.72, 2.1, 0.5, 0.8, col=True)
    box("metal_oscuro", x, y, 1.52, 2.2, 0.6, 0.07)
    for i in range(7):
        fx, fz = x + rng.uniform(-0.8, 0.8), rng.uniform(0.9, 1.35)
        m = rng.choice(("naranja", "amarillo", "rojo"))
        box(m, fx, y - 0.26, fz, 0.14, 0.015, 0.08)
        box(m, fx - 0.1, y - 0.26, fz + 0.01, 0.06, 0.012, 0.06)


def globe(x, y):
    cyl("oro", x, y, 0, 0.35, 0.06, 12)
    cyl("madera_oscura", x, y, 0.06, 0.05, 0.85, 8)
    ball("azul", x, y, 1.25, 0.42)
    ball("verde", x + 0.15, y - 0.28, 1.35, 0.2, 0.8)
    solid(x - 0.4, y - 0.4, 0, x + 0.4, y + 0.4, 1.6)


def floor_boss():
    # antesala: secretaria y guardia de honor
    box("alfombra_roja", 3.5, 0, 0.002, 13.0, 2.2, 0.012)
    desk(3.0, 4.5, 0, wood="madera_oscura", seat="tela_roja")
    sign("secretaria", 3.0, 4.14, 0.5, "-y", 1.3)
    for x in (-1.0, 2.0, 5.0, 8.0):
        for y in (-1.8, 1.8):
            stanchion(x - 0.8, y, x + 0.8, y)
    sofa(5.0, -9.3, 180, "tela_negra", 2.6)
    sofa(5.0, 9.3, 0, "tela_negra", 2.6)
    for x, y in ((-2.2, 2.2), (-2.2, -2.2), (8.8, 8.8), (8.8, -8.8),
                 (1.5, -9.3)):
        plant(x, y, 1.3)
    binder_wall(2.0, -5.0, 8, 5)
    tp_barricade(6.0, 5.5, 6, 3, 90)
    sign("jefe_puerta", -2.84, 2.2, 1.8, "+x", 1.5)
    sign("jefe_ante", 9.86, 6.0, 1.9, "-x", 1.8)
    # despacho del jefe
    box("alfombra_roja", -9.0, 0, 0.002, 12.0, 3.0, 0.012)
    box("madera_oscura", -11.5, 0, 0, 1.4, 3.4, 0.95, col=True)  # escritorio
    box("oro", -11.5, 0, 0.95, 1.55, 3.55, 0.07)
    sign("jefe_placa", -10.79, 0, 0.55, "+x", 1.7)
    throne(-13.1, 0, -90)
    monitor(-11.6, -1.0, 90, 1.02)
    mug(-11.3, 1.1, 1.02)
    ball("rojo", -11.4, 0.6, 1.1, 0.07, 0.6)             # boton rojo
    cyl("metal_oscuro", -11.4, 0.6, 1.02, 0.1, 0.04, 10)
    golf(-8.0, -6.5)
    aquarium(-8.0, 9.4)
    money(-14.3, -9.5, 5)
    money(-14.3, 8.9, 5)
    coin_cannon(-7.5, 3.5, 0)
    coin_cannon(-7.5, -3.0, 0)
    sofa(-12.5, 7.5, 0, "tela_roja", 2.6)
    table(-12.5, 6.2, 1.4, 0.7, "madera_oscura", 0.45)
    shelf(-12.5, -9.65, 180)
    shelf(-10.9, -9.65, 180)
    globe(-4.4, -8.6)
    for dx, dy in ((0, 0), (0.5, 0), (-0.5, 0), (0, 0.5), (0, -0.5)):
        ball("luz_calida", -9 + dx, dy, 2.85, 0.1, 1.2)
    box("oro", -9, 0, 2.95, 1.2, 0.06, 0.06)
    box("oro", -9, 0, 2.95, 0.06, 1.2, 0.06)
    box("oro", -9, 0, 3.0, 0.04, 0.04, 0.4)
    sign("retrato", -14.86, 0, 2.25, "+x", 1.7)
    sign("jefe_1", -8.0, -9.86, 2.0, "+y", 1.9)
    item("m4", -7.5, 0)
    item("municion", -13.5, -4)
    # cuarto de panico
    box("metal", 12.5, -9.0, 0, 2.0, 0.9, 0.5, col=True)
    for i in range(8):
        cyl("blanco", 10.8 + i * 0.33, -9.5, 0.5, 0.12, 0.22, 10)
    sign("panico", 14.86, -5.0, 1.8, "-x", 1.5)
