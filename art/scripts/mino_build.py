"""Omino-Pal la campamocha: mantis religiosa con camisa y corbata (versión detallada). Se corre dentro de Blender (Scripting o MCP).
Mira hacia -Y (el frente de Blender). Crea la colección «Omino-Pal». Omino-Pal no dispara: lo hacen los francotiradores de las bardas, así que no lleva arma.
Las piezas orgánicas llevan modificador de subdivisión: se aplica al exportar."""
import bpy, math
from mathutils import Vector

NOMBRE = "Omino-Pal"
if NOMBRE in bpy.data.collections:
    for o in list(bpy.data.collections[NOMBRE].objects): bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(bpy.data.collections[NOMBRE])
col = bpy.data.collections.new(NOMBRE); bpy.context.scene.collection.children.link(col)

def mat(nombre, color, rugosidad=0.5, metal=0.0):
    m = bpy.data.materials.get(nombre) or bpy.data.materials.new(nombre)
    m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rugosidad; b.inputs["Metallic"].default_value = metal
    return m
VERDE = mat("mino_verde", (0.30, 0.64, 0.14), 0.45); CLARO = mat("mino_verde_claro", (0.55, 0.80, 0.30), 0.5); OSCURO = mat("mino_verde_oscuro", (0.10, 0.28, 0.07), 0.55)
CAMISA = mat("mino_camisa", (0.94, 0.94, 0.91), 0.7); CORBATA = mat("mino_corbata", (0.72, 0.05, 0.08), 0.35); BOTON = mat("mino_boton", (0.75, 0.72, 0.62), 0.3)
OJO = mat("mino_ojo", (0.04, 0.03, 0.03), 0.08); BRILLO = mat("mino_brillo", (0.98, 0.88, 0.35), 0.25); ALA = mat("mino_ala", (0.62, 0.82, 0.42), 0.3)
NEGRO = mat("mino_pistola", (0.04, 0.04, 0.05), 0.3, 0.6)

def poner(o, material, nombre, padre=None, suave=True, subdiv=0):
    o.name = nombre; o.data.name = nombre; o.data.materials.append(material)
    for c in o.users_collection: c.objects.unlink(o)
    col.objects.link(o)
    if suave:
        for p in o.data.polygons: p.use_smooth = True
    if subdiv:
        m = o.modifiers.new("suave", 'SUBSURF'); m.levels = subdiv; m.render_levels = subdiv + 1
    if padre: o.parent = padre
    return o

def elipsoide(nombre, centro, escala, material, padre=None, seg=48, subdiv=0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=centro, rotation=rot)
    o = bpy.context.active_object; o.scale = escala
    return poner(o, material, nombre, padre, subdiv=subdiv)

def cilindro(nombre, a, b, radio, material, padre=None, radio2=None, seg=24, subdiv=0):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=radio, radius2=radio if radio2 is None else radio2, depth=d.length, location=(a + b) / 2, end_fill_type='NGON')
    o = bpy.context.active_object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return poner(o, material, nombre, padre, subdiv=subdiv)

def curva(nombre, puntos, radio, material, padre=None):
    c = bpy.data.curves.new(nombre, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = radio; c.bevel_resolution = 5; c.resolution_u = 12
    sp = c.splines.new('BEZIER'); sp.bezier_points.add(len(puntos) - 1)
    for bp, p in zip(sp.bezier_points, puntos): bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(nombre, c); col.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o = bpy.context.active_object
    o.data.materials.append(material)
    for p in o.data.polygons: p.use_smooth = True
    if padre: o.parent = padre
    return o

raiz = bpy.data.objects.new("Mino_raiz", None); col.objects.link(raiz)

# Piernas traseras: cadera, muslo, rodilla, espinilla y pie con tres dedos
for lado, s in (("izq", -1), ("der", 1)):
    cadera = (s * 0.22, 0.05, 1.05); rodilla = (s * 0.32, 0.30, 0.64); tobillo = (s * 0.30, 0.0, 0.07)
    elipsoide(f"cadera_{lado}", cadera, (0.10, 0.10, 0.10), VERDE, raiz, 24)
    cilindro(f"muslo_{lado}", cadera, rodilla, 0.08, VERDE, raiz, 0.06, subdiv=1)
    elipsoide(f"rodilla_{lado}", rodilla, (0.075, 0.075, 0.075), OSCURO, raiz, 24)
    cilindro(f"pierna_{lado}", rodilla, tobillo, 0.058, OSCURO, raiz, 0.036, subdiv=1)
    for i, ang in enumerate((-0.32, 0.0, 0.32)):
        cilindro(f"dedo_{lado}_{i}", tobillo, (s * 0.30 + math.sin(ang) * 0.20, -0.20, 0.02), 0.032, OSCURO, raiz, 0.014, 12)
# Patas medias cortas (las mantis tienen seis patas; las dos de en medio quedan recogidas)
for lado, s in (("izq", -1), ("der", 1)):
    cilindro(f"pata_media_{lado}", (s * 0.20, 0.12, 1.35), (s * 0.46, 0.30, 1.05), 0.04, OSCURO, raiz, 0.025, 16, subdiv=1)
    cilindro(f"pata_media_punta_{lado}", (s * 0.46, 0.30, 1.05), (s * 0.52, 0.18, 0.72), 0.028, OSCURO, raiz, 0.012, 16)

# Abdomen largo con anillos, tórax y alas plegadas sobre la espalda
elipsoide("abdomen", (0, 0.50, 1.18), (0.26, 0.60, 0.30), VERDE, raiz, 48, 1)
for i in range(5):
    elipsoide(f"anillo_{i}", (0, 0.22 + i * 0.16, 1.18), (0.275 - i * 0.012, 0.018, 0.315 - i * 0.015), OSCURO, raiz, 32)
elipsoide("torax", (0, 0.0, 1.50), (0.30, 0.26, 0.50), VERDE, raiz, 48, 1)
for lado, s in (("izq", -1), ("der", 1)):
    elipsoide(f"ala_{lado}", (s * 0.12, 0.40, 1.52), (0.11, 0.62, 0.015), ALA, raiz, 32, 0, (math.radians(-12), 0, math.radians(s * 5)))

# Camisa: cuerpo, hombros, faldón, cuello con puntas, botones y bolsillo
elipsoide("camisa", (0, -0.015, 1.45), (0.35, 0.29, 0.50), CAMISA, raiz, 48, 1)
elipsoide("camisa_faldon", (0, 0.0, 1.10), (0.31, 0.27, 0.16), CAMISA, raiz, 32, 1)
bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.05, major_segments=48, minor_segments=16, location=(0, -0.01, 1.93)); poner(bpy.context.active_object, CAMISA, "cuello_camisa", raiz)
for lado, s in (("izq", -1), ("der", 1)):
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.07, radius2=0.0, depth=0.22, location=(s * 0.07, -0.20, 1.88), rotation=(math.radians(-70), math.radians(s * -12), 0))
    poner(bpy.context.active_object, CAMISA, f"punta_cuello_{lado}", raiz, suave=False)
for i, z in enumerate((1.30, 1.15, 1.00)):
    elipsoide(f"boton_{i}", (0, -0.285 + i * 0.0, z), (0.02, 0.012, 0.02), BOTON, raiz, 12)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.14, -0.29, 1.55)); o = bpy.context.active_object; o.scale = (0.07, 0.01, 0.08); poner(o, CAMISA, "bolsillo", raiz, suave=False)

# Corbata: nudo, cuerpo con pico y punta
elipsoide("nudo_corbata", (0, -0.29, 1.90), (0.065, 0.045, 0.06), CORBATA, raiz, 24, 1)
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.09, radius2=0.035, depth=0.58, location=(0, -0.305, 1.58), rotation=(math.radians(-5), 0, math.radians(45)))
o = bpy.context.active_object; o.scale = (1, 0.30, 1); poner(o, CORBATA, "corbata", raiz, suave=False)
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.0, radius2=0.09, depth=0.14, location=(0, -0.31, 1.22), rotation=(math.radians(-5), 0, math.radians(45)))
o = bpy.context.active_object; o.scale = (1, 0.30, 1); poner(o, CORBATA, "corbata_punta", raiz, suave=False)

# Cabeza: cráneo, frente, mejillas, mandíbulas, ojos compuestos con brillo, tres ojitos y antenas con curva
elipsoide("cabeza", (0, -0.03, 2.22), (0.27, 0.21, 0.23), VERDE, raiz, 48, 1)
elipsoide("frente", (0, -0.12, 2.40), (0.13, 0.09, 0.08), CLARO, raiz, 24, 1)
elipsoide("hocico", (0, -0.17, 2.07), (0.12, 0.09, 0.11), CLARO, raiz, 32, 1)
for lado, s in (("izq", -1), ("der", 1)):
    elipsoide(f"ojo_{lado}", (s * 0.20, -0.12, 2.27), (0.10, 0.115, 0.16), OJO, raiz, 48, 1)
    elipsoide(f"brillo_{lado}", (s * 0.212, -0.21, 2.32), (0.028, 0.02, 0.045), BRILLO, raiz, 16)
    elipsoide(f"mejilla_{lado}", (s * 0.15, -0.10, 2.06), (0.08, 0.07, 0.07), VERDE, raiz, 24, 1)
    cilindro(f"mandibula_{lado}", (s * 0.05, -0.23, 2.06), (s * 0.02, -0.29, 1.94), 0.028, OSCURO, raiz, 0.008, 12)
    curva(f"antena_{lado}", [(s * 0.07, -0.08, 2.42), (s * 0.16, -0.20, 2.68), (s * 0.30, -0.28, 2.88), (s * 0.40, -0.22, 3.02)], 0.011, OSCURO, raiz)
    elipsoide(f"ojito_{lado}", (s * 0.045, -0.20, 2.42), (0.018, 0.014, 0.018), BRILLO, raiz, 12)
elipsoide("ojito_centro", (0, -0.215, 2.47), (0.018, 0.014, 0.018), BRILLO, raiz, 12)

# Brazos raptores: hombro, brazo, codo, antebrazo con dos hileras de espinas y garra en gancho
for lado, s in (("izq", -1), ("der", 1)):
    hombro = (s * 0.34, -0.06, 1.88); codo = (s * 0.30, -0.52, 1.66); mano = (s * 0.20, -0.50, 2.12)
    elipsoide(f"hombro_{lado}", hombro, (0.10, 0.10, 0.10), VERDE, raiz, 24)
    cilindro(f"brazo_{lado}", hombro, codo, 0.07, VERDE, raiz, 0.055, subdiv=1)
    elipsoide(f"codo_{lado}", codo, (0.07, 0.07, 0.07), OSCURO, raiz, 24)
    cilindro(f"antebrazo_{lado}", codo, mano, 0.065, VERDE, raiz, 0.04, subdiv=1)
    d = (Vector(mano) - Vector(codo)); lateral = d.cross(Vector((0, 0, 1))).normalized() if abs(d.z) < 0.9 * d.length else Vector((1, 0, 0))
    if lateral.length < 0.1: lateral = Vector((1, 0, 0))
    for i in range(6):
        t = 0.12 + i * 0.14; p = Vector(codo).lerp(Vector(mano), t)
        for k, sign in enumerate((1, -1)):
            cilindro(f"espina_{lado}_{i}_{k}", p, p + lateral * sign * 0.085 + Vector((0, 0, 0.02)), 0.017, OSCURO, raiz, 0.002, 8)
    cilindro(f"garra_{lado}", mano, Vector(mano) + (d.normalized() * 0.12) + Vector((0, 0, 0.0)), 0.04, OSCURO, raiz, 0.004, 12)
dg = bpy.context.evaluated_depsgraph_get(); tris = 0
for o in col.objects:
    if o.type == 'MESH': tris += sum(len(p.vertices) - 2 for p in o.evaluated_get(dg).to_mesh().polygons)
print("Omino-Pal listo:", len(col.objects), "piezas,", tris, "triangulos")
