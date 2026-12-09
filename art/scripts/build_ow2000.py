"""Construye la pistola OW-2000 (Office Warfare).

Las coordenadas son pixeles de la foto de referencia ampliada a 2520x1467,
vista lateral derecha, boca hacia +X. La boca se gira a -Y al exportar.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

S = 0.0986e-3            # metros por pixel
OX, OY = 950.0, 700.0    # origen: donde asienta la mano
MM = 0.001


def P(px, py, y=0.0):
    return Vector(((px - OX) * S, y, (OY - py) * S))


# ---------------------------------------------------------------- utilidades
def collection(name):
    col = bpy.data.collections.get(name)
    if col:
        for o in list(col.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    else:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def material(name, color, metal, rough):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)
    return m


COL = collection("OW_Pistol")
CUT = collection("OW_Cutters")

M_SLIDE = material("M_Slide", (0.022, 0.023, 0.026), 0.85, 0.34)
M_POLY = material("M_Polymer", (0.010, 0.010, 0.011), 0.0, 0.58)
M_STEEL = material("M_Steel", (0.16, 0.155, 0.15), 1.0, 0.32)
M_DARK = material("M_DarkSteel", (0.018, 0.018, 0.02), 0.9, 0.40)
M_RED = material("M_Red", (0.35, 0.01, 0.008), 0.0, 0.4)


def new_obj(name, bm, mat, col=COL):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat)
    col.objects.link(o)
    return o


def prism(name, pts, half, mat, col=COL, y=0.0):
    """Contorno lateral en pixeles extruido a lo ancho (half en mm)."""
    bm = bmesh.new()
    vs = [bm.verts.new(P(px, py, y - half * MM)) for px, py in pts]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(
        bm, vec=(0, 2 * half * MM, 0),
        verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    return new_obj(name, bm, mat, col)


def smooth(pts, n=3):
    """Redondea un contorno (Catmull-Rom) sin mover sus puntos de control."""
    out = []
    for i in range(len(pts)):
        p0, p1, p2, p3 = (Vector(pts[(i + k - 1) % len(pts)]) for k in range(4))
        for j in range(n):
            t = j / n
            v = 0.5 * (2 * p1 + (p2 - p0) * t
                       + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                       + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
            out.append((v.x, v.y))
    return out


def disc(name, px, py, r, y0, y1, mat, seg=24, col=COL):
    """Cilindro con eje a lo ancho; r en pixeles, y0/y1 en mm."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg,
                          radius1=r * S, radius2=r * S,
                          depth=abs(y1 - y0) * MM)
    bmesh.ops.transform(bm, verts=bm.verts, matrix=(
        Matrix.Translation(P(px, py, (y0 + y1) / 2 * MM))
        @ Matrix.Rotation(math.pi / 2, 4, "X")))
    return new_obj(name, bm, mat, col)


def active(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def apply(o, mod):
    active(o)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def boolean(o, cutter, op="DIFFERENCE"):
    m = o.modifiers.new("bool", "BOOLEAN")
    m.operation = op
    m.solver = "EXACT"
    m.object = cutter
    apply(o, m)
    bpy.data.objects.remove(cutter, do_unlink=True)


def bevel(o, width, seg=2, angle=35):
    m = o.modifiers.new("bevel", "BEVEL")
    m.width = width * MM
    m.segments = seg
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle)
    m.miter_outer = "MITER_ARC"
    m.use_clamp_overlap = True
    apply(o, m)


def join(base, others):
    bpy.ops.object.select_all(action="DESELECT")
    for o in [base, *others]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = base
    bpy.ops.object.join()
    return base


# ---------------------------------------------------------------- corredera
def build_slide():
    # perfil lateral
    side = [(500, 70), (2092, 70), (2133, 94), (2135, 288), (2048, 346),
            (396, 346), (402, 318), (452, 172)]
    slide = prism("Slide", side, 14.5, M_SLIDE)
    # achaflanado superior: se interseca con la seccion transversal
    top, sh, bot = (OY - 66) * S, (OY - 138) * S, (OY - 360) * S
    sec = [(-14.5, bot), (14.5, bot), (14.5, sh), (12.6, (OY - 100) * S),
           (8.6, top), (-8.6, top), (-12.6, (OY - 100) * S), (-14.5, sh)]
    bm = bmesh.new()
    vs = [bm.verts.new(((300 - OX) * S, y * MM, z)) for y, z in sec]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(1950 * S, 0, 0), verts=[
        v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    boolean(slide, new_obj("sec", bm, M_SLIDE, CUT), "INTERSECT")

    # ventana de expulsion (lado derecho = -Y)
    port = [(1236, 30), (1495, 30), (1497, 130), (1522, 190), (1505, 218),
            (1236, 218)]
    boolean(slide, prism("port", port, 11, M_DARK, CUT, y=-13 * MM))
    # alojamiento del extractor
    slot = [(850, 164), (1236, 164), (1236, 214), (850, 214), (832, 203),
            (828, 189), (832, 175)]
    boolean(slide, prism("slot", slot, 1.4, M_SLIDE, CUT, y=-14.5 * MM))

    for sgn in (-1, 1):
        # estrias traseras inclinadas
        for i in range(7):
            x = 548 + i * 47
            g = [(x, 98), (x + 17, 98), (x - 46, 306), (x - 63, 306)]
            boolean(slide, prism("serr", g, 0.9, M_SLIDE, CUT,
                                 y=sgn * 14.5 * MM))
        # ranura longitudinal delantera
        g = [(1160, 243), (1190, 239), (2160, 239), (2160, 262), (1215, 262)]
        boolean(slide, prism("rail", g, 0.9, M_SLIDE, CUT,
                             y=sgn * 14.5 * MM))
    # boca
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=6.4 * MM,
                          radius2=6.4 * MM, depth=16 * MM)
    bmesh.ops.transform(bm, verts=bm.verts, matrix=(
        Matrix.Translation(P(2135, 148))
        @ Matrix.Rotation(math.pi / 2, 4, "Y")))
    boolean(slide, new_obj("muzzle", bm, M_DARK, CUT))
    bevel(slide, 0.35)

    extra = []
    # miras
    front = prism("fsight", [(1983, 74), (1998, 28), (2064, 25), (2078, 52),
                             (2092, 74)], 2.1, M_DARK)
    bevel(front, 0.3)
    rear = prism("rsight", [(545, 74), (578, 30), (652, 33), (668, 74)],
                 9.0, M_DARK)
    boolean(rear, prism("notch", [(520, 15), (700, 15), (700, 52), (520, 52)],
                        1.9, M_DARK, CUT))
    bevel(rear, 0.3)
    # extractor con indicador rojo
    ex = prism("extractor", [(862, 170), (1232, 170), (1232, 208), (862, 208),
                             (846, 189)], 0.8, M_DARK, y=-13.45 * MM)
    bevel(ex, 0.3)
    red = prism("red", [(1085, 168), (1190, 168), (1190, 176), (1085, 176)],
                0.35, M_RED, y=-14.05 * MM)
    pin = disc("slidepin", 1043, 90, 14, -14.7, -13.5, M_DARK, 16)
    extra += [front, rear, ex, red, pin]
    return join(slide, extra)


# ---------------------------------------------------------------- canon
def build_barrel():
    def tube(name, x0, x1, r_out, r_in, py):
        bm = bmesh.new()
        seg = 24
        rings = []
        for x, r in ((x0, r_out), (x1, r_out), (x1, r_in), (x0, r_in)):
            c = P(x, py)
            rings.append([bm.verts.new(
                c + Vector((0, math.cos(a) * r * MM, math.sin(a) * r * MM)))
                for a in (i / seg * math.tau for i in range(seg))])
        for k in range(4):
            a, b = rings[k], rings[(k + 1) % 4]
            for i in range(seg):
                bm.faces.new((a[i], a[(i + 1) % seg],
                              b[(i + 1) % seg], b[i]))
        return new_obj(name, bm, M_DARK)

    barrel = tube("Barrel", 1240, 2146, 6.1, 5.1, 148)
    # recamara visible por la ventana
    hood = prism("hood", [(1238, 82), (1500, 82), (1520, 120), (1520, 250),
                          (1238, 250)], 10.6, M_DARK)
    boolean(hood, prism("holl", [(1100, 100), (1600, 100), (1600, 200),
                                 (1100, 200)], 4.0, M_DARK, CUT))
    bevel(hood, 0.8, 3)
    # guia del muelle: se ve cuando la corredera retrocede
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=4.4 * MM,
                          radius2=4.4 * MM, depth=(2122 - 1560) * S)
    bmesh.ops.transform(bm, verts=bm.verts, matrix=(
        Matrix.Translation(P((1560 + 2122) / 2, 274))
        @ Matrix.Rotation(math.pi / 2, 4, "Y")))
    rod = new_obj("rod", bm, M_DARK)
    bevel(rod, 0.4)
    return join(barrel, [hood, rod])


# ---------------------------------------------------------------- armazon
def interp(rows, t):
    for (y0, a0), (y1, a1) in zip(rows, rows[1:]):
        if y0 <= t <= y1:
            return a0 + (a1 - a0) * (t - y0) / (y1 - y0)
    return rows[0][1] if t < rows[0][0] else rows[-1][1]


def grip_loft():
    # (y_atras, x_atras, y_frente, x_frente, medio ancho mm, exponente)
    rows = [
        (440, 438, 440, 1105, 13.6, 5.0),
        (490, 462, 490, 1110, 14.0, 4.5),
        (540, 528, 540, 1090, 14.2, 3.6),
        (590, 570, 590, 1078, 14.6, 3.0),
        (640, 576, 640, 1066, 15.2, 2.8),
        (690, 576, 690, 1046, 15.5, 2.8),
        (750, 566, 745, 1008, 15.7, 2.8),
        (800, 551, 795, 1036, 16.0, 2.8),
        (880, 523, 870, 1004, 16.2, 2.8),
        (990, 478, 975, 954, 16.2, 2.8),
        (1100, 425, 1080, 922, 16.0, 2.9),
        (1200, 392, 1170, 902, 15.8, 3.0),
        (1300, 378, 1255, 892, 15.8, 3.2),
        (1370, 374, 1296, 896, 16.0, 3.4),
        (1392, 384, 1316, 890, 15.4, 3.4),
    ]
    seg = 40
    bm = bmesh.new()
    rings = []
    for yb, xb, yf, xf, hw, e in rows:
        ring = []
        for i in range(seg):
            a = i / seg * math.tau
            c, s = math.cos(a), math.sin(a)
            u = math.copysign(abs(c) ** (2 / e), c)
            w = math.copysign(abs(s) ** (2 / e), s)
            t = (u + 1) / 2
            v = P(xb + (xf - xb) * t, yb + (yf - yb) * t, w * hw * MM)
            ring.append(bm.verts.new(v))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    return new_obj("Frame", bm, M_POLY)


def build_frame():
    grip = grip_loft()
    upper = prism("upper", [
        (396, 345), (2046, 345), (2072, 318), (2102, 308), (2104, 440),
        (2096, 478), (2048, 482), (2040, 468), (1650, 482), (1540, 492),
        (1060, 505), (700, 520), (530, 548), (442, 492), (400, 430)],
        13.4, M_POLY)
    bevel(upper, 1.1, 3)
    boolean(grip, upper, "UNION")

    guard = prism("guard", smooth([
        (1000, 478), (1015, 600), (1030, 700), (1044, 766), (1092, 774),
        (1180, 769), (1300, 781), (1450, 776), (1560, 762), (1600, 742),
        (1597, 712), (1576, 640), (1573, 560), (1600, 520), (1668, 470),
        (1528, 470), (1535, 520), (1532, 640), (1521, 696), (1494, 725),
        (1440, 737), (1360, 737), (1300, 748), (1250, 741), (1180, 719),
        (1130, 686), (1104, 630), (1098, 545), (1118, 478)], 2), 6.2, M_POLY)
    bevel(guard, 1.6, 3)
    boolean(grip, guard, "UNION")

    for sgn in (-1, 1):
        # ventanita cuadrada y riel del guardapolvo
        boolean(grip, prism("sq", [(1495, 398), (1550, 398), (1550, 455),
                                   (1495, 455)], 1.6, M_POLY, CUT,
                            y=sgn * 13.4 * MM))
        boolean(grip, prism("groove", [(1636, 424), (2140, 412), (2140, 437),
                                       (1636, 444)], 1.1, M_POLY, CUT,
                            y=sgn * 13.4 * MM))
    # rebaje para el pulgar detras del disparador
    for sgn in (-1, 1):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
        bmesh.ops.transform(bm, verts=bm.verts, matrix=(
            Matrix.Translation(P(935, 560, sgn * 19.0 * MM))
            @ Matrix.Rotation(math.radians(8), 4, "Y")
            @ Matrix.Diagonal((15 * MM, 5.6 * MM, 8.5 * MM, 1))))
        boolean(grip, new_obj("thumb", bm, M_POLY, CUT))

    # resaltes del frente del guardamonte
    ridges = []
    for i in range(7):
        y = 640 + i * 15
        x = 1574 + i * 3.3
        r = prism("ridge", [(x - 4, y), (x + 9, y + 3), (x + 9, y + 9),
                            (x - 4, y + 10)], 5.0, M_POLY)
        ridges.append(r)
    # pasadores
    for sgn in (-1, 1):
        ridges.append(disc("gpin", 462, 1246, 15, sgn * 11.0, sgn * 12.7,
                           M_DARK, 16))
        oval = prism("oval", [(524, 362), (540, 352), (578, 356), (586, 380),
                              (578, 410), (540, 414), (524, 398)], 0.7,
                     M_DARK, y=sgn * 13.5 * MM)
        bevel(oval, 0.4)
        ridges.append(oval)
    return join(grip, ridges)


# ---------------------------------------------------------------- mandos
def build_controls():
    parts = []
    for sgn in (-1, 1):
        y = sgn * 14.2 * MM
        arm = prism("arm", [(1070, 372), (1322, 356), (1372, 360), (1405, 392),
                            (1394, 428), (1352, 440), (1318, 414), (1070, 412)],
                    1.0, M_DARK, y=y)
        bevel(arm, 0.45)
        pad = prism("pad", [(914, 372), (932, 366), (1072, 384), (1078, 438),
                            (930, 438), (914, 424)], 1.7, M_STEEL,
                    y=sgn * 14.8 * MM)
        for k in range(2):
            gy = 394 + k * 19
            boolean(pad, prism("padg", [(900, gy), (1090, gy + 4),
                                        (1090, gy + 10), (900, gy + 6)], 0.7,
                               M_STEEL, CUT, y=sgn * 16.5 * MM))
        bevel(pad, 0.4)
        screw = disc("screw", 1362, 398, 30, sgn * 14.0, sgn * 16.2, M_DARK, 24)
        boolean(screw, disc("hex", 1362, 398, 15, sgn * 14.9, sgn * 18, M_DARK,
                            6, CUT))
        bevel(screw, 0.3)
        parts += [arm, pad, screw]
    lever = join(parts[0], parts[1:])
    lever.name = "SlideRelease"

    mags = []
    for sgn in (-1, 1):
        p = prism("paddle", [(1030, 712), (1062, 718), (1108, 748), (1098, 764),
                             (1060, 778), (1038, 766)], 2.2, M_DARK,
                  y=sgn * 7.6 * MM)
        bevel(p, 0.8)
        mags.append(p)
    release = join(mags[0], mags[1:])
    release.name = "MagRelease"
    return lever, release


def build_trigger():
    t = prism("Trigger", smooth([
        (1254, 478), (1318, 478), (1306, 520), (1302, 570), (1314, 616),
        (1342, 656), (1380, 682), (1420, 688), (1416, 701), (1388, 708),
        (1340, 702), (1300, 678), (1272, 640), (1256, 592), (1250, 540)], 3),
        3.8, M_DARK)
    bevel(t, 1.4, 3)
    return t


def build_hammer():
    h = prism("Hammer", [
        (388, 150), (396, 128), (418, 114), (440, 130), (462, 152),
        (492, 190), (490, 240), (446, 244), (436, 208), (404, 184)],
        3.6, M_DARK)
    boolean(h, prism("hg", [(406, 121), (416, 117), (423, 134), (413, 138)],
                     6, M_DARK, CUT))
    bevel(h, 0.7)
    return h


def build_magazine():
    plate = prism("Magazine", [
        (484, 1368), (500, 1340), (560, 1322), (880, 1296), (906, 1312),
        (944, 1360), (972, 1396), (968, 1418), (944, 1427), (896, 1414),
        (800, 1392), (640, 1386), (492, 1388)], 16.4, M_POLY)
    bevel(plate, 2.2, 3)
    body = prism("magbody", [(680, 640), (900, 640), (790, 1150), (780, 1330),
                             (550, 1345), (540, 1190)], 9.5, M_STEEL)
    bevel(body, 2.5, 2)
    return join(plate, [body])


# ---------------------------------------------------------------- ensamblado
def pivot(o, px, py):
    bpy.context.scene.cursor.location = P(px, py)
    active(o)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")


def finish(o):
    active(o)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.00004)
    bpy.ops.object.mode_set(mode="OBJECT")
    # triangulos sobrantes del bevel (colgando de una arista con 3 caras)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    junk = [f for f in bm.faces
            if any(len(e.link_faces) == 1 for e in f.edges)
            and any(len(e.link_faces) > 2 for e in f.edges)]
    bmesh.ops.delete(bm, geom=junk, context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
    m = o.modifiers.new("wn", "WEIGHTED_NORMAL")
    m.keep_sharp = True
    m.weight = 80


slide = build_slide()
barrel = build_barrel()
frame = build_frame()
lever, release = build_controls()
trigger = build_trigger()
hammer = build_hammer()
mag = build_magazine()

pivot(slide, 950, 345)
pivot(barrel, 1400, 148)
pivot(frame, OX, OY)
pivot(lever, 1362, 398)
pivot(release, 1050, 725)
pivot(trigger, 1285, 485)
pivot(hammer, 465, 232)
pivot(mag, 700, 1340)
bpy.context.scene.cursor.location = (0, 0, 0)

parts = [slide, barrel, frame, lever, release, trigger, hammer, mag]
for o in parts:
    finish(o)

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons)
        for o in parts}
result = {"tris": tris, "total": sum(tris.values())}
