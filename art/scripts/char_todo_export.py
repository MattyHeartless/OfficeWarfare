"""Exporta TODO junto: piezas nuevas + chaleco + animaciones de muerte (OWPersonaje_todo.glb + catalogo_todo.json)."""
DIR = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
g = {"__name__": "char_pipeline"}
for n in ("char_build", "char_anim", "char_muerte", "char_modular", "char_chaleco", "nuevos_pelirrojo_zorro", "teclado_anim"):
    exec(compile(open(f"{DIR}/scripts/{n}.py").read(), f"{n}.py", "exec"), g)
src = open(f"{DIR}/scripts/char_export.py").read()
src = src.replace("OWPersonaje.glb", "OWPersonaje_todo.glb").replace("catalogo.json", "catalogo_todo.json")
src = src.replace('"#7a4a30"]', '"#7a4a30", "#e8873a"]')
src = src.replace("(rig, socket, *PARTS.values())", "(rig, socket, grip, *PARTS.values())")
exec(compile(src, "char_export.py", "exec"), g)
print("EXPORT", g["EXPORT_INFO"])
