"""Corre el pipeline del personaje + los 2 personajes nuevos (pelirrojo y zorro), sin interfaz:

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P nuevos_run.py

Deja fotos de revision en OUT_DIR (variable de entorno). No escribe nada en art/export.
"""
import math
import os

import bpy
from mathutils import Vector

DIR = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
g = {"__name__": "char_pipeline"}
for n in ("char_build", "char_anim", "char_modular", "nuevos_pelirrojo_zorro"):
    exec(compile(open(f"{DIR}/scripts/{n}.py").read(), f"{n}.py", "exec"), g)
print("NUEVOS triangulos:", g["NEW_TRIS"])

OUT = os.environ.get("OUT_DIR", (__import__("tempfile").gettempdir() + "/nuevos"))
os.makedirs(OUT, exist_ok=True)
scene, rig, PARTS = g["scene"], g["rig"], g["PARTS"]


def show(items):
    keep = {PARTS[k] for k in items if k in PARTS}
    for key, o in PARTS.items():
        o.hide_render = o.hide_viewport = o not in keep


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
scene.render.resolution_x, scene.render.resolution_y = 520, 520
scene.view_settings.view_transform = "Standard"


mats = g["MATS"]
mats["tela"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = g["lin"]("#e83e8c")
mats["piel"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = g["lin"]("#f1c7a5")


def shot(name, az, z=1.0, scale=2.1, el=0.15):
    scene.frame_set(1)
    cam.data.ortho_scale = scale
    a = math.radians(az)
    t = Vector((0, 0, z))
    cam.location = t + Vector((math.sin(a) * 5, -math.cos(a) * 5, el * 5))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)


PELIRROJO = [("cabeza", "pelirrojo"), ("torso", "camisa"), ("piernas", "vestir"), ("zapatos", "vestir")]
ZORRO = [("cabeza", "zorro"), ("torso", "desnudo"), ("piernas", "tanga"), ("zapatos", "descalzo"),
         ("accesorio", "cola_zorro")]
show(PELIRROJO)
for az in (0, 90):
    shot(f"pelirrojo_{az}", az)
shot("pelirrojo_cara", 0, z=1.7, scale=0.5, el=0.05)
shot("pelirrojo_cara_lado", 50, z=1.7, scale=0.5, el=0.05)
mats["piel"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = g["lin"]("#e8873a")
show(ZORRO)
for az in (0, 90, 180):
    shot(f"zorro_{az}", az)
shot("zorro_cara", 0, z=1.7, scale=0.55, el=0.05)
shot("zorro_cadera_frente", 0, z=0.95, scale=0.7, el=0.05)
shot("zorro_cadera_atras", 180, z=0.95, scale=0.7, el=0.05)
show([("cabeza", "pelirrojo"), ("torso", "polo"), ("piernas", "mezclilla"), ("zapatos", "tenis"), ("accesorio", "escusado")])
for az in (150, 90, 180):
    shot(f"escusado_{az}", az, z=1.1, scale=1.1, el=0.1)
show([("cabeza", "pelirrojo"), ("torso", "mandil"), ("piernas", "cargo"), ("zapatos", "botas"), ("accesorio", "caja_herramientas")])
for az in (150, 90, 180):
    shot(f"caja_{az}", az, z=1.2, scale=1.1, el=0.1)
show([("cabeza", "pelirrojo"), ("torso", "hawaiana"), ("piernas", "mezclilla"), ("zapatos", "tenis"), ("accesorio", "guitarra")])
for az in (150, 90, 0):
    shot(f"guitarra_{az}", az, z=1.1, scale=1.6, el=0.1)
show([("cabeza", "pelirrojo"), ("torso", "camisa"), ("piernas", "vestir"), ("zapatos", "vestir"), ("accesorio", "raton_electrico")])
for az, z, sc in ((0, 1.45, 0.9), (150, 1.35, 1.2), (50, 1.55, 0.7)):
    shot(f"raton_{az}", az, z=z, scale=sc, el=0.08)
print("FOTOS", OUT)
