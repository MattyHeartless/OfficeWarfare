"""Linea de tiempo de muestra en Blender: todas las animaciones seguidas.

Correr con el .blend ya construido y exportado. No afecta al GLB.
"""
import contextlib
import io
import math

import bpy
from mathutils import Euler

EXP = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art/export/")
scene = bpy.context.scene
rig, socket = bpy.data.objects["Personaje"], bpy.data.objects["Arma"]
SEQ = [("Idle", 1), ("Caminar", 3), ("Correr", 4), ("Agachado_Idle", 1),
       ("Agachado_Caminar", 2), ("Salto_Inicio", 1), ("Salto_Aire", 1),
       ("Salto_Caer", 1), ("Apuntar_Pistola", 1.5), ("Apuntar_Rifle", 1.5)]


def importar(path):
    objs, acts = set(bpy.data.objects), set(bpy.data.actions)
    with contextlib.redirect_stdout(io.StringIO()):
        bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in objs]
    for o in new:
        o.animation_data_clear()
    for a in [a for a in bpy.data.actions if a not in acts]:
        bpy.data.actions.remove(a)
    for o in new:
        if o.parent is None:
            o.parent = socket
            o.matrix_parent_inverse.identity()
    return new


ad = rig.animation_data_create()
ad.action = None
for t in list(ad.nla_tracks):
    ad.nla_tracks.remove(t)
track = ad.nla_tracks.new()
track.name = "Demostracion"
scene.timeline_markers.clear()
start, spans = 1, {}
for name, reps in SEQ:
    act = bpy.data.actions[name]
    length = act.frame_range[1]
    strip = track.strips.new(name, int(start), act)
    strip.action_slot = act.slots[0]
    strip.repeat = reps
    strip.extrapolation = "NOTHING"
    end = int(strip.frame_end)
    spans[name] = (int(start), end)
    scene.timeline_markers.new(name, frame=int(start))
    start = end
scene.frame_start, scene.frame_end = 1, start - 1

# altura del salto (solo en la muestra: en el juego la pone la fisica)
jump = bpy.data.actions.new("Demo_altura_salto")
ad.action = jump
a, b = spans["Salto_Aire"]
for f, z in ((1, 0), (a - 3, 0), (a + (b - a) // 2, 0.55), (b + 2, 0),
             (start, 0)):
    rig.location.z = z
    rig.keyframe_insert("location", index=2, frame=f)

for path, clip in (("OW2000.glb", "Apuntar_Pistola"),
                   ("OWM4.glb", "Apuntar_Rifle")):
    a, b = spans[clip]
    for o in importar(EXP + path):
        o.name = "Muestra_" + o.name
        for f, hidden in ((1, True), (a, False), (b, True)):
            o.hide_viewport = o.hide_render = hidden
            o.keyframe_insert("hide_viewport", frame=f)
            o.keyframe_insert("hide_render", frame=f)
scene.frame_set(1)
DEMO_FRAMES = scene.frame_end
