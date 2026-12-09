"""Piezas basicas del escenario: geometria agrupada, colisiones y muebles.

Todo en metros, Z arriba. La geometria se acumula por (piso, material) para
que cada piso salga con pocas mallas (pocas llamadas de dibujo en la web).
"""
import math
import random

from mathutils import Matrix, Vector

FH = 3.6                       # altura de piso a piso
buckets = {}                   # (piso, material) -> [verts, faces, uvs, smooth]
colliders = []                 # [x0, y0, z0, x1, y1, z1]
state = {"floor": 0, "z": 0.0}


def set_floor(n):
    state["floor"], state["z"] = n, n * FH


def push(mat, verts, faces, uvs=None, smooth=False):
    b = buckets.setdefault((state["floor"], mat), [[], [], [], []])
    base = len(b[0])
    b[0] += [tuple(v) for v in verts]
    for k, f in enumerate(faces):
        b[1].append([base + i for i in f])
        b[2].append(uvs[k] if uvs else None)
        b[3].append(smooth)


def solid(x0, y0, z0, x1, y1, z1):
    """Caja de colision (z relativa al piso actual)."""
    z = state["z"]
    colliders.append([round(v, 3) for v in (
        min(x0, x1), min(y0, y1), z + min(z0, z1),
        max(x0, x1), max(y0, y1), z + max(z0, z1))])


BOX_FACES = ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
             (2, 3, 7, 6), (3, 0, 4, 7))


def box(mat, x, y, z, sx, sy, sz, rz=0.0, rx=0.0, ry=0.0, col=False):
    """Caja centrada en (x, y) con base en z (relativa al piso)."""
    c = Vector((x, y, state["z"] + z + sz / 2))
    rot = (Matrix.Rotation(math.radians(rz), 3, "Z")
           @ Matrix.Rotation(math.radians(ry), 3, "Y")
           @ Matrix.Rotation(math.radians(rx), 3, "X"))
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    local = ((-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
             (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz))
    verts = [c + rot @ Vector(p) for p in local]
    push(mat, verts, BOX_FACES)
    if col:
        xs, ys = [v.x for v in verts], [v.y for v in verts]
        solid(min(xs), min(ys), z, max(xs), max(ys), z + sz)


def cyl(mat, x, y, z, r, h, seg=10, axis="Z", r2=None, rz=0.0):
    """Cilindro/cono. axis Z: base en z. X o Y: centrado en (x, y, z)."""
    r2 = r if r2 is None else r2
    c = Vector((x, y, state["z"] + z))
    verts = []
    spin = Matrix.Rotation(math.radians(rz), 3, "Z")
    for radius, t in ((r, 0.0), (r2, 1.0)):
        for i in range(seg):
            a = i / seg * math.tau
            u, v = math.cos(a) * radius, math.sin(a) * radius
            if axis == "Z":
                p = Vector((u, v, t * h))
            elif axis == "X":
                p = spin @ Vector(((t - 0.5) * h, u, v))
            else:
                p = spin @ Vector((v, (t - 0.5) * h, u))
            verts.append(c + p)
    sides = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i)
             for i in range(seg)]
    push(mat, verts, sides, smooth=seg > 7)
    push(mat, verts, [tuple(range(seg - 1, -1, -1)),
                      tuple(range(seg, 2 * seg))])


def ball(mat, x, y, z, r, sq=1.0):
    seg, rings = 10, 6
    c = Vector((x, y, state["z"] + z))
    verts = []
    for j in range(rings + 1):
        phi = -math.pi / 2 + math.pi * j / rings
        for i in range(seg):
            a = i / seg * math.tau
            rr = max(math.cos(phi), 0.02) * r
            verts.append(c + Vector((math.cos(a) * rr, math.sin(a) * rr,
                                     math.sin(phi) * r * sq)))
    faces = [(j * seg + i, j * seg + (i + 1) % seg,
              (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i)
             for j in range(rings) for i in range(seg)]
    push(mat, verts, faces, smooth=True)


def tri_prism(mat, pts, thick):
    """Lamina triangular (avioncitos, banderines, tiendas)."""
    a, b, c = (Vector((p[0], p[1], p[2] + state["z"])) for p in pts)
    n = (b - a).cross(c - a).normalized() * thick / 2
    verts = [a - n, b - n, c - n, a + n, b + n, c + n]
    push(mat, verts, [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4),
                      (2, 0, 3, 5)])


# ------------------------------------------------------------------ muebles
rng = random.Random(2026)


def turned(x, y, rz, dx, dy):
    a = math.radians(rz)
    return (x + dx * math.cos(a) - dy * math.sin(a),
            y + dx * math.sin(a) + dy * math.cos(a))


def part(mat, x, y, rz, dx, dy, z, sx, sy, sz, **kw):
    px, py = turned(x, y, rz, dx, dy)
    box(mat, px, py, z, sx, sy, sz, rz=rz, **kw)


def footprint(x, y, rz, sx, sy, h):
    if int(rz) % 180:
        sx, sy = sy, sx
    solid(x - sx / 2, y - sy / 2, 0, x + sx / 2, y + sy / 2, h)


def chair(x, y, rz=0, color="tela_azul", z=0.0):
    """El respaldo queda en -Y local: el que se sienta mira a +Y."""
    cyl("metal_oscuro", x, y, z + 0.04, 0.28, 0.04, 8)
    cyl("metal", x, y, z + 0.08, 0.035, 0.37, 6)
    part(color, x, y, rz, 0, 0, z + 0.45, 0.5, 0.5, 0.08)
    part(color, x, y, rz, 0, -0.23, z + 0.55, 0.46, 0.07, 0.55)


def monitor(x, y, rz=0, z=0.76, screen="pantalla"):
    part("metal_oscuro", x, y, rz, 0, 0, z, 0.24, 0.18, 0.02)
    part("metal_oscuro", x, y, rz, 0, 0.02, z + 0.02, 0.05, 0.04, 0.14)
    part("plastico_negro", x, y, rz, 0, 0, z + 0.13, 0.62, 0.05, 0.38)
    part(screen, x, y, rz, 0, -0.028, z + 0.15, 0.58, 0.008, 0.34)


def papers(x, y, z, n=1):
    for i in range(n):
        box("papel", x + rng.uniform(-.02, .02), y + rng.uniform(-.02, .02),
            z + i * 0.012, 0.22, 0.3, 0.01, rz=rng.uniform(-25, 25))


def mug(x, y, z):
    cyl("blanco", x, y, z, 0.045, 0.11, 10)
    cyl("cafe", x, y, z + 0.105, 0.037, 0.008, 10)
    box("madera_oscura", x + 0.06, y, z + 0.02, 0.025, 0.02, 0.07)


def desk(x, y, rz=0, wood="madera", screen="pantalla", seat="tela_azul",
         partition=None):
    """Escritorio de 1.6 x 0.8; la silla queda en -Y local."""
    part(wood, x, y, rz, 0, 0, 0.71, 1.6, 0.8, 0.05)
    for dx in (-0.76, 0.76):
        part("metal_oscuro", x, y, rz, dx, 0, 0, 0.05, 0.72, 0.71)
    part(wood, x, y, rz, 0.5, 0.05, 0.12, 0.42, 0.6, 0.55)
    for k in range(3):
        part("metal", x, y, rz, 0.5, -0.26, 0.22 + k * 0.17, 0.14, 0.02, 0.025)
    mx, my = turned(x, y, rz, -0.15, 0.2)
    monitor(mx, my, rz, screen=screen)
    part("plastico_negro", x, y, rz, -0.15, -0.14, 0.76, 0.44, 0.16, 0.025)
    part("plastico_negro", x, y, rz, 0.2, -0.14, 0.76, 0.07, 0.11, 0.035)
    px, py = turned(x, y, rz, 0.5, 0.05)
    papers(px, py, 0.76, rng.randint(1, 5))
    gx, gy = turned(x, y, rz, -0.62, rng.uniform(-0.1, 0.2))
    mug(gx, gy, 0.76)
    cx, cy = turned(x, y, rz, -0.1, -0.62)
    chair(cx, cy, rz + rng.uniform(-25, 25), seat)
    footprint(x, y, rz, 1.6, 0.8, 0.76)
    if partition:
        part(partition, x, y, rz, 0, 0.44, 0, 1.75, 0.07, 1.35)
        part("metal", x, y, rz, 0, 0.44, 1.35, 1.75, 0.09, 0.03)
        px, py = turned(x, y, rz, 0, 0.44)
        footprint(px, py, rz, 1.75, 0.09, 1.38)


def cabinet(x, y, rz=0, h=1.35, mat="metal"):
    part(mat, x, y, rz, 0, 0, 0, 0.5, 0.6, h)
    n = int(h / 0.33)
    for k in range(n):
        part("metal_oscuro", x, y, rz, 0, -0.305, 0.06 + k * h / n,
             0.44, 0.01, h / n - 0.06)
        part("blanco", x, y, rz, 0, -0.318, 0.2 + k * h / n, 0.14, 0.015, 0.035)
    footprint(x, y, rz, 0.5, 0.6, h)


def shelf(x, y, rz=0, w=1.4, books=True, wood="madera_oscura"):
    for dx in (-w / 2, w / 2):
        part(wood, x, y, rz, dx, 0, 0, 0.05, 0.4, 2.0)
    for k in range(5):
        part(wood, x, y, rz, 0, 0, 0.05 + k * 0.48, w, 0.4, 0.035)
        if books and k < 4:
            dx = -w / 2 + 0.1
            while dx < w / 2 - 0.12:
                bw = rng.uniform(0.05, 0.1)
                part(rng.choice(("rojo", "azul", "verde", "amarillo",
                                 "negro_mate", "naranja")),
                     x, y, rz, dx, 0, 0.085 + k * 0.48, bw, 0.28,
                     rng.uniform(0.28, 0.36))
                dx += bw + rng.uniform(0.005, 0.05)
    footprint(x, y, rz, w, 0.4, 2.0)


def plant(x, y, s=1.0):
    cyl("barro", x, y, 0, 0.17 * s, 0.36 * s, 10, r2=0.22 * s)
    for i in range(7):
        a = i / 7 * math.tau
        ball("verde_planta", x + math.cos(a) * 0.12 * s,
             y + math.sin(a) * 0.12 * s, (0.55 + 0.18 * (i % 3)) * s,
             0.17 * s, 1.25)
    ball("verde_planta", x, y, 1.0 * s, 0.2 * s, 1.3)
    solid(x - 0.2 * s, y - 0.2 * s, 0, x + 0.2 * s, y + 0.2 * s, 1.1 * s)


def water_cooler(x, y):
    box("blanco", x, y, 0, 0.4, 0.4, 1.0, col=True)
    cyl("agua", x, y, 1.0, 0.15, 0.4, 12)
    cyl("agua", x, y, 1.4, 0.15, 0.08, 12, r2=0.05)
    box("rojo", x - 0.07, y - 0.21, 0.75, 0.05, 0.04, 0.08)
    box("azul", x + 0.07, y - 0.21, 0.75, 0.05, 0.04, 0.08)


def printer(x, y, rz=0):
    part("blanco", x, y, rz, 0, 0, 0, 0.8, 0.65, 0.95)
    part("plastico_negro", x, y, rz, 0, 0, 0.95, 0.82, 0.67, 0.14)
    part("pantalla", x, y, rz, 0.24, -0.34, 0.97, 0.2, 0.01, 0.09)
    part("papel", x, y, rz, -0.1, -0.42, 0.62, 0.3, 0.24, 0.015, rx=-8)
    footprint(x, y, rz, 0.8, 0.65, 1.1)


def trash(x, y):
    cyl("metal_oscuro", x, y, 0, 0.14, 0.34, 8, r2=0.17)
    for _ in range(5):
        ball("papel", x + rng.uniform(-.2, .25), y + rng.uniform(-.2, .25),
             rng.choice((0.06, 0.36)), 0.055)


def sofa(x, y, rz=0, color="tela_roja", w=2.0):
    part(color, x, y, rz, 0, 0, 0.1, w, 0.8, 0.35)
    part(color, x, y, rz, 0, 0.32, 0.45, w, 0.2, 0.5)
    for dx in (-w / 2 + 0.1, w / 2 - 0.1):
        part(color, x, y, rz, dx, -0.05, 0.45, 0.2, 0.7, 0.2)
    footprint(x, y, rz, w, 0.8, 0.9)


def table(x, y, sx, sy, wood="madera", h=0.76):
    box(wood, x, y, h - 0.06, sx, sy, 0.06)
    for dx in (-sx / 2 + 0.1, sx / 2 - 0.1):
        for dy in (-sy / 2 + 0.1, sy / 2 - 0.1):
            box("metal_oscuro", x + dx, y + dy, 0, 0.07, 0.07, h - 0.06)
    solid(x - sx / 2, y - sy / 2, 0, x + sx / 2, y + sy / 2, h)


def crate(x, y, z=0, s=0.6, rz=0, col=True):
    box("carton", x, y, z, s, s, s * 0.8, rz=rz)
    box("cinta", x, y, z + s * 0.8 - 0.005, s * 1.01, s * 0.14, 0.012, rz=rz)
    if col:
        solid(x - s / 2, y - s / 2, z, x + s / 2, y + s / 2, z + s * 0.8)


def lamp_panel(x, y):
    box("luz", x, y, 3.37, 1.2, 0.4, 0.03)
