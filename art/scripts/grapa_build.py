"""Grapa (proyectil) de la engrapadora OW-STAPLER.

Una grapa "gorda" al doble del tamano real (25 mm de ancho) para que se vea en pantalla.
Las patas apuntan hacia +Y de Blender (= -Z en three.js, la direccion de vuelo) y el puente va atras.
Genera export/OWGrapa.glb y blender/OWGrapa.blend. Se ejecuta dentro de Blender.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
for d in (f"{ROOT}/export", f"{ROOT}/blender"):
    os.makedirs(d, exist_ok=True)

bpy.ops.wm.read_homefile(use_empty=True)
scene = bpy.context.scene

W = 0.025          # ancho de la grapa (puente)
LEG = 0.012        # largo de cada pata
T = 0.0012         # grosor del alambre aplanado
D = 0.0022         # fondo (a lo ancho de la tira)
PTS = 4


def material(name, color, metal, rough, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*color, 1)
    return m


steel = material("Acero_grapa", (0.78, 0.80, 0.83), 1.0, 0.24)
tip = material("Punta_grapa", (0.95, 0.96, 1.0), 1.0, 0.14)


def slab(bm, x0, x1, z0, z1, mat):
    """Caja entre x0..x1 (ancho), z0..z1 (a lo largo del vuelo), de fondo D."""
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), v.co.y * D, (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    for f in {f for v in r["verts"] for f in v.link_faces}:
        f.material_index = mat
    return r["verts"]


bm = bmesh.new()
# puente en la parte trasera (z=0) y dos patas hacia -Z
slab(bm, -W / 2, W / 2, 0.0, T, 0)
slab(bm, -W / 2, -W / 2 + T, -LEG, T, 0)
slab(bm, W / 2 - T, W / 2, -LEG, T, 0)
# puntas biseladas de las patas (mas claras: brillan al volar)
slab(bm, -W / 2, -W / 2 + T, -LEG - 0.0015, -LEG, 1)
slab(bm, W / 2 - T, W / 2, -LEG - 0.0015, -LEG, 1)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.00018, segments=1, affect="EDGES")
# centrar el cuerpo a lo largo del vuelo para que gire por su centro
for v in bm.verts:
    v.co.z += LEG / 2

mesh = bpy.data.meshes.new("Grapa")
bm.to_mesh(mesh)
bm.free()
# vuelo hacia +Y de Blender (= -Z en three.js): las patas van adelante
from mathutils import Matrix
mesh.transform(Matrix.Rotation(math.pi / 2, 4, "X"))
obj = bpy.data.objects.new("Grapa", mesh)
obj.data.materials.append(steel)
obj.data.materials.append(tip)
scene.collection.objects.link(obj)
for p in mesh.polygons:
    p.use_smooth = False

path = f"{ROOT}/export/OWGrapa.glb"
for o in bpy.data.objects:
    o.select_set(False)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
with bpy.context.temp_override(window=bpy.context.window_manager.windows[0], active_object=obj,
                               selected_objects=[obj], view_layer=bpy.context.view_layer):
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
        export_animations=False, export_image_format="WEBP", export_extras=False)
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWGrapa.blend")
result = {"kb": os.path.getsize(path) // 1024, "tris": sum(len(p.vertices) - 2 for p in mesh.polygons),
          "ancho_mm": W * 1000, "pata_mm": LEG * 1000}
