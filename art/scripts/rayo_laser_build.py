"""Rayo laser (proyectil) de la pistola de rayos OW-RAYO.

Un haz rojo brillante con nucleo casi blanco, de 30 cm, que vuela hacia +Y de Blender
(= -Z en three.js). Origen en el centro. Genera export/OWRayoLaser.glb y blender/OWRayoLaser.blend.
Se ejecuta dentro de Blender.
"""
import math
import os

import bmesh
import bpy

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
for d in (f"{ROOT}/export", f"{ROOT}/blender"):
    os.makedirs(d, exist_ok=True)
bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene
LEN = 0.30
SEG = 16


def material(name, color, emit):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = 0.4
    b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*color, 1)
    return m


def beam(name, radius, length, mat):
    """Capsula alargada a lo largo de +Y con la punta de adelante mas afilada."""
    prof = [(-length / 2, 0.0), (-length / 2 + radius * 1.2, radius * 0.75), (-length * 0.35, radius),
            (length * 0.25, radius), (length / 2 - radius * 3.2, radius * 0.8), (length / 2, 0.0)]
    bm = bmesh.new()
    rings = []
    for y, r in prof:
        if r < 1e-9:
            rings.append([bm.verts.new((0, y, 0))])
        else:
            rings.append([bm.verts.new((r * math.cos(a), y, r * math.sin(a)))
                          for a in (math.tau * i / SEG for i in range(SEG))])
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        for i in range(SEG):
            j = (i + 1) % SEG
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    scene.collection.objects.link(o)
    return o


glow = beam("Resplandor", 0.0085, LEN, material("Rayo_rojo", (1.0, 0.08, 0.04), 7.0))
core = beam("Nucleo", 0.0032, LEN * 0.96, material("Rayo_nucleo", (1.0, 0.82, 0.75), 14.0))
for o in bpy.data.objects:
    o.select_set(True)
bpy.context.view_layer.objects.active = glow
path = f"{ROOT}/export/OWRayoLaser.glb"
with bpy.context.temp_override(window=bpy.context.window_manager.windows[0], active_object=glow,
                               selected_objects=[glow, core], view_layer=bpy.context.view_layer):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_animations=False, export_extras=False)
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWRayoLaser.blend")
result = {"kb": os.path.getsize(path) // 1024, "largo_cm": LEN * 100}
