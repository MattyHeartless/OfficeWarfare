"""Vistas en corte de cada piso. Definir OUT; opcional FLOORS y FACADE."""
import math

import bpy
from mathutils import Vector

scene = bpy.context.scene
world = scene.world or bpy.data.worlds.new("W")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.55, 0.62, 0.72, 1)
bg.inputs["Strength"].default_value = 0.75
for name, rot, power in (("Sol", (40, -20, 20), 2.2),
                         ("Relleno", (60, 50, -30), 0.8)):
    if name not in bpy.data.objects:
        light = bpy.data.lights.new(name, "SUN")
        light.energy = power
        light.use_shadow = name == "Sol"
        o = bpy.data.objects.new(name, light)
        o.rotation_euler = [math.radians(a) for a in rot]
        scene.collection.objects.link(o)
        o.hide_set(True)
cam = bpy.data.objects.get("Camara")
if not cam:
    cam = bpy.data.objects.new("Camara", bpy.data.cameras.new("Camara"))
    scene.collection.objects.link(cam)
    cam.hide_set(True)
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE"
scene.view_settings.view_transform = "Standard"


def show(upto):
    for i in range(6):
        for o in bpy.data.objects[f"Piso{i + 1}"].children_recursive:
            o.hide_render = i > upto
    for o in bpy.data.objects["Azotea"].children_recursive:
        o.hide_render = upto < 6


def shot(path, target, direction, scale, res=(1500, 1050)):
    d = Vector(direction).normalized()
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = scale
    cam.data.clip_end = 500
    cam.location = Vector(target) + d * 100
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


for n in globals().get("FLOORS", range(6)):
    show(n)
    shot(f"{OUT}/piso{n + 1}.png", (0, 0, n * 3.6), (0.18, -0.75, 1.0), 33)
if globals().get("FACADE", True):
    show(6)
    shot(f"{OUT}/fachada.png", (0, 0, 11), (0.55, -1, 0.35), 40, (1200, 1200))
show(6)
result = {"ok": True}
