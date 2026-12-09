"""Biblioteca de objetos para prop hunt (OWProps.glb + props.json).

Se ejecuta en el mismo namespace que level_build.py corrido con PH=True:
usa las mismas funciones que el edificio, asi que los disfraces son
identicos a los muebles.
"""
import contextlib
import io
import json

import bpy
from mathutils import Vector

F = {**globals(), **ORIG}               # funciones originales de muebles


def f(name):
    return ORIG.get(name) or globals()[name]


def chair_c(color):
    return lambda: f("chair")(0, 0, 0, color)


def sofa_c(color):
    return lambda: f("sofa")(0, 0, 0, color, 2.0)


# id: (nombre, constructor, tipo de lugar)
#   "libre" en medio, "pared" de espaldas a un muro, "colgado" del techo
CATALOG = {
    "silla_azul": ("Silla azul", chair_c("tela_azul"), "libre"),
    "silla_roja": ("Silla roja", chair_c("tela_roja"), "libre"),
    "silla_verde": ("Silla verde", chair_c("tela_verde"), "libre"),
    "silla_negra": ("Silla negra", chair_c("tela_negra"), "libre"),
    "escritorio": ("Escritorio", lambda: f("desk")(0, 0, 0), "libre"),
    "escritorio_mampara": ("Cubículo", lambda: f("desk")(
        0, 0, 0, partition="mampara_gris"), "libre"),
    "escritorio_volcado": ("Escritorio volcado",
                           lambda: f("flipped_desk")(0, 0, 0), "libre"),
    "mesa": ("Mesa", lambda: f("table")(0, 0, 1.6, 0.9), "libre"),
    "banco": ("Mesa de trabajo", lambda: f("workbench")(0, 0), "pared"),
    "archivero": ("Archivero", lambda: f("cabinet")(0, 0), "pared"),
    "librero": ("Librero", lambda: f("shelf")(0, 0), "pared"),
    "casilleros": ("Casilleros", lambda: f("lockers")(0, 0, 0), "pared"),
    "maquina": ("Máquina expendedora", lambda: f("vending")(0, 0, 0),
                "pared"),
    "impresora": ("Impresora", lambda: f("printer")(0, 0), "pared"),
    "garrafon": ("Garrafón", lambda: f("water_cooler")(0, 0), "pared"),
    "sofa_rojo": ("Sillón rojo", sofa_c("tela_roja"), "pared"),
    "sofa_azul": ("Sillón azul", sofa_c("tela_azul"), "pared"),
    "sofa_negro": ("Sillón negro", sofa_c("tela_negra"), "pared"),
    "planta": ("Planta", lambda: f("plant")(0, 0, 1.0), "libre"),
    "planta_grande": ("Planta grande", lambda: f("plant")(0, 0, 1.35),
                      "libre"),
    "bote": ("Bote de basura", lambda: f("trash")(0, 0), "libre"),
    "caja": ("Caja", lambda: f("crate")(0, 0, 0, 0.65), "libre"),
    "caja_grande": ("Caja grande", lambda: f("crate")(0, 0, 0, 0.9),
                    "libre"),
    "tarima": ("Tarima de cajas", lambda: f("box_tower")(0, 0, 0), "libre"),
    "hojas": ("Cajas de hojas", lambda: f("paper_bunker")(0, 0, 0), "libre"),
    "papeles": ("Torre de papeles", lambda: f("paper_pile")(0, 0), "libre"),
    "carpetas": ("Muro de carpetas", lambda: f("binder_wall")(0, 0, 5, 4),
                 "libre"),
    "pizarron": ("Pizarrón", lambda: f("whiteboard")(0, 0, 0), "libre"),
    "rollos": ("Trinchera de rollos", lambda: f("tp_barricade")(0, 0, 6, 3),
               "libre"),
    "cono_mojado": ("Piso mojado", lambda: f("wet_floor")(0, 0), "libre"),
    "escoba": ("Escoba", lambda: f("broom")(0, 0, lean=0), "libre"),
    "trapeador": ("Cubeta y trapeador", lambda: f("mop_bucket")(0, 0),
                  "libre"),
    "escalera": ("Escalera de mano", lambda: f("ladder")(0, 0), "pared"),
    "tambo": ("Tambo", lambda: f("barrel")(0, 0, "azul"), "libre"),
    "tambo_rojo": ("Tambo rojo", lambda: f("barrel")(0, 0, "rojo"), "libre"),
    "sello": ("Sello gigante", lambda: f("giant_stamp")(0, 0), "libre"),
    "poste": ("Postes de fila", lambda: f("stanchion")(-0.55, 0, 0.55, 0),
              "libre"),
    "rack": ("Rack de servidor", lambda: f("rack")(0, 0), "pared"),
    "monitor_caja": ("Monitor en caja", lambda: f("crate_monitor")(0, 0),
                     "libre"),
    "pizza": ("Torre de pizzas", lambda: f("pizza_tower")(0, 0, 12), "libre"),
    "pastel": ("Pastel", lambda: f("cake_table")(0, 0), "libre"),
    "pinata": ("Piñata", lambda: f("pinata")(0, 0, 2.35), "colgado"),
    "bandera": ("Bandera blanca", lambda: f("white_flag")(0, 0), "libre"),
    "costal": ("Costal del jefe", lambda: f("punching_bag")(0, 0), "libre"),
    "globo": ("Globo terráqueo", lambda: f("globe")(0, 0), "libre"),
}

# cuantos objetos por piso y que tanto sale cada uno (peso)
COMUN = {"caja": 3, "bote": 3, "planta": 3, "silla_azul": 2, "garrafon": 1,
         "impresora": 1, "papeles": 2, "archivero": 2, "caja_grande": 1,
         "tarima": 1, "maquina": 1, "planta_grande": 1}
THEMES = [
    {"banco": 3, "escoba": 5, "trapeador": 4, "cono_mojado": 4, "escalera": 2,
     "tambo": 3, "tambo_rojo": 2, "rollos": 2, "librero": 2},
    {"escritorio_mampara": 5, "silla_verde": 4, "carpetas": 4, "papeles": 5,
     "archivero": 4, "poste": 1, "librero": 2, "hojas": 3},
    {"escritorio": 5, "silla_azul": 4, "archivero": 5, "sello": 2,
     "poste": 4, "sofa_azul": 2, "pizarron": 2, "casilleros": 2},
    {"sofa_rojo": 3, "silla_roja": 5, "pastel": 1, "pinata": 3,
     "bandera": 2, "costal": 1, "rollos": 3, "escritorio": 3,
     "carpetas": 2},
    {"rack": 5, "silla_negra": 5, "escritorio": 4, "monitor_caja": 4,
     "pizza": 4, "casilleros": 2, "pizarron": 2},
    {"sofa_negro": 3, "silla_roja": 3, "poste": 3, "globo": 1,
     "librero": 3, "rollos": 1, "mesa": 2, "escritorio_volcado": 2},
]
PER_FLOOR = 46

# ------------------------------------------------------------- construccion
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
lib_objects, props = [], []
set_floor(0)
for pid, (label, build, place) in CATALOG.items():
    buckets.clear()
    colliders.clear()
    rng.seed(len(props) + 100)
    build()
    verts, faces, mats, uvs, smooth = [], [], [], [], []
    for (_, mat), (v, fs, uv, sm) in buckets.items():
        if not fs:
            continue
        base = len(verts)
        verts += [Vector(p) for p in v]
        for face, u, s in zip(fs, uv, sm):
            faces.append([base + i for i in face])
            mats.append(mat)
            uvs.append(u)
            smooth.append(s)
    lo = [min(v[i] for v in verts) for i in range(3)]
    hi = [max(v[i] for v in verts) for i in range(3)]
    shift = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2,
                    0 if place == "colgado" else lo[2]))
    verts = [v - shift for v in verts]
    me = bpy.data.meshes.new(f"Prop_{pid}")
    me.from_pydata(verts, [], faces)
    names = sorted(set(mats))
    for n in names:
        me.materials.append(material(n))
    layer = me.uv_layers.new(name="UVMap")
    k = 0
    for poly, face, mat, u, s in zip(me.polygons, faces, mats, uvs, smooth):
        poly.material_index = names.index(mat)
        poly.use_smooth = s
        for i in range(len(face)):
            if u:
                layer.data[k].uv = u[i]
            elif mat in textures:
                p = verts[face[i]]
                layer.data[k].uv = (p.x / 2, p.y / 2)
            k += 1
    o = bpy.data.objects.new(f"Prop_{pid}", me)
    scene.collection.objects.link(o)
    lib_objects.append(o)
    base_y = lo[2] - shift.z
    props.append({
        "id": pid, "nombre": label, "nodo": o.name, "lugar": place,
        "tam": [round(hi[0] - lo[0], 3), round(hi[2] - lo[2], 3),
                round(hi[1] - lo[1], 3)],
        "base": round(base_y, 3),
    })

bpy.ops.object.select_all(action="DESELECT")
for o in lib_objects:
    o.select_set(True)
with contextlib.redirect_stdout(io.StringIO()):
    bpy.ops.export_scene.gltf(
        filepath=f"{EXP}/OWProps.glb", export_format="GLB",
        use_selection=True, export_yup=True, export_animations=False,
        export_image_format="WEBP", export_image_quality=88)

themes = []
for t in THEMES:
    w = dict(COMUN)
    for k, v in t.items():
        w[k] = w.get(k, 0) + v * 2
    themes.append(w)
with open(f"{EXP}/props.json", "w") as fh:
    json.dump({"porPiso": PER_FLOOR, "pisos": themes, "props": props}, fh,
              ensure_ascii=False, indent=1)

# en el .blend quedan acomodados en cuadricula para verlos
for i, o in enumerate(lib_objects):
    o.location = ((i % 9) * 2.4, -(i // 9) * 2.4, 0)
PROPS_RESULT = {"props": len(props),
                "tris": sum(len(p.vertices) - 2 for o in lib_objects
                            for p in o.data.polygons)}
