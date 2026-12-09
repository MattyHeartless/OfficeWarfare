"""Bala (proyectil) y casquillo de 5.56 para Office Warfare.

Se ejecuta sin interfaz:
    Blender -b --factory-startup -P bala_build.py

Escala real en metros (la bala mide unos 19 mm). La punta apunta a -Z y arriba es +Y,
como las armas. Genera:
  export/OWBala.glb       proyectil (jacket de cobre, punta de plomo)
  export/OWCasquillo.glb  casquillo de latón vacío
  blender/OWBala.blend
  OWBala_preview.png
"""
import contextlib
import io
import math
import os

import bpy
import bmesh

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
for d in (f"{ROOT}/export", f"{ROOT}/blender"):
    os.makedirs(d, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
SEG = 32


def material(name, color, metallic, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*color, 1)   # color que usa la vista previa
    return m


def lathe(name, profile, mats, mat_split=None):
    """Revoluciona un perfil [(radio, z)] alrededor del eje Z. Desde la base hasta la punta."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-9:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z))
                          for a in (2 * math.pi * i / SEG for i in range(SEG))])
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        for i in range(SEG):
            j = (i + 1) % SEG
            if len(b) == 1:
                f = bm.faces.new((a[i], a[j], b[0]))
            elif len(a) == 1:
                f = bm.faces.new((a[0], b[j], b[i]))
            else:
                f = bm.faces.new((a[i], a[j], b[j], b[i]))
            if mat_split is not None and k >= mat_split:
                f.material_index = 1
    bm.faces.new(list(reversed(rings[0])))          # fondo
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


copper = material("Cobre", (0.72, 0.38, 0.2), 1.0, 0.32)
lead = material("Plomo", (0.32, 0.33, 0.36), 1.0, 0.45)
brass = material("Laton", (0.85, 0.62, 0.2), 1.0, 0.3)

# Proyectil. z negativo hacia la punta (apunta a -Z). Los últimos tramos son la punta de plomo.
R = 0.00285
bullet_profile = [
    (0.0022, 0.0), (R, -0.0018), (R, -0.0100),                       # cola y cuerpo
    (0.0026, -0.0128), (0.0020, -0.0155), (0.0012, -0.0176), (0.0, -0.0190),  # ojiva
]
bullet = lathe("Bullet", bullet_profile, [copper, lead], mat_split=4)

# Casquillo vacío (cuerpo en forma de botella, borde y cuello). La boca queda hacia -Z.
casing_profile = [
    (0.0054, 0.0), (0.0054, -0.0010), (0.0046, -0.0010), (0.0046, -0.0014),
    (0.0047, -0.0020), (0.0044, -0.0300), (0.0033, -0.0345), (0.0029, -0.0356), (0.0029, -0.0450),
]
casing = lathe("Casing", casing_profile, [brass])
casing.location.x = 0.025

# Cámara y luz para la vista previa.
cam_data = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0.012, -0.2, 0.006)
cam.rotation_euler = (math.radians(90), 0, 0)
cam_data.lens = 85
scene.camera = cam
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(50), math.radians(20), math.radians(30))
bullet.rotation_euler = (0, math.radians(90), 0)
casing.rotation_euler = (0, math.radians(90), 0)
bullet.location = (-0.004, 0, 0.012)
casing.location = (0.014, 0, 0.0)
scene.render.engine = "BLENDER_WORKBENCH"
scene.world = bpy.data.worlds.new("w"); scene.world.color = (0.16, 0.2, 0.2)
scene.display.shading.background_type = "WORLD"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "MATERIAL"
scene.render.resolution_x, scene.render.resolution_y = 1000, 520
scene.render.filepath = f"{ROOT}/OWBala_preview.png"
with contextlib.redirect_stdout(io.StringIO()):
    bpy.ops.render.render(write_still=True)

# Exportación: se quitan las rotaciones de la vista previa y se gira el eje de la bala
# (punta en -Z de Blender) para que en glTF, que usa Y arriba, la punta quede hacia -Z (el frente).
for obj, loc in ((bullet, (0, 0, 0)), (casing, (0, 0, 0))):
    obj.rotation_euler = (math.radians(90), 0, 0)
    obj.location = loc
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)


def export(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    with contextlib.redirect_stdout(io.StringIO()):
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True)


export(bullet, f"{ROOT}/export/OWBala.glb")
export(casing, f"{ROOT}/export/OWCasquillo.glb")
bullet.location = (0.0, 0, 0.012)
casing.location = (0.03, 0, 0)
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OWBala.blend")
print("BALA OK", len(bullet.data.polygons), len(casing.data.polygons))
