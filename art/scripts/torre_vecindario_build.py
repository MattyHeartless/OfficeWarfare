"""El edificio de oficinas, adaptado al Vecindario: entrada desde la calle, escalera y elevador hasta la azotea, helipuerto y ventanas rompibles.
Uso: Blender -b --factory-startup --python-exit-code 1 -P art/scripts/torre_vecindario_build.py
Sale art/export/OWTorre.glb + torre.json, ya colocados en el mapa. El edificio original (level_build.py sin VEC) no cambia."""
import os

import bpy

for _o in list(bpy.data.objects):
    bpy.data.objects.remove(_o, do_unlink=True)
VEC = (15.5, -24.0, 0.12)        # centro del edificio en el vecindario y altura de su planta baja
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "level_build.py")).read())
print("RESULTADO", result)
