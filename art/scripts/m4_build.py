"""Construye el rifle OW-M4 (Office Warfare).

Coordenadas en pixeles de la foto de referencia enderezada 14 grados
(2176x1431), vista lateral derecha, boca hacia +X.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

S = 0.426e-3             # metros por pixel
OX, OY = 720.0, 770.0    # origen: donde asienta la mano
MM = 0.001
BORE = 616.0             # eje del canon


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


def material(name, color, metal, rough, alpha=1.0, emit=None):
    m = bpy.data.materials.get(name)
    if m:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Alpha"].default_value = alpha
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 1.2
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    m.diffuse_color = (*color, alpha)
    m["metal"], m["rough"] = metal, rough
    return m


COL = collection("OW_M4")
CUT = collection("OW_Cutters")

METAL = material("M_Metal", (0.030, 0.032, 0.036), 0.7, 0.46)
POLY = material("M_Polymer", (0.026, 0.027, 0.029), 0.0, 0.62)
MAG = material("M_Mag", (0.085, 0.090, 0.095), 0.75, 0.42)
DARK = material("M_Dark", (0.010, 0.010, 0.012), 0.6, 0.50)
BOLT = material("M_Bolt", (0.16, 0.155, 0.15), 1.0, 0.34)
GLASS = material("M_Glass", (0.05, 0.10, 0.14), 0.0, 0.05, alpha=0.18)
DOT = material("M_Reticle", (0.5, 0.0, 0.0), 0.0, 0.5, emit=(1.0, 0.03, 0.0))


def new_obj(name, bm, mat, col=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat)
    (col or COL).objects.link(o)
    return o


def prism(name, pts, half, mat, col=None, y=0.0):
    bm = bmesh.new()
    vs = [bm.verts.new(P(px, py, y - half * MM)) for px, py in pts]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(
        bm, vec=(0, 2 * half * MM, 0),
        verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    return new_obj(name, bm, mat, col)


def box(name, x0, y0, x1, y1, half, mat, col=None, y=0.0):
    return prism(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], half, mat,
                 col, y)


def disc(name, px, py, r, y0, y1, mat, seg=20, col=None):
    """Cilindro con eje a lo ancho; r en pixeles, y0/y1 en mm."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r * S,
                          radius2=r * S, depth=abs(y1 - y0) * MM)
    bmesh.ops.transform(bm, verts=bm.verts, matrix=(
        Matrix.Translation(P(px, py, (y0 + y1) / 2 * MM))
        @ Matrix.Rotation(math.pi / 2, 4, "X")))
    return new_obj(name, bm, mat, col)


def lathe(name, profile, mat, cy=BORE, seg=24, inner=None, axis="X",
          cx=0.0, y=0.0, col=None):
    """Solido de revolucion. profile = [(posicion_px, radio_px)].

    axis X: posicion es x y el eje pasa por cy. axis Z: posicion es y de la
    foto y el eje pasa por cx. inner: radio del hueco (tubo).
    """
    bm = bmesh.new()

    def ring(pos, r):
        c = P(pos, cy, y) if axis == "X" else P(cx, pos, y)
        out = []
        for i in range(seg):
            a = (i + 0.5) / seg * math.tau
            u, v = math.cos(a) * r * S, math.sin(a) * r * S
            off = Vector((0, u, v)) if axis == "X" else Vector((u, v, 0))
            out.append(bm.verts.new(c + off))
        return out

    def bridge(a, b):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))

    rings = [ring(p, r) for p, r in profile]
    for a, b in zip(rings, rings[1:]):
        bridge(a, b)
    if inner:
        i0, i1 = ring(profile[0][0], inner), ring(profile[-1][0], inner)
        bridge(rings[0], i0)
        bridge(i0, i1)
        bridge(i1, rings[-1])
    else:
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1])
    return new_obj(name, bm, mat, col)


def active(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def apply(o, mod):
    active(o)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def cut(o, cutter):
    m = o.modifiers.new("bool", "BOOLEAN")
    m.operation = "DIFFERENCE"
    m.solver = "EXACT"
    m.object = cutter
    apply(o, m)
    bpy.data.objects.remove(cutter, do_unlink=True)


def bevel(o, width, seg=1, angle=35):
    m = o.modifiers.new("bevel", "BEVEL")
    m.width = width * MM
    m.segments = seg
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle)
    m.use_clamp_overlap = True
    apply(o, m)
    return o


def join(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


# ------------------------------------------------------------------- culata
def build_stock():
    parts = []
    cheek = prism("cheek", [
        (135, 578), (150, 569), (560, 572), (568, 598), (552, 640),
        (532, 690), (186, 692), (136, 668)], 21, POLY)
    bevel(cheek, 6, 3)
    web = prism("web", [
        (140, 676), (535, 678), (522, 706), (332, 746), (208, 846),
        (190, 862), (156, 858), (142, 834)], 9, POLY)
    cut(web, box("s1", 224, 701, 334, 715, 15, POLY, CUT))
    cut(web, box("s2", 204, 724, 217, 806, 15, POLY, CUT))
    bevel(web, 1.2)
    butt = prism("butt", [
        (131, 580), (142, 572), (160, 574), (162, 850), (152, 860),
        (140, 852), (131, 830)], 22, POLY)
    bevel(butt, 3.5, 2)
    latch = prism("latch", [
        (322, 758), (366, 720), (400, 706), (478, 709), (492, 724),
        (488, 737), (420, 736), (346, 786), (322, 778)], 12, POLY)
    bevel(latch, 2.5, 2)
    parts += [cheek, web, butt, latch]
    parts.append(disc("sling", 245, 750, 15, -12, 12, DARK))
    parts.append(disc("pin", 435, 744, 9, -12, 12, DARK, 12))
    parts.append(prism("rib", [(244, 744), (252, 736), (330, 800), (318, 808)],
                       10.2, POLY))
    parts.append(box("lug", 428, 736, 454, 750, 5, DARK))
    return join("Stock", parts)


# --------------------------------------------------------------- receptores
def build_receiver():
    parts = []
    upper = prism("upper", [
        (606, 548), (1090, 548), (1092, 668), (1068, 674), (852, 672),
        (846, 652), (600, 650)], 15, METAL)
    # ventana de expulsion
    cut(upper, box("port", 854, 586, 1048, 628, 9, DARK, CUT, y=-15 * MM))
    bevel(upper, 2.2, 2)
    parts.append(upper)

    lower = prism("lower", [
        (600, 648), (1068, 668), (1055, 700), (1060, 784), (1070, 796),
        (1064, 802), (896, 816), (885, 808), (885, 744), (872, 736),
        (792, 736), (770, 744), (764, 762), (762, 800), (730, 800),
        (692, 742), (660, 740), (642, 732), (604, 662)], 13, METAL)
    bevel(lower, 1.6, 2)
    parts.append(lower)
    guard = prism("guard", [(752, 799), (885, 800), (896, 808), (885, 813),
                            (770, 813), (752, 809)], 4, METAL)
    parts.append(bevel(guard, 1.0))
    lip = prism("lip", [(886, 798), (1062, 776), (1070, 788), (888, 812)],
                15, METAL)
    parts.append(bevel(lip, 1.5))
    boss = prism("boss", [(862, 690), (888, 690), (892, 730), (872, 736),
                          (860, 722)], 15.2, METAL)
    parts.append(bevel(boss, 1.5))

    for x, y, r in ((670, 670, 13), (1062, 664, 12)):
        for sgn in (-1, 1):
            p = disc("pin", x, y, r, sgn * 12, sgn * 16.2, BOLT, 16)
            parts.append(bevel(p, 0.6))
    # carcasa del asistente de cierre y deflector (lado derecho)
    fa = lathe("fa", [(606, 11), (618, 17), (800, 17), (812, 14)], METAL,
               cy=628, seg=14, y=-15 * MM)
    parts.append(fa)
    knob = lathe("faknob", [(596, 13), (612, 13)], DARK, cy=628, seg=12,
                 y=-17 * MM)
    parts.append(knob)
    defl = prism("deflector", [(798, 586), (826, 564), (850, 566), (848, 638),
                               (826, 634)], 4, METAL, y=-17.5 * MM)
    parts.append(bevel(defl, 2.0, 2))
    # bisagra de la tapa
    parts.append(lathe("hinge", [(842, 6), (1088, 6)], DARK, cy=632, seg=10,
                       y=-15.5 * MM))
    # riel superior
    x = 612
    while x < 1076:
        t = prism("tooth", [(x, 549), (x + 2, 537), (x + 13, 537),
                            (x + 15, 549)], 10.5, METAL)
        parts.append(t)
        x += 23.5
    # anillo delta y tuerca del canon
    prof = [(1088, 55), (1092, 64)]
    for i in range(5):
        a = 1096 + i * 8
        prof += [(a, 64), (a + 2, 60), (a + 4, 60), (a + 6, 64)]
    prof += [(1136, 64), (1140, 55)]
    parts.append(lathe("delta", prof, METAL, seg=28))
    # tubo del amortiguador y tuerca castillo
    parts.append(lathe("buffer", [(300, 34), (604, 34)], METAL, cy=611))
    parts.append(bevel(lathe("castle", [(566, 40), (602, 40)], METAL, cy=611,
                             seg=18), 1.0))
    plate = box("endplate", 598, 566, 610, 664, 15, DARK)
    parts.append(bevel(plate, 2))
    # alza trasera abatible
    base = prism("rs_base", [(718, 513), (772, 511), (792, 548), (716, 550)],
                 11, METAL)
    parts.append(bevel(base, 1.5))
    ear = prism("rs_ear", [(738, 514), (742, 494), (756, 488), (768, 500),
                           (766, 514)], 7, METAL)
    cut(ear, disc("hole", 754, 501, 6, -20, 20, DARK, 12, CUT))
    parts.append(ear)
    parts.append(bevel(box("rs_arm", 660, 513, 720, 540, 8, METAL), 1.2))
    parts.append(box("rs_tab", 638, 506, 662, 515, 6, METAL))
    k = disc("rs_knob", 680, 523, 22, -18, -8, DARK, 20)
    parts.append(bevel(k, 1.0))
    parts.append(disc("rs_dot", 680, 523, 6, -19, -17.5, BOLT, 10))
    parts.append(disc("rs_screw", 743, 541, 7, -13, -10, BOLT, 10))
    # eje del selector
    sel = disc("selpin", 723, 699, 13, -15, -12, BOLT, 16)
    parts.append(bevel(sel, 0.6))
    return join("Receiver", parts)


def build_grip():
    rows = [  # y_atras, x_atras, y_frente, x_frente, medio ancho mm
        (733, 668, 733, 768, 13), (765, 652, 765, 756, 13.5),
        (795, 642, 795, 736, 14), (830, 624, 834, 720, 15),
        (850, 615, 862, 734, 15.5), (872, 603, 885, 707, 15.5),
        (900, 590, 915, 694, 16), (920, 578, 940, 685, 16),
        (938, 557, 968, 678, 16), (946, 552, 975, 668, 15)]
    seg, e = 28, 3.0
    bm = bmesh.new()
    rings = []
    for yb, xb, yf, xf, hw in rows:
        ring = []
        for i in range(seg):
            a = i / seg * math.tau
            c, s = math.cos(a), math.sin(a)
            u = math.copysign(abs(c) ** (2 / e), c)
            w = math.copysign(abs(s) ** (2 / e), s)
            t = (u + 1) / 2
            ring.append(bm.verts.new(P(xb + (xf - xb) * t,
                                       yb + (yf - yb) * t, w * hw * MM)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    return new_obj("PistolGrip", bm, POLY)


# -------------------------------------------------------------- guardamanos
def build_handguard():
    # tubo octogonal hueco
    def section(h, w, c):
        return [(-w + c, h), (w - c, h), (w, h - c), (w, -h + c),
                (w - c, -h), (-w + c, -h), (-w, -h + c), (-w, h - c)]

    bm = bmesh.new()
    zc = (OY - 613) * S
    loops = []
    for x, sec in ((1138, section(64 * S, 25 * MM, 11 * MM)),
                   (1544, section(64 * S, 25 * MM, 11 * MM)),
                   (1544, section(51 * S, 20 * MM, 9 * MM)),
                   (1138, section(51 * S, 20 * MM, 9 * MM))):
        loops.append([bm.verts.new(((x - OX) * S, y, zc + z))
                      for y, z in sec])
    for k in range(4):
        a, b = loops[k], loops[(k + 1) % 4]
        for i in range(8):
            bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]))
    body = new_obj("Handguard", bm, METAL)

    def oval(cx, cy, rx, ry):
        return [(cx + math.cos(a) * rx, cy + math.sin(a) * ry)
                for a in (i / 14 * math.tau for i in range(14))]

    holes = (1180, 1235, 1289, 1343, 1399, 1454, 1509)
    for x in holes:
        cut(body, prism("h_up", oval(x, 575, 20, 11), 40, METAL, CUT))
        cut(body, prism("h_dn", oval(x, 658, 15, 6), 40, METAL, CUT))
    parts = [body]
    # rieles laterales (con la numeracion pintada en la textura)
    for sgn in (-1, 1):
        parts.append(box("spine", 1150, 592, 1540, 649, 1.2, METAL,
                         y=sgn * 25.8 * MM))
        for i in range(15):
            x = 1160 + i * 25.9
            if x > 1535:
                break
            t = box("slat", x - 9, 590, x + 9, 651, 2.6, METAL,
                    y=sgn * 28.5 * MM)
            parts.append(bevel(t, 0.7))
    # rieles superior e inferior
    for y0, y1, tip in ((549, 537, True), (677, 689, False)):
        x = 1146
        while x < 1530:
            parts.append(prism("tooth", [(x, y0), (x + 2, y1), (x + 13, y1),
                                         (x + 15, y0)], 10.5, METAL))
            x += 23.5
    parts.append(bevel(lathe("cap", [(1542, 56), (1562, 50)], METAL, cy=613,
                             seg=16, inner=24), 0.8))
    return join("Handguard", parts)


# ----------------------------------------------------- canon y punto de mira
def build_barrel():
    parts = [lathe("barrel", [
        (1088, 24), (1560, 24), (1600, 22), (1675, 22), (1682, 21),
        (1772, 21), (1778, 18), (1836, 18), (1840, 22), (1980, 22)], METAL)]
    parts.append(bevel(lathe("nut", [(1982, 26), (2000, 26)], DARK, seg=8),
                       0.8))
    parts.append(lathe("washer", [(2000, 21), (2020, 21)], METAL))
    fh = lathe("flash", [(2018, 23), (2024, 27), (2098, 27), (2105, 23)],
               DARK, seg=24, inner=11)
    for y0, y1 in ((609, 622),):
        cut(fh, box("slot", 2040, y0, 2092, y1, 20, DARK, CUT))
    cut(fh, box("slot_top", 2040, 580, 2092, 616, 2.0, DARK, CUT))
    parts.append(bevel(fh, 0.5))
    # base del punto de mira
    sight = prism("fsb", [
        (1562, 600), (1566, 566), (1628, 470), (1640, 461), (1668, 462),
        (1678, 474), (1680, 598), (1688, 652), (1701, 657), (1702, 674),
        (1656, 676), (1648, 640), (1642, 634), (1570, 634)], 7.5, METAL)
    cut(sight, prism("tri", [(1584, 564), (1632, 494), (1654, 496),
                             (1655, 508), (1662, 514), (1662, 564)], 20, DARK,
                     CUT))
    parts.append(bevel(sight, 1.4))
    parts.append(box("post", 1649, 478, 1655, 500, 1.2, DARK))
    for x0, x1, r in ((1562, 1592, 40), (1646, 1678, 37)):
        parts.append(bevel(lathe("collar", [(x0, r), (x1, r)], METAL, seg=18),
                           1.0))
    sw = prism("swivel", [(1606, 578), (1636, 576), (1640, 650), (1610, 654)],
               14, DARK)
    parts.append(bevel(sw, 2.5, 2))
    parts.append(lathe("gastube", [(1140, 7), (1570, 7)], BOLT, cy=578,
                       seg=10))
    return join("Barrel", parts)


# --------------------------------------------------------------------- mira
def build_optic():
    cy = 438
    parts = []
    tube = lathe("tube", [
        (796, 40), (800, 44), (834, 44), (838, 40), (846, 46), (1004, 46),
        (1016, 50), (1102, 50), (1108, 45)], METAL, cy=cy, seg=32, inner=33)
    parts.append(tube)
    parts.append(bevel(lathe("batt", [(806, 25), (1014, 25)], METAL, cy=385,
                             seg=18), 0.8))
    for x0, x1, r in ((785, 808, 28), (1010, 1052, 27)):
        prof = [(x0, r - 2), (x0 + 3, r), (x1 - 3, r), (x1, r - 2)]
        parts.append(lathe("bcap", prof, DARK, cy=385, seg=22))
    parts.append(box("bridge", 840, 392, 1000, 406, 7, METAL))
    k = disc("knob", 874, 440, 25, -26, -17, DARK, 20)
    cut(k, box("c1", 856, 437, 892, 443, 2, DARK, CUT, y=-26 * MM))
    cut(k, box("c2", 871, 422, 877, 458, 2, DARK, CUT, y=-26 * MM))
    parts.append(k)
    parts.append(prism("knoblip", [(850, 456), (900, 450), (894, 470),
                                   (854, 470)], 3, METAL, y=-20 * MM))
    mount = prism("mount", [(842, 478), (1010, 478), (1010, 492), (1018, 496),
                            (1018, 538), (1010, 550), (842, 550),
                            (838, 538), (838, 496), (842, 492)], 14, METAL)
    for x in (850, 880, 897, 913, 929, 945, 961, 998):
        cut(mount, disc("mh", x, 508, 5.5, -20, 20, DARK, 10, CUT))
    parts.append(bevel(mount, 1.0))
    parts.append(disc("mscrew", 925, 535, 7, -16.5, -13, BOLT, 10))
    optic = join("Optic", parts)

    lenses = [lathe("lens", [(x, 33.5), (x + 1.5, 33.5)], GLASS, cy=cy,
                    seg=32) for x in (812, 1086)]
    lens = join("OpticLens", lenses)
    dot = lathe("Reticle", [(1060, 1.6), (1061, 1.6)], DOT, cy=cy, seg=10)
    return optic, lens, dot


# -------------------------------------------------------- empunadura y bipode
def build_foregrip():
    parts = []
    block = prism("block", [(1384, 674), (1504, 674), (1506, 730), (1490, 746),
                            (1394, 746), (1384, 730)], 21, POLY)
    parts.append(bevel(block, 3, 2))
    parts.append(disc("fscrew", 1444, 696, 11, -23.5, -20, BOLT, 14))
    prof = [(742, 40), (760, 41)]
    y = 768
    while y < 950:
        prof += [(y, 41), (y + 3, 44), (y + 11, 44), (y + 14, 41)]
        y += 18
    prof += [(962, 42), (972, 40)]
    parts.append(lathe("handle", prof, POLY, axis="Z", cx=1440, seg=24))
    collar = lathe("collar", [(972, 45), (978, 47), (1022, 47), (1030, 40)],
                   POLY, axis="Z", cx=1441, seg=24)
    parts.append(collar)
    for sgn, cx in ((-1, 1442), (1, 1416)):
        leg = prism("leg", [(cx - 21, 1028), (cx + 21, 1028), (cx + 23, 1200),
                            (cx - 19, 1200)], 5.5, METAL, y=sgn * 8 * MM)
        parts.append(bevel(leg, 2.5, 2))
        foot = prism("foot", [(cx - 22, 1196), (cx + 26, 1194),
                              (cx + 36, 1256), (cx + 30, 1266),
                              (cx - 16, 1262), (cx - 26, 1214)], 8, POLY,
                     y=sgn * 8 * MM)
        parts.append(bevel(foot, 2.5, 2))
        for yy in (1070, 1105):
            parts.append(disc("lpin", cx + 2, yy, 3, sgn * 12.5, sgn * 14.2,
                              BOLT, 8))
    return join("Foregrip", parts)


# ------------------------------------------------------------ piezas moviles
def curve_strip(pts, w):
    return [(x - w, y) for x, y in pts] + [(x + w, y) for x, y in pts[::-1]]


def build_magazine():
    body = prism("mag", [
        (898, 726), (1052, 724), (1054, 806), (1057, 870), (1068, 932),
        (1084, 990), (1099, 1031), (1004, 1061), (952, 1073), (934, 1032),
        (918, 990), (905, 932), (898, 872), (897, 810)], 11.5, MAG)
    rib = [(0, 812), (2, 870), (10, 932), (22, 990), (38, 1038)]
    for sgn in (-1, 1):
        for x0 in (934, 975, 1018):
            pts = [(x0 + dx, y - (x0 - 934) * 0.12) for dx, y in rib]
            cut(body, prism("groove", curve_strip(pts, 5), 1.4, MAG, CUT,
                            y=sgn * 11.5 * MM))
    bevel(body, 1.4)
    floor = prism("floor", [(950, 1064), (1098, 1018), (1102, 1032),
                            (956, 1078)], 12.5, MAG)
    return join("Magazine", [body, bevel(floor, 1.0)])


def build_trigger():
    t = prism("Trigger", [
        (798, 728), (820, 728), (809, 752), (806, 773), (813, 790),
        (813, 799), (802, 793), (793, 774), (792, 752)], 3.5, DARK)
    return bevel(t, 1.0, 2)


def build_bolt():
    body = lathe("carrier", [(858, 18), (1040, 18), (1052, 14)], BOLT,
                 cy=606, seg=16, y=-2.5 * MM)
    cam = prism("cam", [(944, 592), (956, 588), (964, 612), (950, 622),
                        (940, 614)], 1.0, BOLT, y=-10.4 * MM)
    teeth = [box("t%d" % i, 862 + i * 9, 608, 867 + i * 9, 622, 0.9, DARK,
                 y=-10.4 * MM) for i in range(8)]
    return join("BoltCarrier", [body, cam, *teeth])


def build_dust_cover():
    door = prism("door", [(854, 634), (1052, 634), (1052, 668), (1040, 683),
                          (866, 683), (854, 668)], 1.3, METAL,
                 y=-17.2 * MM)
    for x0 in (864, 976):
        cut(door, box("pan", x0, 643, x0 + 66, 674, 0.7, METAL, CUT,
                      y=-18.6 * MM))
    bevel(door, 0.8)
    clip = lathe("clip", [(642, 8), (678, 8)], BOLT, axis="Z", cx=952,
                 seg=10, y=-18.4 * MM)
    return join("DustCover", [door, clip])


def build_charging_handle():
    stem = box("stem", 614, 551, 700, 566, 5, DARK)
    tee = prism("tee", [(604, 548), (630, 546), (634, 568), (618, 576),
                        (604, 568)], 22, DARK)
    return join("ChargingHandle", [stem, bevel(tee, 2.0, 2)])


def build_mag_release():
    b = disc("MagRelease", 876, 712, 12, -19, -14, DARK, 16)
    cut(b, disc("hole", 876, 712, 4, -22, -17.5, DARK, 8, CUT))
    return bevel(b, 0.8)


def build_bolt_catch():
    p = prism("BoltCatch", [(838, 652), (856, 650), (862, 700), (850, 716),
                            (836, 700)], 2.2, DARK, y=15 * MM)
    return bevel(p, 1.0)


def build_selector():
    lever = prism("Selector", [(716, 692), (726, 690), (752, 724), (742, 732),
                               (716, 708)], 2.0, DARK, y=15 * MM)
    return bevel(lever, 0.8)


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
    bm = bmesh.new()
    bm.from_mesh(o.data)
    junk = [f for f in bm.faces
            if any(len(e.link_faces) == 1 for e in f.edges)
            and any(len(e.link_faces) > 2 for e in f.edges)]
    bmesh.ops.delete(bm, geom=junk, context="FACES")
    bm.to_mesh(o.data)
    bm.free()
    bpy.ops.object.shade_auto_smooth(angle=math.radians(38))
    m = o.modifiers.new("wn", "WEIGHTED_NORMAL")
    m.keep_sharp = True
    m.weight = 80


stock = build_stock()
receiver = build_receiver()
grip = build_grip()
handguard = build_handguard()
barrel = build_barrel()
optic, lens, dot = build_optic()
foregrip = build_foregrip()
magazine = build_magazine()
trigger = build_trigger()
bolt = build_bolt()
cover = build_dust_cover()
charging = build_charging_handle()
release = build_mag_release()
catch = build_bolt_catch()
selector = build_selector()

for obj, px, py in (
        (stock, 560, 612), (receiver, OX, OY), (grip, OX, OY),
        (handguard, 1138, 613), (barrel, 1088, BORE), (optic, 928, 550),
        (lens, 928, 438), (dot, 1060, 438), (foregrip, 1444, 674),
        (magazine, 975, 780), (trigger, 808, 733), (bolt, 950, 606),
        (cover, 952, 632), (charging, 614, 558), (release, 876, 712),
        (catch, 850, 690), (selector, 723, 699)):
    pivot(obj, px, py)
bpy.context.scene.cursor.location = (0, 0, 0)

baked = [receiver, stock, grip, handguard, barrel, optic, foregrip, magazine,
         trigger, bolt, cover, charging, release, catch, selector]
for obj in baked:
    finish(obj)

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons)
        for o in baked}
result = {"tris": tris, "total": sum(tris.values())}
