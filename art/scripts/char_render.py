"""Fotos del personaje. Definir OUT y SHOTS = [(nombre, accion, cuadro, azimut)]."""
import math

import bpy
from mathutils import Euler, Vector

scene = bpy.context.scene
world = scene.world or bpy.data.worlds.new("W")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.5, 0.55, 0.62, 1)
bg.inputs["Strength"].default_value = 0.9
temp = []
sun = bpy.data.objects.new("S", bpy.data.lights.new("S", "SUN"))
sun.data.energy = 2.5
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
cam = bpy.data.objects.new("C", bpy.data.cameras.new("C"))
cam.data.type, cam.data.ortho_scale = "ORTHO", 2.15
for o in (sun, cam):
    scene.collection.objects.link(o)
    temp.append(o)
scene.camera = cam
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y = 420, 600
scene.view_settings.view_transform = "Standard"
rig = bpy.data.objects["Personaje"]
for name, action, frame, az in SHOTS:
    ad = rig.animation_data_create()
    if action:
        ad.action = bpy.data.actions[action]
        if ad.action.slots:
            ad.action_slot = ad.action.slots[0]
    scene.frame_set(frame)
    a = math.radians(az)
    target = Vector((0, 0, 0.92))
    cam.location = target + Vector((math.sin(a) * 5, -math.cos(a) * 5, 0.6))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)
for o in temp:
    bpy.data.objects.remove(o, do_unlink=True)
