"""Corre el pipeline del personaje + el chaleco, sin interfaz:

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P char_chaleco_run.py

Construye el personaje (char_build, char_anim, char_modular), agrega el chaleco (char_chaleco),
guarda export/OWChaleco_prueba.blend y deja fotos de revision en OUT_DIR.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

DIR = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
g = {"__name__": "char_pipeline"}
for n in ("char_build", "char_anim", "char_modular", "char_chaleco"):
    exec(compile(open(f"{DIR}/scripts/{n}.py").read(), f"{n}.py", "exec"), g)
print("CHALECO triangulos:", g["VEST_TRIS"], "partes:", len(g["PARTS"]))

OUT = os.environ.get("OUT_DIR", (__import__("tempfile").gettempdir() + "/chaleco"))
os.makedirs(OUT, exist_ok=True)
scene, rig, PARTS = g["scene"], g["rig"], g["PARTS"]
VEST = g["VEST"]

# --- que piezas se ven: cabeza, torso, piernas, zapatos elegidos y, o no, el chaleco
def show(items, vest=True):
    keep = {PARTS[k] for k in items if k in PARTS}
    for key, o in PARTS.items():
        o.hide_render = o.hide_viewport = o not in keep
    VEST.hide_render = VEST.hide_viewport = not vest


world = scene.world or bpy.data.worlds.new("W")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.5, 0.55, 0.62, 1)
sun = bpy.data.objects.new("S", bpy.data.lights.new("S", "SUN"))
sun.data.energy = 2.6
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
cam = bpy.data.objects.new("C", bpy.data.cameras.new("C"))
cam.data.type, cam.data.ortho_scale = "ORTHO", 1.1
for o in (sun, cam):
    scene.collection.objects.link(o)
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y = 520, 520
scene.view_settings.view_transform = "Standard"


def shot(name, az, z=1.2, scale=1.1, action=None, frame=1, el=0.25):
    ad = rig.animation_data_create()
    ad.action = bpy.data.actions[action] if action else None
    if action and ad.action.slots:
        ad.action_slot = ad.action.slots[0]
    scene.frame_set(frame)
    cam.data.ortho_scale = scale
    a = math.radians(az)
    t = Vector((0, 0, z))
    cam.location = t + Vector((math.sin(a) * 5, -math.cos(a) * 5, el * 5))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)


LOOKS = {"camisa": ("camisa", "vestir"), "sudadera": ("sudadera", "mezclilla"), "saco": ("saco", "cargo")}
for tname, (top, legs) in LOOKS.items():
    show([("cabeza", "godin"), ("torso", top), ("piernas", legs), ("zapatos", "tenis")])
    for az in (0, 90, 180):
        shot(f"{tname}_{az}", az)
show([("cabeza", "queso"), ("torso", "supergodin"), ("piernas", "deportivo"), ("zapatos", "botas")])
shot("supergodin_0", 0)
show([("cabeza", "godin"), ("torso", "mandil"), ("piernas", "vestir"), ("zapatos", "vestir")])
shot("mandil_0", 0)
# con el brazo arriba apuntando y corriendo
show([("cabeza", "godin"), ("torso", "sudadera"), ("piernas", "mezclilla"), ("zapatos", "tenis")])
shot("sudadera_apuntar_45", 45, action="Apuntar_Rifle", frame=10)
shot("sudadera_correr_45", 45, action="Correr", frame=6)
shot("sudadera_agachado_90", 90, action="Agachado_Idle", frame=5)

bpy.ops.wm.save_as_mainfile(filepath=f"{DIR}/blender/OWChaleco_prueba.blend")
print("LISTO", OUT)
