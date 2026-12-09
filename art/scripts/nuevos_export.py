"""Exporta el personaje con las piezas nuevas (pelirrojo, zorro, tanga, cola...) SIN pisar OWPersonaje.glb.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P nuevos_export.py

Salida (art/export): OWPersonaje_nuevos.glb, catalogo_nuevos.json  (mismo esqueleto, mismos clips)
"""
DIR = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
g = {"__name__": "char_pipeline"}
for n in ("char_build", "char_anim", "char_modular", "nuevos_pelirrojo_zorro"):
    exec(compile(open(f"{DIR}/scripts/{n}.py").read(), f"{n}.py", "exec"), g)
src = open(f"{DIR}/scripts/char_export.py").read()
src = src.replace("OWPersonaje.glb", "OWPersonaje_nuevos.glb").replace("catalogo.json", "catalogo_nuevos.json")
src = src.replace('"#7a4a30"]', '"#7a4a30", "#e8873a"]')      # piel naranja zorro
exec(compile(src, "char_export.py", "exec"), g)
print("EXPORT", g["EXPORT_INFO"])
