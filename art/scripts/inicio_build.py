"""Escena de la pantalla inicial: rincón de oficina con escritorio, silla, teléfono de cable, objetos y el anaquel de cajones del menú.

Ejes de Blender: X a la derecha, Y hacia el fondo, Z arriba; la cámara del juego está en -Y mirando a +Y.
Nodos con nombre que el cliente usa: Anaquel, Cajon_1..Cajon_5 (cada uno con su origen en el centro de su frente, se desliza hacia -Y),
Auricular (el teléfono en la mano; se mueve por código), Telefono_Base, Silla, Escritorio, Cuenta_Cable (punto del que sale el cable).
Exporta art/export/OWInicio.glb

    "C:/Users/Dev/Tools/Blender-5.2.1/blender-5.2.1-windows-x64/blender.exe" -b --factory-startup -P art/scripts/inicio_build.py

Luego se copia a assets/optimized/home/inicio.glb.
"""
import math
import os
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "art", "export", "OWInicio.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)

_mats = {}


def mat(name, color, metal=0.0, rough=0.6, emit=0.0):
    key = (name, color, metal, rough, emit)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    m.diffuse_color = (*color, 1)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    _mats[key] = m
    return m


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def box(name, size, loc, material, bevel=0.0, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        m = o.modifiers.new("b", "BEVEL")
        m.width = bevel
        m.segments = 3
        m.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier="b")
        smooth(o)
    o.data.materials.append(material)
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


def cyl(name, radius, depth, loc, material, rot=(0, 0, 0), verts=24, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(material)
    smooth(o)
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


def sphere(name, radius, loc, material, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=16, ring_count=10)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(material)
    smooth(o)
    return o


def empty(name, loc):
    o = bpy.data.objects.new(name, None)
    o.location = loc
    bpy.context.collection.objects.link(o)
    return o


def group(name, loc, children):
    g = empty(name, loc)
    bpy.context.view_layer.update()
    for c in children:
        keep = c.matrix_world.copy()
        c.parent = g
        c.matrix_world = keep
    return g


# ---------------------------------------------------------------- materiales
PISO = mat("Inicio_alfombra", (0.37, 0.45, 0.55), 0, 0.95)
PARED = mat("Inicio_pared", (0.83, 0.77, 0.63), 0, 0.9)
ZOCALO = mat("Inicio_zocalo", (0.62, 0.56, 0.45), 0, 0.8)
TECHO = mat("Inicio_techo", (0.86, 0.85, 0.8), 0, 0.9)
LAMPARA = mat("Inicio_lampara", (1.0, 0.98, 0.9), 0, 0.5, emit=3.0)
VENTANA = mat("Inicio_ventana", (0.78, 0.9, 1.0), 0, 0.4, emit=2.2)
PERSIANA = mat("Inicio_persiana", (0.88, 0.86, 0.8), 0, 0.7)
MARCO = mat("Inicio_marco", (0.9, 0.88, 0.82), 0, 0.6)
MAMPARA = mat("Inicio_mampara", (0.62, 0.66, 0.66), 0, 0.95)
CORCHO = mat("Inicio_corcho", (0.72, 0.55, 0.36), 0, 0.95)
MADERA = mat("Inicio_madera", (0.78, 0.55, 0.32), 0, 0.55)
METAL = mat("Inicio_metal", (0.45, 0.47, 0.5), 0.8, 0.35)
NEGRO = mat("Inicio_negro", (0.04, 0.045, 0.05), 0.1, 0.4)
PANTALLA = mat("Inicio_pantalla", (0.05, 0.1, 0.16), 0, 0.15, emit=0.5)
CREMA = mat("Inicio_crema", (0.88, 0.84, 0.72), 0, 0.5)
CARTON = mat("Inicio_carton", (0.72, 0.55, 0.36), 0, 0.85)
SILLA_TELA = mat("Inicio_silla", (0.17, 0.19, 0.22), 0, 0.85)
BLANCO = mat("Inicio_blanco", (0.93, 0.94, 0.95), 0, 0.5)
AGUA = mat("Inicio_agua", (0.55, 0.8, 0.95), 0, 0.15)
MACETA = mat("Inicio_maceta", (0.7, 0.36, 0.22), 0, 0.7)
HOJA = mat("Inicio_hoja", (0.22, 0.52, 0.25), 0, 0.7)
TAZA = mat("Inicio_taza", (0.98, 0.96, 0.9), 0, 0.3)
AMARILLO = mat("Inicio_nota_amarilla", (1.0, 0.85, 0.25), 0, 0.8)
ROSA = mat("Inicio_nota_rosa", (0.98, 0.5, 0.65), 0, 0.8)
VERDE_N = mat("Inicio_nota_verde", (0.55, 0.85, 0.5), 0, 0.8)
PAPEL = mat("Inicio_papel", (0.96, 0.95, 0.92), 0, 0.9)
GRAPADORA = mat("Inicio_grapadora", (0.1, 0.1, 0.12), 0.2, 0.4)
GRAPADORA_ROJA = mat("Inicio_grapadora_pala", (0.75, 0.15, 0.12), 0, 0.4)

# ---------------------------------------------------------------- cuarto
box("Piso", (25, 12, 0.1), (5.5, 2.5, -0.05), PISO)
box("Pared_fondo", (25, 0.2, 3.3), (5.5, 6.1, 1.65), PARED)
box("Pared_izq", (0.2, 12, 3.3), (-7.0, 2.5, 1.65), PARED)
box("Pared_der", (0.2, 12, 3.3), (18.0, 2.5, 1.65), PARED)
box("Zocalo_fondo", (25, 0.05, 0.14), (5.5, 5.97, 0.07), ZOCALO)
box("Techo", (25, 12, 0.1), (5.5, 2.5, 3.3), TECHO)
for i, x in enumerate((-4.5, -1.2, 2.2, 5.4, 8.8, 12.2, 15.6)):
    box(f"Lampara_{i}", (1.4, 0.55, 0.04), (x, 2.6, 3.24), LAMPARA)
    box(f"Lampara_marco_{i}", (1.5, 0.65, 0.03), (x, 2.6, 3.26), MARCO)

# ventanas con persiana en la pared del fondo
for i, x in enumerate((-5.0, -2.6)):
    box(f"Ventana_{i}", (1.6, 0.04, 1.35), (x, 5.97, 1.95), VENTANA)
    for k in range(9):
        box(f"Persiana_{i}_{k}", (1.62, 0.025, 0.045), (x, 5.93, 2.55 - k * 0.04 + 0.1), PERSIANA)
    box(f"Ventana_marco_{i}", (1.74, 0.05, 1.49), (x, 5.99, 1.95), MARCO)
    box(f"Ventana_hueco_{i}", (1.6, 0.03, 1.35), (x, 5.985, 1.95), VENTANA)

# pizarrón blanco a la derecha y notas en la pared
box("Pizarron", (1.5, 0.04, 1.0), (4.9, 5.97, 1.7), BLANCO, 0.01)
box("Pizarron_marco", (1.58, 0.03, 1.08), (4.9, 5.99, 1.7), METAL)
for i, (x, z, m) in enumerate(((-3.8, 1.5, AMARILLO), (-3.6, 1.2, ROSA), (-1.4, 1.8, AMARILLO), (-1.1, 1.45, VERDE_N), (-0.6, 2.0, ROSA))):
    box(f"Nota_pared_{i}", (0.12, 0.01, 0.12), (x, 5.97, z), m, rot=(0, math.radians(i * 7 - 10), 0))

# mamparas de cubículo
box("Mampara_A", (3.4, 0.1, 1.55), (-3.6, 4.4, 0.78), MAMPARA, 0.02)
box("Mampara_A_tablero", (1.0, 0.02, 0.6), (-4.4, 4.33, 1.1), CORCHO)
box("Mampara_B", (0.1, 2.4, 1.55), (-1.5, 3.4, 0.78), MAMPARA, 0.02)
box("Mampara_B_tablero", (0.02, 0.9, 0.6), (-1.44, 3.1, 1.1), CORCHO)
for i, (y, z, m) in enumerate(((2.9, 1.2, AMARILLO), (3.3, 1.0, ROSA), (3.2, 1.35, VERDE_N))):
    box(f"Nota_mampara_{i}", (0.01, 0.1, 0.1), (-1.43, y, z), m)
box("Mampara_C", (0.1, 2.2, 1.55), (-6.2, 3.6, 0.78), MAMPARA, 0.02)

# ---------------------------------------------------------------- escritorio
DESK_Z = 0.74
top = box("Escritorio_tapa", (2.5, 0.9, 0.05), (-2.1, 0.55, DESK_Z), MADERA, 0.008)
side_l = box("Escritorio_lado_izq", (0.05, 0.85, 0.72), (-3.3, 0.55, DESK_Z / 2), METAL)
side_l.name = "Escritorio_lado_izq"
box("Escritorio_cajonera", (0.5, 0.8, 0.7), (-1.0, 0.58, 0.36), METAL, 0.01)
for k in range(3):
    box(f"Escritorio_cajonera_cajon_{k}", (0.46, 0.02, 0.2), (-1.0, 0.17, 0.12 + k * 0.23), MAMPARA, 0.004)
    box(f"Escritorio_cajonera_tirador_{k}", (0.14, 0.02, 0.02), (-1.0, 0.14, 0.15 + k * 0.23), NEGRO)
box("Escritorio_travesaño", (2.5, 0.04, 0.3), (-2.1, 0.95, 0.55), METAL)
CANTO = mat("Inicio_madera_canto", (0.34, 0.2, 0.11), 0, 0.6)
ACERO = mat("Inicio_acero", (0.8, 0.82, 0.86), 0.7, 0.3)
box("Escritorio_canto_frente", (2.52, 0.014, 0.042), (-2.1, 0.098, DESK_Z), CANTO, 0.004)
box("Escritorio_canto_der", (0.014, 0.9, 0.042), (-0.845, 0.55, DESK_Z), CANTO, 0.004)
box("Escritorio_faldon", (2.0, 0.025, 0.07), (-2.25, 0.16, DESK_Z - 0.065), METAL, 0.006)
box("Escritorio_lado_marco", (0.008, 0.66, 0.5), (-3.27, 0.55, 0.36), MAMPARA, 0.004)
for i, x in enumerate((-3.3, -1.22, -0.78)):
    cyl(f"Escritorio_nivelador_{i}", 0.035, 0.025, (x, 0.2, 0.013), NEGRO, verts=12)
for k in range(3):
    z = 0.12 + k * 0.23
    box(f"Escritorio_tirador_brillo_{k}", (0.13, 0.008, 0.008), (-1.0, 0.128, z + 0.036), ACERO, 0.002)
    box(f"Escritorio_portanombre_{k}", (0.09, 0.006, 0.035), (-1.13, 0.155, z - 0.035), ACERO, 0.002)
    box(f"Escritorio_portanombre_papel_{k}", (0.07, 0.006, 0.022), (-1.13, 0.151, z - 0.035), PAPEL)
cyl("Escritorio_cerradura", 0.018, 0.012, (-0.85, 0.155, 0.64), ACERO, rot=(math.radians(90), 0, 0), verts=12)
cyl("Escritorio_pasacables", 0.045, 0.006, (-2.55, 0.85, DESK_Z + 0.027), NEGRO, verts=16)
desk = group("Escritorio", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Escritorio_")])

# monitor (de lado a la izquierda del escritorio, con la pantalla hacia +X)
box("Monitor_base", (0.24, 0.2, 0.025), (-2.95, 0.55, DESK_Z + 0.03), NEGRO, 0.005)
box("Monitor_cuello", (0.05, 0.05, 0.22), (-2.95, 0.55, DESK_Z + 0.15), NEGRO)
box("Monitor_marco", (0.06, 0.62, 0.38), (-2.95, 0.55, DESK_Z + 0.4), NEGRO, 0.012)
box("Monitor_pantalla", (0.01, 0.56, 0.32), (-2.915, 0.55, DESK_Z + 0.4), PANTALLA)
monitor = group("Monitor", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Monitor_")])

# teclado y ratón
box("Teclado", (0.44, 0.15, 0.02), (-2.15, 0.35, DESK_Z + 0.04), NEGRO, 0.005)
for r in range(3):
    box(f"Teclado_teclas_{r}", (0.4, 0.035, 0.012), (-2.15, 0.31 + r * 0.04, DESK_Z + 0.055), mat("Inicio_teclas", (0.2, 0.21, 0.23), 0, 0.5), 0.003)
box("Raton", (0.06, 0.1, 0.03), (-1.6, 0.4, DESK_Z + 0.04), NEGRO, 0.012)

# taza con carita feliz (disco amarillo al frente), grapadora, notas y papeles
cyl("Taza_cuerpo", 0.05, 0.1, (-2.8, 0.25, DESK_Z + 0.075), TAZA)
cyl("Taza_cafe", 0.042, 0.005, (-2.8, 0.25, DESK_Z + 0.125), mat("Inicio_cafe", (0.22, 0.12, 0.07), 0, 0.3))
bpy.ops.mesh.primitive_torus_add(location=(-2.745, 0.25, DESK_Z + 0.075), rotation=(0, 0, 0), major_radius=0.03, minor_radius=0.008, major_segments=16, minor_segments=8)
t = bpy.context.active_object
t.name = "Taza_asa"
t.rotation_euler = (math.radians(90), 0, 0)
t.scale = (1, 1, 1.3)
t.data.materials.append(TAZA)
smooth(t)
cyl("Taza_cara", 0.028, 0.004, (-2.8, 0.2, DESK_Z + 0.075), mat("Inicio_carita", (1.0, 0.82, 0.15), 0, 0.5), rot=(math.radians(90), 0, 0))
group("Taza", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Taza_")])

box("Grapadora_base", (0.16, 0.04, 0.02), (-1.55, 0.2, DESK_Z + 0.035), GRAPADORA, 0.005)
box("Grapadora_brazo", (0.15, 0.04, 0.025), (-1.55, 0.2, DESK_Z + 0.06), GRAPADORA, 0.008, rot=(0, math.radians(-4), 0))
box("Grapadora_pala", (0.05, 0.03, 0.012), (-1.64, 0.2, DESK_Z + 0.078), GRAPADORA_ROJA)
group("Grapadora", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Grapadora_")])

for i, (x, y, m, a) in enumerate(((-2.45, 0.2, AMARILLO, 8), (-2.3, 0.18, ROSA, -12), (-3.1, 0.3, AMARILLO, 20))):
    box(f"Nota_escritorio_{i}", (0.08, 0.08, 0.004), (x, y, DESK_Z + 0.03 + i * 0.004), m, rot=(0, 0, math.radians(a)))
for i, (x, y, a) in enumerate(((-2.0, 0.55, 6), (-1.9, 0.52, -9), (-2.1, 0.5, 14))):
    box(f"Papel_{i}", (0.21, 0.297, 0.003), (x, y, DESK_Z + 0.028 + i * 0.003), PAPEL, rot=(0, 0, math.radians(a)))
box("Lapiz", (0.17, 0.008, 0.008), (-1.75, 0.2, DESK_Z + 0.032), mat("Inicio_lapiz", (0.95, 0.75, 0.15), 0, 0.5), rot=(0, 0, math.radians(25)))

# ---------------------------------------------------------------- teléfono de escritorio con cable
TEL = mat("Inicio_telefono", (0.9, 0.86, 0.74), 0, 0.4)
TEL_BOT = mat("Inicio_telefono_botones", (0.3, 0.3, 0.32), 0, 0.5)
px, py, pz = -1.35, 0.7, DESK_Z + 0.03
box("Telefono_cuerpo", (0.24, 0.26, 0.06), (px, py, pz + 0.015), TEL, 0.018)
box("Telefono_inclinado", (0.22, 0.14, 0.05), (px, py - 0.07, pz + 0.05), TEL, 0.018, rot=(math.radians(-14), 0, 0))
for r in range(4):
    for c in range(3):
        cyl(f"Telefono_boton_{r}{c}", 0.0075, 0.005, (px - 0.035 + c * 0.035, py - 0.04 - r * 0.027, pz + 0.092 - r * 0.0065), TEL_BOT, rot=(math.radians(-14), 0, 0), verts=10)
# soportes de la horquilla (donde descansa el auricular)
box("Telefono_soporte_izq", (0.035, 0.12, 0.045), (px - 0.095, py + 0.07, pz + 0.075), TEL, 0.012)
box("Telefono_soporte_der", (0.035, 0.12, 0.045), (px + 0.095, py + 0.07, pz + 0.075), TEL, 0.012)
group("Telefono_Base", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Telefono_")])
empty("Cuenta_Cable", (px + 0.11, py + 0.02, pz + 0.04))

# Auricular con su mano (en su propio origen, largo en X; el oído hacia +X y la bocina hacia -X; las dos puntas hacia +Z).
# La mano agarra el mango desde el lado -Z: la muñeca queda en (0, -0.075, -0.032) y el antebrazo llega desde -Y.
hs = []
hs.append(box("Auricular_mango", (0.2, 0.034, 0.03), (0, 0, 0), TEL, 0.013))
hs.append(box("Auricular_oido", (0.075, 0.056, 0.05), (0.112, 0, 0.014), TEL, 0.02, rot=(0, math.radians(16), 0)))
hs.append(box("Auricular_boca", (0.075, 0.056, 0.05), (-0.112, 0, 0.014), TEL, 0.02, rot=(0, math.radians(-16), 0)))
hs.append(cyl("Auricular_almohadilla", 0.024, 0.01, (0.118, 0, 0.04), NEGRO, rot=(0, math.radians(16), 0), verts=18))
hs.append(cyl("Auricular_rejilla", 0.02, 0.007, (-0.118, 0, 0.04), TEL_BOT, rot=(0, math.radians(-16), 0), verts=18))
for k in range(4):
    hs.append(cyl(f"Auricular_agujero_{k}", 0.003, 0.004, (-0.106 - k * 0.0055, 0, 0.0445), NEGRO, rot=(0, math.radians(-16), 0), verts=8))

PIEL = mat("Inicio_piel", (0.69, 0.35, 0.2), 0, 0.55)
from mathutils import Vector


def hueso(name, a, b, r):
    """Cilindro redondeado entre dos puntos (un dedo, un trozo de muñeca)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, location=(a + b) / 2, vertices=12)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    bpy.ops.object.transform_apply(rotation=True)
    o.data.materials.append(PIEL)
    smooth(o)
    return o


def dedo(name, puntos, r):
    partes = []
    for i in range(len(puntos) - 1):
        partes.append(hueso(f"{name}_{i}", puntos[i], puntos[i + 1], r * (1 - 0.06 * i)))
    for i, pt in enumerate(puntos):
        partes.append(sphere(f"{name}_n{i}", r * (1 - 0.06 * min(i, len(puntos) - 2)) * 1.02, pt, PIEL))
    return partes


# palma y muñeca
hs.append(box("Mano_palma", (0.088, 0.088, 0.03), (0, -0.026, -0.033), PIEL, 0.012))
hs.append(hueso("Mano_muneca", (0, -0.07, -0.032), (0, -0.14, -0.034), 0.027))
# cuatro dedos que rodean el mango por el lado +Y y vuelven sobre la cara +Z
for k, x in enumerate((-0.033, -0.011, 0.011, 0.033)):
    largo = (1.0, 1.08, 1.0, 0.86)[k]
    hs += dedo(f"Mano_dedo_{k}", [(x, 0.016, -0.034), (x, 0.047 * largo, -0.033), (x, 0.062 * largo, -0.009), (x, 0.05 * largo, 0.022), (x, 0.026, 0.034)], 0.0102)
# pulgar: sale del costado de la palma y cruza sobre los dedos
hs += dedo("Mano_pulgar", [(-0.046, -0.04, -0.03), (-0.056, -0.005, -0.02), (-0.05, 0.03, 0.002), (-0.036, 0.034, 0.03), (-0.016, 0.028, 0.04)], 0.0125)
group("Auricular", (0, 0, 0), hs)

# ---------------------------------------------------------------- silla
sx, sy = -2.1, 1.2
SEAT = 0.47
box("Silla_asiento", (0.5, 0.5, 0.07), (sx, sy, SEAT), SILLA_TELA, 0.03)
box("Silla_respaldo", (0.46, 0.07, 0.5), (sx, sy + 0.27, SEAT + 0.33), SILLA_TELA, 0.03, rot=(math.radians(-6), 0, 0))
box("Silla_soporte", (0.05, 0.05, 0.3), (sx, sy + 0.24, SEAT + 0.12), METAL)
cyl("Silla_pistón", 0.025, 0.3, (sx, sy, SEAT / 2 + 0.06), METAL)
for k in range(5):
    a = math.radians(72 * k + 18)
    bx, by = sx + math.cos(a) * 0.22, sy + math.sin(a) * 0.22
    box(f"Silla_pata_{k}", (0.28, 0.035, 0.03), (sx + math.cos(a) * 0.12, sy + math.sin(a) * 0.12, 0.08), METAL, rot=(0, 0, a))
    cyl(f"Silla_rueda_{k}", 0.03, 0.025, (bx, by, 0.035), NEGRO, rot=(math.radians(90), 0, a + math.radians(90)), verts=12)
box("Silla_brazo_izq", (0.05, 0.3, 0.04), (sx - 0.27, sy + 0.05, SEAT + 0.2), NEGRO, 0.012)
box("Silla_brazo_der", (0.05, 0.3, 0.04), (sx + 0.27, sy + 0.05, SEAT + 0.2), NEGRO, 0.012)
group("Silla", (sx, sy, 0), [o for o in bpy.data.objects if o.name.startswith("Silla_")])

def torno(name, perfil, loc, material, verts=28):
    """Pieza de revolución: `perfil` es una lista de (radio, altura) de abajo hacia arriba."""
    cara, pts = [], []
    for r, z in perfil:
        pts += [(r * math.cos(2 * math.pi * k / verts), r * math.sin(2 * math.pi * k / verts), z) for k in range(verts)]
    for i in range(len(perfil) - 1):
        for k in range(verts):
            a, b = i * verts + k, i * verts + (k + 1) % verts
            cara.append((a, b, b + verts, a + verts))
    cara.append(tuple(reversed(range(verts))))
    cara.append(tuple(range((len(perfil) - 1) * verts, len(perfil) * verts)))
    malla = bpy.data.meshes.new(name)
    malla.from_pydata(pts, [], cara)
    o = bpy.data.objects.new(name, malla)
    o.location = loc
    bpy.context.collection.objects.link(o)
    malla.materials.append(material)
    smooth(o)
    return o


def cristal(name, color, alpha, rough=0.15):
    m = mat(name, color, 0.0, rough)
    m.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = alpha
    return m


def garrafon(n, x, y):
    """Despachador de agua con su garrafón boca abajo, llaves, charola, vasos y rejilla. El frente mira a -Y."""
    cuerpo = mat("Inicio_despachador", (0.9, 0.91, 0.93), 0.05, 0.4)
    gris = mat("Inicio_despachador_gris", (0.36, 0.4, 0.46), 0.1, 0.45)
    azul = mat("Inicio_llave_azul", (0.04, 0.22, 0.85), 0, 0.3)
    rojo = mat("Inicio_llave_roja", (0.85, 0.05, 0.04), 0, 0.3)
    agua = cristal("Inicio_agua_garrafon", (0.03, 0.36, 0.85), 0.82, 0.08)
    plastico = cristal("Inicio_garrafon_plastico", (0.35, 0.7, 0.98), 0.34, 0.08)
    brillo = mat("Inicio_garrafon_brillo", (0.92, 0.97, 1.0), 0.0, 0.1)
    f = y - 0.2  # cara del frente
    # mueble: zoclo, cuerpo, hueco de las llaves y tapa
    box(f"{n}_zoclo", (0.4, 0.38, 0.07), (x, y, 0.035), gris, 0.012)
    box(f"{n}_cuerpo_bajo", (0.42, 0.4, 0.5), (x, y, 0.32), cuerpo, 0.03)
    box(f"{n}_cuerpo_fondo", (0.42, 0.28, 0.27), (x, y + 0.06, 0.7), cuerpo, 0.01)
    for dx in (-0.19, 0.19):
        box(f"{n}_costado_{dx}", (0.04, 0.12, 0.27), (x + dx, y - 0.14, 0.7), cuerpo, 0.012)
    box(f"{n}_hueco", (0.34, 0.01, 0.27), (x, y - 0.083, 0.7), gris)
    box(f"{n}_cabeza", (0.42, 0.4, 0.12), (x, y, 0.89), cuerpo, 0.035)
    box(f"{n}_franja", (0.36, 0.008, 0.035), (x, f - 0.002, 0.89), azul, 0.003)
    for i, m in enumerate((azul, rojo)):
        cyl(f"{n}_foco_{i}", 0.012, 0.012, (x + 0.1 + i * 0.04, f - 0.008, 0.925), m, rot=(math.radians(90), 0, 0), verts=12)
    # llaves con su palanca
    for dx, m in ((-0.085, azul), (0.085, rojo)):
        cyl(f"{n}_llave_base_{dx}", 0.028, 0.07, (x + dx, y - 0.115, 0.79), m, rot=(math.radians(90), 0, 0), verts=16)
        cyl(f"{n}_llave_boquilla_{dx}", 0.013, 0.05, (x + dx, y - 0.14, 0.76), gris, verts=12)
        box(f"{n}_llave_palanca_{dx}", (0.055, 0.02, 0.05), (x + dx, y - 0.165, 0.805), m, 0.009, rot=(math.radians(-18), 0, 0))
    # charola con rejilla
    box(f"{n}_charola", (0.34, 0.13, 0.035), (x, f - 0.02, 0.575), gris, 0.01)
    for i in range(7):
        box(f"{n}_rejilla_{i}", (0.016, 0.11, 0.008), (x - 0.12 + i * 0.04, f - 0.02, 0.597), cuerpo, 0.002)
    # puerta del gabinete, manija, etiqueta y ventilas
    box(f"{n}_puerta", (0.34, 0.012, 0.34), (x, f - 0.002, 0.31), mat("Inicio_despachador_puerta", (0.8, 0.83, 0.87), 0.1, 0.35), 0.005)
    box(f"{n}_manija", (0.02, 0.022, 0.12), (x + 0.12, f - 0.018, 0.34), gris, 0.006)
    box(f"{n}_etiqueta", (0.15, 0.006, 0.07), (x - 0.04, f - 0.01, 0.4), azul, 0.003)
    sphere(f"{n}_gota", 0.018, (x - 0.085, f - 0.014, 0.4), brillo, (1, 0.25, 1.3))
    for i in range(4):
        box(f"{n}_ventila_{i}", (0.22, 0.006, 0.01), (x, f - 0.01, 0.17 + i * 0.022), gris)
    # tubo de vasos de papel a un lado
    torno(f"{n}_vasos_tubo", [(0.047, 0.0), (0.047, 0.26), (0.05, 0.27)], (x + 0.26, y - 0.1, 0.52), cristal("Inicio_vasos_tubo", (0.85, 0.92, 1.0), 0.4))
    for i in range(5):
        torno(f"{n}_vaso_{i}", [(0.022, 0.0), (0.036, 0.075), (0.04, 0.08)], (x + 0.26, y - 0.1, 0.47 + i * 0.035), mat("Inicio_vaso", (0.97, 0.96, 0.92), 0, 0.6), 16)
    box(f"{n}_vasos_soporte", (0.05, 0.04, 0.03), (x + 0.22, y - 0.07, 0.7), gris, 0.006)
    # collar y garrafón boca abajo, con sus costillas
    torno(f"{n}_collar", [(0.13, 0.0), (0.12, 0.035), (0.075, 0.055)], (x, y, 0.95), gris)
    perfil = [(0.045, 0.0), (0.045, 0.06), (0.06, 0.075), (0.13, 0.12), (0.165, 0.16), (0.172, 0.19)]
    for z in (0.23, 0.32, 0.41):
        perfil += [(0.172, z - 0.022), (0.158, z - 0.008), (0.158, z + 0.008), (0.172, z + 0.022)]
    perfil += [(0.172, 0.47), (0.158, 0.505), (0.12, 0.525), (0.05, 0.53)]
    dentro = [(r * 0.92, z) for r, z in perfil if z <= 0.36]
    torno(f"{n}_agua", dentro + [(0.158, 0.385)], (x, y, 0.97), agua)
    torno(f"{n}_garrafon", perfil, (x, y, 0.97), plastico)
    cyl(f"{n}_tapon", 0.052, 0.035, (x, y, 1.0), azul, verts=20)
    for i, (dx, z, r) in enumerate(((-0.05, 1.19, 0.014), (0.03, 1.27, 0.009), (0.06, 1.14, 0.007), (-0.02, 1.33, 0.011))):
        sphere(f"{n}_burbuja_{i}", r, (x + dx, y - 0.165, z), brillo)
    box(f"{n}_reflejo", (0.018, 0.006, 0.27), (x - 0.1, y - 0.142, 1.3), brillo, 0.003, rot=(0, 0, math.radians(-35)))


# ---------------------------------------------------------------- garrafón, cajas, plantas
CINTA = mat("Inicio_cinta", (0.85, 0.72, 0.5), 0, 0.5)
CARTON_OSCURO = mat("Inicio_carton_canto", (0.55, 0.4, 0.25), 0, 0.9)
CARTON_HUECO = mat("Inicio_carton_hueco", (0.24, 0.16, 0.1), 0, 0.95)
CARTON_TINTA = mat("Inicio_carton_tinta", (0.32, 0.22, 0.16), 0, 0.9)
CARTON_SELLO = mat("Inicio_carton_sello", (0.72, 0.16, 0.12), 0, 0.7)
CAJA_COLORES = [mat(f"Inicio_expediente_{i}", c, 0, 0.6) for i, c in enumerate(((0.9, 0.3, 0.24), (0.24, 0.55, 0.85), (0.95, 0.72, 0.2), (0.35, 0.66, 0.4), (0.62, 0.45, 0.8)))]


def caja(nombre, w, d, h, x, y, z, grados, abierta=False, variante=0):
    """Caja de archivo con el frente hacia la cámara: cantos, tapa, asa, etiqueta escrita, cinta y sello."""
    a = math.radians(grados)

    def pieza(parte, size, dx, dy, dz, material, bevel=0.0, incl=(0, 0, 0)):
        # dx, dy, dz se miden desde el centro del piso de la caja, girados con ella.
        pos = (x + dx * math.cos(a) - dy * math.sin(a), y + dx * math.sin(a) + dy * math.cos(a), z + dz)
        return box(f"{nombre}_{parte}", size, pos, material, bevel, rot=(incl[0], incl[1], a + incl[2]))

    f = -d / 2  # cara del frente
    pieza("cuerpo", (w, d, h), 0, 0, h / 2, CARTON, 0.012)
    for i, dx in enumerate((-w / 2 + 0.008, w / 2 - 0.008)):
        pieza(f"canto_{i}", (0.02, 0.014, h - 0.02), dx, f - 0.001, h / 2, CARTON_OSCURO, 0.004)
    pieza("canto_base", (w - 0.02, 0.012, 0.022), 0, f - 0.001, 0.014, CARTON_OSCURO, 0.003)
    if abierta:
        pieza("boca", (w - 0.05, d - 0.05, 0.004), 0, 0, h + 0.002, CARTON_HUECO)
        for i, (dx, dy, incl) in enumerate(((0, f - 0.045, -0.9), (0, -f + 0.045, 0.9))):
            pieza(f"solapa_{i}", (w - 0.02, 0.11, 0.012), dx, dy, h + 0.028, CARTON, 0.003, incl=(-incl, 0, 0))
        for i in range(4):
            alto = 0.13 + (i % 3) * 0.025
            pieza(f"expediente_{i}", (w * 0.62, 0.028, alto), -0.03 + (i % 2) * 0.05, -d * 0.24 + i * d * 0.15, h + alto / 2 - 0.035, CAJA_COLORES[(i + variante) % len(CAJA_COLORES)], 0.004, incl=(-0.08 + i * 0.05, 0, 0))
        pieza("hoja", (w * 0.4, 0.006, 0.17), 0.08, d * 0.02, h + 0.07, PAPEL, incl=(0.05, 0.12, 0))
    else:
        pieza("tapa", (w + 0.035, d + 0.035, 0.07), 0, 0, h - 0.02, CARTON, 0.01)
        pieza("tapa_borde", (w + 0.037, 0.008, 0.012), 0, f - 0.018, h - 0.052, CARTON_OSCURO, 0.002)
        pieza("cinta_arriba", (w * 0.13, d + 0.04, 0.004), 0, 0, h + 0.017, CINTA)
        pieza("cinta_frente", (w * 0.13, 0.004, 0.074), 0, f - 0.02, h - 0.02, CINTA)
    # Asa calada a un lado del frente.
    pieza("asa", (0.13, 0.006, 0.042), -w * 0.24, f - 0.003, h * 0.62, CARTON_HUECO, 0.016)
    # Etiqueta con renglones y una franja de color.
    ex, ez = w * 0.17, h * 0.4
    pieza("etiqueta", (0.2, 0.006, 0.13), ex, f - 0.004, ez, PAPEL, 0.002)
    pieza("etiqueta_franja", (0.2, 0.004, 0.026), ex, f - 0.008, ez + 0.05, CAJA_COLORES[variante % len(CAJA_COLORES)])
    for i, largo in enumerate((0.15, 0.12, 0.09)):
        pieza(f"renglon_{i}", (largo, 0.003, 0.009), ex - (0.16 - largo) / 2, f - 0.008, ez + 0.015 - i * 0.027, CARTON_TINTA)
    # Flechas de «este lado arriba» y, en algunas, sello rojo.
    for i, dx in enumerate((-w * 0.33, -w * 0.21)):
        pieza(f"flecha_{i}", (0.014, 0.003, 0.055), dx, f - 0.003, h * 0.24, CARTON_TINTA)
        for j, giro in enumerate((0.7, -0.7)):
            pieza(f"flecha_{i}_{j}", (0.01, 0.003, 0.033), dx + (-0.01 if j == 0 else 0.01), f - 0.003, h * 0.24 + 0.022, CARTON_TINTA, incl=(0, giro, 0))
    if variante % 2 == 0:
        pieza("sello", (0.12, 0.003, 0.034), ex + 0.04, f - 0.011, ez - 0.06, CARTON_SELLO, 0.008, incl=(0, -0.2, 0))


GX, GY = 0.1, 3.6
garrafon("Garrafon", GX, GY)
group("Garrafon", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Garrafon_")])

for i, (x, y, z, w, d, h, a) in enumerate(((0.9, 3.3, 0.0, 0.6, 0.5, 0.4, 5), (0.9, 3.3, 0.4, 0.55, 0.45, 0.4, -8), (1.55, 3.5, 0.0, 0.5, 0.45, 0.35, 12), (0.3, 2.6, 0.0, 0.5, 0.4, 0.3, -10))):
    caja(f"Caja_{i}", w, d, h, x, y, z, a, abierta=i == 1, variante=i + 1)


HOJA_CLARA = mat("Inicio_hoja_clara", (0.36, 0.68, 0.3), 0, 0.65)
MACETA_BORDE = mat("Inicio_maceta_borde", (0.82, 0.46, 0.28), 0, 0.65)
TIERRA = mat("Inicio_tierra", (0.2, 0.13, 0.08), 0, 1.0)
MACETA_FRANJA = mat("Inicio_maceta_franja", (0.95, 0.88, 0.72), 0, 0.6)


def hojas(name, lista, material):
    """Varias hojas en una sola malla. Cada una: (base, giro, inclinación, largo, ancho); con nervadura al centro."""
    verts, caras = [], []
    for base, giro, alza, largo, ancho in lista:
        adelante = Vector((math.cos(giro) * math.cos(alza), math.sin(giro) * math.cos(alza), math.sin(alza)))
        lado = Vector((-math.sin(giro), math.cos(giro), 0))
        arriba = adelante.cross(lado)
        b = Vector(base)
        n = len(verts)
        caida = Vector((0, 0, -largo * 0.22))
        for punto in (b, b + adelante * largo * 0.45 + lado * ancho / 2 + arriba * ancho * 0.18, b + adelante * largo * 0.45 - lado * ancho / 2 + arriba * ancho * 0.18,
                      b + adelante * largo * 0.5, b + adelante * largo + caida):
            verts.append(tuple(punto))
        caras += [(n, n + 1, n + 3), (n, n + 3, n + 2), (n + 1, n + 4, n + 3), (n + 3, n + 4, n + 2)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], caras)
    mesh.update()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    mesh.materials.append(material)
    return o


def planta(name, x, y, scale=1.0):
    k = scale
    parts = [
        torno(f"{name}_maceta", [(0.095 * k, 0.015 * k), (0.11 * k, 0.03 * k), (0.15 * k, 0.27 * k)], (x, y, 0), MACETA),
        torno(f"{name}_borde", [(0.153 * k, 0.0), (0.17 * k, 0.005 * k), (0.17 * k, 0.05 * k), (0.145 * k, 0.055 * k)], (x, y, 0.265 * k), MACETA_BORDE),
        torno(f"{name}_franja", [(0.128 * k, 0.0), (0.139 * k, 0.055 * k)], (x, y, 0.12 * k), MACETA_FRANJA),
        cyl(f"{name}_plato", 0.14 * k, 0.025 * k, (x, y, 0.013 * k), MACETA_BORDE),
        cyl(f"{name}_tierra", 0.145 * k, 0.012 * k, (x, y, 0.3 * k), TIERRA),
    ]
    oscuras, claras = [], []
    # Cinco pisos de hojas, cada uno más alto, más cerrado y girado respecto al de abajo.
    for piso, (cuantas, alto, alza, largo) in enumerate(((9, 0.34, 0.2, 0.34), (8, 0.42, 0.5, 0.33), (7, 0.5, 0.8, 0.3), (6, 0.57, 1.05, 0.26), (4, 0.63, 1.35, 0.2))):
        for i in range(cuantas):
            giro = i * math.tau / cuantas + piso * 0.55
            lista = claras if (i + piso) % 3 == 0 else oscuras
            lista.append(((x + math.cos(giro) * 0.03 * k, y + math.sin(giro) * 0.03 * k, alto * k), giro, alza + (i % 2) * 0.12, largo * k * (1 - 0.1 * (i % 3 == 1)), 0.13 * k))
    parts.append(cyl(f"{name}_tallo", 0.022 * k, 0.34 * k, (x, y, 0.45 * k), HOJA, verts=8))
    parts.append(hojas(f"{name}_hojas", oscuras, HOJA))
    parts.append(hojas(f"{name}_brotes", claras, HOJA_CLARA))
    group(name, (0, 0, 0), parts)


planta("Planta_1", 3.9, 0.7, 1.5)
planta("Planta_2", -0.55, 5.6, 1.1)
planta("Planta_3", 5.8, 3.4, 1.7)

# ---------------------------------------------------------------- anaquel con cajones (el menú)
CX, CY, CW, CD, CH = 2.3, 1.3, 1.5, 0.85, 2.1
front = CY - CD / 2
CUERPO = mat("Inicio_anaquel", (0.78, 0.74, 0.62), 0.3, 0.5)
BORDE = mat("Inicio_anaquel_borde", (0.66, 0.62, 0.52), 0.3, 0.55)
box("Anaquel_cuerpo", (CW, CD - 0.04, CH), (CX, CY + 0.02, CH / 2), CUERPO, 0.02)
box("Anaquel_tapa", (CW + 0.04, CD + 0.02, 0.04), (CX, CY, CH + 0.02), BORDE, 0.01)
box("Anaquel_base", (CW + 0.02, CD, 0.07), (CX, CY, 0.035), BORDE, 0.01)
anaquel_partes = [o for o in bpy.data.objects if o.name.startswith("Anaquel_")]
colores = [(0.93, 0.66, 0.15), (0.2, 0.4, 0.74), (0.25, 0.65, 0.55), (0.82, 0.3, 0.24), (0.88, 0.4, 0.25)]
nombres = ["Iniciar", "Crear", "Tesoreria", "Config", "Salir"]
alto, hueco = 0.385, 0.012
for i in range(5):
    z = CH - 0.12 - alto / 2 - i * (alto + hueco)
    color = mat(f"Inicio_cajon_{nombres[i]}", colores[i], 0.2, 0.45)
    # caja del cajón (se ve el interior al abrir), frente con borde, manija y placa del letrero
    c = box(f"Cajon_{i + 1}_frente", (CW - 0.1, 0.05, alto), (CX, front - 0.01, z), color, 0.02)
    partes = [c]
    partes.append(box(f"Cajon_{i + 1}_caja", (CW - 0.16, CD - 0.1, alto - 0.07), (CX, CY - 0.03, z - 0.01), mat("Inicio_cajon_interior", (0.55, 0.52, 0.45), 0.3, 0.6), 0.01))
    partes.append(box(f"Cajon_{i + 1}_manija", (0.36, 0.025, 0.025), (CX, front - 0.065, z - 0.1), METAL, 0.008))
    for dx in (-0.16, 0.16):
        partes.append(box(f"Cajon_{i + 1}_poste_{dx}", (0.02, 0.03, 0.02), (CX + dx, front - 0.045, z - 0.1), METAL))
    for dx in (-0.62, 0.62):
        partes.append(cyl(f"Cajon_{i + 1}_tornillo_{dx}", 0.009, 0.01, (CX + dx, front - 0.037, z + 0.1), METAL, rot=(math.radians(90), 0, 0), verts=10))
    group(f"Cajon_{i + 1}", (CX, front, z), partes)
# franjas de precaución en el primer cajón
for k in range(8):
    box(f"Cajon_1_franja_{k}", (0.06, 0.006, 0.035), (CX - 0.4 + k * 0.115, front - 0.038, CH - 0.12 - 0.04), NEGRO, rot=(0, 0, math.radians(30)))
bpy.data.objects["Cajon_1"]  # solo para fallar si falta
for k in range(8):
    o = bpy.data.objects[f"Cajon_1_franja_{k}"]
    o.parent = bpy.data.objects["Cajon_1"]
    o.matrix_parent_inverse = bpy.data.objects["Cajon_1"].matrix_world.inverted()
# luz amarilla del primer cajón
box("Cajon_1_luz", (0.04, 0.01, 0.04), (CX + 0.45, front - 0.04, CH - 0.15), mat("Inicio_luz_cajon", (1.0, 0.85, 0.3), 0, 0.3, emit=3.0))
bpy.data.objects["Cajon_1_luz"].parent = bpy.data.objects["Cajon_1"]
bpy.data.objects["Cajon_1_luz"].matrix_parent_inverse = bpy.data.objects["Cajon_1"].matrix_world.inverted()
group("Anaquel", (0, 0, 0), anaquel_partes)
# lo que está encima del anaquel
box("Anaquel_cuaderno", (0.3, 0.2, 0.03), (CX - 0.2, CY, CH + 0.055), mat("Inicio_cuaderno", (0.2, 0.2, 0.22), 0, 0.5), 0.005)
cyl("Anaquel_portalapices", 0.055, 0.12, (CX - 0.4, CY + 0.05, CH + 0.1), mat("Inicio_portalapices", (0.18, 0.18, 0.2), 0.3, 0.5))
for k, c in enumerate(((0.2, 0.3, 0.8), (0.9, 0.7, 0.2), (0.85, 0.25, 0.25))):
    box(f"Anaquel_lapiz_{k}", (0.012, 0.012, 0.16), (CX - 0.4 + (k - 1) * 0.025, CY + 0.05, CH + 0.2), mat(f"Inicio_lapiz_{k}", c, 0, 0.5), rot=(0, math.radians((k - 1) * 12), 0))
planta("Planta_anaquel", CX + 0.35, CY, 0.7)
box("Anaquel_bandeja", (0.4, 0.28, 0.1), (CX + 0.1, CY, CH + 0.09), mat("Inicio_bandeja", (0.15, 0.16, 0.17), 0, 0.5), 0.01)

# ---------------------------------------------------------------- más detalle de fondo
COLORES_LIBRO = [(0.75, 0.2, 0.2), (0.2, 0.4, 0.7), (0.9, 0.7, 0.15), (0.25, 0.55, 0.35), (0.85, 0.5, 0.2), (0.45, 0.3, 0.6), (0.9, 0.9, 0.85)]
LIBRO_MATS = [mat(f"Inicio_carpeta_{i}", c, 0, 0.6) for i, c in enumerate(COLORES_LIBRO)]
MARCO_OSCURO = mat("Inicio_marco_oscuro", (0.2, 0.15, 0.12), 0, 0.5)
YW = 5.97  # pared del fondo

# librero con carpetas y libros, pegado a la pared del fondo
LX, LY, LW, LH = 0.5, 5.72, 1.4, 2.0
box("Libreria_lado_izq", (0.04, 0.4, LH), (LX - LW / 2, LY, LH / 2), MADERA, 0.005)
box("Libreria_lado_der", (0.04, 0.4, LH), (LX + LW / 2, LY, LH / 2), MADERA, 0.005)
box("Libreria_fondo", (LW, 0.02, LH), (LX, LY + 0.19, LH / 2), CORCHO)
for k in range(5):
    box(f"Libreria_tabla_{k}", (LW, 0.4, 0.04), (LX, LY, 0.04 + k * 0.48), MADERA, 0.005)
seed = 3
n_libro = 0
for k in range(4):
    x = LX - LW / 2 + 0.06
    zb = 0.06 + k * 0.48
    while x < LX + LW / 2 - 0.1:
        seed = (seed * 7 + 5) % 23
        w = 0.035 + (seed % 4) * 0.012
        h = 0.26 + (seed % 5) * 0.035
        if seed % 9 == 0:
            x += 0.12
            continue
        box(f"Libreria_carpeta_{k}_{int(x * 100)}", (w, 0.28, h), (x + w / 2, LY - 0.03, zb + h / 2), LIBRO_MATS[(n_libro * 3 + k) % len(LIBRO_MATS)], 0.004)
        n_libro += 1
        x += w + 0.004
cyl("Libreria_maceta", 0.07, 0.14, (LX - 0.4, LY - 0.02, 1.95 + 0.07), MACETA)
sphere("Libreria_planta_0", 0.13, (LX - 0.4, LY - 0.02, 2.2), HOJA, (1, 1, 0.9))
box("Libreria_caja_arriba", (0.4, 0.28, 0.2), (LX + 0.3, LY - 0.02, 2.02 + 0.1), CARTON, 0.01)
group("Libreria", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Libreria_")])

# reloj de pared sobre el librero
cyl("Reloj_cara", 0.22, 0.03, (LX, YW - 0.015, 2.78), BLANCO, rot=(math.radians(90), 0, 0), verts=32)
bpy.ops.mesh.primitive_torus_add(location=(LX, YW - 0.02, 2.78), rotation=(math.radians(90), 0, 0), major_radius=0.22, minor_radius=0.02, major_segments=32, minor_segments=8)
anillo = bpy.context.active_object
anillo.name = "Reloj_borde"
anillo.data.materials.append(NEGRO)
smooth(anillo)
for k in range(12):
    a = math.radians(k * 30)
    box(f"Reloj_marca_{k}", (0.012, 0.01, 0.035 if k % 3 == 0 else 0.02), (LX + math.sin(a) * 0.18, YW - 0.035, 2.78 + math.cos(a) * 0.18), NEGRO, rot=(0, -a, 0))
box("Reloj_hora", (0.014, 0.012, 0.12), (LX - 0.03, YW - 0.04, 2.78 + 0.045), NEGRO, rot=(0, math.radians(-30), 0))
box("Reloj_minuto", (0.01, 0.012, 0.17), (LX + 0.06, YW - 0.045, 2.78 + 0.045), NEGRO, rot=(0, math.radians(35), 0))
box("Reloj_segundero", (0.005, 0.012, 0.19), (LX, YW - 0.05, 2.78 - 0.03), mat("Inicio_segundero", (0.85, 0.15, 0.12), 0, 0.4), rot=(0, math.radians(160), 0))
group("Reloj", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Reloj_")])


PASPARTU = mat("Inicio_paspartu", (0.95, 0.91, 0.8), 0, 0.7)
MOLDURA = mat("Inicio_moldura", (0.5, 0.32, 0.17), 0.1, 0.45)
DORADO = mat("Inicio_dorado", (0.88, 0.68, 0.28), 0.6, 0.35)


def cuadro(nombre, x, z, w, h, fondo, figuras):
    box(f"{nombre}_marco", (w + 0.1, 0.03, h + 0.1), (x, YW - 0.015, z), MARCO_OSCURO, 0.008)
    box(f"{nombre}_fondo", (w, 0.02, h), (x, YW - 0.035, z), fondo)
    # moldura de cuatro lados, filo dorado y paspartú
    for i, (dx, dz, a, b) in enumerate(((0, h / 2 + 0.04, w + 0.13, 0.05), (0, -h / 2 - 0.04, w + 0.13, 0.05), (-w / 2 - 0.04, 0, 0.05, h + 0.03), (w / 2 + 0.04, 0, 0.05, h + 0.03))):
        box(f"{nombre}_moldura_{i}", (a, 0.035, b), (x + dx, YW - 0.042, z + dz), MOLDURA, 0.012)
    for i, (dx, dz, a, b) in enumerate(((0, h / 2 + 0.01, w + 0.03, 0.012), (0, -h / 2 - 0.01, w + 0.03, 0.012), (-w / 2 - 0.01, 0, 0.012, h), (w / 2 + 0.01, 0, 0.012, h))):
        box(f"{nombre}_filo_{i}", (a, 0.012, b), (x + dx, YW - 0.052, z + dz), DORADO)
    for i, (dx, dz, a, b) in enumerate(((0, h / 2 - 0.018, w, 0.036), (0, -h / 2 + 0.018, w, 0.036), (-w / 2 + 0.018, 0, 0.036, h - 0.07), (w / 2 - 0.018, 0, 0.036, h - 0.07))):
        box(f"{nombre}_paspartu_{i}", (a, 0.008, b), (x + dx, YW - 0.048, z + dz), PASPARTU)
    # clavo y cordón del que cuelga, y plaquita abajo
    techo = z + h / 2 + 0.065
    cyl(f"{nombre}_clavo", 0.016, 0.02, (x, YW - 0.02, techo + 0.11), DORADO, rot=(math.radians(90), 0, 0), verts=10)
    largo = math.hypot(w * 0.3, 0.11)
    for i, lado in enumerate((-1, 1)):
        box(f"{nombre}_cordon_{i}", (largo, 0.006, 0.007), (x + lado * w * 0.15, YW - 0.012, techo + 0.055), MARCO_OSCURO, rot=(0, lado * math.atan2(0.11, w * 0.3), 0))
    box(f"{nombre}_placa", (min(0.16, w * 0.4), 0.008, 0.028), (x, YW - 0.064, z - h / 2 - 0.04), DORADO, 0.004)
    for i, (tipo, dx, dz, a, b, color) in enumerate(figuras):
        m = mat(f"Inicio_{nombre}_{i}", color, 0, 0.6)
        if tipo == "c":
            cyl(f"{nombre}_fig_{i}", a, 0.01, (x + dx, YW - 0.047, z + dz), m, rot=(math.radians(90), 0, 0), verts=20)
        else:
            box(f"{nombre}_fig_{i}", (a, 0.01, b), (x + dx, YW - 0.047, z + dz), m, 0.004)
    group(nombre, (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith(nombre + "_")])


cuadro("Cartel_equipo", -1.1, 2.7, 0.6, 0.8, mat("Inicio_cartel_a", (0.2, 0.42, 0.62), 0, 0.7), [("c", 0.1, 0.18, 0.09, 0, (1.0, 0.85, 0.3)), ("b", 0, -0.12, 0.5, 0.2, (0.2, 0.55, 0.4)), ("b", -0.12, -0.04, 0.2, 0.25, (0.95, 0.95, 0.9)), ("b", 0, -0.3, 0.4, 0.04, (0.95, 0.95, 0.9))])
cuadro("Cartel_cafe", 1.7, 2.65, 0.5, 0.65, mat("Inicio_cartel_b", (0.9, 0.72, 0.42), 0, 0.7), [("c", 0, 0.08, 0.13, 0, (0.98, 0.96, 0.9)), ("b", 0, 0.08, 0.1, 0.12, (0.35, 0.2, 0.12)), ("b", 0, -0.23, 0.36, 0.04, (0.35, 0.2, 0.12))])
cuadro("Diploma", 2.55, 2.75, 0.45, 0.33, PAPEL, [("b", 0, 0.06, 0.3, 0.025, (0.5, 0.45, 0.4)), ("b", 0, -0.0, 0.34, 0.02, (0.7, 0.65, 0.6)), ("c", 0.12, -0.1, 0.035, 0, (0.8, 0.2, 0.2))])

# calendario en la pared
box("Calendario_hoja", (0.3, 0.012, 0.4), (-0.4, YW - 0.03, 1.15), PAPEL)
box("Calendario_cabecera", (0.3, 0.014, 0.08), (-0.4, YW - 0.032, 1.31), mat("Inicio_cal_rojo", (0.78, 0.18, 0.15), 0, 0.6))
for r in range(4):
    for c in range(5):
        box(f"Calendario_dia_{r}{c}", (0.04, 0.014, 0.03), (-0.52 + c * 0.06, YW - 0.033, 1.18 - r * 0.055), mat("Inicio_cal_dia", (0.5, 0.5, 0.52), 0, 0.7))
group("Calendario", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Calendario_")])

# letrero de salida y rejillas del techo
box("Salida_caja", (0.5, 0.05, 0.18), (3.7, YW - 0.03, 3.1), mat("Inicio_salida", (0.1, 0.65, 0.3), 0, 0.5, emit=1.5), 0.01)
box("Salida_letras", (0.36, 0.01, 0.06), (3.7, YW - 0.062, 3.1), BLANCO)
for i, x in enumerate((-3.0, 0.5, 3.8)):
    box(f"Rejilla_{i}", (0.9, 0.5, 0.03), (x, 4.4, 3.24), METAL)
    for k in range(5):
        box(f"Rejilla_{i}_{k}", (0.85, 0.02, 0.02), (x, 4.2 + k * 0.1, 3.22), NEGRO)

# copiadora grande a la derecha del anaquel y su papel
COPX, COPY = 4.3, 5.0
box("Copiadora_cuerpo", (0.95, 0.7, 0.95), (COPX, COPY, 0.475), mat("Inicio_copiadora", (0.84, 0.85, 0.87), 0, 0.5), 0.02)
box("Copiadora_tapa", (0.95, 0.72, 0.1), (COPX, COPY, 1.0), mat("Inicio_copiadora_tapa", (0.35, 0.37, 0.42), 0, 0.5), 0.02)
box("Copiadora_panel", (0.3, 0.2, 0.03), (COPX + 0.2, COPY - 0.4, 0.97), NEGRO, 0.005, rot=(math.radians(-35), 0, 0))
for k in range(3):
    box(f"Copiadora_boton_{k}", (0.04, 0.03, 0.01), (COPX + 0.12 + k * 0.07, COPY - 0.41, 0.985), (AMARILLO, VERDE_N, ROSA)[k])
box("Copiadora_bandeja", (0.5, 0.25, 0.04), (COPX - 0.25, COPY - 0.45, 0.62), PAPEL)
box("Copiadora_cajon", (0.8, 0.02, 0.3), (COPX, COPY - 0.36, 0.3), mat("Inicio_copiadora_cajon", (0.7, 0.72, 0.75), 0, 0.5))
group("Copiadora", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Copiadora_")])

# percha con saco, papelera y alfombras
PX, PY = 1.65, 5.6
cyl("Percha_poste", 0.025, 1.7, (PX, PY, 0.85), METAL)
cyl("Percha_base", 0.2, 0.04, (PX, PY, 0.02), METAL)
for k in range(4):
    a = math.radians(k * 90 + 45)
    box(f"Percha_gancho_{k}", (0.22, 0.025, 0.025), (PX + math.cos(a) * 0.1, PY + math.sin(a) * 0.1, 1.65), METAL, rot=(0, math.radians(-15), a))
box("Percha_saco", (0.42, 0.14, 0.7), (PX, PY - 0.1, 1.3), mat("Inicio_saco", (0.22, 0.25, 0.33), 0, 0.85), 0.04)
box("Percha_corbata", (0.05, 0.02, 0.3), (PX, PY - 0.2, 1.35), mat("Inicio_corbata_percha", (0.75, 0.12, 0.15), 0, 0.6))
group("Percha", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Percha_")])
cyl("Papelera_cuerpo", 0.13, 0.34, (0.35, 1.0, 0.17), mat("Inicio_papelera", (0.3, 0.33, 0.38), 0.4, 0.5))
for i, (dx, dy, dz, r) in enumerate(((0.0, 0.0, 0.38, 0.07), (0.05, 0.03, 0.4, 0.06), (-0.04, -0.03, 0.36, 0.06))):
    sphere(f"Papelera_bola_{i}", r, (0.35 + dx, 1.0 + dy, dz), PAPEL)
group("Papelera", (0, 0, 0), [o for o in bpy.data.objects if o.name.startswith("Papelera_")])
box("Alfombra_escritorio", (3.6, 2.8, 0.012), (-1.6, 1.1, 0.006), mat("Inicio_alfombra_roja", (0.55, 0.22, 0.2), 0, 0.95), 0.004)
box("Alfombra_escritorio_borde", (3.3, 2.5, 0.014), (-1.6, 1.1, 0.007), mat("Inicio_alfombra_roja_centro", (0.62, 0.28, 0.24), 0, 0.95), 0.004)
box("Alfombra_anaquel", (2.4, 1.1, 0.012), (2.3, 0.4, 0.006), mat("Inicio_alfombra_mostaza", (0.6, 0.5, 0.22), 0, 0.95), 0.004)


PAPEL_AVION = mat("Inicio_papel_avion", (0.98, 0.97, 0.94), 0, 0.8, emit=0.35)
PAPEL_DOBLEZ = mat("Inicio_papel_doblez", (0.78, 0.8, 0.86), 0, 0.8, emit=0.2)


def avion(nombre, x, y, z, giro, inclinacion=0.0):
    """Avión de papel: dos alas en delta, el doblez de cada una y la quilla por debajo."""
    verts = [(0, 0.15, 0),                                   # punta
             (-0.105, -0.09, 0.018), (0.105, -0.09, 0.018),  # puntas de las alas
             (-0.028, -0.085, 0.006), (0.028, -0.085, 0.006),  # dobleces
             (0, -0.08, -0.042)]                             # quilla
    mesh = bpy.data.meshes.new(nombre)
    mesh.from_pydata(verts, [], [(0, 1, 3), (0, 4, 2), (0, 3, 5), (0, 5, 4)])
    mesh.update()
    o = bpy.data.objects.new(nombre, mesh)
    bpy.context.collection.objects.link(o)
    o.location = (x, y, z)
    o.rotation_euler = (math.radians(inclinacion), 0, math.radians(giro))
    mesh.materials.append(PAPEL_AVION)
    mesh.materials.append(PAPEL_DOBLEZ)
    for i in (2, 3):
        mesh.polygons[i].material_index = 1
    return o


avion("Avion_0", -0.1, 0.1, 0.06, 35)
avion("Avion_1", 1.2, -0.6, 0.06, -70)
avion("Avion_2", -1.9, -0.5, 0.06, 150)
avion("Avion_3", 0.95, 2.6, 2.05, 20, -25)
avion("Avion_4", 3.6, -0.2, 0.06, 80)
sphere("Bola_papel_0", 0.05, (-0.8, 0.0, 0.05), PAPEL)
sphere("Bola_papel_1", 0.04, (0.9, 0.9, 0.04), PAPEL)

# ---------------------------------------------------------------- zona de las salas (a la derecha; la cámara se desliza hasta aquí)
ZX = 11.0  # centro de la vista de salas
for i, x in enumerate((ZX - 3.7, ZX - 1.75)):
    box(f"Sala_ventana_{i}", (1.6, 0.04, 1.35), (x, 5.97, 1.95), VENTANA)
    for k in range(9):
        box(f"Sala_persiana_{i}_{k}", (1.62, 0.025, 0.045), (x, 5.93, 2.55 - k * 0.04 + 0.1), PERSIANA)
    box(f"Sala_ventana_marco_{i}", (1.74, 0.05, 1.49), (x, 5.99, 1.95), MARCO)


def cubiculo(n, x, y, giro_silla):
    """Mampara enmarcada con escritorio y cajonera, monitor encendido, teclado, ratón, taza, lámpara, silla y notas."""
    pre = f"Sala_cub{n}"
    tela = mat("Inicio_mampara_tela", (0.42, 0.55, 0.66), 0, 0.95)
    frente = y + 0.493  # cara de la mampara que mira a la cámara
    box(f"{pre}_mampara", (2.3, 0.1, 1.55), (x, y + 0.55, 0.78), MAMPARA, 0.02)
    box(f"{pre}_mampara_tela", (2.14, 0.008, 0.62), (x, frente, 1.13), tela, 0.003)
    box(f"{pre}_mampara_riel", (2.34, 0.13, 0.04), (x, y + 0.55, 1.575), ACERO, 0.012)
    box(f"{pre}_lado", (0.1, 1.2, 1.55), (x - 1.15, y, 0.78), MAMPARA, 0.02)
    box(f"{pre}_lado_riel", (0.13, 1.22, 0.04), (x - 1.15, y, 1.575), ACERO, 0.012)
    for i, dx in enumerate((-1.15, 1.15)):
        box(f"{pre}_poste_{i}", (0.07, 0.13, 1.6), (x + dx, y + 0.55, 0.8), ACERO, 0.015)
    box(f"{pre}_tapa", (1.9, 0.75, 0.05), (x, y, 0.74), MADERA, 0.008)
    box(f"{pre}_canto", (1.92, 0.014, 0.042), (x, y - 0.378, 0.74), CANTO, 0.004)
    for dx in (-0.9, 0.9):
        box(f"{pre}_pata_{dx}", (0.05, 0.65, 0.72), (x + dx, y, 0.36), METAL)
    box(f"{pre}_cajonera", (0.4, 0.55, 0.62), (x + 0.66, y + 0.02, 0.33), METAL, 0.012)
    for k in range(3):
        z = 0.13 + k * 0.2
        box(f"{pre}_cajon_{k}", (0.36, 0.014, 0.17), (x + 0.66, y - 0.262, z), MAMPARA, 0.004)
        box(f"{pre}_tirador_{k}", (0.12, 0.022, 0.018), (x + 0.66, y - 0.278, z + 0.04), ACERO, 0.004)
    # monitor con una hoja de cálculo y su gráfica
    mx = x - 0.25
    box(f"{pre}_monitor", (0.6, 0.05, 0.38), (mx, y + 0.2, 1.13), NEGRO, 0.012)
    box(f"{pre}_pantalla", (0.54, 0.01, 0.32), (mx, y + 0.17, 1.13), PANTALLA)
    box(f"{pre}_barra", (0.54, 0.006, 0.035), (mx, y + 0.163, 1.27), AZUL_UI)
    for k in range(5):
        box(f"{pre}_renglon_{k}", (0.22 - (k % 2) * 0.05, 0.006, 0.012), (mx - 0.13 - (k % 2) * 0.025, y + 0.163, 1.22 - k * 0.042), BLANCO)
    for k, alto in enumerate((0.07, 0.11, 0.085, 0.15)):
        box(f"{pre}_grafica_{k}", (0.035, 0.006, alto), (mx + 0.05 + k * 0.052, y + 0.163, 1.0 + alto / 2), (AMARILLO, VERDE_N, ROSA, AMARILLO)[k])
    box(f"{pre}_cuello", (0.05, 0.05, 0.18), (mx, y + 0.22, 0.86), NEGRO)
    box(f"{pre}_pie", (0.24, 0.17, 0.02), (mx, y + 0.21, 0.775), NEGRO, 0.008)
    box(f"{pre}_teclado", (0.44, 0.15, 0.02), (x - 0.2, y - 0.15, 0.78), NEGRO, 0.005)
    for r in range(3):
        for c in range(10):
            box(f"{pre}_tecla_{r}{c}", (0.032, 0.032, 0.012), (x - 0.38 + c * 0.04, y - 0.19 + r * 0.04, 0.795), ACERO, 0.003)
    box(f"{pre}_raton", (0.06, 0.095, 0.028), (x + 0.12, y - 0.16, 0.78), NEGRO, 0.012)
    cyl(f"{pre}_taza", 0.045, 0.1, (x + 0.26, y - 0.2, 0.815), (ROSA, AZUL_UI)[n % 2], verts=18)
    cyl(f"{pre}_cafe", 0.037, 0.006, (x + 0.26, y - 0.2, 0.866), TIERRA, verts=18)
    box(f"{pre}_asa", (0.035, 0.014, 0.055), (x + 0.315, y - 0.2, 0.815), (ROSA, AZUL_UI)[n % 2], 0.006)
    # lámpara de escritorio
    lx = x - 0.75
    cyl(f"{pre}_lampara_base", 0.085, 0.025, (lx, y + 0.05, 0.777), NEGRO, verts=18)
    box(f"{pre}_lampara_brazo_0", (0.025, 0.025, 0.28), (lx - 0.025, y + 0.05, 0.915), ACERO, 0.006, rot=(0, math.radians(-12), 0))
    box(f"{pre}_lampara_brazo_1", (0.2, 0.025, 0.025), (lx + 0.04, y + 0.05, 1.07), ACERO, 0.006, rot=(0, math.radians(-16), 0))
    torno(f"{pre}_lampara_campana", [(0.085, 0.0), (0.06, 0.06), (0.025, 0.09)], (lx + 0.14, y + 0.05, 1.015), AMARILLO)
    for i in range(3):
        box(f"{pre}_hojas_{i}", (0.24, 0.3, 0.025), (x + 0.6, y - 0.02, 0.785 + i * 0.028), PAPEL, rot=(0, 0, math.radians(i * 9 - 8)))
    for i, (dx, z, m) in enumerate(((0.3, 1.35, AMARILLO), (0.55, 1.15, ROSA), (0.8, 1.38, VERDE_N))):
        box(f"{pre}_nota_{i}", (0.12, 0.012, 0.12), (x + dx, frente - 0.008, z), m, rot=(0, math.radians(i * 8 - 8), 0))
        for k in range(3):
            box(f"{pre}_nota_{i}_texto_{k}", (0.08 - k * 0.015, 0.006, 0.008), (x + dx - k * 0.007, frente - 0.017, z + 0.025 - k * 0.025), CARTON_TINTA, rot=(0, math.radians(i * 8 - 8), 0))
        sphere(f"{pre}_chincheta_{i}", 0.014, (x + dx, frente - 0.02, z + 0.05), CAJA_COLORES[i])
    # silla con descansabrazos y ruedas
    sx, sy = x + giro_silla, y - 0.6
    box(f"{pre}_asiento", (0.46, 0.46, 0.08), (sx, sy, 0.47), SILLA_TELA, 0.035)
    box(f"{pre}_respaldo", (0.42, 0.08, 0.5), (sx, sy - 0.24, 0.84), SILLA_TELA, 0.04)
    box(f"{pre}_lumbar", (0.32, 0.02, 0.1), (sx, sy - 0.288, 0.74), NEGRO, 0.008)
    box(f"{pre}_espaldar", (0.06, 0.04, 0.26), (sx, sy - 0.22, 0.54), ACERO, 0.01)
    for i, dx in enumerate((-0.27, 0.27)):
        box(f"{pre}_brazo_{i}", (0.055, 0.3, 0.035), (sx + dx, sy - 0.02, 0.66), NEGRO, 0.012)
        box(f"{pre}_brazo_poste_{i}", (0.03, 0.03, 0.17), (sx + dx * 0.93, sy - 0.06, 0.56), ACERO, 0.006)
    cyl(f"{pre}_piston", 0.028, 0.36, (sx, sy, 0.26), ACERO)
    for k in range(5):
        a = math.radians(k * 72 + 20)
        box(f"{pre}_pata_silla_{k}", (0.27, 0.035, 0.03), (sx + math.cos(a) * 0.13, sy + math.sin(a) * 0.13, 0.085), METAL, 0.006, rot=(0, 0, a))
        sphere(f"{pre}_rueda_{k}", 0.035, (sx + math.cos(a) * 0.26, sy + math.sin(a) * 0.26, 0.037), NEGRO)


AZUL_UI = mat("Inicio_azul_ui", (0.24, 0.55, 0.85), 0, 0.5)


cubiculo(0, ZX - 3.2, 3.6, 0.3)
cubiculo(1, ZX + 1.2, 3.9, -0.2)

# torre de cajas de archivo y carpetas al centro, como en la referencia
# La de arriba va abierta, con expedientes asomando.
for i, (dx, z, w, a) in enumerate(((0.0, 0.0, 0.62, 3), (0.03, 0.36, 0.58, -6), (-0.02, 0.72, 0.55, 4), (0.72, 0.0, 0.5, -9))):
    caja(f"Sala_caja_{i}", w, 0.45, 0.36, ZX - 0.75 + dx, 3.0, z, a, abierta=i == 2, variante=i)
for i in range(5):
    box(f"Sala_carpeta_{i}", (0.09, 0.3, 0.34), (ZX - 0.2 + i * 0.1, 3.05, 0.55), LIBRO_MATS[i % len(LIBRO_MATS)], 0.006)

garrafon("Sala_garrafon", ZX - 1.6, 4.6)
box("Sala_pizarron", (1.3, 0.04, 1.0), (ZX + 3.6, 5.97, 1.8), BLANCO, 0.01)
box("Sala_pizarron_marco", (1.38, 0.03, 1.08), (ZX + 3.6, 5.99, 1.8), METAL)
cuadro("Sala_cartel", ZX + 0.3, 2.45, 0.6, 0.8, mat("Inicio_cartel_sala", (0.82, 0.3, 0.24), 0, 0.7), [("c", 0, 0.12, 0.14, 0, (0.98, 0.9, 0.55)), ("b", 0, -0.18, 0.42, 0.06, (0.98, 0.96, 0.9)), ("b", 0, -0.3, 0.3, 0.04, (0.98, 0.96, 0.9))])
planta("Sala_planta_0", ZX + 3.4, 2.4, 1.5)
planta("Sala_planta_1", ZX - 5.0, 4.0, 1.2)

for i, (dx, y, a) in enumerate(((-2.9, 0.4, 20), (-1.6, -0.6, -35), (-0.4, 1.1, 60), (0.4, -0.2, 12), (-2.2, 2.1, -70), (1.4, 1.8, 40))):
    box(f"Sala_hoja_piso_{i}", (0.21, 0.297, 0.004), (ZX + dx, y, 0.012), PAPEL, rot=(0, 0, math.radians(a)))
avion("Sala_avion_0", ZX - 2.95, 1.7, 1.75, 75, 10)
avion("Sala_avion_1", ZX - 0.35, 1.9, 2.15, -60, -12)
avion("Sala_avion_2", ZX + 2.1, 0.8, 0.06, 130)
for n in ("Sala_avion_0", "Sala_avion_1"):
    bpy.data.objects[n].scale = (1.6, 1.6, 1.6)

def pizarron(nombre, x, z, w, h):
    """Gráfica de barras, renglones, imanes y repisa con plumones."""
    y = 5.945
    tinta = (AZUL_UI, CAJA_COLORES[0], CAJA_COLORES[3])
    box(f"{nombre}_titulo", (w * 0.45, 0.006, 0.035), (x - w * 0.18, y, z + h * 0.36), CARTON_TINTA)
    for k, alto in enumerate((0.16, 0.27, 0.22, 0.38)):
        box(f"{nombre}_barra_{k}", (0.07, 0.006, alto), (x - w * 0.36 + k * 0.1, y, z - h * 0.3 + alto / 2), tinta[k % 3])
    box(f"{nombre}_eje", (0.45, 0.006, 0.012), (x - w * 0.25, y, z - h * 0.31), CARTON_TINTA)
    for k in range(5):
        box(f"{nombre}_texto_{k}", (w * (0.3 - (k % 3) * 0.05), 0.006, 0.016), (x + w * 0.22, y, z + h * 0.16 - k * 0.1), tinta[0] if k % 2 else CARTON_TINTA)
    for k in range(3):
        sphere(f"{nombre}_iman_{k}", 0.025, (x + w * (0.1 + k * 0.13), y, z + h * 0.34), CAJA_COLORES[k], (1, 0.5, 1))
    box(f"{nombre}_repisa", (w * 0.8, 0.09, 0.025), (x, 5.92, z - h / 2 - 0.045), ACERO, 0.006)
    for k in range(3):
        cyl(f"{nombre}_plumon_{k}", 0.016, 0.14, (x - 0.18 + k * 0.18, 5.91, z - h / 2 - 0.015), tinta[k], rot=(0, math.radians(90), 0), verts=10)


pizarron("Pizarron", 4.9, 1.7, 1.5, 1.0)
pizarron("Sala_pizarron", ZX + 3.6, 1.8, 1.3, 1.0)

# ---------------------------------------------------------------- acercar el escritorio al anaquel (la composición es angosta)
MOVER = 0.8
PREFIJOS = ("Escritorio", "Teclado", "Raton", "Taza", "Grapadora", "Nota_escritorio", "Papel_", "Lapiz", "Telefono_Base", "Cuenta_Cable", "Silla")
for o in bpy.data.objects:
    if o.parent is None and o.name.startswith(PREFIJOS):
        o.location.x += MOVER

# teclado y ratón más cerca de quien se sienta; el monitor girado hacia la silla para que lo mire de reojo
for o in bpy.data.objects:
    if o.parent is None and o.name.startswith(("Teclado", "Raton")):
        o.location.y += 0.4
GIRO = math.radians(32)
PIVOTE = Vector((-2.95, 0.55, 0))
mon = bpy.data.objects["Monitor"]
mon.rotation_euler = (0, 0, GIRO)
mon.location = (PIVOTE - Vector((math.cos(GIRO) * PIVOTE.x - math.sin(GIRO) * PIVOTE.y, math.sin(GIRO) * PIVOTE.x + math.cos(GIRO) * PIVOTE.y, 0))) + Vector((MOVER, 0, 0))

# ---------------------------------------------------------------- juntar lo que no se mueve
# Todo lo fijo del fondo en una sola pieza (una tanda de dibujo por material) para que el detalle no cueste cuadros por segundo.
FIJOS = ("Sala_", "Caja_", "Planta_", "Cartel_", "Diploma_", "Pizarron", "Calendario_", "Libreria_", "Reloj_", "Copiadora_", "Percha_", "Papelera_", "Alfombra_", "Lampara", "Rejilla_", "Ventana_", "Persiana_", "Nota_", "Mampara_", "Salida_")
bpy.context.view_layer.update()
fijos = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(FIJOS) and "garrafon" not in o.name and "avion" not in o.name]
for o in bpy.data.objects:
    o.select_set(False)
for o in fijos:
    mundo = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mundo
    o.select_set(True)
bpy.context.view_layer.objects.active = fijos[0]
bpy.ops.object.join()
bpy.context.view_layer.objects.active.name = "Fondo_fijo"

# ---------------------------------------------------------------- exportar
for o in bpy.data.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=False, export_yup=True, export_animations=False, export_apply=True)
print("EXPORT", OUT, sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH"), "caras")

# ---------------------------------------------------------------- vista previa opcional (INICIO_PREVIEW=ruta.png)
if os.environ.get("INICIO_PREVIEW"):
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.collection.objects.link(cam)
    cam.location = (float(os.environ.get("INICIO_PREVIEW_X", "0.2")), -7.2, 1.55)
    cam.rotation_euler = (math.radians(88), 0, 0)
    cam.data.angle = math.radians(50)
    bpy.context.scene.camera = cam
    bpy.context.scene.render.resolution_x = 1344
    bpy.context.scene.render.resolution_y = 756
    bpy.context.scene.render.engine = "BLENDER_WORKBENCH"
    sh = bpy.context.scene.display.shading
    sh.light = "STUDIO"
    sh.color_type = "MATERIAL"
    sh.show_cavity = False
    bpy.context.scene.render.filepath = os.environ["INICIO_PREVIEW"]
    bpy.ops.render.render(write_still=True)
