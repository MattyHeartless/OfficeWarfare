"""Bazooka OW-B1, su cohete, sus efectos de disparo y sus animaciones.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P art/scripts/bazooka_build.py

Todo en metros. Se arma con la boca hacia +X y al final se gira para que quede hacia +Y
(+Y en Blender = -Z en three.js). El origen es la empunadura.
"""
import json, math, os, random, struct

import bmesh
import bpy
from mathutils import Matrix, Vector

# Sale en art/export/bazooka (o donde diga OW_SALIDA); de ahí se copian los .glb a assets/optimized.
OUT = os.environ.get("OW_SALIDA") or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "export", "bazooka")
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
ROT = Matrix.Rotation(math.pi / 2, 4, "Z")
rnd = random.Random(83)

MATS = {  # color, metal, rugosidad, emision, alfa
    "verde": ((0.028, 0.040, 0.026), 0.45, 0.48), "verde_oscuro": ((0.014, 0.022, 0.014), 0.45, 0.55),
    "acero": ((0.04, 0.042, 0.046), 0.8, 0.42), "desgaste": ((0.30, 0.31, 0.30), 0.85, 0.35),
    "hueco": ((0.002, 0.002, 0.002), 0.0, 1.0), "madera": ((0.11, 0.045, 0.015), 0.0, 0.55),
    "cuero": ((0.14, 0.055, 0.02), 0.0, 0.7), "rojo": ((0.45, 0.025, 0.015), 0.1, 0.45),
    "blanco": ((0.6, 0.62, 0.6), 0.1, 0.45), "azul": ((0.012, 0.06, 0.13), 0.35, 0.4),
    "amarillo": ((0.8, 0.55, 0.03), 0.0, 0.5),
    "fuego": ((1, 0.5, 0.08), 0.0, 0.5, (1, 0.55, 0.1, 6.0)), "fuego_claro": ((1, 0.9, 0.5), 0.0, 0.5, (1, 0.9, 0.5, 8.0)),
    "humo": ((0.55, 0.55, 0.56), 0.0, 1.0, None, 0.45), "humo_oscuro": ((0.28, 0.28, 0.29), 0.0, 1.0, None, 0.5),
}
_mats = {}


def mat(name):
    if name not in _mats:
        s = MATS[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = (*s[0], 1)
        b.inputs["Metallic"].default_value = s[1]
        b.inputs["Roughness"].default_value = s[2]
        if len(s) > 3 and s[3]:
            b.inputs["Emission Color"].default_value = (*s[3][:3], 1)
            b.inputs["Emission Strength"].default_value = s[3][3]
        if len(s) > 4:
            b.inputs["Alpha"].default_value = s[4]
            m.surface_render_method = "BLENDED"
        m.diffuse_color = (*s[0], s[4] if len(s) > 4 else 1)
        _mats[name] = m
    return _mats[name]


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.04
    o.location = loc
    o.parent = parent
    scene.collection.objects.link(o)
    return o


class Part:
    def __init__(self, name, pivot=(0, 0, 0)):
        self.name, self.pivot, self.bm, self.mats = name, Vector(pivot), bmesh.new(), []

    def idx(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def tag(self, verts, m):
        i = self.idx(m)
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = i

    def box(self, m, x0, x1, y0, y1, z0, z1, bev=0.0015, ry=0.0, rx=0.0):
        v = bmesh.ops.create_cube(self.bm, size=1.0)["verts"]
        bmesh.ops.scale(self.bm, vec=(abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), verts=v)
        rot = Matrix.Rotation(math.radians(ry), 4, "Y") @ Matrix.Rotation(math.radians(rx), 4, "X")
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ rot, verts=v)
        self.tag(v, m)
        if bev:
            bmesh.ops.bevel(self.bm, geom=list({e for vv in v for e in vv.link_edges}),
                            offset=min(bev, abs(x1 - x0) / 3, abs(y1 - y0) / 3, abs(z1 - z0) / 3), segments=1, affect="EDGES")
        return self

    def cyl(self, m, axis, c0, c1, r, at=(0, 0), seg=18):
        mid, depth = (c0 + c1) / 2, abs(c1 - c0)
        if axis == "X":
            mx = Matrix.Translation((mid, at[0], at[1])) @ Matrix.Rotation(math.pi / 2, 4, "Y")
        elif axis == "Y":
            mx = Matrix.Translation((at[0], mid, at[1])) @ Matrix.Rotation(-math.pi / 2, 4, "X")
        else:
            mx = Matrix.Translation((at[0], at[1], mid))
        self.tag(bmesh.ops.create_cone(self.bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=depth, matrix=mx)["verts"], m)
        return self

    def lathe(self, m, profile, z=0.0, seg=32):
        """Superficie de revolucion sobre el eje X. profile: [(x, radio), ...]"""
        rings = [[self.bm.verts.new((x, r * math.cos(a), z + r * math.sin(a))) for a in (math.tau * k / seg for k in range(seg))] for x, r in profile]
        i = self.idx(m)
        for a, b in zip(rings, rings[1:]):
            for k in range(seg):
                f = self.bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
                f.material_index = i
        return self

    def build(self, parent=None, smooth=True):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        for v in self.bm.verts:
            v.co -= self.pivot
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(mat(m))
        if smooth:
            me.shade_smooth()
            me.set_sharp_from_angle(angle=math.radians(38))
        o = bpy.data.objects.new(self.name, me)
        o.location = self.pivot
        o.parent = parent
        scene.collection.objects.link(o)
        return o


# =================================================================== COHETE (centrado, punta hacia +X)
def text_on_tube(name, body, size, x, radius, angle):
    """Letrero amarillo pegado al cuerpo redondo."""
    cu = bpy.data.curves.new(name, "FONT")
    cu.body, cu.size, cu.align_x, cu.align_y, cu.resolution_u = body, size, "CENTER", "CENTER", 2
    tmp = bpy.data.objects.new(name, cu)
    scene.collection.objects.link(tmp)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for v in bm.verts:
        px, py = v.co.x, v.co.y
        a = angle + py / radius
        v.co = (x + px, -radius * math.cos(a), radius * math.sin(a))
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat("amarillo"))
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


R = 0.0435


def rocket(name, parent=None):
    p = Part(name)
    # ojiva
    p.lathe("verde_oscuro", [(0.310, 0.0), (0.306, 0.008), (0.285, 0.017), (0.235, 0.030), (0.175, 0.041), (0.140, R)])
    p.lathe("rojo", [(0.140, R), (0.122, R)])
    p.lathe("verde", [(0.122, R), (0.008, R), (-0.004, 0.036)])
    p.lathe("blanco", [(-0.004, 0.036), (-0.014, 0.038), (-0.028, 0.038)])
    p.lathe("azul", [(-0.028, 0.038), (-0.036, 0.030), (-0.095, 0.030)])
    p.lathe("rojo", [(-0.095, 0.030), (-0.108, 0.030)])
    p.lathe("verde", [(-0.108, 0.030), (-0.225, 0.028), (-0.310, 0.022), (-0.310, 0.016), (-0.295, 0.0)])
    # cola de anillo con seis aletas
    p.lathe("acero", [(-0.305, 0.042), (-0.250, 0.042), (-0.250, 0.039), (-0.305, 0.039), (-0.305, 0.042)])
    for k in range(6):
        a = math.tau * k / 6
        d = Vector((0, math.cos(a), math.sin(a)))
        c = d * 0.031 + Vector((-0.277, 0, 0))
        v = bmesh.ops.create_cube(p.bm, size=1.0)["verts"]
        bmesh.ops.transform(p.bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(a, 4, "X") @ Matrix.Diagonal((0.055, 0.019, 0.0025, 1)), verts=v)
        p.tag(v, "acero")
    o = p.build(parent)
    for i, (body, size, x, rad, ang) in enumerate([("COHETE OW-B1\n83 mm  HEAT\nLOTE 7815", 0.0135, 0.064, R + 0.0005, 0.15),
                                                  ("OFICINA 4-B", 0.0095, -0.165, 0.030, 0.2)]):
        for side in (0, math.pi):
            t = text_on_tube(f"{name}_texto{i}{int(side > 0)}", body, size, x, rad, ang)
            if side:
                t.data.transform(Matrix.Rotation(math.pi, 4, "X"))
                t.data.transform(Matrix.Rotation(-2 * ang, 4, "X"))
            bpy.ops.object.select_all(action="DESELECT")
            t.select_set(True)
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.join()
    return o


# =================================================================== LA BAZOOKA
Z0 = 0.105
root = empty("OWB1")
body = empty("Body", parent=root)
parts = {}

p = Part("Tube")
# pared de fuera y de dentro (tubo hueco) con campana adelante y refuerzo atras
p.lathe("verde", [(-0.735, 0.064), (-0.715, 0.064), (-0.705, 0.055), (0.700, 0.055), (0.735, 0.058), (0.790, 0.073), (0.815, 0.080), (0.822, 0.077)], z=Z0)
p.lathe("hueco", [(0.822, 0.077), (0.815, 0.072), (0.735, 0.0485), (-0.735, 0.0485)], z=Z0)
p.lathe("acero", [(-0.735, 0.0485), (-0.740, 0.056), (-0.735, 0.064)], z=Z0)
for x0, x1 in ((-0.70, -0.655), (-0.43, -0.405), (0.075, 0.10), (0.44, 0.465), (0.69, 0.71)):
    p.lathe("acero", [(x0, 0.0552), (x0 + 0.003, 0.059), (x1 - 0.003, 0.059), (x1, 0.0552)], z=Z0)
# pintura raspada
for i in range(150):
    x = rnd.choice((rnd.uniform(-0.70, 0.70), rnd.uniform(0.45, 0.70), rnd.uniform(-0.70, -0.5)))
    a = rnd.uniform(-0.3, 3.5)
    s = rnd.uniform(0.0015, 0.005)
    c = Vector((x, 0.0553 * math.cos(a), Z0 + 0.0553 * math.sin(a)))
    n = Vector((0, math.cos(a), math.sin(a)))
    t = Vector((0, -math.sin(a), math.cos(a)))
    pts = [c + Vector((s * 1.7 * rnd.uniform(0.4, 1), 0, 0)), c + t * s * rnd.uniform(0.4, 1), c - Vector((s * rnd.uniform(0.4, 1.6), 0, 0)), c - t * s * rnd.uniform(0.3, 0.9)]
    f = p.bm.faces.new([p.bm.verts.new(q + n * 0.0001) for q in pts])
    f.material_index = p.idx("desgaste")
# soportes de correa
for x in (-0.56, 0.52):
    p.box("acero", x - 0.015, x + 0.015, -0.010, 0.010, Z0 - 0.072, Z0 - 0.052)
parts["Tube"] = p.build(body)

p = Part("Grip")
p.box("acero", -0.07, 0.10, -0.020, 0.020, 0.028, 0.055, bev=0.004)
p.box("madera", -0.050, -0.004, -0.017, 0.017, -0.090, 0.032, bev=0.008, ry=16)
p.box("acero", 0.005, 0.080, -0.005, 0.005, -0.032, -0.024)
p.box("acero", 0.072, 0.080, -0.005, 0.005, -0.032, 0.032)
parts["Grip"] = p.build(body)

p = Part("Trigger", pivot=(0.030, 0, 0.026))
p.box("desgaste", 0.026, 0.036, -0.004, 0.004, -0.018, 0.030, ry=-10)
parts["Trigger"] = p.build(body)

p = Part("ForeGrip")
p.box("acero", 0.245, 0.315, -0.018, 0.018, 0.028, 0.056, bev=0.004)
p.box("madera", 0.262, 0.302, -0.018, 0.018, -0.075, 0.032, bev=0.010, ry=-6)
parts["ForeGrip"] = p.build(body)

p = Part("ShoulderRest")
p.box("acero", -0.34, -0.22, -0.016, 0.016, 0.028, 0.055, bev=0.003)
p.box("acero", -0.29, -0.27, -0.012, 0.012, -0.055, 0.030, ry=14)
p.box("madera", -0.335, -0.215, -0.028, 0.028, -0.085, -0.052, bev=0.010)
p.box("madera", -0.20, -0.10, -0.060, -0.040, Z0 - 0.025, Z0 + 0.025, bev=0.008)        # carrillera
parts["ShoulderRest"] = p.build(body)

# mira de cuadro del lado izquierdo (+Y aqui), abatible
p = Part("SightBase")
p.box("acero", 0.12, 0.20, 0.050, 0.070, Z0 - 0.012, Z0 + 0.018)
parts["SightBase"] = p.build(body)
p = Part("Sight", pivot=(0.16, 0.075, Z0 + 0.010))
p.cyl("acero", "Y", 0.068, 0.084, 0.008, at=(0.16, Z0 + 0.010))
for y in (0.070, 0.112):
    p.box("acero", 0.155, 0.165, y, y + 0.005, Z0 + 0.010, Z0 + 0.135)
for k, z in enumerate((0.040, 0.075, 0.105, 0.130)):
    p.box("acero", 0.157, 0.163, 0.072, 0.115, Z0 + z, Z0 + z + 0.0035, bev=0.0005)
    p.box("rojo", 0.156, 0.164, 0.091, 0.096, Z0 + z - 0.002, Z0 + z + 0.005, bev=0)
parts["Sight"] = p.build(body)

# mecanismo de atras: caja arriba y pestillo que se abre para meter el cohete
p = Part("Breech")
p.box("acero", -0.655, -0.565, -0.030, 0.030, Z0 + 0.052, Z0 + 0.082, bev=0.005)
p.box("acero", -0.60, -0.50, 0.050, 0.075, Z0 - 0.025, Z0 + 0.020, bev=0.004)
p.cyl("desgaste", "Y", -0.035, 0.035, 0.007, at=(-0.63, Z0 + 0.083))
parts["Breech"] = p.build(body)
p = Part("Latch", pivot=(-0.63, 0, Z0 + 0.086))
p.box("desgaste", -0.748, -0.625, -0.010, 0.010, Z0 + 0.082, Z0 + 0.094, bev=0.002)
p.box("desgaste", -0.750, -0.738, -0.012, 0.012, Z0 + 0.052, Z0 + 0.090, bev=0.002)
parts["Latch"] = p.build(body)

# correa de cuero
p = Part("Strap")
N = 28
pts = []
for i in range(N + 1):
    t = i / N
    x = -0.56 + 1.08 * t
    sag = math.sin(math.pi * t)
    pts.append(Vector((x, 0.006 + 0.012 * sag, Z0 - 0.070 - 0.125 * sag)))
prev = None
for q in pts:
    ring = [p.bm.verts.new(q + Vector((0, dy, dz))) for dy, dz in ((-0.019, -0.003), (0.019, -0.003), (0.019, 0.003), (-0.019, 0.003))]
    if prev:
        for k in range(4):
            f = p.bm.faces.new((prev[k], prev[(k + 1) % 4], ring[(k + 1) % 4], ring[k]))
            f.material_index = p.idx("cuero")
    prev = ring
parts["Strap"] = p.build(body)

LOADED = Vector((-0.40, 0, Z0))
rk = rocket("Rocket", body)

muzzle = empty("Muzzle", (0.822, 0, Z0), body)
back = empty("Backblast", (-0.742, 0, Z0), body)
aim = empty("AimPoint", (-0.25, 0.094, Z0 + 0.078), body)

# girar todo: la boca queda hacia +Y
rk.location = LOADED
for o in [*parts.values(), rk]:
    o.data.transform(ROT)
for o in [*parts.values(), rk, muzzle, back, aim]:
    o.location = ROT @ o.location
bpy.context.view_layer.update()

# =================================================================== ANIMACIONES (30 cuadros por segundo)
anim = {"Body": body, "Rocket": rk, "Trigger": parts["Trigger"], "Latch": parts["Latch"], "Sight": parts["Sight"]}
rest = {n: o.location.copy() for n, o in anim.items()}
# cada clave: cuadro -> (desplazamiento, giro en grados, escala)
Z = ((0, 0, 0), (0, 0, 0), 1)


def K(move=(0, 0, 0), turn=(0, 0, 0), s=1):
    return (move, turn, s)


def rk_at(x, y, z):
    return tuple(Vector((x, y, z)) - rest["Rocket"])


FIRE = {
    "Body": {0: Z, 2: K((0, -0.060, 0.006), (4.5, 0, 0)), 5: K((0, -0.048, 0.004), (3.0, 0, 0)), 14: Z, 18: Z},
    "Trigger": {0: Z, 1: K(turn=(-16, 0, 0)), 7: K(turn=(-16, 0, 0)), 12: Z, 18: Z},
    "Rocket": {0: Z, 1: K((0, 0.55, 0)), 2: K((0, 1.15, 0)), 3: K(s=0.001), 18: K(s=0.001)},
    "Latch": {0: Z, 18: Z}, "Sight": {0: Z, 18: Z},
}
TILT = K((0.02, 0.02, 0.015), (7, -14, 16))
A = K(rk_at(0.20, -1.02, -0.26), (28, 0, -8))
B = K(rk_at(0.015, -1.13, rest["Rocket"].z + 0.012), (2, 0, -1))
C = K(rk_at(0, -1.06, rest["Rocket"].z), (0, 0, 0))
D = K(rk_at(0, -0.70, rest["Rocket"].z))
RELOAD = {
    "Body": {0: Z, 14: TILT, 44: TILT, 48: K((0.02, 0.01, 0.012), (8, -14, 16)), 66: TILT, 72: K((0.02, 0.045, 0.012), (6, -14, 16)),
             78: TILT, 86: K((0.02, 0.02, 0.008), (7, -12, 16)), 105: Z},
    "Latch": {0: Z, 10: Z, 17: K(turn=(-62, 0, 0)), 76: K(turn=(-62, 0, 0)), 84: K(turn=(5, 0, 0)), 87: Z, 105: Z},
    "Rocket": {0: K(s=0.001), 17: (A[0], A[1], 0.001), 18: A, 36: B, 44: C, 58: D, 70: Z, 105: Z},
    "Trigger": {0: Z, 105: Z}, "Sight": {0: Z, 105: Z},
}
EQUIP = {
    "Body": {0: K((0.10, -0.10, -0.42), (-42, 20, 22)), 18: K((0, 0.01, 0.02), (4, -2, -2)), 25: Z, 45: Z},
    "Sight": {0: K(turn=(0, 88, 0)), 24: K(turn=(0, 88, 0)), 32: K(turn=(0, -7, 0)), 36: Z, 45: Z},
    "Rocket": {0: Z, 45: Z}, "Latch": {0: Z, 45: Z}, "Trigger": {0: Z, 45: Z},
}
CLIPS = {"Fire": FIRE, "Reload": RELOAD, "Equip": EQUIP}

actions = {}
for o in anim.values():
    o.rotation_mode = "XYZ"
for clip, tracks in CLIPS.items():
    for name, keys in tracks.items():
        o = anim[name]
        ad = o.animation_data_create()
        act = bpy.data.actions.new(f"{clip}_{name}")
        ad.action = act
        for frame, (move, turn, s) in sorted(keys.items()):
            o.location = rest[name] + Vector(move)
            o.rotation_euler = [math.radians(v) for v in turn]
            o.scale = (s, s, s)
            for path in ("location", "rotation_euler", "scale"):
                o.keyframe_insert(path, frame=frame)
        actions[(clip, name)] = (act, ad.action_slot)
        tr = ad.nla_tracks.new()
        tr.name = clip
        st = tr.strips.new(clip, 0, act)
        st.action_slot = ad.action_slot
        st.extrapolation = "NOTHING"
        ad.action = None


def to_rest():
    for n, o in anim.items():
        o.location, o.rotation_euler, o.scale = rest[n], (0, 0, 0), (1, 1, 1)


# =================================================================== COHETE SUELTO CON SU LLAMA
fly = empty("Cohete")
rf = rocket("CuerpoCohete", fly)
rf.data.transform(ROT)
p = Part("Llama", pivot=(-0.310, 0, 0))
p.lathe("fuego", [(-0.310, 0.020), (-0.37, 0.034), (-0.46, 0.018), (-0.56, 0.0)], seg=12)
p.lathe("fuego_claro", [(-0.311, 0.012), (-0.36, 0.016), (-0.43, 0.0)], seg=10)
flame = p.build(fly)
flame.data.transform(ROT)
flame.location = ROT @ flame.location
ad = flame.animation_data_create()
act = bpy.data.actions.new("Vuelo_Llama")
ad.action = act
for f in range(0, 13, 2):
    s = 1.0 if f in (0, 12) else rnd.uniform(0.75, 1.3)
    flame.scale = (1, s, 1)
    flame.keyframe_insert("scale", frame=f)
tr = ad.nla_tracks.new()
tr.name = "Vuelo"
st = tr.strips.new("Vuelo", 0, act)
st.action_slot = ad.action_slot
ad.action = None
flame.scale = (1, 1, 1)


# =================================================================== FOGONAZO DE ENFRENTE Y REBUFO DE ATRAS
def effect(root_name, direction, flash_size, n, reach, spread, size):
    """Nodos en el origen que salen hacia direction (+1 boca, -1 atras) por el eje +Y."""
    fx = empty(root_name)
    objs, keys = [], {}

    def ico(name, m, radius):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radius)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat(m))
        me.shade_smooth()
        o = bpy.data.objects.new(name, me)
        o.parent = fx
        scene.collection.objects.link(o)
        objs.append(o)
        return o

    f = ico(f"{root_name}_fuego", "fuego", 1.0)
    keys[f.name] = {0: ((0, 0, 0), 0.01), 1: ((0, direction * flash_size, 0), flash_size), 4: ((0, direction * flash_size * 1.6, 0), flash_size * 0.8), 7: ((0, direction * flash_size * 2, 0), 0.001)}
    f2 = ico(f"{root_name}_nucleo", "fuego_claro", 1.0)
    keys[f2.name] = {0: ((0, 0, 0), 0.01), 1: ((0, direction * flash_size * 0.5, 0), flash_size * 0.6), 5: ((0, direction * flash_size, 0), 0.001)}
    for i in range(n):
        o = ico(f"{root_name}_humo{i + 1:02d}", "humo_oscuro" if i < n // 3 else "humo", 1.0)
        start, life = i // 3, 40 + rnd.randint(0, 20)
        fwd = direction * reach * rnd.uniform(0.25, 1.0)
        side, up, s = rnd.uniform(-spread, spread), rnd.uniform(-spread * 0.5, spread), size * rnd.uniform(0.6, 1.3)
        keys[o.name] = {start: ((0, 0, 0), 0.001), start + 4: ((side * 0.3, fwd * 0.45, up * 0.2), s * 0.8),
                        start + life // 2: ((side * 0.8, fwd * 0.85, up * 0.7), s * 1.6), start + life: ((side, fwd, up * 1.4), 0.001)}
    for o in objs:
        k = keys[o.name]
        k.setdefault(0, ((0, 0, 0), 0.001))
        k.setdefault(75, (k[max(k)][0], 0.001))
        ad = o.animation_data_create()
        act = bpy.data.actions.new(f"Disparo_{o.name}")
        ad.action = act
        for fr in sorted(k):
            o.location, o.scale = k[fr][0], (k[fr][1],) * 3
            o.keyframe_insert("location", frame=fr)
            o.keyframe_insert("scale", frame=fr)
        tr = ad.nla_tracks.new()
        tr.name = "Disparo"
        st = tr.strips.new("Disparo", 0, act)
        st.action_slot = ad.action_slot
        st.extrapolation = "NOTHING"
        ad.action = None
        o.location, o.scale = (0, 0, 0), (0.001,) * 3
    return fx, objs


front, front_o = effect("FogonazoBoca", 1, 0.11, 10, 0.8, 0.16, 0.07)
rear, rear_o = effect("Rebufo", -1, 0.20, 22, 2.0, 0.42, 0.13)


# =================================================================== EXPORTAR
def export(path, top, fix=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in [top, *top.children_recursive]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_animations=True, export_animation_mode="NLA_TRACKS", export_extras=False,
                              export_optimize_animation_size=True, export_optimize_animation_keep_anim_object=True)
    data = open(path, "rb").read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        if fix and node.get("name") in fix:
            loc, sc = fix[node["name"]]
            node["translation"] = [loc.x, loc.z, -loc.y]
            node["scale"] = [sc, sc, sc]
            node.pop("rotation", None)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail = data[20 + n:]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail)) + struct.pack("<I4s", len(js), b"JSON") + js + tail)
    tris = sum(doc["accessors"][pr["indices"]]["count"] // 3 for m in doc.get("meshes", []) for pr in m["primitives"])
    return {"kb": os.path.getsize(path) // 1024, "clips": [a["name"] for a in doc.get("animations", [])], "tris": tris}


scene.frame_set(-10)
to_rest()
report = {
    "OWB1": export(f"{OUT}/OWB1.glb", root, {n: (rest[n], 1.0) for n in anim}),
    "cohete": export(f"{OUT}/cohete.glb", fly, {"Llama": (flame.location.copy(), 1.0)}),
    "fogonazo_boca": export(f"{OUT}/fogonazo_boca.glb", front, {o.name: (Vector(), 0.001) for o in front_o}),
    "rebufo": export(f"{OUT}/rebufo.glb", rear, {o.name: (Vector(), 0.001) for o in rear_o}),
}

# =================================================================== ESCENA PARA VERLA EN BLENDER
for o in anim.values():
    for tr in list(o.animation_data.nla_tracks):
        o.animation_data.nla_tracks.remove(tr)
for clip, start in (("Equip", 0), ("Fire", 75), ("Reload", 115), ("Fire", 250)):
    for n, o in anim.items():
        act, slot = actions[(clip, n)]
        tr = o.animation_data.nla_tracks.new()
        tr.name = f"{clip}@{start}"
        st = tr.strips.new(tr.name, start, act)
        st.action_slot = act.slots[0]
        st.extrapolation = "HOLD_FORWARD"
for fx, objs, socket in ((front, front_o, muzzle), (rear, rear_o, back)):
    fx.parent = socket
    for o in objs:
        t = o.animation_data.nla_tracks[0]
        act = t.strips[0].action
        o.animation_data.nla_tracks.remove(t)
        for start in (75, 250):
            tr = o.animation_data.nla_tracks.new()
            tr.name = f"Disparo@{start}"
            st = tr.strips.new(tr.name, start, act)
            st.action_slot = act.slots[0]
            st.extrapolation = "NOTHING"
fly.location = (0.55, -0.2, -0.02)
scene.frame_start, scene.frame_end = 0, 330
sun = bpy.data.objects.new("Sol", bpy.data.lights.new("Sol", "SUN"))
sun.data.energy = 3
sun.rotation_euler = (math.radians(50), math.radians(15), math.radians(125))
scene.collection.objects.link(sun)
scene.frame_set(60)
bpy.ops.object.select_all(action="DESELECT")
if os.environ.get("OW_SALIDA"):   # el .blend guarda rutas personales: no se crea dentro del repositorio
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/Bazooka.blend")
print("RESULTADO", json.dumps(report))
