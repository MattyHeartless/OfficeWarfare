"""Chaleco antibalas para Office Warfare (equipo de juego, no es ropa del catalogo).

Se ejecuta DESPUES de char_modular.py (mismo namespace: usa Part, put, box, prism, SRC_P, SRC_W, PARTS, rig).
Crea el nodo "Equipo_chaleco", una malla con los mismos 30 huesos del personaje:
  - sale con una holgura sobre la prenda mas gruesa (la sudadera), asi cubre cualquier camisa, polo, saco,
    jersey, mandil... y se mueve con la columna y el pecho igual que ellas;
  - sin mangas: deja libres los brazos (aberturas) y se sostiene con tirantes sobre los hombros;
  - colores fijos por vertice (material "fijo"): azul marino, placas gris oscuro, franjas naranjas de seguridad.
Genera ademas una copia estatica "Chaleco_objeto" (sin esqueleto) para el objeto que se recoge en el mapa.
Frente = -Y, izquierda = +X, metros, pies en z = 0.
"""
import math

import bmesh
import bpy
from mathutils import Vector, kdtree

V = Vector

NAVY, NAVY_DARK, PLATE = "#1f2d44", "#16202f", "#3b4049"
BAND, PIPING, HI = "#2c3f5e", "#8d98a8", "#ff8a00"

# ---------------------------------------------------------------- pesos
# Solo se heredan pesos de vertices del torso del cuerpo base (no de los brazos), para que el chaleco
# siga a la cadera, la columna y el pecho y no se arrastre con los brazos al apuntar.
TORSO_BONES = ("Hips", "Spine", "Chest")
_tree = kdtree.KDTree(len(SRC_P))
_ok = []
for i, w in enumerate(SRC_W):
    top = max(w, key=w.get)
    if top in TORSO_BONES:
        _tree.insert(SRC_P[i], i)
        _ok.append(i)
_tree.balance()


def torso_weights(p, n=4):
    acc = {}
    near = _tree.find_n(p, n)
    for _, idx, dist in near:
        k = 1.0 / (dist + 0.01)
        for bone, val in SRC_W[idx].items():
            if bone in TORSO_BONES:
                acc[bone] = acc.get(bone, 0.0) + val * k
    total = sum(acc.values()) or 1.0
    return {b: v / total for b, v in acc.items() if v / total > 0.02}


# ------------------------------------------------------------ anillos del torso
# (z, medio ancho, fondo adelante, fondo atras): mas grueso que la sudadera (la prenda mas ancha)
RINGS = [(0.985, 0.176, 0.126, 0.118), (1.050, 0.182, 0.136, 0.128), (1.130, 0.204, 0.150, 0.142),
         (1.240, 0.230, 0.158, 0.152), (1.310, 0.236, 0.162, 0.158), (1.365, 0.218, 0.158, 0.160),
         (1.425, 0.200, 0.150, 0.152)]
SEG = 24
THICK = 0.014


def ring_at(z):
    for (z0, *a), (z1, *b) in zip(RINGS, RINGS[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [x + (y - x) * t for x, y in zip(a, b)]
    return list(RINGS[-1][1:])


def gap(z):
    """Medio angulo (grados, desde el eje de los costados) que se abre para dejar pasar los brazos."""
    if z <= 1.295:
        return 0.0
    return min(58.0, (z - 1.295) / (1.365 - 1.295) * 58.0)


def shell_geometry():
    bm = bmesh.new()
    loops = []
    for z, rx, yf, yb in RINGS:
        ring = []
        for i in range(SEG):
            t = math.tau * i / SEG                       # 0 = frente, pi = atras
            c = math.cos(t)
            y = -yf * c if c >= 0 else -yb * c
            ring.append(bm.verts.new((rx * math.sin(t), y, z)))
        loops.append(ring)
    for k, (a, b) in enumerate(zip(loops, loops[1:])):
        for i in range(SEG):
            mid = (i + 0.5) * 360 / SEG                  # 0 = frente, 90 = costado, 180 = espalda
            zc = (RINGS[k][0] + RINGS[k + 1][0]) / 2
            ang_from_side = min(abs(mid - 90), abs(mid - 270))
            if ang_from_side < gap(zc):
                continue
            bm.faces.new((a[i], a[(i + 1) % SEG], b[(i + 1) % SEG], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=-THICK)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def face_color(c):
    """Color por zona: franja de seguridad, cintura (faja lateral) y tela base."""
    if abs(c.z - 1.355) < 0.012:
        return HI
    if abs(c.x) > 0.16 and 1.0 < c.z < 1.2:
        return BAND
    if c.z < 1.0:
        return NAVY_DARK
    return NAVY


def add_bm(part, bm, color_fn=None, color=NAVY, weights=None, flat=False):
    bm.verts.index_update()
    pts = [v.co.copy() for v in bm.verts]
    groups = {}
    for f in bm.faces:
        col = color_fn(sum((v.co for v in f.verts), V()) / len(f.verts)) if color_fn else color
        groups.setdefault(col, []).append([v.index for v in f.verts])
    w = [weights if weights else torso_weights(p) for p in pts]
    for col, faces in groups.items():
        part.add(pts, faces, w, "fijo", col, flat)
    bm.free()


def chaleco(p):
    # --- cuerpo: faja de tela con aberturas para los brazos
    add_bm(p, shell_geometry(), face_color)

    # --- tirantes sobre los hombros (cinta acolchada de frente a espalda)
    def shoulder_z(x):
        near = [v.z for v in (SRC_P[i] for i in _ok) if abs(abs(v.x) - x) < 0.02 and abs(v.y) < 0.07]
        return max(near) if near else 1.47

    for sx in (-1, 1):
        x_in, x_out = 0.085, 0.165
        path = [(sx * x_in, -0.148, 1.405), (sx * (x_in + 0.03), -0.108, 1.452),
                (sx * (x_out - 0.02), -0.045, shoulder_z(x_out - 0.02) + 0.02),
                (sx * (x_out - 0.02), 0.045, shoulder_z(x_out - 0.02) + 0.02),
                (sx * (x_in + 0.03), 0.108, 1.452), (sx * x_in, 0.152, 1.405)]
        bm = bmesh.new()
        row = []
        for q, (x, y, z) in enumerate(path):
            row.append((bm.verts.new((x - sx * 0.026, y, z)), bm.verts.new((x + sx * 0.026, y, z))))
        for a, b in zip(row, row[1:]):
            bm.faces.new((a[0], a[1], b[1], b[0]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.016)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        add_bm(p, bm, color=NAVY_DARK, weights={"Chest": 1.0})
        # broche de cierre en la orilla del hombro
        box(p, (sx * (x_in + 0.01), -0.151, 1.40), (0.05, 0.012, 0.022), HI, "Chest", rot=None)
        box(p, (sx * (x_in + 0.01), 0.155, 1.40), (0.05, 0.012, 0.022), HI, "Chest", rot=None)

    # --- placas balisticas delante y atras (silueta tipo placa con esquinas altas cortadas)
    plate = [(-0.098, 1.12), (0.098, 1.12), (0.108, 1.33), (0.075, 1.385), (-0.075, 1.385), (-0.108, 1.33)]
    prism(p, plate, -0.176, -0.152, PLATE, "Chest")
    prism(p, plate, 0.152, 0.180, PLATE, "Chest")
    outline = [(x * 1.12, z) for x, z in plate]
    prism(p, [(-0.104, 1.115), (0.104, 1.115), (0.114, 1.335), (0.08, 1.392), (-0.08, 1.392), (-0.114, 1.335)],
          -0.1555, -0.150, PIPING, "Chest")
    prism(p, [(-0.104, 1.115), (0.104, 1.115), (0.114, 1.335), (0.08, 1.392), (-0.08, 1.392), (-0.114, 1.335)],
          0.150, 0.1565, PIPING, "Chest")

    # --- cargadores en la cintura (frente) con su solapa
    for x in (-0.085, 0.0, 0.085):
        box(p, (x, -0.176, 1.045), (0.066, 0.034, 0.092), NAVY_DARK, {"Spine": 0.5, "Hips": 0.5})
        box(p, (x, -0.1945, 1.075), (0.06, 0.004, 0.034), BAND, {"Spine": 0.5, "Hips": 0.5})
        box(p, (x, -0.197, 1.074), (0.012, 0.004, 0.012), HI, {"Spine": 0.5, "Hips": 0.5})

    # --- franjas reflejantes (franja de seguridad) sobre las placas, al frente y atras
    for y in (-0.181, 0.185):
        box(p, (0, y, 1.355), (0.30, 0.004, 0.026), HI, "Chest")

    # --- parche "OW" al pecho (cuadro blanco con letras de cajas)
    box(p, (-0.052, -0.1825, 1.255), (0.066, 0.004, 0.044), "#f4f4f0", "Chest")
    for dx, (w, h, ox, oz) in ((-0.067, (0.008, 0.032, 0, 0)), (-0.037, (0.008, 0.032, 0, 0))):
        box(p, (dx, -0.1845, 1.255), (w, 0.003, h), "#16202f", "Chest")
    box(p, (-0.052, -0.1845, 1.2705), (0.038, 0.003, 0.008), "#16202f", "Chest")
    box(p, (-0.052, -0.1845, 1.2395), (0.038, 0.003, 0.008), "#16202f", "Chest")
    for dx in (0.002, 0.012, 0.022):
        box(p, (dx, -0.1845, 1.255), (0.007, 0.003, 0.032 if dx == 0.012 else 0.026), "#16202f", "Chest")

    # --- asa de rescate y cierre de espalda
    box(p, (0, 0.1855, 1.4), (0.07, 0.012, 0.02), NAVY_DARK, "Chest")
    for sx in (-1, 1):
        box(p, (sx * 0.222, 0.0, 1.145), (0.014, 0.1, 0.07), PIPING, {"Spine": 1})   # hebillas de la faja


# ---------------------------------------------------------------- construir
_part = Part("Equipo_chaleco")
chaleco(_part)
VEST = _part.build()
PARTS[("equipo", "chaleco")] = VEST
VEST_TRIS = sum(len(q.vertices) - 2 for q in VEST.data.polygons)
