"""Hoja de papel (proyectil) de la impresora OW-IMPRESORA.

Una hoja con las lineas de texto de una impresion y un sello rojo de "URGENTE" en la orilla de
adelante, ligeramente arqueada como si volara. 11 x 15.5 cm. Vuela hacia +Y de Blender
(= -Z en three.js), con la orilla del sello al frente. Origen en el centro.
Genera export/OWHoja.glb y blender/OWHoja.blend. Se ejecuta dentro de Blender.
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

CM = 0.01
W, L, T = 11.0 * CM, 15.5 * CM, 0.12 * CM
N = 34                 # filas a lo largo del vuelo
CURL = 0.9 * CM        # arqueo de la hoja


def material(name, color, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)
    return m


paper = material("Papel", (0.97, 0.97, 0.94), 0.85)
ink = material("Tinta", (0.06, 0.06, 0.07), 0.9)
stamp = material("Sello", (0.85, 0.06, 0.05), 0.7)

xs_top = [-W / 2, -W / 2 + 1.3 * CM, W / 2 - 1.3 * CM, W / 2]
bm = bmesh.new()
rings = []
for i in range(N + 1):
    t = i / N
    y = (t - 0.5) * L
    z = CURL * math.sin(math.pi * t)
    top = [bm.verts.new((x, y, z + T / 2)) for x in xs_top]
    bot = [bm.verts.new((x, y, z - T / 2)) for x in reversed(xs_top)]
    rings.append(top + bot)
for i in range(N):
    a, b = rings[i], rings[i + 1]
    for k in range(8):
        f = bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]))
        if k == 1:                              # centro de la cara de arriba: renglones de texto
            if N - 6 <= i <= N - 3:
                f.material_index = 2            # sello rojo en la orilla de adelante
            elif i % 3 == 0 and 3 <= i <= N - 8:
                f.material_index = 1
bm.faces.new(rings[0])
bm.faces.new(list(reversed(rings[N])))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new("Hoja")
bm.to_mesh(me)
bm.free()
obj = bpy.data.objects.new("Hoja", me)
for m in (paper, ink, stamp):
    me.materials.append(m)
for p in me.polygons:
    p.use_smooth = False
scene.collection.objects.link(obj)

path = f"{ROOT}/export/OWHoja.glb"
for o in bpy.data.objects:
    o.select_set(False)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
with bpy.context.temp_override(window=bpy.context.window_manager.windows[0], active_object=obj,
                               selected_objects=[obj], view_layer=bpy.context.view_layer):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_animations=False, export_image_format="WEBP",
                              export_extras=False)
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWHoja.blend")
result = {"kb": os.path.getsize(path) // 1024, "tris": sum(len(p.vertices) - 2 for p in me.polygons),
          "ancho_cm": W / CM, "largo_cm": L / CM}
