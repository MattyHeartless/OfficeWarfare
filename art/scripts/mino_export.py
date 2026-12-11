"""Exporta a Omino-Pal a GLB listo para el juego: aplica la subdivisión, junta las piezas por material y reduce triángulos.
Se corre en Blender después de mino_build.py (con OW_RAIZ definida o el .blend en art/blender). Escribe assets/optimized/environments/nomina/mino.glb."""
import bpy
from pathlib import Path

import os
# La raíz del proyecto: la variable de entorno OW_RAIZ, o dos carpetas arriba del .blend si está guardado en art/blender.
RAIZ = Path(os.environ["OW_RAIZ"]) if os.environ.get("OW_RAIZ") else Path(bpy.data.filepath).resolve().parents[2] if bpy.data.filepath else None
if RAIZ is None: raise SystemExit("Define OW_RAIZ (carpeta del proyecto) o guarda el .blend dentro de art/blender.")
SALIDA = RAIZ / "assets/optimized/environments/nomina/mino.glb"
OBJETIVO = 0.33  # fracción de triángulos que se conserva

col = bpy.data.collections["Omino-Pal"]
bpy.ops.object.select_all(action='DESELECT')
copias = []
dg = bpy.context.evaluated_depsgraph_get()
for o in col.objects:
    if o.type != 'MESH': continue
    nuevo = bpy.data.objects.new(o.name + "_x", bpy.data.meshes.new_from_object(o.evaluated_get(dg)))
    nuevo.matrix_world = o.matrix_world; bpy.context.scene.collection.objects.link(nuevo); copias.append(nuevo)
por_material = {}
for o in copias: por_material.setdefault(o.data.materials[0].name if o.data.materials else "sin", []).append(o)
unidos = []
for nombre, objs in por_material.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = bpy.context.active_object; o.name = "Mino_" + nombre.replace("mino_", "")
    d = o.modifiers.new("reducir", 'DECIMATE'); d.ratio = OBJETIVO
    bpy.ops.object.modifier_apply(modifier="reducir"); unidos.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in unidos: o.select_set(True)
SALIDA.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(SALIDA), use_selection=True, export_format='GLB', export_apply=False, export_yup=True)
tris = sum(len(p.vertices) - 2 for o in unidos for p in o.data.polygons)
for o in unidos: bpy.data.objects.remove(o, do_unlink=True)
print("Exportado", SALIDA, tris, "triangulos")
