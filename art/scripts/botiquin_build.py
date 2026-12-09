"""Botiquín de pared (caja blanca con cruz roja). Origen en el centro. Exporta art/export/OWBotiquin.glb

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P botiquin_build.py
"""
import bpy
import bmesh

OUT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art/export/OWBotiquin.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    return m


BLANCO, ROJO, GRIS = mat("blanco", (0.93, 0.93, 0.9)), mat("rojo", (0.85, 0.08, 0.08)), mat("gris", (0.35, 0.37, 0.4), 0.35)


def box(name, size, loc, material, bevel=0.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
        bm.to_mesh(o.data)
        bm.free()
    o.data.materials.append(material)
    for p in o.data.polygons:
        p.use_smooth = False
    return o


W, D, H = 0.36, 0.14, 0.27
parts = [box("Cuerpo", (W, D, H), (0, 0, 0), BLANCO, 0.02),
         box("Tapa_linea", (W + 0.004, D + 0.004, 0.012), (0, 0, 0.02), GRIS, 0.003),
         box("Asa", (0.12, 0.03, 0.03), (0, 0, H / 2 + 0.018), GRIS, 0.008),
         box("Broche_izq", (0.03, D + 0.012, 0.04), (-0.12, 0, 0.02), GRIS, 0.004),
         box("Broche_der", (0.03, D + 0.012, 0.04), (0.12, 0, 0.02), GRIS, 0.004)]
for sign, name in ((-1, "Frente"), (1, "Atras")):
    y = sign * (D / 2 + 0.003)
    parts.append(box(f"Cruz_h_{name}", (0.15, 0.008, 0.045), (0, y, -0.045), ROJO, 0.002))
    parts.append(box(f"Cruz_v_{name}", (0.045, 0.008, 0.15), (0, y, -0.045), ROJO, 0.002))
bpy.ops.object.select_all(action="DESELECT")
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = bpy.context.active_object
body.name = "Botiquin"
bpy.ops.object.select_all(action="DESELECT")
body.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_animations=False)
print("EXPORT", OUT, len(body.data.polygons), "caras")
