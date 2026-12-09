"""Corre el personaje con las muertes y saca hojas de contacto (cuadros de cada muerte).

    OUT_DIR=... /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P char_muerte_run.py
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

DIR = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
g = {"__name__": "char_pipeline"}
for n in ("char_build", "char_anim", "char_muerte", "char_modular", "char_chaleco"):
    exec(compile(open(f"{DIR}/scripts/{n}.py").read(), f"{n}.py", "exec"), g)
OUT = os.environ.get("OUT_DIR", (__import__("tempfile").gettempdir() + "/muerte"))
os.makedirs(OUT, exist_ok=True)
scene, rig, PARTS, VEST = g["scene"], g["rig"], g["PARTS"], g["VEST"]
keep = {PARTS[k] for k in (("cabeza", "queso"), ("torso", "camisa"), ("piernas", "mezclilla"), ("zapatos", "tenis"))}
for o in PARTS.values():
    o.hide_render = o.hide_viewport = o not in keep
VEST.hide_render = VEST.hide_viewport = os.environ.get("VEST", "1") != "1"

world = scene.world or bpy.data.worlds.new("W")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.5, 0.55, 0.62, 1)
sun = bpy.data.objects.new("S", bpy.data.lights.new("S", "SUN"))
sun.data.energy = 2.6
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
cam = bpy.data.objects.new("C", bpy.data.cameras.new("C"))
cam.data.type = "ORTHO"
for o in (sun, cam):
    scene.collection.objects.link(o)
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE"
W = H = 240
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.view_settings.view_transform = "Standard"

FR = [0, 4, 8, 12, 16, 22, 30, 42, 56, 72]


def render(clip, frame, az, target, scale):
    ad = rig.animation_data_create()
    ad.action = bpy.data.actions[clip]
    if ad.action.slots:
        ad.action_slot = ad.action.slots[0]
    scene.frame_set(frame)
    cam.data.ortho_scale = scale
    a = math.radians(az)
    t = Vector(target)
    cam.location = t + Vector((math.sin(a) * 6, -math.cos(a) * 6, 1.0))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    path = f"{OUT}/_f.png"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path, check_existing=False)
    px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
    bpy.data.images.remove(img)
    return px


for clip, az in (("Muerte_1", 90), ("Muerte_2", 90), ("Muerte_3", 55)):
    smp = g["SAMPLES"][clip]
    mid = (smp[0]["P"] + smp[-1]["P"]) / 2
    target = (mid.x, mid.y, 0.7)
    row = np.concatenate([render(clip, f, az, target, 3.0) for f in FR], axis=1)
    sheet = bpy.data.images.new(clip, row.shape[1], row.shape[0], alpha=True)
    sheet.pixels.foreach_set(row.ravel())
    sheet.filepath_raw = f"{OUT}/{clip}.png"
    sheet.file_format = "PNG"
    sheet.save()
os.remove(f"{OUT}/_f.png")
print("LISTO", OUT)
