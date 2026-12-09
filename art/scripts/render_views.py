"""Renders de revision: lateral calcado a la foto + vistas 3/4.

Antes de ejecutar, definir OUT (carpeta) en el diccionario de globales.
"""
import math

import bpy
from mathutils import Vector

S, OX, OY = 0.0986e-3, 950.0, 700.0
scene = bpy.context.scene

world = scene.world or bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
out = nt.nodes.new("ShaderNodeOutputWorld")
mix = nt.nodes.new("ShaderNodeMixShader")
lp = nt.nodes.new("ShaderNodeLightPath")
env = nt.nodes.new("ShaderNodeBackground")
env.inputs["Color"].default_value = (0.8, 0.82, 0.86, 1)
env.inputs["Strength"].default_value = 0.6
white = nt.nodes.new("ShaderNodeBackground")
white.inputs["Color"].default_value = (1, 1, 1, 1)
white.inputs["Strength"].default_value = 1.2
nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
nt.links.new(env.outputs[0], mix.inputs[1])
nt.links.new(white.outputs[0], mix.inputs[2])
nt.links.new(mix.outputs[0], out.inputs["Surface"])

for o in list(scene.collection.all_objects):
    if o.type == "LIGHT":
        bpy.data.objects.remove(o, do_unlink=True)
for name, rot, power in (("Key", (50, -25, 0), 2.2), ("Top", (5, 10, 0), 1.6),
                         ("Fill", (80, 60, 0), 0.8), ("Rim", (-60, 20, 0), 1.5)):
    light = bpy.data.lights.new("OW_" + name, "SUN")
    light.energy = power
    light.angle = math.radians(20)
    o = bpy.data.objects.new("OW_" + name, light)
    o.rotation_euler = [math.radians(a) for a in rot]
    scene.collection.objects.link(o)

cam = scene.camera
scene.render.engine = "BLENDER_EEVEE"
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.file_format = "PNG"

target = Vector(((1260 - OX) * S, 0, (OY - 733) * S))


def shot(name, direction, scale, w, h):
    d = Vector(direction).normalized()
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = scale
    cam.data.clip_start = 0.01
    cam.location = target + d * 1.0
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)


shot("side", (0, -1, 0), 2520 * S, 1260, 734)
shot("persp_r", (0.75, -1, 0.45), 2700 * S, 1260, 860)
shot("persp_l", (-0.7, 1, 0.35), 2700 * S, 1260, 860)
result = {"ok": True}
