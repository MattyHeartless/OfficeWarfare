"""Exporta el personaje con chaleco y muertes SIN pisar OWPersonaje.glb, mas el chaleco suelto para el mapa.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P char_chaleco_export.py

Salida (art/export): OWPersonaje_chaleco_muertes.glb, OWChaleco.glb (objeto estatico), catalogo_chaleco.json
"""
import contextlib
import io
import json
import os
import struct

import bpy

DIR = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
g = {"__name__": "char_pipeline"}
for n in ("char_build", "char_anim", "char_muerte", "char_modular", "char_chaleco"):
    exec(compile(open(f"{DIR}/scripts/{n}.py").read(), f"{n}.py", "exec"), g)
src = open(f"{DIR}/scripts/char_export.py").read()
src = src.replace("OWPersonaje.glb", "OWPersonaje_chaleco_muertes.glb").replace("catalogo.json", "catalogo_chaleco.json")
exec(compile(src, "char_export.py", "exec"), g)
print("EXPORT", g["EXPORT_INFO"])

# --- chaleco suelto (objeto recogible): sin esqueleto, origen en el centro del pecho
vest = g["VEST"]
me = bpy.data.meshes.new("Chaleco_objeto")
me.from_pydata([v.co.copy() for v in vest.data.vertices], [], [tuple(p.vertices) for p in vest.data.polygons])
for m in vest.data.materials:
    me.materials.append(m)
for p_src, p_dst in zip(vest.data.polygons, me.polygons):
    p_dst.material_index = p_src.material_index
    p_dst.use_smooth = p_src.use_smooth
attr = me.color_attributes.new("col", "FLOAT_COLOR", "CORNER")
src_attr = vest.data.color_attributes["col"]
for i in range(len(me.loops)):
    attr.data[i].color = src_attr.data[i].color
me.transform(__import__("mathutils").Matrix.Translation((0, 0, -1.2)))
obj = bpy.data.objects.new("Chaleco_objeto", me)
g["scene"].collection.objects.link(obj)
bpy.ops.object.select_all(action="DESELECT")
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
with contextlib.redirect_stdout(io.StringIO()):
    bpy.ops.export_scene.gltf(filepath=f"{DIR}/export/OWChaleco.glb", export_format="GLB", use_selection=True,
                              export_yup=True, export_animations=False, export_vertex_color="MATERIAL")


def info(path):
    d = open(path, "rb").read()
    n = struct.unpack_from("<I", d, 12)[0]
    doc = json.loads(d[20:20 + n])
    return doc, len(d) // 1024


doc, kb = info(f"{DIR}/export/OWPersonaje_chaleco_muertes.glb")
print("GLB personaje", kb, "KB; clips:", [(a["name"], round(max(s["input"] if False else 0 for s in a["samplers"]), 2)) for a in doc["animations"]][:0])
print("CLIPS", [a["name"] for a in doc["animations"]])
print("NODOS equipo/torso:", [n["name"] for n in doc["nodes"] if n.get("name", "").startswith(("Equipo", "Chaleco"))])
doc2, kb2 = info(f"{DIR}/export/OWChaleco.glb")
print("GLB chaleco", kb2, "KB; nodos:", [n["name"] for n in doc2["nodes"]])
acc = doc2["accessors"][doc2["meshes"][0]["primitives"][0]["attributes"]["POSITION"]]
print("chaleco min", [round(v, 3) for v in acc["min"]], "max", [round(v, 3) for v in acc["max"]])
