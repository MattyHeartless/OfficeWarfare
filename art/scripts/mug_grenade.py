"""Taza granada de Office Warfare: modelo, textura, animaciones y GLB.

Medidas en pixeles de la foto de referencia (reducida a 1500x2000).
El asa queda a +X y el frente de la partitura mira a -Y.
Clips: Throw (lanzar) y Explode (se hace pedazos y salpica cafe).
"""
import json
import math
import os
import random
import struct

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
TEX, EXP = f"{ROOT}/textures/taza", f"{ROOT}/export"
for d in (TEX, EXP):
    os.makedirs(d, exist_ok=True)

S = 0.105e-3                  # metros por pixel de la foto
H = 0.110                     # alto
ZC = 0.055                    # origen: centro de la taza
WALL, FLOOR = 0.0042, 0.007
SEG = 72
TW, TH = 2048, 1024
scene = bpy.context.scene
col = bpy.data.collections.new("OW_Taza")
scene.collection.children.link(col)


def radius(z):
    """Radio exterior segun la altura (z desde la base)."""
    r = (282 + 0.151 * (z / S)) * S
    if z < 0.006:                       # canto inferior redondeado
        r -= (1 - math.sin(math.acos(1 - z / 0.006))) * 0.004
    return r


def inner_radius(z):
    return radius(z) - WALL


def point(i, r, z):
    a = math.radians(90) + i / SEG * math.tau   # costura en el asa
    return Vector((r * math.sin(a), -r * math.cos(a), z - ZC))


# --------------------------------------------------------------- materiales
def material(name, color, rough, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if image:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = image
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    m.diffuse_color = (*color, 1)
    return m


# ------------------------------------------------------------------ partitura
ink = np.zeros((TH, TW), np.float32)        # fila 0 = borde superior
PY = TH / (H * 1000)                        # px por mm en vertical


class Row:
    """Un pentagrama: coordenadas x en mm de arco, y en mm desde su centro."""

    def __init__(self, z_mm):
        self.z = z_mm
        self.px = TW / (math.tau * radius(z_mm / 1000) * 1000)
        self.length = TW / self.px

    def paint(self, x, y, reach, dist):
        cx, cy = x * self.px, TH - (self.z + y) * PY
        hw, hh = int(reach * self.px) + 3, int(reach * PY) + 3
        xs = np.arange(int(cx) - hw, int(cx) + hw + 1)
        ys = np.arange(max(0, int(cy) - hh), min(TH, int(cy) + hh + 1))
        gx, gy = np.meshgrid((xs - cx) / self.px, (cy - ys) / PY)
        val = np.clip(0.5 - dist(gx, gy) * PY, 0, 1)
        idx = np.ix_(ys, xs % TW)
        ink[idx] = np.maximum(ink[idx], val)

    def line(self, x0, y0, x1, y1, w):
        dx, dy = x1 - x0, y1 - y0
        ll = dx * dx + dy * dy or 1e-9

        def dist(gx, gy):
            t = np.clip((gx * dx + gy * dy) / ll, 0, 1)
            return np.hypot(gx - t * dx, gy - t * dy) - w / 2

        self.paint(x0, y0, math.hypot(dx, dy) + w, dist)

    def head(self, x, y, hollow=False):
        c, s = math.cos(math.radians(22)), math.sin(math.radians(22))

        def dist(gx, gy):
            u, v = gx * c + gy * s, -gx * s + gy * c
            d = (np.hypot(u / 1.75, v / 1.2) - 1) * 1.2
            return np.abs(d + 0.25) - 0.25 if hollow else d

        self.paint(x, y, 2.4, dist)

    def staff(self, x0, x1):
        for k in range(-2, 3):
            n = int((x1 - x0) / 8) + 1
            for i in range(n):
                a = x0 + (x1 - x0) * i / n
                b = x0 + (x1 - x0) * (i + 1) / n
                self.line(a, k * 2.7, b, k * 2.7, 0.32)

    def note(self, x, step, up=False, hollow=False, flag=False, dot=False):
        y = step * 1.35
        self.head(x, y, hollow)
        sx, end = (x + 1.45, y + 8.5) if up else (x - 1.45, y - 8.5)
        self.line(sx, y, sx, end, 0.42)
        if flag:
            d = -1 if up else 1
            self.line(sx, end, sx + 2.0, end + d * 2.6, 0.75)
            self.line(sx + 2.0, end + d * 2.6, sx + 1.4, end + d * 4.8, 0.45)
        if dot:
            self.head_dot(x + 3.1, y + 0.6)

    def head_dot(self, x, y):
        self.paint(x, y, 1.0, lambda gx, gy: np.hypot(gx, gy) - 0.55)

    def beam(self, x, steps, up=True):
        ys = [s * 1.35 for s in steps]
        top = (max(ys) + 8.5) if up else (min(ys) - 8.5)
        xs = [x + i * 4.6 for i in range(len(steps))]
        off = 1.45 if up else -1.45
        for px, y in zip(xs, ys):
            self.head(px, y)
            self.line(px + off, y, px + off, top, 0.42)
        self.line(xs[0] + off, top, xs[-1] + off, top, 1.5)

    def rest(self, x):
        pts = [(0, 3.6), (1.5, 1.4), (0, -0.4), (1.6, -2.4), (0.1, -2.2),
               (0.8, -4.0)]
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            self.line(x + ax, ay, x + bx, by, 0.75)

    def slur(self, x0, x1, y, rise):
        prev = (x0, y)
        for i in range(1, 15):
            t = i / 14
            cur = (x0 + (x1 - x0) * t, y + rise * math.sin(math.pi * t))
            self.line(*prev, *cur, 0.45)
            prev = cur

    def melody(self, x0, x1, rng):
        x, since = x0, 0.0
        while x < x1 - 8:
            kind = rng.choice(("q", "q", "e", "b", "h", "r"))
            step = rng.randint(-4, 3)
            if kind == "q":
                self.note(x, step, up=step < 0, dot=rng.random() < 0.25)
                w = 7.5
            elif kind == "e":
                self.note(x, step, up=step < 0, flag=True)
                w = 7.5
            elif kind == "h":
                self.note(x, step, up=step < 0, hollow=True, dot=True)
                w = 10.0
            elif kind == "r":
                self.rest(x)
                w = 6.5
            else:
                n = rng.choice((2, 3, 4))
                if x + n * 4.6 > x1 - 4:
                    break
                self.beam(x, [max(-3, min(3, step + rng.randint(-1, 1)))
                              for _ in range(n)], up=step < 1)
                w = n * 4.6 + 3
            x += w
            since += w
            if since > 21 and x < x1 - 8:
                self.line(x - 1.5, -5.4, x - 1.5, 5.4, 0.4)
                x += 2.5
                since = 0


def u_of(theta_deg):
    return ((theta_deg - 90) / 360) % 1.0


glyphs = []      # (caracter, x px, y px, alto px)


def draw_score():
    rng = random.Random(8)
    rows = [Row(z) for z in (84, 59, 35.5, 13)]
    first = rows[0]
    clef = u_of(-36) * first.length
    first.staff(clef - 3, clef + first.length - 9)
    glyphs.append(("\U0001D11E", (clef + 4) * first.px,
                   TH - (first.z - 0.2) * PY, 22 * PY))
    glyphs.append(("♯", (clef + 11) * first.px,
                   TH - (first.z + 2.8) * PY, 9 * PY))
    glyphs.append(("C", (clef + 20) * first.px, TH - first.z * PY, 8 * PY))
    first.line(clef + 27, 0.6, clef + 31, 0.6, 1.5)
    first.head_dot(clef + 34, 0.4)
    first.head_dot(clef + 37, 0.4)
    first.beam(clef + 43, [5, 5], up=False)
    first.note(clef + 52, 3, hollow=True, up=True, dot=True)
    first.slur(clef + 43, clef + 56, 12.0, 5.0)
    first.melody(clef + 60, clef + first.length - 12, rng)

    for row, seed in zip(rows[1:], (21, 34, 55)):
        row.staff(0, row.length)
        r = random.Random(seed)
        if row is rows[1]:
            front = u_of(0) * row.length
            row.beam(front - 3, [2, 1, 0, 1])
            row.note(front - 22, -3, up=True, flag=True)
            row.rest(front - 30)
            row.melody(front + 20, front + row.length - 34, r)
        else:
            row.melody(3, row.length - 2, r)


def draw_glyphs():
    font = bpy.data.fonts.load("/System/Library/Fonts/Apple Symbols.ttf")
    sc = bpy.data.scenes.new("txt")
    cd = bpy.data.cameras.new("tc")
    cd.type, cd.ortho_scale, cd.clip_end = "ORTHO", TW, 5000
    cam = bpy.data.objects.new("tc", cd)
    cam.location = (TW / 2, -TH / 2, 1000)
    sc.collection.objects.link(cam)
    sc.camera = cam
    made = [cam]
    for ch, x, y, tall in glyphs:
        cu = bpy.data.curves.new("g", "FONT")
        cu.body, cu.font, cu.size = ch, font, 100
        cu.offset = 0.6
        o = bpy.data.objects.new("g", cu)
        sc.collection.objects.link(o)
        bpy.context.window.scene = sc
        bpy.context.view_layer.update()
        xs = [c[0] for c in o.bound_box]
        ys = [c[1] for c in o.bound_box]
        k = tall / (max(ys) - min(ys))
        o.scale = (k, k, k)
        o.location = (x - k * (max(xs) + min(xs)) / 2,
                      -y - k * (max(ys) + min(ys)) / 2, 0)
        made.append(o)
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "FLAT"
    sc.display.shading.color_type = "SINGLE"
    sc.display.shading.single_color = (1, 1, 1)
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = TW, TH
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = f"{TEX}/_glyphs.png"
    bpy.ops.render.render(write_still=True, scene=sc.name)
    bpy.context.window.scene = scene
    img = bpy.data.images.load(sc.render.filepath, check_existing=False)
    px = np.empty(TW * TH * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    os.remove(sc.render.filepath)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(sc)
    np.maximum(ink, px.reshape(TH, TW, 4)[::-1, :, 3], out=ink)


draw_score()
draw_glyphs()
white = np.array((0.90, 0.89, 0.86), np.float32)
black = np.array((0.045, 0.04, 0.04), np.float32)
rgb = white + (black - white) * ink[::-1, :, None]
img = bpy.data.images.new("Taza_Albedo", TW, TH, alpha=True)
buf = np.ones((TH, TW, 4), np.float32)
buf[..., :3] = rgb
img.pixels.foreach_set(buf.ravel())
img.filepath_raw = f"{TEX}/Taza_Albedo.png"
img.file_format = "PNG"
img.save()

CERAMIC = material("Ceramica", (0.78, 0.77, 0.72), 0.12, img)
INNER = material("CeramicaInterior", (0.80, 0.76, 0.62), 0.14)
GLAZE = material("AsaGuitarra", (0.17, 0.045, 0.008), 0.14)
COFFEE = material("Cafe", (0.045, 0.016, 0.005), 0.06)
BROKEN = material("CeramicaRota", (0.72, 0.68, 0.60), 0.9)


# ----------------------------------------------------------------- utilidades
def make(name, verts, faces, mats, uvs=None, origin=None):
    """faces: [(indices, material, uv o None)]."""
    origin = origin or Vector()
    bm = bmesh.new()
    vs = [bm.verts.new(v - origin) for v in verts]
    layer = bm.loops.layers.uv.new("UVMap")
    for idx, mat, uv in faces:
        if len({vs[i] for i in idx}) < len(idx):
            continue
        try:
            f = bm.faces.new([vs[i] for i in idx])
        except ValueError:
            continue
        f.material_index = mats.index(mat)
        f.smooth = True
        for k, loop in enumerate(f.loops):
            loop[layer].uv = uv[k] if uv else (0.02, 0.99)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    o.location = origin
    col.objects.link(o)
    return o


def empty(name, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.01
    col.objects.link(o)
    o.parent, o.location = parent, loc
    return o


# ------------------------------------------------------------- taza entera
def build_body():
    # recorrido del perfil: (radio, z, material, es_exterior)
    prof = [(0.0001, 0.0025, CERAMIC), (radius(0) - 0.006, 0.0025, CERAMIC),
            (radius(0) - 0.004, 0.0, CERAMIC), (radius(0), 0.0, CERAMIC)]
    for z in (0.0006, 0.0015, 0.003, 0.0045, 0.006):
        prof.append((radius(z), z, CERAMIC))
    for k in range(1, 15):
        z = 0.006 + (H - 0.008 - 0.006) * k / 14 + 0.006 * 0
        prof.append((radius(z), z, CERAMIC))
    top = radius(H)
    for a in range(0, 181, 30):          # labio redondeado
        t = math.radians(a)
        prof.append((top - WALL / 2 + math.cos(t) * WALL / 2,
                     H - 0.0022 + math.sin(t) * WALL / 2, CERAMIC))
    for k in range(13, -1, -1):
        z = FLOOR + 0.002 + (H - 0.004 - FLOOR - 0.002) * k / 14
        prof.append((inner_radius(z), z, INNER))
    prof += [(inner_radius(FLOOR) - 0.002, FLOOR, INNER),
             (0.0001, FLOOR, INNER)]
    verts, faces = [], []
    for r, z, _ in prof:
        verts += [point(i, r, z) for i in range(SEG)]
    for j in range(len(prof) - 1):
        mat = prof[j + 1][2]
        v0, v1 = prof[j][1] / H, prof[j + 1][1] / H
        for i in range(SEG):
            a, b = j * SEG + i, j * SEG + (i + 1) % SEG
            idx = (a, b, b + SEG, a + SEG)
            outer = mat is CERAMIC and j >= 3 and prof[j + 1][1] < H - 0.003
            uv = [(i / SEG, v0), ((i + 1) / SEG, v0), ((i + 1) / SEG, v1),
                  (i / SEG, v1)] if outer else None
            faces.append((idx, mat, uv))
    return make("Body", verts, faces, [CERAMIC, INNER])


# ----------------------------------------------------------- asa de guitarra
HANDLE = [
    (548, 562), (505, 556), (488, 566), (468, 557), (448, 570), (425, 576),
    (398, 606), (355, 632), (316, 680), (286, 742), (276, 805), (286, 882),
    (316, 962), (350, 1030), (371, 1076), (362, 1122), (372, 1170),
    (404, 1218), (434, 1254), (440, 1300), (455, 1368), (490, 1414),
    (542, 1436), (602, 1426), (650, 1394), (672, 1350), (676, 1290),
    (668, 1240), (630, 1232), (592, 1196), (566, 1130), (522, 1062),
    (456, 1024), (420, 974), (386, 906), (364, 832), (361, 772),
    (385, 722), (424, 688), (478, 674), (497, 664), (514, 675), (532, 664),
    (558, 668)]


def smooth(pts, n=3):
    out = []
    for i in range(len(pts)):
        p0, p1, p2, p3 = (Vector(pts[(i + k - 1) % len(pts)])
                          for k in range(4))
        for j in range(n):
            t = j / n
            v = 0.5 * (2 * p1 + (p2 - p0) * t
                       + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                       + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
            out.append((v.x, v.y))
    return out


def build_handle(name="Handle", pts=None, origin=None):
    bm = bmesh.new()
    # en la foto el asa esta a la izquierda: se refleja a +X
    outline = [((971 - px) * S, (1545 - py) * S - ZC)
               for px, py in (pts or smooth(HANDLE, 2))]
    origin = origin or Vector()
    vs = [bm.verts.new(Vector((x, -0.0065, z)) - origin) for x, z in outline]
    face = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, 0.013, 0), verts=[
        v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(GLAZE)
    o = bpy.data.objects.new(name, me)
    o.location = origin
    col.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    m = o.modifiers.new("bevel", "BEVEL")
    m.width, m.segments = 0.0045, 4
    m.limit_method, m.angle_limit = "ANGLE", math.radians(50)
    m.use_clamp_overlap = True
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(50))
    o.select_set(False)
    return o


def build_coffee():
    z = H - 0.016
    r = inner_radius(z) - 0.0002
    verts = [point(i, r, z) for i in range(SEG)]
    verts += [point(i, r * 0.93, z - 0.0006) for i in range(SEG)]
    verts.append(Vector((0, 0, z - 0.0006 - ZC)))
    faces = []
    for i in range(SEG):
        j = (i + 1) % SEG
        faces.append(((i, j, SEG + j, SEG + i), COFFEE, None))
        faces.append(((SEG + i, SEG + j, 2 * SEG), COFFEE, None))
    o = make("Coffee", verts, faces, [COFFEE])
    if o.data.polygons[0].normal.z < 0:
        o.data.flip_normals()
    return o


# ------------------------------------------------------------------ pedazos
def build_shards():
    levels = 18
    zs = [FLOOR + (H - FLOOR) * k / levels for k in range(levels + 1)]
    rng = random.Random(4)
    circ = math.tau * 0.04
    seeds = [((k + rng.uniform(0.1, 0.9)) * circ / 6,
              FLOOR + (H - FLOOR) * (row + rng.uniform(0.15, 0.85)) / 3)
             for row in range(3) for k in range(6)]
    groups = {}
    for j in range(levels):
        for i in range(SEG):
            u = (i + 0.5) / SEG * circ + rng.uniform(-0.004, 0.004)
            z = (zs[j] + zs[j + 1]) / 2 + rng.uniform(-0.004, 0.004)
            best = min(range(len(seeds)), key=lambda n: min(
                abs(u - seeds[n][0]), circ - abs(u - seeds[n][0])) ** 2
                + (z - seeds[n][1]) ** 2)
            groups.setdefault(best, set()).add((i, j))
    pieces = []
    for n, (_, cells) in enumerate(sorted(groups.items())):
        verts, faces, ids = [], [], {}

        def vid(i, j, inner):
            key = (i % SEG, j, inner)
            if key not in ids:
                r = inner_radius(zs[j]) if inner else radius(zs[j])
                ids[key] = len(verts)
                verts.append(point(i, r, zs[j]))
            return ids[key]

        for i, j in sorted(cells):
            v0, v1 = zs[j] / H, zs[j + 1] / H
            faces.append(((vid(i, j, 0), vid(i + 1, j, 0),
                           vid(i + 1, j + 1, 0), vid(i, j + 1, 0)), CERAMIC,
                          [(i / SEG, v0), ((i + 1) / SEG, v0),
                           ((i + 1) / SEG, v1), (i / SEG, v1)]))
            faces.append(((vid(i, j, 1), vid(i, j + 1, 1),
                           vid(i + 1, j + 1, 1), vid(i + 1, j, 1)), INNER,
                          None))
            for nb, a, b in (
                    (((i - 1) % SEG, j), (i, j + 1), (i, j)),
                    (((i + 1) % SEG, j), (i + 1, j), (i + 1, j + 1)),
                    ((i, j - 1), (i, j), (i + 1, j)),
                    ((i, j + 1), (i + 1, j + 1), (i, j + 1))):
                if nb not in cells:
                    faces.append(((vid(*a, 0), vid(*b, 0), vid(*b, 1),
                                   vid(*a, 1)), BROKEN, None))
        centre = sum(verts, Vector()) / len(verts)
        o = make(f"Shard_{n:02d}", verts, faces, [CERAMIC, INNER, BROKEN],
                 origin=centre)
        for p in o.data.polygons:
            p.use_smooth = p.material_index != 2
        pieces.append(o)
    # fondo
    verts = [point(i, radius(0), 0) for i in range(SEG)]
    verts += [point(i, radius(FLOOR), FLOOR) for i in range(SEG)]
    faces = [(tuple(range(SEG - 1, -1, -1)), CERAMIC, None),
             (tuple(range(SEG, 2 * SEG)), BROKEN, None)]
    for i in range(SEG):
        j = (i + 1) % SEG
        faces.append(((i, j, SEG + j, SEG + i), CERAMIC,
                      [(i / SEG, 0), ((i + 1) / SEG, 0),
                       ((i + 1) / SEG, FLOOR / H), (i / SEG, FLOOR / H)]))
    base = make("Shard_Base", verts, faces, [CERAMIC, BROKEN],
                origin=Vector((0, 0, -ZC + FLOOR / 2)))
    for p in base.data.polygons:
        p.use_smooth = False
    pieces.append(base)
    # el asa se parte en dos
    dense = smooth(HANDLE, 2)
    top = [p for p in dense if p[1] <= 960]
    low = [p for p in dense if p[1] > 960]
    for name, pts in (("Shard_AsaArriba", top), ("Shard_AsaAbajo", low)):
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        origin = Vector(((971 - cx) * S, 0, (1545 - cy) * S - ZC))
        # cada mitad conserva sus puntos en orden
        if name == "Shard_AsaArriba":
            cut = next(k for k in range(1, len(pts))
                       if abs(pts[k][0] - pts[k - 1][0]) > 25
                       or abs(pts[k][1] - pts[k - 1][1]) > 40)
            pts = pts[:cut] + pts[cut:]
        pieces.append(build_handle(name, pts, origin))
    return pieces


def build_drops(parent):
    rng = random.Random(12)
    drops = []
    for n in range(22):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1,
                                   radius=rng.uniform(0.0035, 0.008))
        for f in bm.faces:
            f.smooth = True
        me = bpy.data.meshes.new(f"Drop_{n:02d}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(COFFEE)
        o = bpy.data.objects.new(f"Drop_{n:02d}", me)
        col.objects.link(o)
        o.parent = parent
        o.location = (rng.uniform(-0.02, 0.02), rng.uniform(-0.02, 0.02),
                      rng.uniform(0.0, 0.035))
        drops.append(o)
    return drops


root = empty("OWMug")
mug = empty("Mug", root)
shards = empty("Shards", root)
for o in (build_body(), build_handle(), build_coffee()):
    o.parent = mug
steam = empty("Steam", mug, (0, 0, H - ZC))
pieces = build_shards()
for o in pieces:
    o.parent = shards
drops = build_drops(shards)


# -------------------------------------------------------------- animaciones
FPS = 60
scene.render.fps = FPS
GROUND = -ZC
rest = {o.name: o.location.copy() for o in [mug, shards, *pieces, *drops]}


def key_track(o, clip, keys):
    """keys: {cuadro: (loc, rot en radianes, escala)}."""
    ad = o.animation_data_create()
    act = bpy.data.actions.new(f"{clip}_{o.name}")
    ad.action = act
    o.rotation_mode = "XYZ"
    for f, (loc, rot, scale) in sorted(keys.items()):
        o.location, o.rotation_euler, o.scale = loc, rot, scale
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_euler", frame=f)
        o.keyframe_insert("scale", frame=f)
    slot = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, act)
    strip.action_slot = slot
    strip.extrapolation = "NOTHING"
    ad.action = None


ONE, NIL, Z3 = (1, 1, 1), (0, 0, 0), (0, 0, 0)
rad = math.radians
key_track(mug, "Throw", {
    0: (Z3, Z3, ONE),
    8: ((0.012, -0.035, 0.018), (rad(18), 0, 0), ONE),
    15: ((0.025, -0.085, 0.055), (rad(42), rad(-8), 0), ONE),
    20: ((0.006, 0.06, 0.07), (rad(-35), 0, 0), ONE),
    25: ((0.0, 0.25, 0.062), (rad(-130), rad(12), 0), ONE),
    30: ((-0.006, 0.46, 0.02), (rad(-240), rad(20), 0), ONE)})
key_track(shards, "Throw", {0: (Z3, Z3, NIL), 30: (Z3, Z3, NIL)})

END = 78
key_track(mug, "Explode", {0: (Z3, Z3, NIL), END: (Z3, Z3, NIL)})
key_track(shards, "Explode", {0: (Z3, Z3, ONE), END: (Z3, Z3, ONE)})


def ballistic(o, vel, spin, low, flat):
    pos = rest[o.name].copy()
    rot = Vector((0, 0, 0))
    v = vel.copy()
    keys, dt, landed = {0: (pos.copy(), tuple(rot), ONE)}, 1 / FPS, False
    scale = ONE
    for f in range(1, END + 1):
        if not landed:
            v.z -= 9.8 * dt * 0.75
            pos += v * dt
            rot += spin * dt
            if pos.z <= GROUND + low and v.z < 0:
                pos.z = GROUND + low
                if flat or v.z > -0.55:
                    landed = True
                    scale = flat or ONE
                else:                       # un rebote
                    v = Vector((v.x * 0.5, v.y * 0.5, -v.z * 0.3))
                    spin = spin * 0.4
        if f % 2 == 0 or f == END:
            keys[f] = (pos.copy(), tuple(rot), scale)
    return keys


rng = random.Random(31)
for o in pieces:
    c = rest[o.name]
    out = Vector((c.x, c.y, 0))
    if out.length < 1e-4:
        out = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0))
    out.normalize()
    vel = out * rng.uniform(0.28, 0.75) + Vector(
        (0, 0, rng.uniform(0.15, 0.95) + c.z * 5))
    spin = Vector((rng.uniform(-12, 12), rng.uniform(-12, 12),
                   rng.uniform(-8, 8)))
    key_track(o, "Explode", ballistic(o, vel, spin, 0.006, None))
for o in drops:
    a = rng.uniform(0, math.tau)
    sp = rng.uniform(0.15, 1.0)
    vel = Vector((math.cos(a) * sp, math.sin(a) * sp, rng.uniform(0.4, 1.5)))
    flat = (rng.uniform(1.8, 3.2), rng.uniform(1.8, 3.2), 0.12)
    key_track(o, "Explode", ballistic(o, vel, Vector(), 0.0008, flat))


def to_rest():
    for o in [mug, shards, *pieces, *drops]:
        o.location = rest[o.name]
        o.rotation_euler, o.scale = (0, 0, 0), ONE


# ------------------------------------------------------------------ exportar
scene.frame_set(-10)
to_rest()
bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT")
for o in col.objects:
    o.select_set(True)
path = f"{EXP}/OWMug.glb"
bpy.ops.export_scene.gltf(
    filepath=path, export_format="GLB", use_selection=True,
    export_apply=True, export_yup=True, export_animations=True,
    export_animation_mode="NLA_TRACKS", export_image_format="WEBP",
    export_image_quality=92, export_extras=False,
    export_optimize_animation_size=True,
    export_optimize_animation_keep_anim_object=True)


def fix_rest_pose():
    """Pose por defecto: taza entera visible y pedazos ocultos."""
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        name = node.get("name")
        if name in rest:
            v = rest[name]
            node["translation"] = [v.x, v.z, -v.y]
            node.pop("rotation", None)
            node.pop("scale", None)
        if name in ("Body", "Handle", "Coffee", "Steam"):
            # se exportan con el padre en escala 0: se restituyen a mano
            node.pop("scale", None)
            node.pop("rotation", None)
            node["translation"] = [0, H - ZC if name == "Steam" else 0, 0]
        if name == "Shards":
            node["scale"] = [0, 0, 0]
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail = data[20 + n:]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js + tail)
    return [a["name"] for a in doc["animations"]]


clips = fix_rest_pose()
for o in [mug, shards, *pieces, *drops]:
    for tr in o.animation_data.nla_tracks:
        tr.mute = True
scene.frame_set(0)
to_rest()
shards.scale = NIL
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWMug.blend")
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons)
        for o in col.objects if o.type == "MESH"}
result = {"clips": clips, "kb": os.path.getsize(path) // 1024,
          "taza": tris["Body"] + tris["Handle"] + tris["Coffee"],
          "total": sum(tris.values()), "pedazos": len(pieces)}
