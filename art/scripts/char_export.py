"""Exporta el GLB. Se ejecuta tras char_build.py y char_anim.py."""
import io
import contextlib
import json
import os
import struct

import bpy

EXP = f"{ROOT}/export"
for name in CLIPS:
    act = bpy.data.actions[name]
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, act)
    strip.action_slot = act.slots[0]
    strip.extrapolation = "NOTHING"
    track.mute = False
scene.frame_set(-10)
for pb in rig.pose.bones:
    pb.rotation_quaternion, pb.location = (1, 0, 0, 0), (0, 0, 0)
bpy.ops.object.select_all(action="DESELECT")
for o in (rig, socket, *PARTS.values()):
    o.select_set(True)
GLB = f"{EXP}/OWPersonaje.glb"
with contextlib.redirect_stdout(io.StringIO()):
    bpy.ops.export_scene.gltf(
        filepath=GLB, export_format="GLB", use_selection=True,
        export_yup=True, export_animations=True,
        export_vertex_color="MATERIAL",
        export_animation_mode="NLA_TRACKS", export_skins=True,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=True)
with open(GLB, "rb") as f:
    data = f.read()
n = struct.unpack_from("<I", data, 12)[0]
doc = json.loads(data[20:20 + n])
for t in list(rig.animation_data.nla_tracks):
    rig.animation_data.nla_tracks.remove(t)
catalogo = {cat: [{"id": i, "nombre": n, "nodo": f"{PREFIX[cat]}_{i}" if (cat, i) in PARTS else None,
                   **({"color": c} if c else {})}
                  for i, n, _, c in entries]
            for cat, entries in CATALOG.items()}
catalogo["pieles"] = ["#f1c7a5", "#e8b796", "#d99f7c", "#c68a66", "#a86f4c",
                      "#7a4a30"]
with open(f"{EXP}/catalogo.json", "w") as f:
    json.dump(catalogo, f, ensure_ascii=False, indent=1)
EXPORT_INFO = {
    "kb": os.path.getsize(GLB) // 1024,
    "clips": [a["name"] for a in doc.get("animations", [])],
    "huesos_gltf": len(doc["skins"][0]["joints"]),
}
