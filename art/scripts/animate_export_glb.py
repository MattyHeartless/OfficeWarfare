"""Animaciones de la OW-2000 y exportacion a GLB para three.js.

Ejecutar despues de texture_export.py (usa sus texturas y la jerarquia).
Clips: Fire, FireLast, Reload, ReloadEmpty.
"""
import json
import math
import os
import struct

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
TEX, EXP = f"{ROOT}/textures", f"{ROOT}/export"
FPS = 60

scene = bpy.context.scene
root = bpy.data.objects["OW2000"]
kids = list(root.children)

# boca hacia +Y en Blender = -Z en three.js (hacia donde mira la camara)
if not root.get("turned"):
    rot = Matrix.Rotation(math.pi / 2, 4, "Z")
    for o in kids:
        if o.type == "MESH":
            o.data.transform(rot)
        o.location = rot @ o.location
    root["turned"] = True
bpy.context.view_layer.update()

parts = {n: bpy.data.objects[n] for n in
         ("Slide", "Barrel", "Trigger", "Hammer", "Magazine", "SlideRelease")}
rest = {n: o.location.copy() for n, o in parts.items()}

BACK = Vector((0, -1, 0))
MAG_OUT = Vector((0, -125, -690)).normalized()   # eje de la empunadura


def pose(name, value):
    """value: metros para piezas que se deslizan, grados para las que giran."""
    loc, rx = rest[name].copy(), 0.0
    if name == "Slide":
        loc += BACK * value
    elif name == "Barrel":          # value 0..1: retrocede y cabecea
        loc += BACK * 0.0032 * value
        rx = 2.0 * value
    elif name == "Magazine":
        loc += MAG_OUT * value
    else:
        rx = value
    return loc, rx


SL = 0.034   # recorrido de la corredera
# cuadro: valor
FIRE = {
    "Trigger": {0: 0, 1: -17, 7: -17, 11: 0},
    "Hammer": {0: 0, 1: -34, 2: -34, 4: 14, 7: 14, 10: 0},
    "Slide": {0: 0, 1: 0, 2: 0.012, 4: SL, 5: SL, 8: 0.003, 9: 0, 11: 0},
    "Barrel": {0: 0, 2: 1, 5: 1, 8: 0.3, 9: 0},
    "SlideRelease": {0: 0, 11: 0},
    "Magazine": {0: 0, 11: 0},
}
FIRE_LAST = dict(FIRE)
FIRE_LAST.update({
    "Slide": {0: 0, 1: 0, 2: 0.012, 4: SL, 5: SL, 8: 0.030, 11: 0.030},
    "Barrel": {0: 0, 2: 1, 11: 1},
    "Hammer": {0: 0, 1: -34, 2: -34, 4: 14, 7: 14, 11: 0},
    "SlideRelease": {0: 0, 5: 0, 7: -6, 11: -6},
})
MAG = {0: 0, 8: 0, 13: 0.018, 26: 0.19, 46: 0.19, 62: 0.035, 68: 0.026,
       73: -0.0015, 76: 0, 100: 0}
RELOAD = {
    "Magazine": MAG,
    "Trigger": {0: 0, 100: 0},
    "Hammer": {0: 0, 100: 0},
    "Slide": {0: 0, 100: 0},
    "Barrel": {0: 0, 100: 0},
    "SlideRelease": {0: 0, 100: 0},
}
RELOAD_EMPTY = dict(RELOAD)
RELOAD_EMPTY.update({
    "Slide": {0: 0.030, 84: 0.030, 86: 0.033, 91: 0, 100: 0},
    "Barrel": {0: 1, 86: 1, 91: 0, 100: 0},
    "SlideRelease": {0: -6, 82: -6, 85: 0, 100: 0},
})
CLIPS = {"Fire": FIRE, "FireLast": FIRE_LAST, "Reload": RELOAD,
         "ReloadEmpty": RELOAD_EMPTY}

scene.render.fps = FPS
for o in parts.values():
    o.rotation_mode = "XYZ"
    o.animation_data_clear()
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)

for clip, tracks in CLIPS.items():
    for name, keys in tracks.items():
        o = parts[name]
        ad = o.animation_data_create()
        act = bpy.data.actions.new(f"{clip}_{name}")
        ad.action = act
        for frame, value in sorted(keys.items()):
            o.location, o.rotation_euler.x = pose(name, value)[0], \
                math.radians(pose(name, value)[1])
            o.keyframe_insert("location", frame=frame)
            o.keyframe_insert("rotation_euler", frame=frame)
        slot = ad.action_slot
        track = ad.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 0, act)
        strip.action_slot = slot
        # fuera del clip la pieza vuelve a su reposo (pose por defecto)
        strip.extrapolation = "NOTHING"
        ad.action = None
        track.mute = True
for n, o in parts.items():
    o.location, o.rotation_euler = rest[n], (0, 0, 0)


# ------------------------------------------- material glTF: textura ORM unica
def load(name):
    img = bpy.data.images.load(f"{TEX}/{name}.png", check_existing=True)
    img.reload()
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_get(a)
    return img, a.reshape(img.size[1], img.size[0], 4)


_, ao = load("OW2000_AO")
_, rough = load("OW2000_Roughness")
_, metal = load("OW2000_Metallic")
size = ao.shape[0]
buf = np.ones((size, size, 4), np.float32)
buf[..., 0], buf[..., 1], buf[..., 2] = ao[..., 0], rough[..., 0], metal[..., 0]
orm = bpy.data.images.get("OW2000_ORM") or \
    bpy.data.images.new("OW2000_ORM", size, size, alpha=True)
orm.colorspace_settings.name = "Non-Color"
orm.pixels.foreach_set(buf.ravel())
orm.filepath_raw = f"{TEX}/OW2000_ORM.png"
orm.file_format = "PNG"
orm.save()

group = bpy.data.node_groups.get("glTF Material Output")
if not group:
    group = bpy.data.node_groups.new("glTF Material Output",
                                     "ShaderNodeTree")
    group.interface.new_socket("Occlusion", in_out="INPUT",
                               socket_type="NodeSocketFloat")

nt = bpy.data.materials["OW2000_Mat"].node_tree
nt.nodes.clear()
N, L = nt.nodes.new, nt.links.new
bsdf, out = N("ShaderNodeBsdfPrincipled"), N("ShaderNodeOutputMaterial")
L(bsdf.outputs[0], out.inputs["Surface"])
alb = N("ShaderNodeTexImage")
alb.image = bpy.data.images.load(f"{TEX}/OW2000_Albedo.png",
                                 check_existing=True)
alb.image.colorspace_settings.name = "sRGB"
L(alb.outputs["Color"], bsdf.inputs["Base Color"])
t = N("ShaderNodeTexImage")
t.image = orm
sep = N("ShaderNodeSeparateColor")
L(t.outputs["Color"], sep.inputs[0])
L(sep.outputs[1], bsdf.inputs["Roughness"])
L(sep.outputs[2], bsdf.inputs["Metallic"])
occ = N("ShaderNodeGroup")
occ.node_tree = group
L(sep.outputs[0], occ.inputs["Occlusion"])
nrm = N("ShaderNodeTexImage")
nrm.image = load("OW2000_Normal")[0]
nm = N("ShaderNodeNormalMap")
L(nrm.outputs["Color"], nm.inputs["Color"])
L(nm.outputs[0], bsdf.inputs["Normal"])


# ------------------------------------------------------------------ exportar
bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT")
for o in kids + [root]:
    o.select_set(True)
for o in parts.values():
    for tr in o.animation_data.nla_tracks:
        tr.mute = False
path = f"{EXP}/OW2000.glb"
scene.frame_set(-10)
tri = [(o, o.modifiers.new("tri", "TRIANGULATE")) for o in kids
       if o.type == "MESH"]
for _, m in tri:
    if hasattr(m, "keep_custom_normals"):
        m.keep_custom_normals = True
bpy.ops.export_scene.gltf(
    filepath=path, export_format="GLB", use_selection=True,
    export_apply=True, export_tangents=True, export_yup=True,
    export_animations=True, export_animation_mode="NLA_TRACKS",
    export_image_format="WEBP", export_image_quality=92,
    export_extras=False, export_optimize_animation_size=True,
    export_optimize_animation_keep_anim_object=True)
for o, m in tri:
    o.modifiers.remove(m)
for o in parts.values():
    for tr in o.animation_data.nla_tracks:
        tr.mute = True
for n, o in parts.items():
    o.location, o.rotation_euler = rest[n], (0, 0, 0)
scene.frame_set(0)
for n, o in parts.items():
    o.location, o.rotation_euler = rest[n], (0, 0, 0)
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_mainfile()


def fix_rest_pose():
    """El exportador deja la pose del ultimo clip como pose por defecto."""
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        if node.get("name") in rest:
            v = rest[node["name"]]
            node["translation"] = [v.x, v.z, -v.y]   # Z arriba -> Y arriba
            node.pop("rotation", None)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail = data[20 + n:]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js + tail)


fix_rest_pose()
result = {"glb_kb": os.path.getsize(path) // 1024}
