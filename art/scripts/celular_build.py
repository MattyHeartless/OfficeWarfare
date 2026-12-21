"""Celular moderno (rectángulo de esquinas redondeadas, pantalla negra, cámara atrás). Origen en el centro.
Ancho en X, largo hacia arriba, pantalla hacia +Z del glTF. Exporta art/export/OWCelular.glb

    "C:/Users/Dev/Tools/Blender-5.2.1/blender-5.2.1-windows-x64/blender.exe" -b --factory-startup -P art/scripts/celular_build.py

Luego se copia a assets/optimized/effects/celular/celular.glb.
"""
import os
import bpy
import bmesh

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "art", "export", "OWCelular.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)

W, T, H = 0.072, 0.0085, 0.152  # ancho, grosor, largo (metros)
R = 0.012  # radio de las esquinas


def mat(name, color, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m


MARCO = mat("OWCelular_marco", (0.42, 0.44, 0.5), 0.85, 0.32)
PANTALLA = mat("OWCelular_pantalla", (0.012, 0.012, 0.018), 0.0, 0.06)
LENTE = mat("OWCelular_lente", (0.02, 0.025, 0.05), 0.0, 0.1)


def rounded_slab(name, width, thick, height, radius, loc, material):
    """Caja con las cuatro esquinas del frente redondeadas (aristas paralelas a Y) y un pequeño bisel en el resto."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (width, thick, height)
    bpy.ops.object.transform_apply(scale=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    corners = [e for e in bm.edges if abs(e.verts[0].co.x - e.verts[1].co.x) < 1e-6 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
    bmesh.ops.bevel(bm, geom=corners, offset=radius, segments=8, affect="EDGES")
    bm.to_mesh(o.data)
    bm.free()
    bev = o.modifiers.new("bisel", "BEVEL")
    bev.width = min(0.0012, thick * 0.2)
    bev.segments = 2
    bev.limit_method = "ANGLE"
    bpy.ops.object.modifier_apply(modifier="bisel")
    o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def cylinder(name, radius, depth, loc, material):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc, vertices=20, rotation=(1.5707963, 0, 0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


parts = [rounded_slab("Cuerpo", W, T, H, R, (0, 0, 0), MARCO)]
# Pantalla: lámina negra apenas más chica, pegada a la cara frontal (-Y de Blender = +Z del glTF).
parts.append(rounded_slab("Pantalla", W - 0.006, 0.0008, H - 0.006, R - 0.003, (0, -T / 2 - 0.0002, 0), PANTALLA))
# Cámara atrás: placa y tres lentes.
parts.append(rounded_slab("Camara_placa", 0.03, 0.0016, 0.03, 0.006, (-0.013, T / 2 + 0.0006, H / 2 - 0.022), MARCO))
for i, (dx, dz) in enumerate(((-0.0045, 0.0055), (-0.0045, -0.0055), (0.0055, 0.0))):
    parts.append(cylinder(f"Lente_{i}", 0.0036, 0.0018, (-0.013 + dx, T / 2 + 0.0016, H / 2 - 0.022 + dz), LENTE))
# Botón lateral.
parts.append(rounded_slab("Boton", 0.0012, 0.0024, 0.018, 0.0004, (W / 2 + 0.0004, 0, 0.025), MARCO))

bpy.ops.object.select_all(action="DESELECT")
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = bpy.context.active_object
body.name = "Celular"
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_apply=True)
print("EXPORT", OUT, len(body.data.polygons), "caras")
