"""Muestra en Blender: los 10 personajes en dos filas, animandose juntos.

Se ejecuta tras la construccion, la exportacion y char_demo.py.
"""
import bpy

LOOKS = [  # cabeza, torso, piernas, zapatos, accesorio
    ("mantis", "guayabera", "cargo", "huaraches", "ninguno"),
    ("queso", "polo", "mezclilla", "tenis", "mochila"),
    ("taco", "hawaiana", "shorts", "payaso", "ninguno"),
    ("concha", "mandil", "pijama", "pantuflas", "ninguno"),
    ("luchador", "supergodin", "charro", "botas", "capa"),
    ("tiburon", "saco", "vestir", "patines", "cangurera"),
    ("taza", "camisa", "vestir", "vestir", "ninguno"),
    ("cactus", "sudadera", "cargo", "botas", "garrafon"),
    ("alien", "camisa", "mezclilla", "tenis", "armadura"),
    ("foco", "jersey", "deportivo", "tenis", "alas"),
    ("chino", "sudadera", "deportivo", "botas", "ninguno"),
    ("chongo", "saco", "falda", "vestir", "ninguno"),
]
rig = bpy.data.objects["Personaje"]


def tint(cat, pid):
    color = [e for e in CATALOG[cat] if e[0] == pid][0][3]
    name = f"tela_{cat}_{pid}"
    return bpy.data.materials.get(name) or new_mat(name, lin(color))


def copy_tree(o, parent, made):
    new = o.copy()                      # comparte malla y animacion
    bpy.context.scene.collection.objects.link(new)
    if parent:
        new.parent = parent
        new.matrix_parent_inverse = o.matrix_parent_inverse.copy()
    made[o.name] = new
    for child in o.children:
        copy_tree(child, new, made)
    return new


def dress(parts_by_name, look):
    wanted = {f"{PREFIX[c]}_{p}": (c, p)
              for c, p in zip(("cabeza", "torso", "piernas", "zapatos",
                              "accesorio"), look)}
    for name, o in parts_by_name.items():
        if not name.startswith(tuple(PREFIX.values())):
            continue
        show = name in wanted
        o.hide_set(not show)
        o.hide_render = not show
        color = show and [e for e in CATALOG[wanted[name][0]]
                          if e[0] == wanted[name][1]][0][3]
        if color:
            for slot in o.material_slots:
                if slot.material and slot.material.name.startswith("tela"):
                    slot.link = "OBJECT"
                    slot.material = tint(*wanted[name])


people = [(rig, {o.name: o for o in rig.children})]
for _ in LOOKS[1:]:
    made = {}
    new = copy_tree(rig, None, made)
    for o in made.values():
        for m in getattr(o, "modifiers", []):
            if m.type == "ARMATURE":
                m.object = new
    people.append((new, made))
for i, ((person, parts), look) in enumerate(zip(people, LOOKS)):
    dress(parts, look)
    person.delta_location = ((i % 6 - 2.5) * 1.0 + (i // 6) * 0.5,
                             (i // 6) * 1.4, 0)
    person.show_in_front = False
    if i:
        person.name = f"Personaje_{look[0]}"
        person.hide_set(True)
rig.hide_set(True)
