"""Escenario del lobby (sala de espera) de Office Warfare.

Oficina azul pastel estilo caricatura con una mesa grande, un tapete rosa y 8 podios
(uno por jugador) con su reflector de teatro encima. Escala en metros.

Se ejecuta con Blender (sin interfaz o desde el MCP):
    Blender -b -P lobby_build.py
Genera:
  export/OWLobby.glb
  blender/OWLobby.blend

Convencion: el piso del podio (donde se paran los pies) esta en z=0, el personaje mira
hacia -Y de Blender (= +Z en glTF, hacia la camara). Camara sugerida en CamaraLobby.
Nodos: Slot_1..Slot_8, Slot_Local, Spot_1..Spot_8 (luces Spot), Foco_N (carcasa),
Cono_N (cono de luz falso), Podio_N, Escenario (toda la oficina), CamaraLobby(+_Target).
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT = os.environ.get("OW_ART_ROOT", __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art"))
for d in (f"{ROOT}/export", f"{ROOT}/blender"):
    os.makedirs(d, exist_ok=True)

random.seed(11)
bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
PI = math.pi

# ------------------------------------------------------------------ medidas clave
F = -0.30            # piso de la oficina (cara superior)
SLAB_TOP = F + 0.12  # borde azul de la mesa
BLOT_TOP = SLAB_TOP + 0.04   # tapete rosa
POD_BASE = BLOT_TOP  # el podio mide 0.14 y su cara superior queda en z=0
POD_H = -POD_BASE
CEIL = 6.0
WALL_X = 10.5        # pared izquierda/derecha (cara interior)
WALL_Y = 8.5         # pared del fondo (cara interior)
FRONT_Y = -9.0       # el frente esta abierto (aqui va la camara)

# ------------------------------------------------------------------ materiales
_mats = {}


def mat(name, color, rough=0.85, emit=0.0, emit_color=None, alpha=1.0, metal=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit > 0:
        b.inputs["Emission Color"].default_value = (*(emit_color or color), 1)
        b.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
    m.diffuse_color = (*color, 1)
    _mats[name] = m
    return m


M = dict(
    wall=mat("Pared", (0.68, 0.84, 0.97)),
    wall_dark=mat("ParedZocalo", (0.50, 0.70, 0.88)),
    floor=mat("Piso", (0.78, 0.89, 0.97)),
    ceil=mat("Techo", (0.93, 0.96, 0.99)),
    ceil_line=mat("TechoRiel", (0.78, 0.85, 0.92)),
    light=mat("PanelLuz", (1, 1, 1), emit=2.5),
    slab=mat("MesaAzul", (0.50, 0.72, 0.88)),
    slab_light=mat("MesaBorde", (0.66, 0.83, 0.94)),
    blotter=mat("TapeteRosa", (0.98, 0.77, 0.80)),
    blotter_edge=mat("TapeteBorde", (0.97, 0.69, 0.74)),
    wood=mat("Madera", (0.90, 0.74, 0.52)),
    wood_dark=mat("MaderaOscura", (0.80, 0.62, 0.42)),
    white=mat("Blanco", (0.97, 0.97, 0.98)),
    gray=mat("GrisArchivero", (0.74, 0.77, 0.81)),
    gray_dark=mat("GrisOscuro", (0.55, 0.59, 0.65)),
    black=mat("Negro", (0.18, 0.19, 0.22)),
    silver=mat("Plata", (0.80, 0.83, 0.88), rough=0.4, metal=0.5),
    green=mat("Hoja", (0.38, 0.70, 0.45)),
    green2=mat("HojaClara", (0.55, 0.80, 0.50)),
    pot=mat("Maceta", (0.88, 0.58, 0.45)),
    soil=mat("Tierra", (0.45, 0.33, 0.28)),
    chair=mat("SillaAzul", (0.34, 0.54, 0.82)),
    screen=mat("Pantalla", (0.55, 0.80, 0.98), emit=0.6),
    pink_b=mat("CarpetaRosa", (0.96, 0.60, 0.70)),
    blue_b=mat("CarpetaAzul", (0.42, 0.62, 0.88)),
    green_b=mat("CarpetaVerde", (0.45, 0.74, 0.62)),
    yellow=mat("PostItAmarillo", (1.0, 0.90, 0.45)),
    pink=mat("PostItRosa", (1.0, 0.70, 0.78)),
    mint=mat("PostItMenta", (0.72, 0.93, 0.78)),
    cyan=mat("PostItCeleste", (0.70, 0.88, 1.0)),
    mug=mat("TazaBlanca", (0.97, 0.96, 0.95), rough=0.5),
    coffee=mat("Cafe", (0.35, 0.22, 0.16), rough=0.3),
    pencil_y=mat("LapizAmarillo", (1.0, 0.80, 0.25)),
    pencil_r=mat("LapizRosa", (1.0, 0.55, 0.62)),
    pencil_b=mat("LapizAzul", (0.35, 0.60, 0.95)),
    pencil_g=mat("LapizVerde", (0.45, 0.80, 0.55)),
    wood_tip=mat("PuntaLapiz", (0.95, 0.82, 0.62)),
    cup=mat("VasoLapices", (0.85, 0.88, 0.96)),
    paper=mat("Papel", (0.99, 0.99, 0.96)),
    cork=mat("Corcho", (0.85, 0.66, 0.45)),
    frame=mat("MarcoVentana", (0.95, 0.96, 0.98)),
    glass=mat("VistaCielo", (0.78, 0.91, 1.0), emit=1.0),
    blind=mat("Persiana", (0.96, 0.95, 0.90)),
    tree=mat("ArbolLejano", (0.52, 0.78, 0.55), emit=0.5),
    city=mat("EdificioLejano", (0.82, 0.88, 0.95), emit=0.5),
    note_line=mat("Garabato", (0.45, 0.55, 0.75)),
    pod=mat("PodioBlanco", (0.94, 0.96, 1.0)),
    pod_ring=mat("PodioAro", (0.62, 0.72, 0.86)),
    pod_local=mat("PodioLocal", (1.0, 0.62, 0.72)),
    pod_local_ring=mat("PodioLocalAro", (1.0, 0.85, 0.89)),
    spot_body=mat("FocoCarcasa", (0.26, 0.28, 0.34), rough=0.5, metal=0.3),
    spot_lens=mat("FocoLente", (1.0, 0.97, 0.80), emit=3.0),
    cone=mat("ConoLuz", (1.0, 0.95, 0.75), emit=1.0, alpha=0.07),
    cone_local=mat("ConoLuzLocal", (1.0, 0.85, 0.88), emit=1.0, alpha=0.10),
)


# ------------------------------------------------------------------ constructor de mallas
class Builder:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []

    def _tag(self, verts, m):
        if m not in self.mats:
            self.mats.append(m)
        i = self.mats.index(m)
        faces = {f for v in verts for f in v.link_faces}
        for f in faces:
            f.material_index = i

    @staticmethod
    def _mtx(c, rot, sc):
        if isinstance(rot, Quaternion):
            r = rot.to_matrix().to_4x4()
        else:
            r = Euler(rot, "XYZ").to_matrix().to_4x4()
        return Matrix.Translation(c) @ r @ Matrix.Diagonal((sc[0], sc[1], sc[2], 1))

    def box(self, m, c, size, rot=(0, 0, 0)):
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=self._mtx(c, rot, size))
        self._tag(r["verts"], M[m] if isinstance(m, str) else m)

    def cyl(self, m, c, r, h, seg=16, rot=(0, 0, 0), r2=None, sc=(1, 1, 1)):
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg,
                                    radius1=r, radius2=r if r2 is None else r2, depth=h,
                                    matrix=self._mtx(c, rot, sc))
        self._tag(res["verts"], M[m] if isinstance(m, str) else m)

    def sphere(self, m, c, r, sc=(1, 1, 1), rot=(0, 0, 0), seg=8, rings=6):
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=rings, radius=r,
                                        matrix=self._mtx(c, rot, sc))
        self._tag(res["verts"], M[m] if isinstance(m, str) else m)

    def tube(self, m, pts, rad, seg=6, closed=False):
        pts = [Vector(p) for p in pts]
        n = len(pts)
        rings = []
        for i, p in enumerate(pts):
            if closed:
                t = pts[(i + 1) % n] - pts[i - 1]
            else:
                t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
            t.normalize()
            up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            a = t.cross(up).normalized()
            b = t.cross(a).normalized()
            ring = [self.bm.verts.new(p + (a * math.cos(k * 2 * PI / seg) + b * math.sin(k * 2 * PI / seg)) * rad)
                    for k in range(seg)]
            rings.append(ring)
        last = n if closed else n - 1
        verts = [v for r in rings for v in r]
        for i in range(last):
            r0, r1 = rings[i], rings[(i + 1) % n]
            for k in range(seg):
                try:
                    self.bm.faces.new((r0[k], r0[(k + 1) % seg], r1[(k + 1) % seg], r1[k]))
                except ValueError:
                    pass
        self._tag(verts, M[m] if isinstance(m, str) else m)

    def to_object(self, name=None, smooth=False):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(name or self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        for p in me.polygons:
            p.use_smooth = smooth
        ob = bpy.data.objects.new(name or self.name, me)
        scene.collection.objects.link(ob)
        return ob


def quat_z(a, b):
    """Rotacion que lleva el eje +Z local hacia el vector (a - b)."""
    return (Vector(a) - Vector(b)).to_track_quat("Z", "Y")


# ------------------------------------------------------------------ piezas reutilizables
def plant(b, x, y, z, s=1.0, bushy=False):
    b.cyl("pot", (x, y, z + 0.17 * s), 0.17 * s, 0.34 * s, 12, r2=0.24 * s)
    b.cyl("soil", (x, y, z + 0.34 * s), 0.225 * s, 0.03 * s, 12)
    if bushy:
        for dx, dy, dz, r, mm in [(0, 0, 0.62, 0.34, "green"), (0.2, 0.05, 0.5, 0.26, "green2"),
                                  (-0.2, -0.05, 0.48, 0.26, "green"), (0.02, -0.18, 0.72, 0.2, "green2")]:
            b.sphere(mm, (x + dx * s, y + dy * s, z + dz * s), r * s, seg=8, rings=6)
        return
    for k in range(7):
        az = k * 2 * PI / 7 + random.uniform(-0.2, 0.2)
        tilt = random.uniform(0.35, 0.75)
        q = Euler((tilt, 0, az), "XYZ").to_quaternion()
        d = q @ Vector((0, 0, 1))
        ln = random.uniform(0.5, 0.75) * s
        c = Vector((x, y, z + 0.34 * s)) + d * ln * 0.5
        b.sphere("green" if k % 2 else "green2", c, 1.0, sc=(0.08 * s, 0.025 * s, ln / 2),
                 rot=q, seg=6, rings=4)


def pencil(b, base, direction, length, color, r=0.03):
    q = Vector(direction).to_track_quat("Z", "Y")
    d = Vector(direction).normalized()
    base = Vector(base)
    b.cyl(color, base + d * length * 0.45, r, length * 0.9, 6, rot=q)
    b.cyl("wood_tip", base + d * length * 0.93, r, length * 0.06, 6, rot=q, r2=r)
    b.cyl("black", base + d * length * 1.0, r * 0.35, length * 0.08, 6, rot=q, r2=0.001)


def postit(b, pos, mname, rz=0.0, size=0.3, wall=True):
    if wall:
        b.box(mname, pos, (size, 0.012, size), rot=(0, rz, 0))
    else:
        b.box(mname, pos, (size, size, 0.012), rot=(0, 0, rz))


def paper_clip(b, c, rz=0.0, s=1.0):
    r = 0.03 * s
    cx, cy, cz = c
    # espiral aplanada tipo clip: dos ovalos concentricos unidos
    pts = []
    for t in [i / 24 * PI for i in range(25)]:      # semicirculo superior grande
        pts.append((-0.22 + 0.22 * 2 * (t / PI) * 0 - 0.22 * math.cos(t) * 0 + 0.22 * math.cos(PI - t) * 0 + 0, 0, 0))
    pts = []
    w, h = 0.2 * s, 0.55 * s
    path = [(-w, -h, 0), (-w, h, 0), (-w * 0.35, h + 0.1 * s, 0), (w, h, 0), (w, -h * 0.6, 0),
            (w * 0.3, -h - 0.08 * s, 0), (-w * 0.55, -h * 0.5, 0), (-w * 0.55, h * 0.6, 0)]
    ca, sa = math.cos(rz), math.sin(rz)
    pp = [(cx + px * ca - py * sa, cy + px * sa + py * ca, cz + r) for px, py, _ in path]
    b.tube("silver", pp, r, seg=5)


def binder_clip(b, c, rz=0.0, color="black", s=1.0):
    cx, cy, cz = c
    q = Euler((0, 0, rz), "XYZ").to_quaternion()
    body = b
    # cuerpo trapezoidal (cono de 4 caras aplastado)
    b.cyl(color, (cx, cy, cz + 0.16 * s), 0.34 * s, 0.32 * s, 4, rot=Euler((0, 0, rz + PI / 4), "XYZ").to_quaternion(),
          r2=0.16 * s, sc=(1.25, 0.55, 1))
    for sgn in (-1, 1):   # asas de alambre
        pts = []
        for k in range(9):
            a = PI * k / 8
            lx = sgn * 0.0 + (0.0)
            px = (-0.34 + 0.68 * k / 8) * s * 0.95
            pz = 0.3 * s + math.sin(a) * 0.17 * s
            pts.append(Vector((px, sgn * 0.09 * s, pz)))
        pts = [Vector((cx, cy, cz)) + q @ p for p in pts]
        b.tube("silver", pts, 0.015 * s, seg=4)


def book(b, c, size, mname, rz=0.0):
    b.box(mname, c, size, rot=(0, 0, rz))


# ------------------------------------------------------------------ ESCENARIO
E = Builder("Escenario")

# piso, techo, paredes -------------------------------------------------------
E.box("floor", (0, (WALL_Y + FRONT_Y) / 2, F - 0.25), (2 * WALL_X + 1.2, WALL_Y - FRONT_Y + 0.6, 0.5))
E.box("ceil", (0, (WALL_Y + FRONT_Y) / 2, CEIL + 0.15), (2 * WALL_X + 1.2, WALL_Y - FRONT_Y + 0.6, 0.3))
E.box("wall", (0, WALL_Y + 0.15, (F + CEIL) / 2), (2 * WALL_X + 1.2, 0.3, CEIL - F))
E.box("wall", (WALL_X + 0.15, (WALL_Y + FRONT_Y) / 2, (F + CEIL) / 2), (0.3, WALL_Y - FRONT_Y, CEIL - F))
E.box("wall_dark", (0, WALL_Y - 0.02, F + 0.22), (2 * WALL_X, 0.05, 0.44))   # zocalo
E.box("wall_dark", (WALL_X - 0.02, (WALL_Y + FRONT_Y) / 2, F + 0.22), (0.05, WALL_Y - FRONT_Y, 0.44))
E.box("wall_dark", (-WALL_X + 0.02, (WALL_Y + FRONT_Y) / 2, F + 0.22), (0.05, WALL_Y - FRONT_Y, 0.44))

# pared izquierda con ventanas
WZ0, WZ1 = 1.3, 4.7
windows = [(0.5, 3.7), (4.9, 8.1)]
ymin = FRONT_Y
segs, cur = [], ymin
for y0, y1 in windows:
    segs.append((cur, y0))
    cur = y1
segs.append((cur, WALL_Y))
for y0, y1 in segs:
    E.box("wall", (-WALL_X - 0.15, (y0 + y1) / 2, (F + CEIL) / 2), (0.3, y1 - y0, CEIL - F))
for y0, y1 in windows:
    yc, wl = (y0 + y1) / 2, y1 - y0
    # bloques sobre y bajo la ventana
    E.box("wall", (-WALL_X - 0.15, yc, (F + WZ0) / 2), (0.3, wl + 0.01, WZ0 - F))
    E.box("wall", (-WALL_X - 0.15, yc, (WZ1 + CEIL) / 2), (0.3, wl + 0.01, CEIL - WZ1))
    # cielo y ciudad detras
    E.box("glass", (-WALL_X - 0.4, yc, (WZ0 + WZ1) / 2), (0.05, wl, WZ1 - WZ0))
    # marco
    fx = -WALL_X + 0.04
    E.box("frame", (fx, yc, WZ0), (0.12, wl + 0.2, 0.12))
    E.box("frame", (fx, yc, WZ1), (0.12, wl + 0.2, 0.12))
    E.box("frame", (fx, y0, (WZ0 + WZ1) / 2), (0.12, 0.12, WZ1 - WZ0))
    E.box("frame", (fx, y1, (WZ0 + WZ1) / 2), (0.12, 0.12, WZ1 - WZ0))
    E.box("frame", (fx, yc, (WZ0 + WZ1) / 2), (0.08, 0.07, WZ1 - WZ0))
    E.box("frame", (fx, yc, (WZ0 + WZ1) / 2 + 0.2), (0.08, wl, 0.07))
    # persiana a medio bajar
    for k in range(9):
        E.box("blind", (-WALL_X + 0.09, yc, WZ1 - 0.1 - k * 0.14), (0.05, wl - 0.1, 0.09), rot=(0, 0, 0))
    E.box("frame", (-WALL_X + 0.09, yc, WZ1 - 0.02), (0.1, wl - 0.1, 0.08))
    # arboles y edificios lejanos
    E.box("city", (-WALL_X - 0.9, yc - wl * 0.25, WZ0 + 1.2), (0.3, wl * 0.25, 2.6))
    E.box("city", (-WALL_X - 0.9, yc + wl * 0.32, WZ0 + 1.0), (0.3, wl * 0.3, 2.2))
    for k, (dy, dz, r) in enumerate([(-0.9, 0.55, 0.55), (-0.2, 0.45, 0.45), (0.7, 0.6, 0.6)]):
        E.sphere("tree", (-WALL_X - 0.7, yc + dy, WZ0 + dz), r, seg=8, rings=6)

# panel de luces del techo
for xi in (-6.0, 0.0, 6.0):
    for yi in (-4.5, 0.5, 5.5):
        E.box("light", (xi, yi, CEIL - 0.015), (2.4, 1.2, 0.04))
        E.box("ceil_line", (xi, yi, CEIL - 0.01), (2.6, 1.4, 0.02))
for xi in (-9.0, -3.0, 3.0, 9.0):
    E.box("ceil_line", (xi, (WALL_Y + FRONT_Y) / 2, CEIL - 0.01), (0.07, WALL_Y - FRONT_Y, 0.02))
for yi in (-7.0, -2.0, 3.0, 8.0):
    E.box("ceil_line", (0, yi, CEIL - 0.01), (2 * WALL_X, 0.07, 0.02))

# mesa grande + tapete rosa ---------------------------------------------------
SLAB_X, SLAB_Y0, SLAB_Y1 = 8.6, -7.0, 4.6
E.box("slab", ((0), (SLAB_Y0 + SLAB_Y1) / 2, (F + SLAB_TOP) / 2), (2 * SLAB_X, SLAB_Y1 - SLAB_Y0, SLAB_TOP - F))
E.box("slab_light", (0, SLAB_Y0 + 0.03, SLAB_TOP - 0.005), (2 * SLAB_X, 0.06, 0.012))
BX, BY0, BY1 = 8.0, -6.4, 4.0
E.box("blotter_edge", (0, (BY0 + BY1) / 2, SLAB_TOP + 0.01), (2 * BX + 0.15, BY1 - BY0 + 0.15, 0.02))
E.box("blotter", (0, (BY0 + BY1) / 2, SLAB_TOP + 0.02), (2 * BX, BY1 - BY0, 0.04))
# tornillos dorados del marco de la mesa (esquinas)
for sx in (-1, 1):
    for sy, yy in ((0, SLAB_Y0 + 0.25), (1, SLAB_Y1 - 0.25)):
        E.cyl("yellow", (sx * (SLAB_X - 0.25), yy, SLAB_TOP + 0.01), 0.07, 0.03, 8)

# escritorio de madera (fondo izquierda) --------------------------------------
DX0, DX1, DY0, DY1, DH = -9.0, -3.8, 6.9, 8.3, 1.05
E.box("wood", ((DX0 + DX1) / 2, (DY0 + DY1) / 2, F + DH - 0.06), (DX1 - DX0, DY1 - DY0, 0.12))
E.box("wood_dark", (DX0 + 0.1, (DY0 + DY1) / 2, F + DH / 2 - 0.06), (0.14, DY1 - DY0 - 0.1, DH - 0.12))
E.box("wood_dark", (DX1 - 0.65, (DY0 + DY1) / 2, F + DH / 2 - 0.06), (1.2, DY1 - DY0 - 0.1, DH - 0.12))
for k in range(3):
    E.box("wood", (DX1 - 0.65, DY0 - 0.01, F + 0.22 + k * 0.28), (1.1, 0.03, 0.22))
    E.box("gray_dark", (DX1 - 0.65, DY0 - 0.04, F + 0.22 + k * 0.28), (0.3, 0.03, 0.04))
# computadora
mx, my = -7.0, 7.7
zt = F + DH
E.box("white", (mx, my + 0.05, zt + 0.02), (0.45, 0.3, 0.04))
E.box("white", (mx, my + 0.05, zt + 0.17), (0.1, 0.08, 0.3))
E.box("white", (mx, my, zt + 0.57), (1.05, 0.1, 0.65))
E.box("screen", (mx, my - 0.055, zt + 0.57), (0.93, 0.02, 0.53))
E.box("white", (mx - 0.05, my - 0.65, zt + 0.025), (0.7, 0.24, 0.04))
E.box("gray", (mx + 0.55, my - 0.65, zt + 0.02), (0.12, 0.2, 0.04))
# lampara de escritorio
lx, ly = -8.3, 7.6
E.cyl("white", (lx, ly, zt + 0.03), 0.22, 0.06, 14)
E.tube("white", [(lx, ly, zt + 0.05), (lx + 0.05, ly, zt + 0.5), (lx + 0.35, ly - 0.05, zt + 0.85)], 0.025, seg=5)
E.cyl("blue_b", (lx + 0.5, ly - 0.08, zt + 0.82), 0.1, 0.45, 12, rot=(0, PI / 2 + 0.5, 0), r2=0.26)
# taza, libros, lapices
E.cyl("mug", (-5.0, 7.4, zt + 0.15), 0.15, 0.3, 14)
E.cyl("coffee", (-5.0, 7.4, zt + 0.29), 0.13, 0.02, 14)
E.tube("mug", [(-4.85, 7.4, zt + 0.22), (-4.72, 7.4, zt + 0.25), (-4.72, 7.4, zt + 0.12), (-4.85, 7.4, zt + 0.1)], 0.025, seg=5)
book(E, (-4.4, 7.9, zt + 0.07), (0.5, 0.35, 0.14), "pink_b", 0.2)
book(E, (-4.4, 7.9, zt + 0.21), (0.46, 0.32, 0.12), "blue_b", -0.15)
E.cyl("cup", (-8.7, 8.0, zt + 0.12), 0.1, 0.24, 10)
for k, c in enumerate(["pencil_y", "pencil_r", "pencil_b"]):
    pencil(E, (-8.7, 8.0, zt + 0.1), (0.2 * (k - 1), 0.05, 1), 0.4, c, 0.015)
# silla azul
cx_, cy_ = -6.3, 5.9
E.cyl("black", (cx_, cy_, F + 0.06), 0.05, 0.12, 8)
E.cyl("gray_dark", (cx_, cy_, F + 0.35), 0.04, 0.55, 8)
for k in range(5):
    a = k * 2 * PI / 5
    E.box("gray_dark", (cx_ + math.cos(a) * 0.25, cy_ + math.sin(a) * 0.25, F + 0.06),
          (0.5, 0.06, 0.05), rot=(0, 0, a))
    E.sphere("black", (cx_ + math.cos(a) * 0.5, cy_ + math.sin(a) * 0.5, F + 0.05), 0.05, seg=6, rings=4)
E.box("chair", (cx_, cy_, F + 0.67), (0.7, 0.7, 0.12))
E.box("chair", (cx_, cy_ - 0.4, F + 1.18), (0.66, 0.1, 0.8), rot=(-0.12, 0, 0))
E.box("gray_dark", (cx_ - 0.42, cy_, F + 0.95), (0.06, 0.55, 0.05))
E.box("gray_dark", (cx_ + 0.42, cy_, F + 0.95), (0.06, 0.55, 0.05))
E.box("gray_dark", (cx_ - 0.42, cy_, F + 0.8), (0.04, 0.04, 0.25))
E.box("gray_dark", (cx_ + 0.42, cy_, F + 0.8), (0.04, 0.04, 0.25))

# archiveros grises + plantas encima ------------------------------------------
for i, cxx in enumerate((4.0, 5.2, 6.4)):
    cyy = WALL_Y - 0.45
    h = 1.45 if i != 1 else 1.1
    E.box("gray", (cxx, cyy, F + h / 2), (1.1, 0.8, h))
    n = 4 if h > 1.3 else 3
    for k in range(n):
        zc = F + 0.2 + k * (h - 0.3) / n
        E.box("gray_dark", (cxx, cyy - 0.41, zc + 0.12), (0.95, 0.03, (h - 0.3) / n - 0.06))
        E.box("silver", (cxx, cyy - 0.45, zc + 0.12), (0.3, 0.04, 0.05))
    E.box("gray_dark", (cxx, cyy - 0.02, F + h + 0.01), (1.14, 0.84, 0.03))
plant(E, 4.0, WALL_Y - 0.45, F + 1.46, 1.1)
plant(E, 6.4, WALL_Y - 0.45, F + 1.46, 0.9)
E.box("paper", (5.2, WALL_Y - 0.45, F + 1.14), (0.5, 0.35, 0.04))
book(E, (5.2, WALL_Y - 0.45, F + 1.2), (0.45, 0.32, 0.08), "green_b", 0.2)
# plantas de piso
plant(E, -2.6, WALL_Y - 0.6, F, 1.6, bushy=True)
plant(E, 2.5, WALL_Y - 0.6, F, 1.2)
plant(E, -9.9, 2.0, F, 1.4)
plant(E, 8.9, WALL_Y - 0.6, F, 1.9, bushy=True)

# pizarron blanco y corcho ----------------------------------------------------
wb_x, wb_z = 8.4, 3.2
E.box("gray", (wb_x, WALL_Y - 0.04, wb_z), (3.2, 0.08, 2.0))
E.box("white", (wb_x, WALL_Y - 0.09, wb_z), (3.0, 0.02, 1.8))
E.box("gray", (wb_x, WALL_Y - 0.14, wb_z - 0.97), (2.4, 0.1, 0.06))
pencil(E, (wb_x - 0.6, WALL_Y - 0.17, wb_z - 0.93), (1, 0, 0), 0.25, "pencil_r", 0.02)
pencil(E, (wb_x - 0.2, WALL_Y - 0.17, wb_z - 0.93), (1, 0, 0), 0.25, "pencil_b", 0.02)
for k in range(5):
    E.box("note_line", (wb_x - 0.6, WALL_Y - 0.1, wb_z + 0.6 - k * 0.22), (1.2 - k * 0.1, 0.01, 0.03))
for dx, dz, rz, mm in [(0.7, 0.45, 0.06, "paper"), (1.1, -0.1, -0.05, "paper"), (-1.0, -0.3, 0.04, "paper")]:
    E.box(mm, (wb_x + dx, WALL_Y - 0.1, wb_z + dz), (0.55, 0.012, 0.7), rot=(0, rz, 0))
    for k in range(4):
        E.box("note_line", (wb_x + dx, WALL_Y - 0.11, wb_z + dz + 0.2 - k * 0.12), (0.4, 0.01, 0.025), rot=(0, rz, 0))
postit(E, (wb_x - 0.2, WALL_Y - 0.11, wb_z + 0.55), "yellow", 0.1, 0.28)
postit(E, (wb_x + 0.2, WALL_Y - 0.11, wb_z - 0.35), "pink", -0.1, 0.28)
# corcho
E.box("wood_dark", (5.6, WALL_Y - 0.04, 3.4), (2.1, 0.08, 1.5))
E.box("cork", (5.6, WALL_Y - 0.09, 3.4), (1.95, 0.02, 1.35))
for dx, dz, mm, rz in [(-0.6, 0.35, "yellow", 0.08), (0.1, 0.4, "pink", -0.1), (0.6, 0.1, "mint", 0.12),
                       (-0.3, -0.25, "cyan", -0.07), (0.45, -0.35, "yellow", 0.15)]:
    postit(E, (5.6 + dx, WALL_Y - 0.11, 3.4 + dz), mm, rz, 0.32)

# post-its sueltos en la pared del fondo
for x, z, mm, rz in [(-9.6, 3.4, "yellow", 0.1), (-8.5, 3.9, "pink", -0.12), (-6.0, 3.6, "mint", 0.08),
                     (-3.2, 3.2, "yellow", -0.1), (-1.4, 2.3, "pink", 0.15), (1.0, 4.0, "cyan", -0.08),
                     (2.2, 2.8, "yellow", 0.06), (9.8, 5.2, "pink", 0.1)]:
    postit(E, (x, WALL_Y - 0.01, z), mm, rz, 0.36)
# reloj / cuadrito
E.cyl("white", (-1.0, WALL_Y - 0.03, 4.4), 0.42, 0.05, 20, rot=(PI / 2, 0, 0))
E.cyl("black", (-1.0, WALL_Y - 0.07, 4.4), 0.03, 0.03, 8, rot=(PI / 2, 0, 0))
E.box("black", (-1.0, WALL_Y - 0.07, 4.55), (0.03, 0.02, 0.2))
E.box("black", (-0.9, WALL_Y - 0.07, 4.4), (0.2, 0.02, 0.03))

# primer plano ---------------------------------------------------------------
# carpetas grandes (izquierda, en el piso junto a la mesa)
bx = -9.55
for i, (mm, h, yy, rz) in enumerate([("pink_b", 2.2, 3.0, 0.0), ("blue_b", 2.0, 3.45, 0.0), ("green_b", 1.9, 3.9, 0.0)]):
    E.box(mm, (bx, yy, F + h / 2), (0.9, 0.38, h))
    E.box("white", (bx + 0.46, yy, F + h / 2), (0.03, 0.2, 0.6))
    E.box("silver", (bx + 0.46, yy, F + h * 0.9), (0.04, 0.3, 0.06))
# taza de cafe grande
E.cyl("mug", (-9.2, -0.2, F + 0.4), 0.5, 0.8, 18)
E.cyl("coffee", (-9.2, -0.2, F + 0.78), 0.44, 0.03, 18)
E.tube("mug", [(-8.7, -0.2, F + 0.6), (-8.35, -0.2, F + 0.65), (-8.3, -0.2, F + 0.3), (-8.7, -0.2, F + 0.2)], 0.07, seg=6)
# vaso con lapices (derecha)
E.cyl("cup", (9.3, 0.4, F + 0.45), 0.4, 0.9, 16, r2=0.45)
E.cyl("black", (9.3, 0.4, F + 0.89), 0.34, 0.03, 16)
for k, c in enumerate(["pencil_y", "pencil_r", "pencil_b", "pencil_g", "pencil_y", "pencil_b"]):
    a = k * 2 * PI / 6
    pencil(E, (9.3 + math.cos(a) * 0.12, 0.4 + math.sin(a) * 0.12, F + 0.4),
           (math.cos(a) * 0.3, math.sin(a) * 0.3, 1), 1.3 + 0.1 * (k % 3), c, 0.04)
# pilas de papeles y libros
for k in range(9):
    E.box("paper", (9.2 + random.uniform(-0.05, 0.05), 2.0 + random.uniform(-0.05, 0.05), F + 0.05 + k * 0.1),
          (1.3, 1.0, 0.09), rot=(0, 0, random.uniform(-0.08, 0.08)))
for k, (mm, w) in enumerate([("blue_b", 1.5), ("pink_b", 1.4), ("green_b", 1.3)]):
    E.box(mm, (9.0, 3.2, F + 0.1 + k * 0.2), (w, 1.0, 0.18), rot=(0, 0, 0.1 * (k - 1)))
E.box("paper", (9.0, 3.2, F + 0.68), (1.1, 0.8, 0.02), rot=(0, 0, 0.2))

# cosas sobre la mesa (esquinas del tapete)
z_s = BLOT_TOP
binder_clip(E, (-4.2, -4.5, z_s), 0.2, "blue_b", 1.6)
binder_clip(E, (4.0, -4.7, z_s), -0.1, "blue_b", 1.4)
binder_clip(E, (5.2, -3.7, z_s), 0.3, "black", 1.5)
paper_clip(E, (-2.0, -5.6, z_s), 0.4, 1.5)
paper_clip(E, (1.8, -5.7, z_s), -0.5, 1.2)
paper_clip(E, (-7.6, 3.6, SLAB_TOP + 0.04), 0.9, 1.2)
pencil(E, (6.4, -3.4, BLOT_TOP + 0.03), (-1, 0.1, 0), 1.6, "pencil_y", 0.05)
pencil(E, (-6.4, -3.6, BLOT_TOP + 0.03), (1, 0.25, 0), 1.2, "pencil_g", 0.05)
E.box("paper", (-7.0, -3.4, BLOT_TOP + 0.03), (1.2, 0.9, 0.01), rot=(0, 0, 0.3))
for k in range(4):
    E.box("note_line", (-7.0, -3.4, BLOT_TOP + 0.04), (0.8, 0.05, 0.005), rot=(0, 0, 0.3))
postit(E, (-3.0, -3.6, BLOT_TOP + 0.04), "yellow", 0.2, 0.5, wall=False)
postit(E, (3.8, -4.6, BLOT_TOP + 0.04), "pink", -0.2, 0.5, wall=False)
postit(E, (7.4, 3.0, BLOT_TOP + 0.04), "mint", 0.4, 0.45, wall=False)
postit(E, (-7.4, 0.2, BLOT_TOP + 0.04), "cyan", -0.3, 0.45, wall=False)

# ------------------------------------------------------------------ MAS COSAS DE OFICINA (godin)
M["box"] = mat("CartonCaja", (0.88, 0.70, 0.48))
M["tape"] = mat("CintaCaja", (0.78, 0.58, 0.38))
M["red"] = mat("Rojo", (0.96, 0.45, 0.46))
M["exit"] = mat("SalidaVerde", (0.35, 0.85, 0.55), emit=1.2)
M["water"] = mat("AguaBidon", (0.70, 0.90, 1.0), rough=0.2)
M["calc"] = mat("Calculadora", (0.62, 0.70, 0.84))
M["orange"] = mat("Naranja", (1.0, 0.72, 0.40))
M["purple"] = mat("Lila", (0.78, 0.68, 0.95))


def framed(x, z, w, h, inner, bars=None):
    E.box("wood_dark", (x, WALL_Y - 0.03, z), (w + 0.14, 0.06, h + 0.14))
    E.box(inner, (x, WALL_Y - 0.07, z), (w, 0.02, h))
    if bars:
        for k, (mm, hh) in enumerate(bars):
            E.box(mm, (x - w * 0.3 + k * w * 0.2, WALL_Y - 0.09, z - h * 0.4 + hh / 2), (w * 0.13, 0.02, hh))


# cartel de grafica "ventas" y cuadros de "empleado del mes"
framed(-6.6, 3.9, 1.8, 1.2, "white", [("pink_b", 0.2), ("blue_b", 0.35), ("green_b", 0.55), ("orange", 0.8), ("red", 0.95)])
E.tube("red", [(-7.3, WALL_Y - 0.1, 3.5), (-6.8, WALL_Y - 0.1, 3.9), (-6.4, WALL_Y - 0.1, 3.8), (-5.9, WALL_Y - 0.1, 4.35)], 0.02, seg=4)
framed(-3.5, 4.6, 0.9, 0.7, "yellow")
E.sphere("white", (-3.5, WALL_Y - 0.09, 4.65), 0.15, sc=(1, 0.2, 1))
E.box("white", (-3.5, WALL_Y - 0.09, 4.4), (0.5, 0.02, 0.08))
framed(1.9, 4.5, 1.1, 0.8, "pink")
for k in range(3):
    E.box("white", (1.9, WALL_Y - 0.09, 4.7 - k * 0.2), (0.8 - k * 0.1, 0.02, 0.06))
# calendario
E.box("white", (-4.9, WALL_Y - 0.03, 3.2), (0.8, 0.04, 1.0))
E.box("red", (-4.9, WALL_Y - 0.06, 3.58), (0.8, 0.03, 0.25))
for r in range(4):
    for c in range(5):
        E.box("note_line", (-5.2 + c * 0.15, WALL_Y - 0.06, 3.1 - r * 0.15), (0.1, 0.01, 0.09))
# letrero de salida
E.box("exit", (3.0, WALL_Y - 0.03, 5.15), (0.9, 0.05, 0.3))
E.box("white", (2.9, WALL_Y - 0.07, 5.15), (0.35, 0.02, 0.05))
E.box("white", (3.2, WALL_Y - 0.07, 5.15), (0.12, 0.02, 0.12), rot=(0, PI / 4, 0))
# bidon de agua
wx, wy = 0.6, WALL_Y - 0.5
E.box("white", (wx, wy, F + 0.45), (0.5, 0.5, 0.9))
E.cyl("water", (wx, wy, F + 1.2), 0.22, 0.55, 12)
E.box("blue_b", (wx - 0.1, wy - 0.26, F + 0.65), (0.08, 0.04, 0.06))
E.box("red", (wx + 0.1, wy - 0.26, F + 0.65), (0.08, 0.04, 0.06))
E.cyl("white", (wx, wy - 0.26, F + 0.4), 0.08, 0.14, 8, r2=0.06)
# fotocopiadora
cx0, cy0 = -1.2, WALL_Y - 0.55
E.box("white", (cx0, cy0, F + 0.45), (1.2, 0.8, 0.9))
E.box("gray_dark", (cx0, cy0, F + 0.93), (1.2, 0.8, 0.08))
E.box("gray", (cx0, cy0, F + 1.0), (1.1, 0.7, 0.06), rot=(0, 0, 0))
E.box("black", (cx0 + 0.3, cy0 - 0.42, F + 0.75), (0.4, 0.04, 0.18))
for k, mm in enumerate(["green_b", "red", "yellow", "blue_b"]):
    E.box(mm, (cx0 + 0.18 + k * 0.1, cy0 - 0.45, F + 0.75), (0.06, 0.02, 0.06))
E.box("gray_dark", (cx0 - 0.25, cy0 - 0.42, F + 0.3), (0.6, 0.04, 0.18))
E.box("paper", (cx0 - 0.5, cy0 - 0.55, F + 0.6), (0.4, 0.28, 0.02), rot=(0, 0, 0.15))
# bote de basura con papeles arrugados
E.cyl("gray_dark", (-3.2, 7.6, F + 0.25), 0.2, 0.5, 10, r2=0.26)
for dx, dy, dz in [(0, 0, 0.55), (0.1, 0.08, 0.5), (-0.1, -0.05, 0.5)]:
    E.sphere("paper", (-3.2 + dx, 7.6 + dy, F + dz), 0.13, seg=6, rings=4)
E.sphere("paper", (-2.8, 7.2, F + 0.1), 0.12, seg=6, rings=4)
E.sphere("paper", (-3.6, 6.9, F + 0.1), 0.11, seg=6, rings=4)
# cajas de carton apiladas
E.box("box", (9.7, 5.2, F + 0.4), (1.1, 0.9, 0.8), rot=(0, 0, 0.1))
E.box("tape", (9.7, 5.2, F + 0.81), (0.15, 0.9, 0.01), rot=(0, 0, 0.1))
E.box("box", (9.6, 5.3, F + 1.1), (0.8, 0.7, 0.6), rot=(0, 0, -0.15))
E.box("tape", (9.6, 5.3, F + 1.41), (0.12, 0.7, 0.01), rot=(0, 0, -0.15))
E.box("box", (8.5, 5.0, F + 0.25), (0.7, 0.6, 0.5), rot=(0, 0, 0.3))
# extintor
E.cyl("red", (10.2, 6.4, F + 0.4), 0.13, 0.8, 10)
E.cyl("black", (10.2, 6.4, F + 0.85), 0.04, 0.1, 6)
E.tube("black", [(10.2, 6.4, F + 0.85), (10.05, 6.4, F + 0.8), (10.0, 6.4, F + 0.6)], 0.012, seg=4)
# repisa con carpetas en la pared derecha
for zz in (1.9, 3.0):
    E.box("wood", (WALL_X - 0.2, 4.6, F + zz), (0.4, 3.4, 0.06))
    y = 3.0
    while y < 6.1:
        mm = random.choice(["pink_b", "blue_b", "green_b", "orange", "purple", "yellow"])
        w = random.uniform(0.12, 0.2)
        h = random.uniform(0.5, 0.75)
        E.box(mm, (WALL_X - 0.2, y + w / 2, F + zz + 0.03 + h / 2), (0.3, w, h))
        E.box("white", (WALL_X - 0.36, y + w / 2, F + zz + 0.03 + h * 0.6), (0.01, w * 0.6, 0.12))
        y += w + 0.02
# rejillas de ventilacion en el techo
for vx, vy in [(-3.0, -2.0), (3.0, 3.0), (-9.0, 0.5)]:
    E.box("ceil_line", (vx, vy, CEIL - 0.02), (1.0, 1.0, 0.03))
    for k in range(6):
        E.box("gray", (vx, vy - 0.4 + k * 0.16, CEIL - 0.045), (0.9, 0.04, 0.02))
# cosas sobre el escritorio del fondo
E.box("black", (-8.0, 7.2, zt + 0.04), (0.18, 0.2, 0.08))   # telefono
E.box("black", (-8.0, 7.2, zt + 0.1), (0.2, 0.06, 0.04), rot=(0.2, 0, 0.3))
E.box("red", (-5.7, 7.2, zt + 0.04), (0.35, 0.1, 0.08))     # engrapadora
E.cyl("white", (-5.6, 7.4, zt + 0.05), 0.08, 0.1, 10, rot=(0, PI / 2, 0))   # cinta
E.box("pink", (-6.2, 7.1, zt + 0.015), (0.1, 0.1, 0.03), rot=(0, 0, 0.3))   # notas
postit(E, (mx + 0.25, my - 0.07, zt + 0.8), "yellow", 0.1, 0.1)
postit(E, (mx + 0.38, my - 0.07, zt + 0.62), "pink", -0.1, 0.1)
postit(E, (mx - 0.42, my - 0.07, zt + 0.84), "mint", 0.2, 0.1)
E.box("pink_b", (-4.6, 7.0, zt + 0.04), (0.45, 0.35, 0.08), rot=(0, 0, 0.2))   # caja de donas
E.cyl("pink", (-4.6, 7.0, zt + 0.1), 0.1, 0.03, 10)
# pilas de papeles en el escritorio
for k in range(6):
    E.box("paper", (-8.5, 7.3, zt + 0.03 + k * 0.06), (0.45, 0.35, 0.055), rot=(0, 0, random.uniform(-0.15, 0.15)))
# mas post-its sobre la pared del fondo
for x, z, mm, rz in [(-8.9, 2.6, "mint", 0.1), (-7.0, 2.4, "yellow", -0.1), (0.2, 3.4, "pink", 0.2),
                     (3.6, 4.1, "yellow", -0.1), (-2.1, 3.8, "cyan", 0.12), (-0.4, 5.0, "pink", -0.1),
                     (6.8, 5.2, "mint", 0.05)]:
    postit(E, (x, WALL_Y - 0.01, z), mm, rz, 0.3)
# sobre el tapete: engrapadora gigante, calculadora, taza
st = (-7.3, 2.9, BLOT_TOP)
E.box("red", (st[0], st[1], st[2] + 0.12), (1.0, 0.28, 0.14), rot=(0, 0, 0.25))
E.box("black", (st[0], st[1], st[2] + 0.03), (1.0, 0.3, 0.06), rot=(0, 0, 0.25))
E.box("calc", (7.3, 2.9, BLOT_TOP + 0.04), (0.55, 0.8, 0.08), rot=(0, 0, 0.3))
E.box("screen", (7.3, 3.2, BLOT_TOP + 0.09), (0.4, 0.2, 0.02), rot=(0, 0, 0.3))
for r in range(3):
    for c in range(3):
        a = 0.3
        ox, oy = (c - 1) * 0.14, -0.05 - r * 0.13
        E.box("white" if c < 2 else "orange", (7.3 + ox * math.cos(a) - oy * math.sin(a), 2.9 + ox * math.sin(a) + oy * math.cos(a),
              BLOT_TOP + 0.09), (0.1, 0.09, 0.02), rot=(0, 0, a))
E.cyl("mug", (-6.4, -1.9, BLOT_TOP + 0.25), 0.3, 0.5, 14)
E.cyl("coffee", (-6.4, -1.9, BLOT_TOP + 0.48), 0.26, 0.02, 14)
E.tube("mug", [(-6.1, -1.9, BLOT_TOP + 0.38), (-5.88, -1.9, BLOT_TOP + 0.4), (-5.88, -1.9, BLOT_TOP + 0.2), (-6.1, -1.9, BLOT_TOP + 0.15)], 0.045, seg=5)
# pegatina de cafe derramado
E.cyl("coffee", (-5.8, -2.6, BLOT_TOP + 0.005), 0.25, 0.006, 14)

escenario = E.to_object("Escenario")

# ------------------------------------------------------------------ PODIOS, SLOTS, FOCOS
SLOT_POS = {
    1: (0.0, -1.4),    # jugador local (= Slot_Local)
    2: (-2.4, 0.1), 3: (2.4, 0.1),
    4: (-4.8, 0.4), 5: (4.8, 0.4),
    6: (-7.0, 0.9), 7: (7.0, 0.9),
    8: (0.0, 2.8),
}
SPOT_Z = 4.5

for i, (x, y) in SLOT_POS.items():
    local = i == 1
    r = 0.9 if local else 0.78
    pm, rm = ("pod_local", "pod_local_ring") if local else ("pod", "pod_ring")
    P = Builder(f"Podio_{i}")
    P.cyl(pm, (0, 0, -POD_H / 2 + 0.0 - 0.0), r + 0.08, POD_H * 0.45, 28)
    P.cyl(pm, (0, 0, -POD_H * 0.22 - 0.045), r + 0.08, POD_H * 0.5, 28)
    P.cyl(pm, (0, 0, -0.035), r, 0.07, 28)
    n = 18 if local else 16
    for k in range(n):
        a = k * 2 * PI / n
        P.box(rm, (math.cos(a) * (r - 0.1), math.sin(a) * (r - 0.1), 0.002), (0.13, 0.035, 0.008), rot=(0, 0, a + PI / 2))
    po = P.to_object(f"Podio_{i}", smooth=False)
    po.location = (x, y, 0)
    # el podio se construyo con su cara superior en z=0 de su origen; origen en el piso del podio
    # reflector
    housing = Vector((x, y - 1.7, SPOT_Z))
    target = Vector((x, y, 0.6))
    q = quat_z(housing, target)   # +Z local apunta de target hacia el foco
    F_ = Builder(f"Foco_{i}")
    F_.cyl("spot_body", (0, 0, 0), 0.24, 0.6, 14, r2=0.19)
    F_.cyl("spot_body", (0, 0, -0.32), 0.27, 0.06, 14)
    F_.cyl("spot_lens", (0, 0, -0.355), 0.2, 0.02, 14)
    F_.cyl("spot_body", (0, 0, 0.34), 0.12, 0.08, 10)
    # aletas de enfriamiento
    for k in range(3):
        F_.cyl("spot_body", (0, 0, 0.12 + k * 0.1), 0.26, 0.03, 14)
    # horquilla y varilla al techo (en espacio mundial -> se agregan aparte)
    fo = F_.to_object(f"Foco_{i}")
    fo.location = housing
    fo.rotation_mode = "QUATERNION"
    fo.rotation_quaternion = q
    R = Builder(f"Varilla_{i}")
    top = Vector((housing.x, housing.y, CEIL))
    R.cyl("spot_body", (housing.x, housing.y + 0.0, (housing.z + 0.4 + CEIL) / 2), 0.04, CEIL - housing.z - 0.4, 8)
    R.box("spot_body", (housing.x, housing.y, housing.z + 0.4), (0.5, 0.08, 0.08))
    R.cyl("spot_body", (housing.x, housing.y, CEIL - 0.03), 0.16, 0.06, 12)
    ro = R.to_object(f"Varilla_{i}")
    # cono de luz falso (de la lente al podio)
    L = (target - housing).length
    Rbase = 1.15 if local else 1.0
    C = Builder(f"Cono_{i}")
    C.cyl("cone_local" if local else "cone", (0, 0, 0), Rbase, L - 0.4, 24, r2=0.2)
    co = C.to_object(f"Cono_{i}", smooth=True)
    mid = housing + (target - housing) * 0.5 + (target - housing).normalized() * 0.18
    co.location = mid + Vector((0, 0, 0))
    co.rotation_mode = "QUATERNION"
    co.rotation_quaternion = q
    # luz Spot de vista previa
    ld = bpy.data.lights.new(f"Spot_{i}", "SPOT")
    ld.energy = 900 if local else 650
    ld.spot_size = math.radians(30 if local else 26)
    ld.spot_blend = 0.45
    ld.color = (1.0, 0.93, 0.80) if not local else (1.0, 0.86, 0.88)
    ld.shadow_soft_size = 0.1
    lo = bpy.data.objects.new(f"Spot_{i}", ld)
    scene.collection.objects.link(lo)
    lo.location = housing - (housing - target).normalized() * 0.35
    lo.rotation_mode = "QUATERNION"
    lo.rotation_quaternion = (target - housing).to_track_quat("-Z", "Y")
    # Slot (empty)
    sl = bpy.data.objects.new(f"Slot_{i}", None)
    sl.empty_display_type = "ARROWS"
    sl.empty_display_size = 0.4
    sl.location = (x, y, 0)
    scene.collection.objects.link(sl)
    if local:
        sl2 = bpy.data.objects.new("Slot_Local", None)
        sl2.empty_display_type = "ARROWS"
        sl2.empty_display_size = 0.5
        sl2.location = (x, y, 0)
        scene.collection.objects.link(sl2)

# camara del lobby (empty con posicion y objetivo)
cam_pos = Vector((0.0, -11.5, 2.3))
cam_tgt = Vector((0.0, 0.5, 1.5))
cam = bpy.data.objects.new("CamaraLobby", None)
cam.empty_display_type = "SINGLE_ARROW"
cam.empty_display_size = 0.8
cam.location = cam_pos
cam.rotation_mode = "QUATERNION"
cam.rotation_quaternion = (cam_tgt - cam_pos).to_track_quat("-Z", "Y")   # mira como una camara
scene.collection.objects.link(cam)
tgt = bpy.data.objects.new("CamaraLobby_Target", None)
tgt.empty_display_type = "PLAIN_AXES"
tgt.location = cam_tgt
scene.collection.objects.link(tgt)
cam["fov_vertical_grados"] = 50.0

# luz ambiente de vista previa en Blender
sun = bpy.data.lights.new("Ambiente", "SUN")
sun.energy = 1.5
so = bpy.data.objects.new("Ambiente", sun)
so.rotation_euler = (math.radians(40), 0, math.radians(20))
scene.collection.objects.link(so)

# ------------------------------------------------------------------ guardar y exportar
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWLobby.blend")

objs = [o for o in scene.objects if o.name != "Ambiente"]
win = None
if bpy.context.window_manager.windows:
    win = bpy.context.window_manager.windows[0]
kw = dict(filepath=f"{ROOT}/export/OWLobby.glb", export_format="GLB", use_selection=True,
          export_apply=True, export_lights=True, export_cameras=False, export_yup=True,
          export_import_convert_lighting_mode="COMPAT")
for o in scene.objects:
    o.select_set(o in objs)
vl = bpy.context.view_layer
vl.objects.active = escenario
if win:
    with bpy.context.temp_override(window=win, active_object=escenario, selected_objects=objs, view_layer=vl):
        bpy.ops.export_scene.gltf(**kw)
else:
    bpy.ops.export_scene.gltf(**kw)

tris = sum(len(o.data.polygons) and sum(len(p.vertices) - 2 for p in o.data.polygons)
           for o in scene.objects if o.type == "MESH")
print("LOBBY OK triangulos:", tris, "objetos:", len(objs))
