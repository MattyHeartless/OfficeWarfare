"""Coberturas contra disparos, colocadas solas en los huecos libres.

Se ejecuta dentro de level_build.py despues de decorar los pisos. Cada pieza
deja al menos GAP metros a su alrededor para que se pueda rodear.
"""
GAP = 0.8


def pillar(x, y, rz):
    wm = WALL_MAT[state["floor"]]
    box(wm, x, y, 0, 0.7, 0.7, 3.4)
    box("metal_oscuro", x, y, 0, 0.76, 0.76, 0.14)
    for k in range(4):
        box("amarillo" if k % 2 == 0 else "negro_mate", x, y,
            0.14 + k * 0.09, 0.72, 0.72, 0.09)
    solid(x - 0.37, y - 0.37, 0, x + 0.37, y + 0.37, 3.4)


def flipped_desk(x, y, rz):
    """Escritorio volcado: cubierta de pie, patas hacia atras."""
    part("madera", x, y, rz, 0, 0, 0, 1.8, 0.08, 1.05)
    part("madera_oscura", x, y, rz, 0, -0.05, 1.0, 1.82, 0.02, 0.06)
    for dx in (-0.82, 0.82):
        for z in (0.06, 0.92):
            part("metal_oscuro", x, y, rz, dx, 0.32, z, 0.07, 0.58, 0.07)
    for i in range(5):
        px, py = turned(x, y, rz, rng.uniform(-0.8, 0.8),
                        rng.uniform(0.2, 0.55))
        box("papel", px, py, 0.002 + i * 0.002, 0.21, 0.29, 0.003,
            rz=rng.uniform(0, 180))
    cx, cy = turned(x, y, rz, 0, 0.26)
    footprint(cx, cy, rz, 1.8, 0.66, 1.05)


def paper_bunker(x, y, rz):
    """Pared de cajas de hojas, altura de agachado."""
    for j in range(4):
        n = 4 if j < 3 else 2
        for i in range(n):
            dx = (i - (n - 1) / 2) * 0.46
            part("carton", x, y, rz, dx, 0, j * 0.29, 0.44, 0.46, 0.28)
            part("blanco", x, y, rz, dx, -0.235, j * 0.29 + 0.07, 0.26,
                 0.006, 0.12)
            part("azul", x, y, rz, dx, 0, j * 0.29 + 0.27, 0.45, 0.47, 0.025)
    footprint(x, y, rz, 1.84, 0.48, 1.16)


def box_tower(x, y, rz):
    """Tarima con cajas apiladas, cubre de pie."""
    for k in range(3):
        part("madera", x, y, rz, 0, -0.38 + k * 0.38, 0, 1.3, 0.16, 0.14)
    part("madera", x, y, rz, 0, 0, 0.14, 1.34, 0.94, 0.04)
    for j, (n, h) in enumerate(((2, 0.62), (2, 0.58), (2, 0.55))):
        z = 0.18 + sum((0.62, 0.58, 0.55)[:j])
        for i in range(n):
            dx = (i - (n - 1) / 2) * 0.64
            part("carton", x, y, rz, dx, 0, z, 0.62, 0.86, h - 0.01)
            part("cinta", x, y, rz, dx, 0, z + h - 0.012, 0.625, 0.12, 0.006)
    footprint(x, y, rz, 1.34, 0.94, 1.93)


def vending(x, y, rz):
    color = ("rojo", "azul", "verde")[state["floor"] % 3]
    part(color, x, y, rz, 0, 0, 0, 1.1, 0.75, 1.95)
    part("plastico_negro", x, y, rz, -0.14, -0.38, 0.55, 0.68, 0.02, 1.25)
    for j in range(4):
        part("metal", x, y, rz, -0.14, -0.395, 0.62 + j * 0.3, 0.66, 0.012,
             0.02)
        for i in range(5):
            px, py = turned(x, y, rz, -0.4 + i * 0.13, -0.4)
            cyl(rng.choice(("rojo", "amarillo", "verde", "naranja", "blanco")),
                px, py, 0.65 + j * 0.3, 0.04, 0.15, 8)
    part("luz", x, y, rz, 0.38, -0.38, 1.4, 0.2, 0.015, 0.3)
    part("metal_oscuro", x, y, rz, -0.14, -0.385, 0.18, 0.68, 0.02, 0.22)
    footprint(x, y, rz, 1.1, 0.8, 1.95)


def lockers(x, y, rz):
    for i in range(4):
        dx = -0.69 + i * 0.46
        mat = "metal" if i % 2 else "mampara_gris"
        part(mat, x, y, rz, dx, 0, 0, 0.45, 0.5, 1.85)
        for k in range(3):
            part("metal_oscuro", x, y, rz, dx, -0.255, 1.5 + k * 0.07, 0.28,
                 0.008, 0.025)
        part("oro", x, y, rz, dx + 0.14, -0.265, 0.95, 0.04, 0.03, 0.12)
    footprint(x, y, rz, 1.84, 0.52, 1.85)


def whiteboard(x, y, rz):
    """Pizarron con ruedas con el plan de batalla."""
    part("metal", x, y, rz, 0, 0, 0.3, 1.8, 0.09, 1.6)
    for s in (-1, 1):
        part("blanco", x, y, rz, 0, s * 0.048, 0.37, 1.68, 0.008, 1.46)
        for i in range(7):
            part(("rojo", "azul", "verde")[i % 3], x, y, rz,
                 rng.uniform(-0.55, 0.55), s * 0.055,
                 0.55 + i * 0.17, rng.uniform(0.15, 0.6), 0.004, 0.025)
    for dx in (-0.84, 0.84):
        part("metal_oscuro", x, y, rz, dx, 0, 0, 0.07, 0.6, 0.07)
        part("metal_oscuro", x, y, rz, dx, 0, 0.07, 0.05, 0.05, 0.25)
    part("tela_negra", x, y, rz, 0, 0, 0.07, 1.7, 0.1, 0.28)   # lona baja
    footprint(x, y, rz, 1.8, 0.6, 1.9)


# nombre: (funcion, largo, fondo, centro del fondo en Y local)
COVERS = {
    "pilar": (pillar, 0.76, 0.76, 0.0),
    "volcado": (flipped_desk, 1.8, 0.66, 0.26),
    "hojas": (paper_bunker, 1.84, 0.48, 0.0),
    "cajas": (box_tower, 1.34, 0.94, 0.0),
    "maquina": (vending, 1.1, 0.8, 0.0),
    "casilleros": (lockers, 1.84, 0.52, 0.0),
    "pizarron": (whiteboard, 1.8, 0.6, 0.0),
}
PLAN = ["pilar", "pilar", "volcado", "cajas", "hojas", "maquina", "volcado",
        "pizarron", "casilleros", "hojas", "pilar", "cajas", "volcado",
        "hojas"]
# zonas (x0, y0, x1, y1) que no tienen colision pero no deben taparse
KEEP_OUT = {5: [(-11.0, -8.0, -5.5, -5.0), (-1.8, 1.2, 8.8, 2.4),
                (-1.8, -2.4, 8.8, -1.2), (-15, -1.8, -2.0, 1.8)]}
# area jugable; la esquina x<-9, y>3 es la oficina privada
AREA = (-14.0, -8.8, 8.6, 8.8)


def overlaps(a, b, gap):
    return (a[0] - gap < b[2] and a[2] + gap > b[0]
            and a[1] - gap < b[3] and a[3] + gap > b[1])


def free(rect, n, placed):
    z = n * FH
    for c in colliders:
        if c[5] > z + 0.05 and c[2] < z + 1.8 and overlaps(
                rect, (c[0], c[1], c[3], c[4]), GAP):
            return False
    if n != 5 and overlaps(rect, (-15, 3, -9, 10), GAP):
        return False
    if any(overlaps(rect, k, 0.1) for k in KEEP_OUT.get(n, [])):
        return False
    points = [(s["pos"][0], -s["pos"][2], 1.1) for s in spawns + items
              if s["piso"] == n]
    points += [(d["centro"][0], -d["centro"][2], 1.7) for d in doors
               if d["piso"] == n]
    points.append((10.0, 0.0, 2.2))                    # frente al ascensor
    for px, py, r in points:
        if overlaps(rect, (px, py, px, py), r):
            return False
    cx, cy = (rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2
    return all(math.hypot(cx - qx, cy - qy) > 2.6 for qx, qy in placed)


def add_covers():
    count = []
    for n in range(6):
        set_floor(n)
        placed = []
        picker = random.Random(500 + n)
        for name in PLAN:
            build, w, d, off = COVERS[name]
            for _ in range(900):
                x = picker.uniform(AREA[0], AREA[2])
                y = picker.uniform(AREA[1], AREA[3])
                rz = picker.choice((0, 90, 180, 270))
                cx, cy = turned(x, y, rz, 0, off)
                sx, sy = (d, w) if rz % 180 else (w, d)
                rect = (cx - sx / 2, cy - sy / 2, cx + sx / 2, cy + sy / 2)
                if free(rect, n, placed):
                    build(x, y, rz)
                    placed.append((cx, cy))
                    break
        count.append(len(placed))
    return count
