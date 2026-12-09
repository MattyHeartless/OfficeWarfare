"""UVs, horneado PBR, animaciones y GLB del OW-M4.

Ejecutar despues de m4_build.py en la misma sesion de Blender.
Clips: Fire, FireLast, Reload, ReloadEmpty, Charge.
"""
import json
import math
import os
import struct

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
TEX, EXP = f"{ROOT}/textures/m4", f"{ROOT}/export"
for d in (TEX, EXP):
    os.makedirs(d, exist_ok=True)

S, OX, OY = 0.426e-3, 720.0, 770.0
W, H = 2176, 1431
SIZE = 2048
FPS = 60
NAMES = ["Receiver", "Stock", "PistolGrip", "Handguard", "Barrel", "Optic",
         "Foregrip", "Magazine", "Trigger", "BoltCarrier", "DustCover",
         "ChargingHandle", "MagRelease", "BoltCatch", "Selector"]
scene = bpy.context.scene
parts = [bpy.data.objects[n] for n in NAMES]


def P(px, py, y=0.0):
    return Vector(((px - OX) * S, y, (OY - py) * S))


# ------------------------------------------------------- textos como mascara
def text_mask(items):
    """items: (texto, x, y, alto px, giro grados)."""
    sc = bpy.data.scenes.new("OW_text")
    cd = bpy.data.cameras.new("tc")
    cd.type, cd.ortho_scale, cd.clip_end = "ORTHO", W, 5000
    cam = bpy.data.objects.new("tc", cd)
    cam.location = (W / 2, -H / 2, 1000)
    sc.collection.objects.link(cam)
    sc.camera = cam
    made = [cam]
    for body, x, y, size, turn in items:
        cu = bpy.data.curves.new(body, "FONT")
        cu.body, cu.size, cu.offset = body, size * 1.3, size * 0.02
        cu.align_x = cu.align_y = "CENTER"
        o = bpy.data.objects.new(body, cu)
        o.location = (x, -y, 0)
        o.rotation_euler.z = math.radians(turn)
        sc.collection.objects.link(o)
        made.append(o)
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "FLAT"
    sc.display.shading.color_type = "SINGLE"
    sc.display.shading.single_color = (1, 1, 1)
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = f"{TEX}/_text.png"
    bpy.ops.render.render(write_still=True, scene=sc.name)
    img = bpy.data.images.load(sc.render.filepath, check_existing=False)
    px = np.empty(W * H * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    os.remove(sc.render.filepath)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(sc)
    return px.reshape(H, W, 4)[::-1, :, 3].copy()


white = text_mask([(f"R{14 + 2 * i}", 1160 + i * 51.8, 620, 12, -90)
                   for i in range(8)])
engraved = text_mask([
    ("SEMI", 723, 677, 11, 0), ("BURST", 688, 706, 11, 0),
    ("SAFE", 757, 706, 11, 0), ("O", 723, 664, 13, 0),
    ("O", 793, 710, 13, 0), ("O", 815, 690, 11, 0),
    ("OFFICE WARFARE", 972, 722, 13, 0), ("OW-M4  CAL 5.56", 972, 742, 12, 0),
    ("OW-000417", 972, 762, 11, 0), ("OW SIGHT", 925, 385, 18, 0),
])


def inside(pts):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    m = np.zeros((H, W), bool)
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        if ay == by:
            continue
        m ^= ((ay > yy) != (by > yy)) & \
            (xx < (bx - ax) * (yy - ay) / (by - ay) + ax)
    return m.astype(np.float32)


checker = inside([(646, 797), (698, 820), (646, 948), (574, 918)])

detail = bpy.data.images.new("M4_detail", W, H, alpha=True)
detail.colorspace_settings.name = "Non-Color"
buf = np.ones((H, W, 4), np.float32)
buf[..., 0], buf[..., 1], buf[..., 2] = checker[::-1], engraved[::-1], \
    white[::-1]
detail.pixels.foreach_set(buf.ravel())
detail.pack()


# ------------------------------------------------------------------------ UVs
for o in parts:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
    while o.data.uv_layers:
        o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name="UVMap")
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002,
                         area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=0.002, rotate=True)
bpy.ops.object.mode_set(mode="OBJECT")


# --------------------------------------------------------- nodos para hornear
def setup(mat):
    nt = mat.node_tree
    color = tuple(mat.diffuse_color)
    metal, rough = mat["metal"], mat["rough"]
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new

    def math_(op, a, b=None):
        n = N("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L(v, n.inputs[i])
        return n.outputs[0]

    geo = N("ShaderNodeNewGeometry")
    sep = N("ShaderNodeSeparateXYZ")
    L(geo.outputs["Position"], sep.inputs[0])
    nsep = N("ShaderNodeSeparateXYZ")
    L(geo.outputs["True Normal"], nsep.inputs[0])
    u = math_("DIVIDE", math_("ADD", math_("DIVIDE", sep.outputs["X"], S), OX), W)
    v = math_("SUBTRACT", 1.0, math_(
        "DIVIDE", math_("SUBTRACT", OY, math_("DIVIDE", sep.outputs["Z"], S)), H))
    comb = N("ShaderNodeCombineXYZ")
    L(u, comb.inputs["X"])
    L(v, comb.inputs["Y"])
    tex = N("ShaderNodeTexImage")
    tex.image, tex.extension = detail, "CLIP"
    L(comb.outputs[0], tex.inputs["Vector"])
    ch = N("ShaderNodeSeparateColor")
    L(tex.outputs["Color"], ch.inputs[0])

    poly = 1.0 if mat.name == "M_Polymer" else 0.0
    side = math_("GREATER_THAN", math_("ABSOLUTE", nsep.outputs["Y"]), 0.5)
    right = math_("LESS_THAN", nsep.outputs["Y"], -0.8)
    grip = math_("MULTIPLY", math_("MULTIPLY", ch.outputs[0], side), poly)
    ink = math_("MULTIPLY", ch.outputs[1], right)
    paint = math_("MULTIPLY", ch.outputs[2], right)

    def noise(scale):
        n = N("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 3.0
        L(geo.outputs["Position"], n.inputs["Vector"])
        return n.outputs[0]

    # picado en rombos de la empunadura (paso 2.2 mm)
    k = math.pi / 0.0022

    def wave(op):
        return math_("ABSOLUTE", math_("SINE", math_(
            "MULTIPLY", math_(op, sep.outputs["X"], sep.outputs["Z"]), k)))

    diamonds = math_("MULTIPLY", wave("ADD"), wave("SUBTRACT"))
    grain = noise(900.0 if poly else 1800.0)
    height = math_("MULTIPLY", grain, 0.25 if poly else 0.08)
    height = math_("ADD", height, math_("MULTIPLY", diamonds, math_(
        "MULTIPLY", grip, 1.4)))
    height = math_("SUBTRACT", height, math_("MULTIPLY", ink, 0.5))
    bump = N("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.0006
    L(height, bump.inputs["Height"])

    var = noise(28.0)
    gain = math_("ADD", 0.76, math_("MULTIPLY", var, 0.48))
    base = N("ShaderNodeVectorMath")
    base.operation = "SCALE"
    base.inputs[0].default_value = color[:3]
    L(gain, base.inputs["Scale"])
    bev = N("ShaderNodeBevel")
    bev.inputs["Radius"].default_value = 0.0012
    bev.samples = 8
    dot = N("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    L(bev.outputs[0], dot.inputs[0])
    L(geo.outputs["Normal"], dot.inputs[1])
    edge = math_("MINIMUM", 1.0, math_(
        "MULTIPLY", math_("SUBTRACT", 1.0, dot.outputs["Value"]), 6.0))
    edge = math_("MULTIPLY", edge, 0.2 if poly else 0.55)

    def mix(fac, a, b):
        n = N("ShaderNodeMix")
        n.data_type = "RGBA"
        L(fac, n.inputs["Factor"])
        L(a, n.inputs["A"])
        n.inputs["B"].default_value = (*b, 1)
        return n.outputs["Result"]

    col = mix(edge, base.outputs[0],
              (0.06, 0.06, 0.065) if poly else (0.21, 0.21, 0.22))
    col = mix(math_("MULTIPLY", ink, 0.85), col, (0.16, 0.16, 0.165))
    col = mix(paint, col, (0.55, 0.55, 0.53))

    metal_v = N("ShaderNodeValue")
    metal_v.outputs[0].default_value = metal
    bsdf = N("ShaderNodeBsdfPrincipled")
    L(col, bsdf.inputs["Base Color"])
    L(metal_v.outputs[0], bsdf.inputs["Metallic"])
    L(math_("ADD", rough - 0.09, math_("MULTIPLY", var, 0.18)),
      bsdf.inputs["Roughness"])
    L(bump.outputs[0], bsdf.inputs["Normal"])
    emit, out = N("ShaderNodeEmission"), N("ShaderNodeOutputMaterial")
    target = N("ShaderNodeTexImage")
    return dict(nt=nt, bsdf=bsdf, emit=emit, out=out, target=target,
                color=col, metal=metal_v.outputs[0])


graphs = [setup(m) for m in {s.material for o in parts
                             for s in o.material_slots}]


def new_map(name, data):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=True)
    if data:
        img.colorspace_settings.name = "Non-Color"
    return img


def save(img, name):
    img.filepath_raw = f"{TEX}/{name}.png"
    img.file_format = "PNG"
    img.save()
    return img


def bake(name, kind, source=None, data=True, samples=8):
    img = new_map(name, data)
    for g in graphs:
        nt = g["nt"]
        if source:
            nt.links.new(g[source], g["emit"].inputs["Color"])
            nt.links.new(g["emit"].outputs[0], g["out"].inputs["Surface"])
        else:
            nt.links.new(g["bsdf"].outputs[0], g["out"].inputs["Surface"])
        g["target"].image = img
        nt.nodes.active = g["target"]
    scene.cycles.samples = samples
    bpy.ops.object.bake(type=kind, margin=6, use_clear=True)
    return save(img, name)


def pixels(img):
    a = np.empty(SIZE * SIZE * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)


scene.render.engine = "CYCLES"
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
albedo = bake("OWM4_Albedo", "EMIT", "color", data=False)
metal = bake("OWM4_Metallic", "EMIT", "metal", samples=1)
rough = bake("OWM4_Roughness", "ROUGHNESS", samples=1)
normal = bake("OWM4_Normal", "NORMAL")
ao = bake("OWM4_AO", "AO", samples=32)
scene.render.engine = "BLENDER_EEVEE"

orm = new_map("OWM4_ORM", True)
buf = np.ones((SIZE, SIZE, 4), np.float32)
buf[..., 0] = pixels(ao)[..., 0]
buf[..., 1] = pixels(rough)[..., 0]
buf[..., 2] = pixels(metal)[..., 0]
orm.pixels.foreach_set(buf.ravel())
save(orm, "OWM4_ORM")


# ------------------------------------------------------------- material final
group = bpy.data.node_groups.get("glTF Material Output")
if not group:
    group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    group.interface.new_socket("Occlusion", in_out="INPUT",
                               socket_type="NodeSocketFloat")
final = bpy.data.materials.new("OWM4_Mat")
final.use_nodes = True
nt = final.node_tree
nt.nodes.clear()
N, L = nt.nodes.new, nt.links.new
bsdf, out = N("ShaderNodeBsdfPrincipled"), N("ShaderNodeOutputMaterial")
L(bsdf.outputs[0], out.inputs["Surface"])
t = N("ShaderNodeTexImage")
t.image = albedo
L(t.outputs["Color"], bsdf.inputs["Base Color"])
t = N("ShaderNodeTexImage")
t.image = orm
sep = N("ShaderNodeSeparateColor")
L(t.outputs["Color"], sep.inputs[0])
L(sep.outputs[1], bsdf.inputs["Roughness"])
L(sep.outputs[2], bsdf.inputs["Metallic"])
occ = N("ShaderNodeGroup")
occ.node_tree = group
L(sep.outputs[0], occ.inputs["Occlusion"])
t = N("ShaderNodeTexImage")
t.image = normal
nm = N("ShaderNodeNormalMap")
L(t.outputs["Color"], nm.inputs["Color"])
L(nm.outputs[0], bsdf.inputs["Normal"])
for o in parts:
    o.data.materials.clear()
    o.data.materials.append(final)
    for p in o.data.polygons:
        p.material_index = 0


# ---------------------------------------------------------------- jerarquia
col = bpy.data.collections["OW_M4"]


def empty(name, loc):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.015
    o.location = loc
    col.objects.link(o)
    return o


def attach(child, parent):
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.location = child.location - parent.location


root = empty("OWM4", (0, 0, 0))
muzzle = empty("Muzzle", P(2106, 616))
eject = empty("EjectPort", P(950, 606, -0.016))
aim = empty("AimPoint", P(700, 438))
lens, reticle = bpy.data.objects["OpticLens"], bpy.data.objects["Reticle"]
extras = [lens, reticle, aim]
kids = parts + [muzzle, eject] + extras

# boca hacia +Y en Blender = -Z en three.js
rot = Matrix.Rotation(math.pi / 2, 4, "Z")
for o in kids:
    if o.type == "MESH":
        o.data.transform(rot)
    o.location = rot @ o.location
for o in parts + [muzzle, eject]:
    o.parent = root
optic = bpy.data.objects["Optic"]
for o in extras:
    attach(o, optic)
bpy.context.view_layer.update()


# -------------------------------------------------------------- animaciones
BACK = Vector((0, -1, 0))
MAG_OUT = Vector((0, 0.12, -1)).normalized()
SLIDERS = {"BoltCarrier": BACK, "ChargingHandle": BACK, "Magazine": MAG_OUT,
           "MagRelease": Vector((-1, 0, 0))}
MOVING = ["BoltCarrier", "ChargingHandle", "Magazine", "MagRelease",
          "Trigger", "BoltCatch"]
anim = {n: bpy.data.objects[n] for n in MOVING}
rest = {n: o.location.copy() for n, o in anim.items()}
BK = 0.078     # recorrido del cerrojo
HELD = 0.070   # cerrojo retenido atras


def still(end):
    return {n: {0: 0, end: 0} for n in MOVING}


FIRE = still(6)
FIRE.update({"Trigger": {0: 0, 1: -14, 4: -14, 6: 0},
             "BoltCarrier": {0: 0, 1: 0.04, 2: BK, 3: BK, 5: 0, 6: 0}})
FIRE_LAST = still(8)
FIRE_LAST.update({"Trigger": {0: 0, 1: -14, 5: -14, 8: 0},
                  "BoltCarrier": {0: 0, 1: 0.04, 2: BK, 3: BK, 5: HELD,
                                  8: HELD},
                  "BoltCatch": {0: 0, 3: 0, 5: 7, 8: 7}})
MAG_KEYS = {0: 0, 10: 0, 18: 0.03, 34: 0.26, 64: 0.26, 86: 0.055, 94: 0.045,
            100: -0.002, 104: 0, 132: 0}
RELOAD = still(132)
RELOAD.update({"Magazine": MAG_KEYS,
               "MagRelease": {0: 0, 5: 0, 9: 0.0028, 20: 0.0028, 26: 0,
                              132: 0}})
RELOAD_EMPTY = still(150)
RELOAD_EMPTY.update({
    "Magazine": {**{k: v for k, v in MAG_KEYS.items() if k < 132}, 150: 0},
    "MagRelease": {0: 0, 5: 0, 9: 0.0028, 20: 0.0028, 26: 0, 150: 0},
    "BoltCarrier": {0: HELD, 124: HELD, 129: 0, 150: 0},
    "BoltCatch": {0: 7, 116: 7, 121: -5, 128: 0, 150: 0}})
CHARGE = still(54)
CHARGE.update({"ChargingHandle": {0: 0, 6: 0, 22: 0.08, 30: 0.08, 36: 0,
                                  54: 0},
               "BoltCarrier": {0: 0, 6: 0, 22: BK, 30: BK, 35: 0, 54: 0}})
CLIPS = {"Fire": FIRE, "FireLast": FIRE_LAST, "Reload": RELOAD,
         "ReloadEmpty": RELOAD_EMPTY, "Charge": CHARGE}

scene.render.fps = FPS
for o in anim.values():
    o.rotation_mode = "XYZ"
for clip, tracks in CLIPS.items():
    for name, keys in tracks.items():
        o = anim[name]
        ad = o.animation_data_create()
        act = bpy.data.actions.new(f"{clip}_{name}")
        ad.action = act
        for frame, value in sorted(keys.items()):
            if name in SLIDERS:
                o.location = rest[name] + SLIDERS[name] * value
                o.rotation_euler.x = 0
            else:
                o.location = rest[name]
                o.rotation_euler.x = math.radians(value)
            o.keyframe_insert("location", frame=frame)
            o.keyframe_insert("rotation_euler", frame=frame)
        slot = ad.action_slot
        track = ad.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 0, act)
        strip.action_slot = slot
        strip.extrapolation = "NOTHING"
        ad.action = None


def to_rest():
    for n, o in anim.items():
        o.location, o.rotation_euler = rest[n], (0, 0, 0)


# ------------------------------------------------------------------ exportar
scene.frame_set(-10)
to_rest()
bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT")
for o in kids + [root]:
    o.hide_set(False)
    o.select_set(True)
tri = [(o, o.modifiers.new("tri", "TRIANGULATE")) for o in kids
       if o.type == "MESH"]
path = f"{EXP}/OWM4.glb"
bpy.ops.export_scene.gltf(
    filepath=path, export_format="GLB", use_selection=True,
    export_apply=True, export_tangents=True, export_yup=True,
    export_animations=True, export_animation_mode="NLA_TRACKS",
    export_image_format="WEBP", export_image_quality=92, export_extras=False,
    export_optimize_animation_size=True,
    export_optimize_animation_keep_anim_object=True)
for o, m in tri:
    o.modifiers.remove(m)


def fix_rest_pose():
    """El exportador deja la pose del ultimo clip como pose por defecto."""
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        if node.get("name") in rest:
            v = rest[node["name"]]
            node["translation"] = [v.x, v.z, -v.y]
            node.pop("rotation", None)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail = data[20 + n:]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js + tail)
    return [a["name"] for a in doc["animations"]]


clips = fix_rest_pose()
for o in anim.values():
    for tr in o.animation_data.nla_tracks:
        tr.mute = True
scene.frame_set(0)
to_rest()
bpy.ops.object.select_all(action="DESELECT")
cut = bpy.data.collections.get("OW_Cutters")
if cut and not cut.objects:
    bpy.data.collections.remove(cut)
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWM4.blend")
result = {"clips": clips, "kb": os.path.getsize(path) // 1024,
          "tris": sum(len(p.vertices) - 2 for o in parts + [lens, reticle]
                      for p in o.data.polygons)}
